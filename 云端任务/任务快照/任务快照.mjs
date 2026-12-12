const UPSTREAM = 'https://api.star-citizen.wiki/api/missions';
const UPSTREAM_PAGE_SIZE = 200;
const MAX_MISSIONS = 5000;
const MAX_PAGE_BYTES = 3_000_000;
const SNAPSHOT_PREFIX = 'missions/v1/snapshots';
const LATEST_KEY = 'missions/v1/latest.json';
const KEEP_SNAPSHOTS = 2;

function upstreamUrl(page) {
  const url = new URL(UPSTREAM);
  url.searchParams.set('page[number]', String(page));
  url.searchParams.set('page[size]', String(UPSTREAM_PAGE_SIZE));
  return url;
}

function snapshotIdFrom(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function readPageMetadata(payload) {
  if (!payload || !Array.isArray(payload.data) || !payload.meta
      || !Number.isInteger(payload.meta.total) || payload.meta.total < 1
      || !Number.isInteger(payload.meta.last_page) || payload.meta.last_page < 1
      || payload.meta.current_page !== 1
      || payload.meta.per_page !== UPSTREAM_PAGE_SIZE
      || payload.data.length > UPSTREAM_PAGE_SIZE
      || !payload.data.every((mission) => mission && typeof mission.uuid === 'string'
        && typeof mission.title === 'string' && mission.title.length <= 300)) {
    throw new Error('任务 API 首页结构不符合预期');
  }
  if (payload.meta.total > MAX_MISSIONS
      || payload.meta.last_page !== Math.ceil(payload.meta.total / UPSTREAM_PAGE_SIZE)) {
    throw new Error('任务 API 分页总数不符合预期');
  }
  return { total: payload.meta.total, pageCount: payload.meta.last_page };
}

async function fetchUpstreamPage(page) {
  const url = upstreamUrl(page);
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': '995911.xyz Star Citizen mission snapshot job',
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`任务 API 第 ${page} 页返回 HTTP ${response.status}`);
  if (new URL(response.url || url).origin !== new URL(UPSTREAM).origin) {
    throw new Error(`任务 API 第 ${page} 页跳转到了非预期域名`);
  }
  if (!/application\/json/i.test(response.headers.get('Content-Type') || '')) {
    throw new Error(`任务 API 第 ${page} 页不是 JSON`);
  }
  const contentLength = Number(response.headers.get('Content-Length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_PAGE_BYTES) {
    throw new Error(`任务 API 第 ${page} 页超过大小上限`);
  }
  return response;
}

async function inspectPageStart(response, page) {
  if (!response.body) throw new Error(`任务 API 第 ${page} 页没有响应内容`);
  const reader = response.clone().body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < 4096) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    try { await reader.cancel(); } catch {}
    try { reader.releaseLock(); } catch {}
  }
  const prefixBytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    const length = Math.min(chunk.byteLength, total - offset);
    prefixBytes.set(chunk.subarray(0, length), offset);
    offset += length;
  }
  const prefix = new TextDecoder().decode(prefixBytes).trimStart();
  if (!prefix.startsWith('{') || !/"data"\s*:\s*\[/.test(prefix)
      || !/"uuid"\s*:\s*"/.test(prefix) || !/"title"\s*:\s*"/.test(prefix)) {
    throw new Error(`任务 API 第 ${page} 页 JSON 内容不符合预期`);
  }
}

function limitStream(source, maxBytes, page) {
  const reader = source.getReader();
  let total = 0;
  return new ReadableStream({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
          reader.releaseLock();
          return;
        }
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          controller.error(new Error(`任务 API 第 ${page} 页超过大小上限`));
          return;
        }
        controller.enqueue(value);
      } catch (error) {
        controller.error(error);
      }
    },
    async cancel(reason) {
      try { await reader.cancel(reason); } catch {}
    },
  });
}

async function storePage(bucket, snapshotId, page, pageCount, total, response) {
  const key = `${SNAPSHOT_PREFIX}/${snapshotId}/page-${page}.json`;
  await bucket.put(key, limitStream(response.body, MAX_PAGE_BYTES, page), {
    httpMetadata: {
      contentType: 'application/json; charset=utf-8',
      cacheControl: 'public, max-age=31536000, immutable',
    },
    customMetadata: {
      snapshotId,
      page: String(page),
      pageCount: String(pageCount),
      total: String(total),
    },
  });
  return key;
}

async function cleanOldSnapshots(bucket, latestSnapshotId) {
  const prefix = `${SNAPSHOT_PREFIX}/`;
  const snapshots = new Map();
  let cursor;
  do {
    const listing = await bucket.list({ prefix, limit: 1000, cursor });
    for (const object of listing.objects) {
      const match = object.key.match(/^missions\/v1\/snapshots\/([0-9]{8}T[0-9]{6}Z)\/page-[0-9]+\.json$/);
      if (!match) continue;
      const id = match[1];
      if (!snapshots.has(id)) snapshots.set(id, { keys: [], pageCount: Number(object.customMetadata?.pageCount) });
      snapshots.get(id).keys.push(object.key);
    }
    cursor = listing.truncated ? listing.cursor : undefined;
  } while (cursor);

  const complete = [...snapshots.entries()]
    .filter(([, item]) => Number.isInteger(item.pageCount) && item.keys.length === item.pageCount)
    .map(([id]) => id)
    .sort()
    .reverse();
  const keep = new Set(complete.slice(0, KEEP_SNAPSHOTS));
  keep.add(latestSnapshotId);
  const removeKeys = [...snapshots.entries()]
    .filter(([id]) => !keep.has(id))
    .flatMap(([, item]) => item.keys);
  for (let offset = 0; offset < removeKeys.length; offset += 1000) {
    await bucket.delete(removeKeys.slice(offset, offset + 1000));
  }
}

export async function refreshMissionSnapshot(env, scheduledTime = Date.now()) {
  const bucket = env?.MISSIONS_SNAPSHOT;
  if (!bucket) throw new Error('缺少 MISSIONS_SNAPSHOT R2 绑定');

  const updatedAt = new Date(scheduledTime);
  const snapshotId = snapshotIdFrom(updatedAt);
  const firstResponse = await fetchUpstreamPage(1);
  const firstMetadata = readPageMetadata(await firstResponse.clone().json());
  await storePage(bucket, snapshotId, 1, firstMetadata.pageCount, firstMetadata.total, firstResponse);

  for (let page = 2; page <= firstMetadata.pageCount; page += 1) {
    const response = await fetchUpstreamPage(page);
    await inspectPageStart(response, page);
    await storePage(bucket, snapshotId, page, firstMetadata.pageCount, firstMetadata.total, response);
  }

  const manifest = {
    schemaVersion: 1,
    snapshotId,
    updatedAt: updatedAt.toISOString(),
    pageSize: UPSTREAM_PAGE_SIZE,
    pageCount: firstMetadata.pageCount,
    total: firstMetadata.total,
    source: UPSTREAM,
  };
  await bucket.put(LATEST_KEY, JSON.stringify(manifest), {
    httpMetadata: {
      contentType: 'application/json; charset=utf-8',
      cacheControl: 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600',
    },
  });

  try {
    await cleanOldSnapshots(bucket, snapshotId);
  } catch (error) {
    console.error('任务快照旧版本清理失败；最新快照已发布。', error);
  }
  return manifest;
}

export default {
  async fetch() {
    return new Response('Method Not Allowed', {
      status: 405,
      headers: { Allow: 'GET', 'Cache-Control': 'no-store' },
    });
  },
  async scheduled(controller, env) {
    try {
      const manifest = await refreshMissionSnapshot(env, controller.scheduledTime);
      console.log(`任务快照更新完成：${manifest.total} 条，${manifest.pageCount} 页，版本 ${manifest.snapshotId}`);
    } catch (error) {
      console.error('任务快照更新失败；保留上一次发布的快照。', error);
    }
  },
};
