const OBJECT_KEY = 'mission-catalog/v3.json';
const EDGE_CACHE_PATH = '/api/__edge-cache/mission-catalog-v4';
const CLIENT_TTL = 15 * 60 * 60;
const EDGE_TTL = 6 * 60 * 60;

function jsonError(message, status = 503) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function cacheKey(origin) {
  return new Request(origin + EDGE_CACHE_PATH, { method: 'GET' });
}

function withClientCache(response, state = 'HIT') {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', `public, max-age=${CLIENT_TTL}, s-maxage=${EDGE_TTL}`);
  headers.set('X-Mission-Catalog-Cache', state);
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(response.body, { status: response.status, headers });
}

export async function onRequestGet(context) {
  const { request, env, waitUntil } = context;
  const origin = new URL(request.url).origin;
  const key = cacheKey(origin);

  try {
    const cached = await caches.default.match(key);
    if (cached) return withClientCache(cached, 'HIT');
  } catch (error) {}

  const bucket = env.MISSION_CATALOG;
  if (!bucket) return jsonError('任务目录边缘存储尚未绑定。');

  try {
    const object = await bucket.get(OBJECT_KEY);
    if (!object) return jsonError('尚未发布任务融合目录。');

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set('Content-Type', 'application/json; charset=utf-8');
    headers.set('Cache-Control', `public, max-age=${CLIENT_TTL}, s-maxage=${EDGE_TTL}`);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('X-Mission-Catalog-Cache', 'MISS');
    if (object.httpEtag) headers.set('ETag', object.httpEtag);

    const response = new Response(object.body, { headers });
    const write = caches.default.put(key, response.clone()).catch(() => {});
    if (typeof waitUntil === 'function') waitUntil(write);
    else void write;
    return response;
  } catch (error) {
    return jsonError('任务融合目录暂时无法读取，请稍后重试。');
  }
}

export function onRequest(context) {
  if (context.request.method !== 'GET' && context.request.method !== 'HEAD') {
    return jsonError('此接口只接受 GET 请求。', 405);
  }
  return context.request.method === 'HEAD'
    ? onRequestGet(context).then((response) => new Response(null, {
      status: response.status,
      headers: response.headers,
    }))
    : onRequestGet(context);
}
