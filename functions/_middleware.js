const ALLOWED_ORIGIN = 'https://995911.xyz';

const API_ROUTES = {
  '/api/server-status': { methods: ['GET'], maxBodyBytes: 0 },
  '/api/festivals': { methods: ['GET'], maxBodyBytes: 0 },
  '/api/boc-rates': { methods: ['GET'], maxBodyBytes: 0 },
  '/api/exchange-rate': { methods: ['GET'], maxBodyBytes: 0 },
  '/api/merchant-rates': { methods: ['GET'], maxBodyBytes: 0 },
  '/api/citizen': { methods: ['GET'], maxBodyBytes: 0 },
  '/api/crowdfund-stats': { methods: ['POST'], maxBodyBytes: 512, jsonBody: true },
  '/api/wbccu': { methods: ['POST'], maxBodyBytes: 0 },
};

function errorResponse(message, status, request, methods) {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Vary': 'Origin',
  });
  if (request.headers.get('Origin') === ALLOWED_ORIGIN) {
    headers.set('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  }
  if (methods) headers.set('Access-Control-Allow-Methods', [...methods, 'OPTIONS'].join(', '));
  return new Response(JSON.stringify({ error: message }), { status, headers });
}

async function exceedsBodyLimit(request, maxBytes) {
  const declaredLength = request.headers.get('Content-Length');
  if (declaredLength !== null) {
    if (!/^\d+$/.test(declaredLength) || Number(declaredLength) > maxBytes) return true;
  }
  if (!request.body) return false;

  const reader = request.clone().body.getReader();
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return false;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return true;
      }
    }
  } catch (error) {
    return true;
  } finally {
    try { reader.releaseLock(); } catch (error) {}
  }
}

function withApiHeaders(response, request, methods) {
  const headers = new Headers(response.headers);
  headers.delete('Access-Control-Allow-Origin');
  headers.delete('Access-Control-Allow-Credentials');
  headers.set('Vary', 'Origin');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Access-Control-Allow-Methods', [...methods, 'OPTIONS'].join(', '));
  headers.set('Access-Control-Allow-Headers', 'Content-Type');
  headers.set('Access-Control-Max-Age', '600');
  headers.set('Access-Control-Expose-Headers', 'X-Rsi-Cache, X-Data-Stale, X-Task-Cache, X-Api-Cache');

  if (request.headers.get('Origin') === ALLOWED_ORIGIN) {
    headers.set('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function onRequest(context) {
  const { request } = context;
  const pathname = new URL(request.url).pathname;
  const route = API_ROUTES[pathname];
  if (!route) return context.next();

  const origin = request.headers.get('Origin');
  const requestOrigin = new URL(request.url).origin;
  if (origin && origin !== ALLOWED_ORIGIN && origin !== requestOrigin) {
    return errorResponse('Origin not allowed', 403, request, route.methods);
  }

  if (request.method === 'OPTIONS') {
    const requestedMethod = request.headers.get('Access-Control-Request-Method');
    if (requestedMethod && !route.methods.includes(requestedMethod)) {
      return errorResponse('Method not allowed', 405, request, route.methods);
    }
    const preflight = new Response(null, { status: 204 });
    return withApiHeaders(preflight, request, route.methods);
  }

  if (!route.methods.includes(request.method)) {
    return errorResponse('Method not allowed', 405, request, route.methods);
  }

  const contentLength = request.headers.get('Content-Length');
  const hasBody = request.body !== null && contentLength !== '0';
  if (route.jsonBody && hasBody && !/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) {
    return errorResponse('Content-Type must be application/json', 415, request, route.methods);
  }
  if (route.jsonBody && !hasBody) {
    return errorResponse('Request body is required', 400, request, route.methods);
  }
  if (await exceedsBodyLimit(request, route.maxBodyBytes)) {
    return errorResponse('Request body too large', 413, request, route.methods);
  }
  if (route.jsonBody && hasBody) {
    let body;
    try {
      body = await request.clone().json();
    } catch (error) {
      return errorResponse('Invalid JSON body', 400, request, route.methods);
    }
    const valid = body && body.chart === 'day' && body.fans === true && body.funds === true
      && body.alpha_slots === true && body.fleet === true
      && Object.keys(body).every((key) => ['chart', 'fans', 'funds', 'alpha_slots', 'fleet'].includes(key));
    if (!valid) return errorResponse('Invalid request body', 400, request, route.methods);
  }

  const response = await context.next();
  return withApiHeaders(response, request, route.methods);
}
