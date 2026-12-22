const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const KV_PREFIX = 'snapshot:v1:';
const RETRY_PREFIX = 'snapshot:v1:retry:';
const OVERDUE_RETRY_MS = 30 * 1000;
const MINUTE_MS = 60 * 1000;
const RETRY_DELAYS_MS = [1, 2, 5, 15, 30, 60].map((minutes) => minutes * MINUTE_MS);

const JOBS = {
  wbccu: {
    endpoint: '/api/wbccu',
    freshnessMs: 75 * 60 * 1000,
    ttlSeconds: 8 * 24 * 60 * 60,
    contentType: 'application/json; charset=utf-8',
  },
  status: {
    endpoint: '/api/server-status',
    freshnessMs: 40 * 60 * 1000,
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

function beijingDayStart(timestamp, dayOffset = 0) {
  const { year, month, day } = getBeijingParts(timestamp);
  const shifted = new Date(Date.UTC(year, month, day + dayOffset));
  return fromBeijing(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), 0, 0);
}

function hashScheduleSeed(seed) {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function jitteredTime(kind, baseTime) {
  const offsets = kind === 'status' ? [-3, -2, -1, 1, 2, 3] : [-3, -2, -1, 0, 1, 2, 3];
  const offset = offsets[hashScheduleSeed(`${kind}:${baseTime}`) % offsets.length];
  return baseTime + offset * MINUTE_MS;
}

export function snapshotScheduleForDay(kind, dayStart) {
  const bases = [];
  if (kind === 'status') {
    for (let slot = 0; slot < 48; slot += 1) bases.push(dayStart + slot * 30 * MINUTE_MS);
  } else if (kind === 'wbccu') {
    for (let hour = 0; hour < 24; hour += 1) bases.push(dayStart + hour * 60 * MINUTE_MS);
    for (let hour = 0; hour < 4; hour += 1) bases.push(dayStart + hour * 60 * MINUTE_MS + 30 * MINUTE_MS);
  } else if (kind === 'funding') {
    for (let hour = 0; hour < 24; hour += 1) bases.push(dayStart + hour * 60 * MINUTE_MS + 20 * MINUTE_MS);
  } else if (kind === 'rates') {
    for (let hour = 0; hour < 24; hour += 4) bases.push(dayStart + hour * 60 * MINUTE_MS + 10 * MINUTE_MS);
  } else if (kind === 'festivals') {
    bases.push(dayStart + 40 * MINUTE_MS);
  } else {
    throw new Error(`未知快照类型：${kind}`);
  }
  return kind === 'wbccu' ? bases : bases.map((base) => jitteredTime(kind, base));
}

function getNearbyScheduleTimes(kind, timestamp) {
  return [-1, 0, 1, 2].flatMap((offset) =>
    snapshotScheduleForDay(kind, beijingDayStart(timestamp, offset)));
}

export function nextRefreshAt(kind, timestamp) {
  const next = getNearbyScheduleTimes(kind, timestamp)
    .filter((plannedAt) => plannedAt > timestamp)
    .sort((left, right) => left - right)[0];
  if (!Number.isFinite(next)) throw new Error(`无法计算 ${kind} 下次刷新时间`);
  return next;
}

export function dueJobs(timestamp) {
  const minute = Math.floor(timestamp / MINUTE_MS) * MINUTE_MS;
  return Object.keys(JOBS).filter((kind) => getNearbyScheduleTimes(kind, timestamp).includes(minute));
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

async function putWithRetry(env, key, value, options) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await env.LIVE_DATA.put(key, value, options);
      return;
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1100 * (attempt + 1)));
    }
  }
  throw lastError || new Error('KV 写入失败');
}

async function refreshOne(kind, env) {
  const loaded = await loadSnapshot(kind);
  const updatedAt = Date.now();
  const metadata = {
    contentType: loaded.contentType,
    updatedAt,
    nextRefreshAt: nextRefreshAt(kind, updatedAt),
  };
  await putWithRetry(env, KV_PREFIX + kind, loaded.body, {
    expirationTtl: JOBS[kind].ttlSeconds,
    metadata,
  });
  return updatedAt;
}

function parseRetryRecord(value) {
  try {
    const record = JSON.parse(value || 'null');
    if (!record || !Number.isFinite(record.failedAt) || !Number.isFinite(record.nextRetryAt)
      || !Number.isInteger(record.failures) || record.failures < 1) return null;
    return record;
  } catch {
    return null;
  }
}

function retryDelay(failures) {
  return RETRY_DELAYS_MS[Math.min(Math.max(0, failures - 1), RETRY_DELAYS_MS.length - 1)];
}

async function recordRefreshFailure(kind, env, previousRetry, previousUpdatedAt, scheduledTime) {
  const failedAt = Date.now();
  const hasPreviousFailure = previousRetry
    && (!Number.isFinite(previousUpdatedAt) || previousRetry.failedAt > previousUpdatedAt);
  const failures = hasPreviousFailure
    ? previousRetry.failures + 1
    : 1;
  const retryBase = Math.floor(Math.max(failedAt, scheduledTime) / MINUTE_MS) * MINUTE_MS;
  const record = {
    failures,
    failedAt,
    nextRetryAt: retryBase + retryDelay(failures),
  };
  await putWithRetry(env, RETRY_PREFIX + kind, JSON.stringify(record), { expirationTtl: 8 * 24 * 60 * 60 });
  return record;
}

export async function scheduled(controller, env) {
  const timestamp = Number(controller.scheduledTime) || Date.now();
  const plannedNow = new Set(dueJobs(timestamp));
  const states = await Promise.all(Object.keys(JOBS).map(async (kind) => {
    const [snapshot, retryValue] = await Promise.all([
      env.LIVE_DATA.getWithMetadata(KV_PREFIX + kind),
      env.LIVE_DATA.get(RETRY_PREFIX + kind),
    ]);
    const updatedAt = Number(snapshot?.metadata?.updatedAt);
    const hasSnapshot = typeof snapshot?.value === 'string' && Number.isFinite(updatedAt);
    const retry = parseRetryRecord(retryValue);
    const retryIsCurrent = Boolean(retry && (!hasSnapshot || retry.failedAt > updatedAt));
    const nextPlannedAt = hasSnapshot ? nextRefreshAt(kind, updatedAt) : Number.NEGATIVE_INFINITY;
    const cadenceDue = !hasSnapshot || timestamp >= nextPlannedAt;
    const retryDue = !retryIsCurrent || timestamp >= retry.nextRetryAt || plannedNow.has(kind);
    return { kind, snapshot, retry, updatedAt, nextPlannedAt, cadenceDue, retryDue };
  }));

  const due = states.filter((state) => state.cadenceDue && state.retryDue);
  if (!due.length) return;

  due.sort((left, right) => {
    const leftFixedWbccu = left.kind === 'wbccu' && plannedNow.has('wbccu');
    const rightFixedWbccu = right.kind === 'wbccu' && plannedNow.has('wbccu');
    if (leftFixedWbccu !== rightFixedWbccu) return leftFixedWbccu ? -1 : 1;
    if (left.kind === 'wbccu' && right.kind !== 'wbccu') return -1;
    if (right.kind === 'wbccu' && left.kind !== 'wbccu') return 1;
    return left.nextPlannedAt - right.nextPlannedAt;
  });

  const selected = due[0];
  try {
    const updatedAt = await refreshOne(selected.kind, env);
    console.log(`snapshot refreshed: ${selected.kind} ${new Date(updatedAt).toISOString()}`);
  } catch (error) {
    console.error(`snapshot refresh failed: ${selected.kind}`, error);
    try {
      const retry = await recordRefreshFailure(selected.kind, env, selected.retry, selected.updatedAt, timestamp);
      console.warn(`snapshot retry scheduled: ${selected.kind} ${new Date(retry.nextRetryAt).toISOString()} after ${retry.failures} failure(s)`);
    } catch (retryError) {
      console.error(`snapshot retry state write failed: ${selected.kind}`, retryError);
    }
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
  const cacheUrl = new URL(`/.internal-live-snapshots/v2/${kind}`, request.url);
  const cacheKey = new Request(cacheUrl.toString(), { method: 'GET' });
  if (cache) {
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        const headers = new Headers(cached.headers);
        headers.set('X-Snapshot-Edge-Cache', 'HIT');
        headers.set('Cache-Control', 'no-store');
        if (Number(headers.get('X-Snapshot-Refresh-At')) <= Date.now()) {
          try { await cache.delete(cacheKey); } catch (error) { console.warn('edge cache expiry skipped', error); }
        } else {
          return new Response(cached.body, { status: cached.status, headers });
        }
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
  if (!metadata || !Number.isFinite(metadata.updatedAt)) {
    return new Response(JSON.stringify({ error: '数据快照格式异常' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  const envelope = {
    body: snapshot.value,
    ...metadata,
    nextRefreshAt: nextRefreshAt(kind, Number(metadata.updatedAt)),
  };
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
