import { jsonError } from './_请求工具.js';

const CACHE_PATH = '/api/__upstream-cache/';
const inFlight = new Map();

function cacheKeys(origin, name) {
  const fresh = new Request(`${origin}${CACHE_PATH}${encodeURIComponent(name)}`);
  const stale = new Request(`${fresh.url}/stale`);
  return { fresh, stale };
}

async function cacheMatch(request) {
  try {
    if (!globalThis.caches?.default) return null;
    return await caches.default.match(request);
  } catch (error) {
    return null;
  }
}

async function isValid(response, validate) {
  if (!response || !validate) return Boolean(response);
  try {
    return await validate(response.clone()) === true;
  } catch (error) {
    return false;
  }
}

function scheduleWrite(context, key, response, ttl) {
  try {
    if (!globalThis.caches?.default || !ttl) return;
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', `public, max-age=${ttl}`);
    const write = caches.default.put(key, new Response(response.clone().body, {
      status: response.status,
      headers,
    })).catch(() => {});
    if (typeof context?.waitUntil === 'function') context.waitUntil(write);
    else void write;
  } catch (error) {}
}

function clientResponse(response, cacheState, stale, clientTtl) {
  const headers = new Headers(response.headers);
  headers.set('X-Api-Cache', cacheState);
  if (stale) {
    headers.set('Cache-Control', `public, max-age=${Math.min(clientTtl || 60, 60)}`);
    headers.set('X-Data-Stale', '1');
  } else {
    headers.set('Cache-Control', `public, max-age=${clientTtl}`);
    headers.delete('X-Data-Stale');
  }
  return new Response(response.body, { status: response.status, headers });
}

async function staleOrError(staleKey, config, retryAfter = null) {
  const stale = await cacheMatch(staleKey);
  if (stale && await isValid(stale, config.validate)) {
    return clientResponse(stale, 'STALE', true, config.clientTtl);
  }
  const error = jsonError(config.failMessage || '上游数据暂时不可用，请稍后重试。', 502);
  if (!retryAfter) return error;
  const headers = new Headers(error.headers);
  headers.set('Retry-After', retryAfter);
  return new Response(error.body, { status: error.status, headers });
}

export async function serveCachedUpstream(context, config) {
  const origin = new URL(context.request.url).origin;
  const keys = cacheKeys(origin, config.name);
  const fresh = await cacheMatch(keys.fresh);
  if (fresh && await isValid(fresh, config.validate)) {
    return clientResponse(fresh, 'HIT', false, config.clientTtl || 300);
  }

  const requestKey = `${origin}|${config.name}`;
  if (inFlight.has(requestKey)) return (await inFlight.get(requestKey)).clone();

  const refresh = (async () => {
    try {
      const response = await config.loader();
      if (!response?.ok || !await isValid(response, config.validate)) {
        const retryAfter = response?.headers?.get('Retry-After');
        return staleOrError(keys.stale, config, retryAfter);
      }

      scheduleWrite(context, keys.fresh, response, config.freshTtl || 300);
      scheduleWrite(context, keys.stale, response, config.staleTtl || 86400);
      return clientResponse(response, 'MISS', false, config.clientTtl || 300);
    } catch (error) {
      return staleOrError(keys.stale, config);
    }
  })();

  inFlight.set(requestKey, refresh);
  try {
    return (await refresh).clone();
  } finally {
    if (inFlight.get(requestKey) === refresh) inFlight.delete(requestKey);
  }
}

// Shared helper only; do not expose it as a callable Pages Function route.
export function onRequest() {
  return new Response('Not Found', { status: 404 });
}
