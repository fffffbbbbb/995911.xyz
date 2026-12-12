const UPSTREAM = 'https://api.star-citizen.wiki/api/missions';
const UPSTREAM_PAGE_SIZE = 200;
const MAX_MISSIONS = 5000;
const MAX_PAGE_COUNT = Math.ceil(MAX_MISSIONS / UPSTREAM_PAGE_SIZE);
const PAGES_PER_RUN = 10;
const MAX_PAGE_BYTES = 3_000_000;
const SNAPSHOT_PREFIX = 'missions/v1/snapshots';
const LATEST_KEY = 'missions/v1/latest.json';
const STAGING_KEY = 'missions/v1/staging/latest.json';
const SNAPSHOT_TTL_SECONDS = 30 * 24 * 60 * 60;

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

function validatePage(payload, expectedPage, expectedMetadata = null) {
  const meta = payload?.meta;
  if (!payload || !Array.isArray(payload.data) || !meta
      || !Number.isInteger(meta.total) || meta.total < 1 || meta.total > MAX_MISSIONS
      || !Number.isInteger(meta.last_page) || meta.last_page < 1 || meta.last_page > MAX_PAGE_COUNT
      || meta.current_page !== expectedPage || meta.per_page !== UPSTREAM_PAGE_SIZE
      || meta.last_page !== Math.ceil(meta.total / UPSTREAM_PAGE_SIZE)
      || payload.data.length > UPSTREAM_PAGE_SIZE
      || !payload.data.every((mission) => mission && typeof mission.uuid === 'string'
        && typeof mission.title === 'string' && mission.title.length <= 300)) {
    throw new Error(`任务 API 第 ${expectedPage} 页结构不符合预期`);
  }
  if (expectedMetadata && (meta.total !== expectedMetadata.total
      || meta.last_page !== expectedMetadata.pageCount)) {
    throw new Error(`任务 API 第 ${expectedPage} 页分页信息发生变化`);
  }
  return { total: meta.total, pageCount: meta.last_page };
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
  const raw = await response.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_PAGE_BYTES) {
    throw new Error(`任务 API 第 ${page} 页超过大小上限`);
  }
  let payload;
  try { payload = JSON.parse(raw); } catch { throw new Error(`任务 API 第 ${page} 页不是有效 JSON`); }
  return { raw, payload };
}

async function storePage(kv, snapshotId, page, pageCount, total, raw) {
  const key = `${SNAPSHOT_PREFIX}/${snapshotId}/page-${page}.json`;
  await kv.put(key, raw, {
    expirationTtl: SNAPSHOT_TTL_SECONDS,
    metadata: { snapshotId, page, pageCount, total },
  });
}

function validManifest(manifest) {
  return manifest && manifest.schemaVersion === 1
    && typeof manifest.snapshotId === 'string' && /^\d{8}T\d{6}Z$/.test(manifest.snapshotId)
    && Number.isFinite(Date.parse(manifest.updatedAt))
    && manifest.pageSize === UPSTREAM_PAGE_SIZE
    && Number.isInteger(manifest.pageCount) && manifest.pageCount > 0 && manifest.pageCount <= MAX_PAGE_COUNT
    && Number.isInteger(manifest.total) && manifest.total > 0 && manifest.total <= MAX_MISSIONS
    && manifest.pageCount === Math.ceil(manifest.total / UPSTREAM_PAGE_SIZE);
}

async function publishSnapshot(kv, snapshotId, updatedAt, metadata) {
  const manifest = {
    schemaVersion: 1,
    snapshotId,
    updatedAt: updatedAt.toISOString(),
    pageSize: UPSTREAM_PAGE_SIZE,
    pageCount: metadata.pageCount,
    total: metadata.total,
    source: UPSTREAM,
  };
  await kv.put(LATEST_KEY, JSON.stringify(manifest), {
    metadata: { snapshotId, pageCount: metadata.pageCount, total: metadata.total },
  });
  await kv.delete(STAGING_KEY);
  return manifest;
}

async function refreshBatch(kv, snapshotId, updatedAt) {
  const latest = await kv.get(LATEST_KEY, { type: 'json', cacheTtl: 60 });
  if (validManifest(latest) && latest.snapshotId === snapshotId) {
    return { ...latest, alreadyPublished: true };
  }

  let metadata;
  let firstPage = 1;
  const staging = await kv.get(STAGING_KEY, { type: 'json', cacheTtl: 60 });
  if (staging?.schemaVersion === 1 && staging.snapshotId === snapshotId
      && staging.pageSize === UPSTREAM_PAGE_SIZE
      && Number.isInteger(staging.completedThrough) && staging.completedThrough > 0
      && Number.isInteger(staging.pageCount) && staging.pageCount > 0 && staging.pageCount <= MAX_PAGE_COUNT
      && Number.isInteger(staging.total) && staging.total > 0 && staging.total <= MAX_MISSIONS
      && staging.pageCount === Math.ceil(staging.total / UPSTREAM_PAGE_SIZE)
      && staging.completedThrough < staging.pageCount) {
    metadata = { pageCount: staging.pageCount, total: staging.total };
    firstPage = staging.completedThrough + 1;
  }

  let batchUpdatedAt = updatedAt;
  const lastPage = metadata
    ? Math.min(metadata.pageCount, firstPage + PAGES_PER_RUN - 1)
    : null;

  if (!metadata) {
    const first = await fetchUpstreamPage(1);
    metadata = validatePage(first.payload, 1);
    const initialLastPage = Math.min(metadata.pageCount, PAGES_PER_RUN);
    await storePage(kv, snapshotId, 1, metadata.pageCount, metadata.total, first.raw);
    for (let page = 2; page <= initialLastPage; page += 1) {
      const result = await fetchUpstreamPage(page);
      validatePage(result.payload, page, metadata);
      await storePage(kv, snapshotId, page, metadata.pageCount, metadata.total, result.raw);
    }
    if (metadata.pageCount <= initialLastPage) {
      return publishSnapshot(kv, snapshotId, batchUpdatedAt, metadata);
    }
    await kv.put(STAGING_KEY, JSON.stringify({
      schemaVersion: 1,
      snapshotId,
      updatedAt: batchUpdatedAt.toISOString(),
      pageSize: UPSTREAM_PAGE_SIZE,
      pageCount: metadata.pageCount,
      total: metadata.total,
      completedThrough: initialLastPage,
    }), { expirationTtl: 3 * 24 * 60 * 60 });
    return { ...metadata, snapshotId, staged: true, nextPage: initialLastPage + 1 };
  }

  if (!Number.isFinite(Date.parse(staging.updatedAt))) throw new Error('任务快照暂存时间无效');
  batchUpdatedAt = new Date(staging.updatedAt);
  for (let page = firstPage; page <= lastPage; page += 1) {
    const result = await fetchUpstreamPage(page);
    validatePage(result.payload, page, metadata);
    await storePage(kv, snapshotId, page, metadata.pageCount, metadata.total, result.raw);
  }

  if (metadata.pageCount <= lastPage) {
    return publishSnapshot(kv, snapshotId, batchUpdatedAt, metadata);
  }

  await kv.put(STAGING_KEY, JSON.stringify({
    schemaVersion: 1,
    snapshotId,
    updatedAt: batchUpdatedAt.toISOString(),
    pageSize: UPSTREAM_PAGE_SIZE,
    pageCount: metadata.pageCount,
    total: metadata.total,
    completedThrough: lastPage,
  }), { expirationTtl: 3 * 24 * 60 * 60 });
  return { ...metadata, snapshotId, staged: true, nextPage: lastPage + 1 };
}

export async function refreshMissionSnapshot(env, scheduledTime = Date.now()) {
  const kv = env?.MISSIONS_SNAPSHOT;
  if (!kv) throw new Error('缺少 MISSIONS_SNAPSHOT KV 绑定');

  const triggerTime = new Date(scheduledTime);
  const updatedAt = snapshotDateFrom(triggerTime);
  const snapshotId = snapshotIdFrom(triggerTime);
  return refreshBatch(kv, snapshotId, updatedAt);
}

function jsonResponse(payload, cacheSeconds, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}`,
      ...extraHeaders,
    },
  });
}

function validStoredPage(payload, page) {
  const meta = payload?.meta;
  return payload && Array.isArray(payload.data) && payload.data.length <= UPSTREAM_PAGE_SIZE
    && meta?.current_page === page && meta.per_page === UPSTREAM_PAGE_SIZE
    && Number.isInteger(meta.last_page) && meta.last_page > 0 && meta.last_page <= MAX_PAGE_COUNT
    && Number.isInteger(meta.total) && meta.total > 0 && meta.total <= MAX_MISSIONS
    && meta.last_page === Math.ceil(meta.total / UPSTREAM_PAGE_SIZE)
    && payload.data.every((mission) => mission && typeof mission.uuid === 'string'
      && typeof mission.title === 'string');
}

function cacheKey(request) {
  const url = new URL(request.url);
  url.search = '';
  return new Request(url.toString(), { method: 'GET' });
}

async function serveCached(context, key, loader) {
  const cache = globalThis.caches?.default;
  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) return hit;
    } catch {}
  }
  const response = await loader();
  if (cache && response.ok) {
    const write = cache.put(key, response.clone());
    if (typeof context?.waitUntil === 'function') context.waitUntil(write.catch(() => {}));
    else void write.catch(() => {});
  }
  return response;
}

async function serveSnapshot(request, env, context) {
  const kv = env?.MISSIONS_SNAPSHOT;
  if (!kv) return new Response('任务快照 KV 尚未绑定。', { status: 503 });

  const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (env.MISSION_API_LIMITER) {
    const { success } = await env.MISSION_API_LIMITER.limit({ key: clientIp });
    if (!success) {
      return new Response(JSON.stringify({ error: '请求过于频繁，请稍后再试。' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Retry-After': '60', 'Cache-Control': 'no-store' },
      });
    }
  }

  const url = new URL(request.url);
  if (url.search) return new Response('不支持查询参数。', { status: 400 });
  const key = cacheKey(request);
  if (url.pathname === '/missions/v1/latest.json') {
    return serveCached(context, key, async () => {
      const manifest = await kv.get(LATEST_KEY, { type: 'json', cacheTtl: 60 });
      if (!validManifest(manifest)) {
        return new Response(JSON.stringify({ error: '任务快照索引暂时不可用。' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
        });
      }
      return jsonResponse(manifest, 300);
    });
  }

  const match = url.pathname.match(/^\/missions\/v1\/snapshots\/([0-9]{8}T[0-9]{6}Z)\/page-(\d+)\.json$/);
  const snapshotId = match?.[1];
  const page = Number(match?.[2]);
  if (!match || !Number.isInteger(page) || page < 1 || page > MAX_PAGE_COUNT) {
    return new Response('未找到该任务快照页面。', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }

  const storageKey = `${SNAPSHOT_PREFIX}/${snapshotId}/page-${page}.json`;
  return serveCached(context, key, async () => {
    const payload = await kv.get(storageKey, { type: 'json', cacheTtl: 3600 });
    if (!validStoredPage(payload, page)) {
      return new Response(JSON.stringify({ error: '任务数据页不存在或格式不正确。' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    return jsonResponse(payload, SNAPSHOT_TTL_SECONDS, {
      'Cache-Control': `public, max-age=${SNAPSHOT_TTL_SECONDS}, s-maxage=${SNAPSHOT_TTL_SECONDS}, immutable`,
    });
  });
}

export default {
  async fetch(request, env, context) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    if (request.method === 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
    return serveSnapshot(request, env, context);
  },
  async scheduled(controller, env) {
    try {
      const manifest = await refreshMissionSnapshot(env, controller.scheduledTime);
      if (manifest.staged) {
        console.log(`任务快照已暂存：${manifest.total} 条，${manifest.pageCount} 页，下一批从第 ${manifest.nextPage} 页开始。`);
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
