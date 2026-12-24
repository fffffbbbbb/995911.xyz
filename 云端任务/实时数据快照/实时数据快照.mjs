const KV_PREFIX = 'snapshot:v1:';
const DO_STORAGE_PREFIX = 'snapshot:';
const RETRY_DELAYS_MS = [1, 2, 5, 15, 30, 60].map((minutes) => minutes * 60 * 1000);
const STALE_EDGE_TTL_SECONDS = 30;
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const SCHEDULED_INVALIDATION_KINDS = new Set(['wbccu', 'festivals']);
// Beijing minute offsets at which caches expire; these do not poll the upstream.
const WBCCU_INVALIDATION_MINUTES = [0, 3, 10, 30, 60, 120, 180, 240];

const JOBS = {
  wbccu: {
    endpoint: '/api/wbccu',
    ttlSeconds: 8 * 24 * 60 * 60,
    maxAgeMs: 4 * 60 * 60 * 1000,
    contentType: 'application/json; charset=utf-8',
  },
  status: {
    endpoint: '/api/server-status',
    ttlSeconds: 2 * 24 * 60 * 60,
    maxAgeMs: 10 * 60 * 1000,
    contentType: 'application/json; charset=utf-8',
  },
  funding: {
    endpoint: '/api/crowdfund-stats',
    ttlSeconds: 8 * 24 * 60 * 60,
    maxAgeMs: 4 * 60 * 60 * 1000,
    contentType: 'application/json; charset=utf-8',
  },
  rates: {
    endpoint: '/api/boc-rates',
    ttlSeconds: 8 * 24 * 60 * 60,
    maxAgeMs: 4 * 60 * 60 * 1000,
    contentType: 'text/html; charset=utf-8',
  },
  festivals: {
    endpoint: '/api/festivals',
    ttlSeconds: 14 * 24 * 60 * 60,
    maxAgeMs: 12 * 60 * 60 * 1000,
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

export function snapshotMaxAgeMs(kind) {
  if (!Object.hasOwn(JOBS, kind)) throw new Error(`未知快照：${kind}`);
  return JOBS[kind].maxAgeMs;
}

function nextBeijingMidnight(timestamp = Date.now()) {
  const beijingNow = new Date(timestamp + BEIJING_OFFSET_MS);
  return Date.UTC(
    beijingNow.getUTCFullYear(),
    beijingNow.getUTCMonth(),
    beijingNow.getUTCDate() + 1,
  ) - BEIJING_OFFSET_MS;
}

function nextWbccuInvalidationAt(timestamp = Date.now()) {
  const beijingNow = new Date(timestamp + BEIJING_OFFSET_MS);
  const dayStart = Date.UTC(
    beijingNow.getUTCFullYear(),
    beijingNow.getUTCMonth(),
    beijingNow.getUTCDate(),
  ) - BEIJING_OFFSET_MS;
  for (const minute of WBCCU_INVALIDATION_MINUTES) {
    const scheduledAt = dayStart + minute * 60_000;
    if (scheduledAt > timestamp) return scheduledAt;
  }
  return dayStart + 24 * 60 * 60 * 1000;
}

function snapshotRefreshAt(kind, checkedAt) {
  const normalRefreshAt = checkedAt + JOBS[kind].maxAgeMs;
  if (kind === 'wbccu') return Math.min(normalRefreshAt, nextWbccuInvalidationAt(checkedAt));
  return kind === 'festivals'
    ? Math.min(normalRefreshAt, nextBeijingMidnight(checkedAt))
    : normalRefreshAt;
}

function recordRefreshAt(kind, record) {
  const retryAt = Number(record.retryAt) || 0;
  if (record.stale) return retryAt || Date.now() + 60_000;
  if (kind === 'wbccu') return Math.min(record.nextRefreshAt, nextWbccuInvalidationAt(record.checkedAt));
  return kind === 'festivals'
    ? Math.min(record.nextRefreshAt, nextBeijingMidnight(record.checkedAt))
    : record.nextRefreshAt;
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

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function comparableSnapshot(kind, body) {
  if (JOBS[kind].contentType.startsWith('application/json')) {
    try { return stableStringify(JSON.parse(body)); } catch {}
  }
  return body.replace(/\r\n?/g, '\n').trim();
}

function snapshotChanged(kind, previousBody, nextBody) {
  return typeof previousBody !== 'string'
    || comparableSnapshot(kind, previousBody) !== comparableSnapshot(kind, nextBody);
}

function validStoredRecord(value) {
  return Boolean(value && typeof value.body === 'string'
    && Number.isFinite(value.updatedAt) && Number.isFinite(value.checkedAt)
    && Number.isFinite(value.nextRefreshAt));
}

function hasSnapshot(record) {
  return Boolean(record && typeof record.body === 'string' && record.body.length > 0);
}

function responseForSnapshot(record, kind, { edgeCache = 'MISS' } = {}) {
  const refreshAt = recordRefreshAt(kind, record);
  const headers = new Headers({
    'Content-Type': record.contentType || JOBS[kind].contentType,
    'Cache-Control': 'no-store',
    'X-Snapshot-Updated-At': String(record.updatedAt || 0),
    'X-Snapshot-Checked-At': String(record.checkedAt || 0),
    'X-Snapshot-Refresh-At': String(refreshAt),
    'X-Snapshot-Source': 'durable-object',
    'X-Snapshot-Edge-Cache': edgeCache,
    'X-Data-Stale': record.stale ? '1' : '0',
  });
  if (record.stale && record.lastError) headers.set('X-Snapshot-Refresh-Error', '1');
  return new Response(record.body, { status: 200, headers });
}

function emptySnapshotResponse(kind, retryAt, error) {
  const retrySeconds = Math.max(1, Math.ceil((retryAt - Date.now()) / 1000));
  return new Response(JSON.stringify({ error: error || '数据暂不可用，稍后会自动重试' }), {
    status: 503,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': String(retrySeconds),
      'X-Snapshot-Source': 'none',
      'X-Snapshot-Checked-At': '0',
      'X-Snapshot-Updated-At': '0',
      'X-Snapshot-Refresh-At': String(retryAt),
      'X-Data-Stale': '1',
      'X-Snapshot-Kind': kind,
    },
  });
}

export class SnapshotCoordinator {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.inflight = null;
    this.inflightAction = '';
  }

  async fetch(request) {
    const url = new URL(request.url);
    const kind = url.searchParams.get('kind');
    if (!Object.hasOwn(JOBS, kind)) return new Response('Not found', { status: 404 });
    const invalidateAt = Number(url.searchParams.get('invalidateAt')) || 0;
    if (this.inflight) {
      if (!invalidateAt && this.inflightAction !== 'invalidate') return this.inflight;
      const previous = this.inflight;
      const action = invalidateAt ? 'invalidate' : 'fetch';
      const pending = previous.catch(() => null).then(() => invalidateAt
        ? this.invalidateKind(kind, invalidateAt)
        : this.serveKind(kind));
      this.inflight = pending;
      this.inflightAction = action;
      try {
        return await pending;
      } finally {
        if (this.inflight === pending) {
          this.inflight = null;
          this.inflightAction = '';
        }
      }
    }

    const action = invalidateAt ? 'invalidate' : 'fetch';
    const pending = invalidateAt ? this.invalidateKind(kind, invalidateAt) : this.serveKind(kind);
    this.inflight = pending;
    this.inflightAction = action;
    try {
      return await pending;
    } finally {
      if (this.inflight === pending) {
        this.inflight = null;
        this.inflightAction = '';
      }
    }
  }

  async alarm() {
    if (this.inflight) return this.inflight;
    const pending = this.runAlarm();
    this.inflight = pending;
    try {
      await pending;
    } finally {
      if (this.inflight === pending) this.inflight = null;
    }
  }

  async readRecord(kind) {
    const key = DO_STORAGE_PREFIX + kind;
    const saved = await this.state.storage.get(key);
    if (validStoredRecord(saved)) return saved;

    const legacy = await this.env.LIVE_DATA.getWithMetadata(KV_PREFIX + kind);
    if (!legacy || typeof legacy.value !== 'string') return null;
    const metadata = legacy.metadata || {};
    const updatedAt = Number(metadata.updatedAt) || 0;
    const migrated = {
      body: legacy.value,
      contentType: metadata.contentType || JOBS[kind].contentType,
      updatedAt,
      checkedAt: Number(metadata.checkedAt) || updatedAt,
      nextRefreshAt: 0,
      stale: true,
      retryAt: 0,
      failures: 0,
      lastError: '',
    };
    await this.state.storage.put(key, migrated);
    return migrated;
  }

  async serveKind(kind) {
    const savedKind = await this.state.storage.get('kind');
    if (savedKind && savedKind !== kind) return new Response('Coordinator key mismatch', { status: 409 });
    if (!savedKind) await this.state.storage.put('kind', kind);

    let record;
    try {
      record = await this.readRecord(kind);
    } catch (error) {
      console.error('snapshot storage read failed: ' + kind, error);
      return emptySnapshotResponse(kind, Date.now() + 60_000, '快照读取失败，稍后会重试');
    }

    const now = Date.now();
    if (record && !record.stale && recordRefreshAt(kind, record) > now) return responseForSnapshot(record, kind);
    if (record && record.stale && record.retryAt > now) {
      return hasSnapshot(record)
        ? responseForSnapshot(record, kind)
        : emptySnapshotResponse(kind, record.retryAt, '上游暂不可用，稍后会自动重试');
    }
    return this.refreshKind(kind, record);
  }

  async invalidateKind(kind, scheduledAt) {
    if (!SCHEDULED_INVALIDATION_KINDS.has(kind)) return new Response('Invalidation not allowed', { status: 400 });
    const savedKind = await this.state.storage.get('kind');
    if (savedKind && savedKind !== kind) return new Response('Coordinator key mismatch', { status: 409 });
    if (!savedKind) await this.state.storage.put('kind', kind);
    const previous = await this.readRecord(kind);
    if (!previous) return new Response(null, { status: 204 });
    if (!previous.stale && previous.checkedAt >= scheduledAt) return new Response(null, { status: 204 });

    const record = {
      ...previous,
      stale: true,
      retryAt: previous.stale ? previous.retryAt : 0,
      nextRefreshAt: scheduledAt,
      lastError: '快照已到失效时间，等待下次访问刷新',
    };
    await this.state.storage.put(DO_STORAGE_PREFIX + kind, record);
    console.log('snapshot invalidated without upstream fetch: ' + kind + ' at ' + new Date(scheduledAt).toISOString());
    return new Response(null, { status: 204 });
  }

  async runAlarm() {
    const kind = await this.state.storage.get('kind');
    if (!Object.hasOwn(JOBS, kind)) return new Response(null, { status: 204 });
    await this.retryKind(kind);
    const record = await this.readRecord(kind);
    if (hasSnapshot(record)) return responseForSnapshot(record, kind);
    return emptySnapshotResponse(kind, Number(record?.retryAt) || Date.now() + 60_000, '上游暂不可用，稍后会自动重试');
  }

  async retryKind(kind) {
    const record = await this.readRecord(kind);
    if (!record || !record.stale) return;
    if (record.retryAt > Date.now()) {
      await this.state.storage.setAlarm(record.retryAt);
      return;
    }
    await this.refreshKind(kind, record);
  }

  async recordRefreshFailure(kind, previous, error) {
    const failures = ((previous && previous.failures) || 0) + 1;
    const failedAt = Date.now();
    const retryAt = failedAt + RETRY_DELAYS_MS[Math.min(failures - 1, RETRY_DELAYS_MS.length - 1)];
    const record = {
      ...(previous || {
        body: '',
        contentType: JOBS[kind].contentType,
        updatedAt: 0,
        checkedAt: 0,
        nextRefreshAt: 0,
      }),
      stale: true,
      retryAt,
      failures,
      lastError: String((error && error.message) || error).slice(0, 240),
    };
    await this.state.storage.put(DO_STORAGE_PREFIX + kind, record);
    await this.state.storage.setAlarm(retryAt);
    console.error('snapshot refresh failed: ' + kind + '; retry at ' + new Date(retryAt).toISOString(), error);
    if (hasSnapshot(record)) return responseForSnapshot(record, kind);
    return emptySnapshotResponse(kind, retryAt, '上游暂不可用，稍后会自动重试');
  }

  async refreshKind(kind, previous) {
    try {
      const loaded = await loadSnapshot(kind);
      const changed = snapshotChanged(kind, previous && previous.body, loaded.body);
      const checkedAt = Date.now();
      const updatedAt = changed ? checkedAt : previous.updatedAt;
      const record = {
        body: loaded.body,
        contentType: loaded.contentType,
        updatedAt: updatedAt,
        checkedAt: checkedAt,
        nextRefreshAt: snapshotRefreshAt(kind, checkedAt),
        stale: false,
        retryAt: 0,
        failures: 0,
        lastError: '',
      };

      if (changed) {
        await putWithRetry(this.env, KV_PREFIX + kind, loaded.body, {
          expirationTtl: JOBS[kind].ttlSeconds,
          metadata: { contentType: loaded.contentType, updatedAt: updatedAt, checkedAt: checkedAt },
        });
      }
      await this.state.storage.put(DO_STORAGE_PREFIX + kind, record);
      try { await this.state.storage.deleteAlarm(); } catch {}
      console.log('snapshot ' + (changed ? 'changed' : 'checked unchanged') + ': ' + kind + ' ' + new Date(checkedAt).toISOString());
      return responseForSnapshot(record, kind);
    } catch (error) {
      return this.recordRefreshFailure(kind, previous, error);
    }
  }
}

function edgeCacheKey(request, kind) {
  const version = kind === 'wbccu' ? 'v10-scheduled' : kind === 'festivals' ? 'v9-midnight' : 'v8-demand';
  const scheduleSlot = kind === 'wbccu' ? '/' + nextWbccuInvalidationAt(Date.now()) : '';
  const url = new URL('/.internal-live-snapshots/' + version + '/' + kind + scheduleSlot, request.url);
  return new Request(url.toString(), { method: 'GET' });
}

async function readSnapshot(kind, env, request) {
  const cache = globalThis.caches && globalThis.caches.default;
  const cacheKey = edgeCacheKey(request, kind);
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
          return new Response(cached.body, { status: cached.status, headers: headers });
        }
      }
    } catch (error) {
      console.warn('edge cache read skipped', error);
    }
  }

  try {
    const objectId = env.SNAPSHOT_COORDINATOR.idFromName(kind);
    const coordinator = env.SNAPSHOT_COORDINATOR.get(objectId);
    const internalUrl = new URL('https://snapshot-coordinator.internal/refresh');
    internalUrl.searchParams.set('kind', kind);
    const response = await coordinator.fetch(new Request(internalUrl.toString()));
    const headers = new Headers(response.headers);
    headers.set('X-Snapshot-Edge-Cache', 'MISS');
    headers.set('Cache-Control', 'no-store');
    const result = new Response(response.body, { status: response.status, headers: headers });

    if (cache && result.status === 200) {
      try {
        const refreshAt = Number(result.headers.get('X-Snapshot-Refresh-At'));
        const secondsLeft = Math.max(1, Math.ceil((refreshAt - Date.now()) / 1000));
        const maxAge = result.headers.get('X-Data-Stale') === '1'
          ? Math.min(STALE_EDGE_TTL_SECONDS, secondsLeft)
          : secondsLeft;
        const edgeHeaders = new Headers(result.headers);
        edgeHeaders.set('Cache-Control', 'public, max-age=' + maxAge);
        await cache.put(cacheKey, new Response(result.clone().body, { status: result.status, headers: edgeHeaders }));
      } catch (error) {
        console.warn('edge cache write skipped', error);
      }
    }
    return result;
  } catch (error) {
    console.error('snapshot coordinator unavailable: ' + kind, error);
    return new Response(JSON.stringify({ error: '快照服务暂不可用，请稍后重试' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '30' },
    });
  }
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

export async function handleScheduled(controller, env, context) {
  const scheduledAt = Number(controller?.scheduledTime) || Date.now();
  const beijingNow = new Date(scheduledAt + BEIJING_OFFSET_MS);
  const hour = beijingNow.getUTCHours();
  const minute = beijingNow.getUTCMinutes();
  const minuteOfDay = hour * 60 + minute;
  const isWbccuInvalidation = WBCCU_INVALIDATION_MINUTES.includes(minuteOfDay);
  if (!isWbccuInvalidation) return;

  const kinds = minuteOfDay === 0 ? ['wbccu', 'festivals'] : ['wbccu'];
  const invalidateScheduledSnapshots = async () => {
    for (const kind of kinds) {
      try {
        const id = env.SNAPSHOT_COORDINATOR.idFromName(kind);
        const coordinator = env.SNAPSHOT_COORDINATOR.get(id);
        const url = new URL('https://snapshot-coordinator.internal/invalidate');
        url.searchParams.set('kind', kind);
        url.searchParams.set('invalidateAt', String(scheduledAt));
        const response = await coordinator.fetch(new Request(url, { method: 'POST' }));
        if (!response.ok) throw new Error(`缓存失效返回 HTTP ${response.status}`);
        console.log('scheduled cache invalidation complete: ' + kind + ' at ' + new Date(scheduledAt).toISOString());
      } catch (error) {
        console.error('scheduled cache invalidation failed: ' + kind + ' at ' + new Date(scheduledAt).toISOString(), error);
      }
    }
  };
  const task = invalidateScheduledSnapshots();
  if (typeof context?.waitUntil === 'function') context.waitUntil(task);
  else await task;
}

export const __test = { JOBS, snapshotMaxAgeMs, nextBeijingMidnight, nextWbccuInvalidationAt, snapshotRefreshAt, isWbccuPayload, isStatusPayload, isFundingPayload, isFestivalPayload };
export { handleFetch as fetch };
export default { fetch: handleFetch, scheduled: handleScheduled };
