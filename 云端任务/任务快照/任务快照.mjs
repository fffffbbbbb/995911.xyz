const UPSTREAM = 'https://api.star-citizen.wiki/api/missions';
const UPSTREAM_PAGE_SIZE = 30;
const MAX_MISSIONS = 3600;
const MAX_PAGE_COUNT = Math.ceil(MAX_MISSIONS / UPSTREAM_PAGE_SIZE);
const PAGES_PER_RUN = 40;
const MAX_BATCHES = 3;
const MAX_PAGE_BYTES = 3_000_000;
const SNAPSHOT_PREFIX = 'missions/v1/snapshots';
const LATEST_KEY = 'missions/v1/latest.json';
const STAGING_KEY = 'missions/v1/staging/latest.json';
const KEEP_SNAPSHOTS = 2;

function upstreamUrl(page) {
  const url = new URL(UPSTREAM);
  url.searchParams.set('page[number]', String(page));
  url.searchParams.set('page[size]', String(UPSTREAM_PAGE_SIZE));
  return url;
}

function snapshotDateFrom(date) {
  const normalized = new Date(date);
  normalized.setUTCHours(16, 0, 0, 0);
  return normalized;
}

function snapshotIdFrom(date) {
  return snapshotDateFrom(date).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function readPageMetadata(payload, expectedPage = 1) {
  if (!payload || !Array.isArray(payload.data) || !payload.meta
      || !Number.isInteger(payload.meta.total) || payload.meta.total < 1
      || !Number.isInteger(payload.meta.last_page) || payload.meta.last_page < 1
      || payload.meta.current_page !== expectedPage
      || payload.meta.per_page !== UPSTREAM_PAGE_SIZE
      || payload.data.length > UPSTREAM_PAGE_SIZE
      || !payload.data.every((mission) => mission && typeof mission.uuid === 'string'
        && typeof mission.title === 'string' && mission.title.length <= 300)) {
    throw new Error('任务 API 首页结构不符合预期');
  }
  if (payload.meta.total > MAX_MISSIONS
      || payload.meta.last_page > MAX_PAGE_COUNT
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

async function publishSnapshot(bucket, snapshotId, updatedAt, metadata) {
  const manifest = {
    schemaVersion: 1,
    snapshotId,
    updatedAt: updatedAt.toISOString(),
    pageSize: UPSTREAM_PAGE_SIZE,
    pageCount: metadata.pageCount,
    total: metadata.total,
    source: UPSTREAM,
  };
  await bucket.put(LATEST_KEY, JSON.stringify(manifest), {
    httpMetadata: {
      contentType: 'application/json; charset=utf-8',
      cacheControl: 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600',
    },
  });
  try { await bucket.delete(STAGING_KEY); } catch (error) {
    console.error('任务快照暂存索引清理失败；最新快照已发布。', error);
  }
  try {
    await cleanOldSnapshots(bucket, snapshotId);
  } catch (error) {
    console.error('任务快照旧版本清理失败；最新快照已发布。', error);
  }
  return manifest;
}

async function refreshBatch(bucket, snapshotId, updatedAt, batchIndex) {
  let firstPage = batchIndex * PAGES_PER_RUN + 1;
  let metadata;
  let batchUpdatedAt = updatedAt;

  if (batchIndex === 0) {
    const firstResponse = await fetchUpstreamPage(1);
    metadata = readPageMetadata(await firstResponse.clone().json(), 1);
    await storePage(bucket, snapshotId, 1, metadata.pageCount, metadata.total, firstResponse);
  } else {
    const object = await bucket.get(STAGING_KEY);
    if (!object) {
      const latest = await bucket.get(LATEST_KEY);
      if (latest) {
        try {
          const published = await latest.json();
          if (published?.snapshotId === snapshotId) return { ...published, alreadyPublished: true };
        } catch {}
      }
      return refreshBatch(bucket, snapshotId, updatedAt, 0);
    }
    let staging;
    try { staging = await object.json(); } catch { throw new Error('任务快照暂存索引无法解析'); }
    if (staging?.schemaVersion !== 1 || staging.snapshotId !== snapshotId
        || staging.pageSize !== UPSTREAM_PAGE_SIZE
        || !Number.isInteger(staging.completedThrough) || staging.completedThrough < PAGES_PER_RUN
        || staging.completedThrough >= staging.pageCount || staging.completedThrough % PAGES_PER_RUN !== 0
        || !Number.isInteger(staging.pageCount) || staging.pageCount <= PAGES_PER_RUN
        || staging.pageCount > MAX_PAGE_COUNT || !Number.isInteger(staging.total)
        || !Number.isFinite(Date.parse(staging.updatedAt))
        || staging.pageCount !== Math.ceil(staging.total / UPSTREAM_PAGE_SIZE)) {
      return refreshBatch(bucket, snapshotId, updatedAt, 0);
    }
    metadata = { pageCount: staging.pageCount, total: staging.total };
    batchUpdatedAt = new Date(staging.updatedAt);
    firstPage = staging.completedThrough + 1;
  }

  const lastPage = Math.min(metadata.pageCount, firstPage + PAGES_PER_RUN - 1);
  for (let page = firstPage + (batchIndex === 0 ? 1 : 0); page <= lastPage; page += 1) {
    const response = await fetchUpstreamPage(page);
    await inspectPageStart(response, page);
    await storePage(bucket, snapshotId, page, metadata.pageCount, metadata.total, response);
  }

  if (metadata.pageCount <= lastPage) {
    return publishSnapshot(bucket, snapshotId, batchUpdatedAt, metadata);
  }

  await bucket.put(STAGING_KEY, JSON.stringify({
    schemaVersion: 1,
    snapshotId,
    updatedAt: batchUpdatedAt.toISOString(),
    pageSize: UPSTREAM_PAGE_SIZE,
    pageCount: metadata.pageCount,
    total: metadata.total,
    completedThrough: lastPage,
  }), {
    httpMetadata: { contentType: 'application/json; charset=utf-8', cacheControl: 'no-store' },
  });
  return { ...metadata, snapshotId, staged: true, nextBatch: batchIndex + 1 };
}

export async function refreshMissionSnapshot(env, scheduledTime = Date.now(), batch) {
  const bucket = env?.MISSIONS_SNAPSHOT;
  if (!bucket) throw new Error('缺少 MISSIONS_SNAPSHOT R2 绑定');

  const triggerTime = new Date(scheduledTime);
  const updatedAt = snapshotDateFrom(triggerTime);
  const snapshotId = snapshotIdFrom(triggerTime);
  const selectedBatch = batch === undefined
    ? (triggerTime.getUTCHours() === 16 && triggerTime.getUTCMinutes() % 5 === 0
      ? triggerTime.getUTCMinutes() / 5 : 0)
    : Number(batch);
  if (!Number.isInteger(selectedBatch) || selectedBatch < 0 || selectedBatch >= MAX_BATCHES) {
    throw new Error('任务快照刷新批次超出配置范围');
  }
  return refreshBatch(bucket, snapshotId, updatedAt, selectedBatch);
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
      if (manifest.staged) {
        console.log(`任务快照第 ${manifest.nextBatch} 批已暂存：${manifest.total} 条，${manifest.pageCount} 页，等待下一批。`);
      } else if (manifest.alreadyPublished) {
        console.log(`任务快照本日已发布：${manifest.total} 条，${manifest.pageCount} 页。`);
      } else {
        console.log(`任务快照更新完成：${manifest.total} 条，${manifest.pageCount} 页，版本 ${manifest.snapshotId}`);
      }
    } catch (error) {
      console.error('任务快照更新失败；保留上一次发布的快照。', error);
    }
  },
};
