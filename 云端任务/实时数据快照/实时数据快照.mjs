const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const KV_PREFIX = 'snapshot:v1:';
const INITIALIZED_KEY = 'snapshot:v1:initialized';
const OVERDUE_RETRY_MS = 30 * 1000;

const JOBS = {
  wbccu: {
    endpoint: '/api/wbccu',
    freshnessMs: 75 * 60 * 1000,
    ttlSeconds: 8 * 24 * 60 * 60,
    contentType: 'application/json; charset=utf-8',
  },
  status: {
    endpoint: '/api/server-status',
    freshnessMs: 15 * 60 * 1000,
    ttlSeconds: 2 * 24 * 60 * 60,
    contentType: 'application/json; charset=utf-8',
  },
  funding: {
    endpoint: '/api/crowdfund-stats',
    freshnessMs: 75 * 60 * 1000,
    ttlSeconds: 8 * 24 * 60 * 60,
    contentType: 'application/json; charset=utf-8',
  },
  rates: {
    endpoint: '/api/boc-rates',
    freshnessMs: 5 * 60 * 60 * 1000,
    ttlSeconds: 8 * 24 * 60 * 60,
    contentType: 'text/html; charset=utf-8',
  },
  festivals: {
    endpoint: '/api/festivals',
    freshnessMs: 36 * 60 * 60 * 1000,
    ttlSeconds: 14 * 24 * 60 * 60,
    contentType: 'application/json; charset=utf-8',
  },
};

const WBCCU_QUERY = `query filterShips($fromId: Int, $toId: Int, $fromFilters: [FilterConstraintValues], $toFilters: [FilterConstraintValues]) {
  from(to: $toId, filters: $fromFilters) { ships { id } }
  to(from: $fromId, filters: $toFilters) {
    featured { reason style tagLabel tagStyle footNotes shipId }
    ships { id skus { id price upgradePrice unlimitedStock showStock available availableStock } }
  }
}`;

function getBeijingParts(timestamp) {
  const date = new Date(timestamp + BEIJING_OFFSET_MS);
  return {
    year: date.getUTCFullYear(), month: date.getUTCMonth(), day: date.getUTCDate(),
    hour: date.getUTCHours(), minute: date.getUTCMinutes(),
  };
}

function fromBeijing(year, month, day, hour, minute) {
  return Date.UTC(year, month, day, hour, minute) - BEIJING_OFFSET_MS;
}

export function nextRefreshAt(kind, timestamp) {
  const { year, month, day, hour, minute } = getBeijingParts(timestamp);
  if (kind === 'wbccu') {
    const start = Math.floor((timestamp + BEIJING_OFFSET_MS) / (30 * 60 * 1000)) * 30 * 60 * 1000 + 30 * 60 * 1000;
    for (let candidate = start, i = 0; i < 60; i += 1, candidate += 30 * 60 * 1000) {
      const date = new Date(candidate);
      const candidateHour = date.getUTCHours();
      const candidateMinute = date.getUTCMinutes();
      if (candidateMinute === 0 || (candidateMinute === 30 && candidateHour < 4)) {
        return candidate - BEIJING_OFFSET_MS;
      }
    }
    throw new Error('无法计算 WBCCU 下次刷新时间');
  }
  if (kind === 'status') {
    return fromBeijing(year, month, day, hour, (Math.floor(minute / 10) + 1) * 10);
  }
  if (kind === 'rates') {
    let candidateHour = hour;
    if (hour % 4 !== 0 || minute >= 10) {
      candidateHour += (4 - (hour % 4)) % 4;
      if (candidateHour <= hour) candidateHour += 4;
    }
    if (candidateHour > 23) {
      const tomorrow = new Date(Date.UTC(year, month, day + 1));
      return fromBeijing(tomorrow.getUTCFullYear(), tomorrow.getUTCMonth(), tomorrow.getUTCDate(), 0, 10);
    }
    return fromBeijing(year, month, day, candidateHour, 10);
  }
  if (kind === 'funding') {
    return fromBeijing(year, month, day, hour + (minute >= 20 ? 1 : 0), 20);
  }
  if (kind === 'festivals') {
    const today = fromBeijing(year, month, day, 0, 40);
    return today > timestamp ? today : fromBeijing(year, month, day + 1, 0, 40);
  }
  throw new Error(`未知快照类型：${kind}`);
}

export function dueJobs(timestamp) {
  const { hour, minute } = getBeijingParts(timestamp);
  const due = ['status'];
  if (minute === 0 || (minute === 30 && hour < 4)) due.push('wbccu');
  if (minute === 10 && hour % 4 === 0) due.push('rates');
  if (minute === 20) due.push('funding');
  if (hour === 0 && minute === 40) due.push('festivals');
  return due;
}

function validJson(text, predicate) {
  let value;
  try { value = JSON.parse(text); } catch { return false; }
  return predicate(value);
}

function isWbccuPayload(data) {
  const ships = Array.isArray(data) ? data[0]?.data?.to?.ships : data?.data?.to?.ships || data?.ships;
  if (!Array.isArray(ships)) return false;
  const sample = ships[0];
  return !sample || (sample.id != null && Array.isArray(sample.skus)
    && (!sample.skus.length || Number.isFinite(Number(sample.skus[0]?.price))));
}

function isStatusPayload(data) {
  return Array.isArray(data?.systems) && data.systems.some((system) =>
    typeof system?.name === 'string' && typeof system?.status === 'string');
}

function isFundingPayload(data) {
  const funds = Number(data?.data?.funds);
  const fans = Number(data?.data?.fans);
  return Number.isFinite(funds) && funds >= 0 && Number.isFinite(fans) && fans >= 0;
}

function isFestivalPayload(data) {
  return Array.isArray(data?.data) && data.data.some((event) => event && typeof event.en === 'string'
    && Number.isFinite(Date.parse(event.start)) && Number.isFinite(Date.parse(event.end)));
}

async function requestWithRetry(url, init = {}, { timeoutMs = 10000, attempts = 2 } = {}) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort('timeout'), timeoutMs);
    try {
      const response = await globalThis.fetch(url, { ...init, signal: controller.signal });
      if (response.ok) return response;
      lastError = new Error(`上游 HTTP ${response.status}`);
      if (response.status < 500 && response.status !== 429 && response.status !== 403) break;
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timeout);
    }
    if (attempt + 1 < attempts) await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
  }
  throw lastError || new Error('上游请求失败');
}

async function getWbccuSnapshot() {
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'User-Agent': 'Mozilla/5.0 (compatible; 995911Snapshot/1.0)',
  };
  const tokenResponse = await requestWithRetry('https://robertsspaceindustries.com/api/account/v2/setAuthToken', {
    method: 'POST', headers,
  }, { timeoutMs: 8000, attempts: 2 });
  const token = (await tokenResponse.json())?.data;
  if (!token) throw new Error('RSI 匿名令牌响应无效');

  const response = await requestWithRetry('https://robertsspaceindustries.com/pledge-store/api/upgrade/graphql', {
    method: 'POST',
    headers: { ...headers, Cookie: `Rsi-Account-Auth=${token}` },
    body: JSON.stringify([{
      operationName: 'filterShips',
      variables: { fromFilters: [], toFilters: [] },
      query: WBCCU_QUERY,
    }]),
  }, { timeoutMs: 12000, attempts: 2 });
  const text = await response.text();
  if (!validJson(text, isWbccuPayload)) throw new Error('RSI WBCCU 数据格式异常');
  return { body: text, contentType: JOBS.wbccu.contentType };
}

async function loadSnapshot(kind) {
  const headers = { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; 995911Snapshot/1.0)' };
  if (kind === 'wbccu') return getWbccuSnapshot();
  if (kind === 'status') {
    const response = await requestWithRetry('https://status.robertsspaceindustries.com/index.json', { headers }, { timeoutMs: 10000 });
    const body = await response.text();
    if (!validJson(body, isStatusPayload)) throw new Error('RSI 状态数据格式异常');
    return { body, contentType: JOBS.status.contentType };
  }
  if (kind === 'funding') {
    const response = await requestWithRetry('https://robertsspaceindustries.com/api/stats/getCrowdfundStats', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ chart: 'day', fans: true, funds: true, alpha_slots: true, fleet: true }),
    }, { timeoutMs: 10000 });
    const body = await response.text();
    if (!validJson(body, isFundingPayload)) throw new Error('RSI 众筹数据格式异常');
    return { body, contentType: JOBS.funding.contentType };
  }
  if (kind === 'rates') {
    const response = await requestWithRetry('https://www.boc.cn/sourcedb/whpj/', {
      headers: { ...headers, Accept: 'text/html,application/xhtml+xml' },
    }, { timeoutMs: 12000 });
    const body = await response.text();
    if (!body.includes('<td>美元</td>') || !body.includes('现汇买入价')) throw new Error('中国银行汇率页面格式异常');
    return { body, contentType: JOBS.rates.contentType };
  }
  if (kind === 'festivals') {
    const response = await requestWithRetry('https://eahi.org/api/eventsTracker/zh/', { headers }, { timeoutMs: 10000 });
    const body = await response.text();
    if (!validJson(body, isFestivalPayload)) throw new Error('节日数据格式异常');
    return { body, contentType: JOBS.festivals.contentType };
  }
  throw new Error(`未知快照：${kind}`);
}

async function refreshOne(kind, env, scheduledTime) {
  const loaded = await loadSnapshot(kind);
  const metadata = {
    contentType: loaded.contentType,
    updatedAt: scheduledTime,
    nextRefreshAt: nextRefreshAt(kind, scheduledTime),
  };
  await env.LIVE_DATA.put(KV_PREFIX + kind, loaded.body, {
    expirationTtl: JOBS[kind].ttlSeconds,
    metadata,
  });
  console.log(`snapshot refreshed: ${kind} ${new Date(scheduledTime).toISOString()}`);
}

export async function scheduled(controller, env) {
  const timestamp = Number(controller.scheduledTime) || Date.now();
  const due = new Set(dueJobs(timestamp));
  const initialized = await env.LIVE_DATA.get(INITIALIZED_KEY);
  if (!initialized) {
    const missing = await Promise.all(Object.keys(JOBS).map(async (kind) =>
      (await env.LIVE_DATA.get(KV_PREFIX + kind)) ? null : kind));
    missing.filter(Boolean).forEach((kind) => due.add(kind));
  }

  const jobs = [...due];
  const results = await Promise.allSettled(jobs.map((kind) => refreshOne(kind, env, timestamp)));
  results.forEach((result, index) => {
    if (result.status === 'rejected') console.error(`snapshot refresh failed: ${jobs[index]}`, result.reason);
  });

  if (!initialized) {
    const allReady = await Promise.all(Object.keys(JOBS).map((kind) => env.LIVE_DATA.get(KV_PREFIX + kind)));
    if (allReady.every(Boolean)) await env.LIVE_DATA.put(INITIALIZED_KEY, new Date(timestamp).toISOString());
  }
}

function responseForSnapshot(envelope, kind, cacheHit = false) {
  const now = Date.now();
  const overdue = now >= envelope.nextRefreshAt;
  const stale = overdue || now - envelope.updatedAt > JOBS[kind].freshnessMs;
  const refreshAt = overdue ? now + OVERDUE_RETRY_MS : envelope.nextRefreshAt;
  const headers = new Headers({
    'Content-Type': envelope.contentType || JOBS[kind].contentType,
    'Cache-Control': 'no-store',
    'X-Snapshot-Updated-At': String(envelope.updatedAt),
    'X-Snapshot-Refresh-At': String(refreshAt),
    'X-Snapshot-Source': 'kv',
    'X-Snapshot-Edge-Cache': cacheHit ? 'HIT' : 'MISS',
    'X-Data-Stale': stale ? '1' : '0',
  });
  return new Response(envelope.body, { status: 200, headers });
}

async function readSnapshot(kind, env, request) {
  const cache = globalThis.caches?.default;
  const cacheUrl = new URL(`/.internal-live-snapshots/${kind}`, request.url);
  const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
  if (cache) {
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        const headers = new Headers(cached.headers);
        headers.set('X-Snapshot-Edge-Cache', 'HIT');
        headers.set('Cache-Control', 'no-store');
        if (Number(headers.get('X-Snapshot-Refresh-At')) <= Date.now()) {
          headers.set('X-Data-Stale', '1');
          headers.set('X-Snapshot-Refresh-At', String(Date.now() + OVERDUE_RETRY_MS));
          try { await cache.delete(cacheKey); } catch (error) { console.warn('edge cache expiry skipped', error); }
        }
        return new Response(cached.body, { status: cached.status, headers });
      }
    } catch (error) {
      console.warn('edge cache read skipped', error);
    }
  }

  const snapshot = await env.LIVE_DATA.getWithMetadata(KV_PREFIX + kind);
  if (!snapshot?.value) {
    return new Response(JSON.stringify({ error: '数据快照尚未初始化，请等待下一次定时更新' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  const metadata = snapshot.metadata;
  if (!metadata || !Number.isFinite(metadata.updatedAt) || !Number.isFinite(metadata.nextRefreshAt)) {
    return new Response(JSON.stringify({ error: '数据快照格式异常' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  const envelope = { body: snapshot.value, ...metadata };
  const response = responseForSnapshot(envelope, kind);
  if (cache) {
    try {
      const edgeHeaders = new Headers(response.headers);
      const edgeTtlSeconds = Math.max(1, Math.ceil((Number(response.headers.get('X-Snapshot-Refresh-At')) - Date.now()) / 1000));
      edgeHeaders.set('Cache-Control', `public, max-age=${edgeTtlSeconds}`);
      await cache.put(cacheKey, new Response(response.clone().body, { status: response.status, headers: edgeHeaders }));
    } catch (error) { console.warn('edge cache write skipped', error); }
  }
  return response;
}

export async function handleFetch(request, env) {
  const url = new URL(request.url);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { Allow: 'GET, POST, OPTIONS', 'Cache-Control': 'no-store' } });
  }
  const kind = Object.keys(JOBS).find((name) => JOBS[name].endpoint === url.pathname);
  if (!kind) return new Response('Not found', { status: 404 });
  if ((kind === 'wbccu' || kind === 'funding') && request.method !== 'POST') {
    return new Response(JSON.stringify({ error: '请使用 POST 请求' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json; charset=utf-8', Allow: 'POST, OPTIONS' },
    });
  }
  return readSnapshot(kind, env, request);
}

export const __test = { JOBS, getBeijingParts, isWbccuPayload, isStatusPayload, isFundingPayload, isFestivalPayload };
export { handleFetch as fetch };
export default { fetch: handleFetch, scheduled };
