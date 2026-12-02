const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_MAX_RESPONSE_BYTES = 1_500_000;

// Fetch and fully buffer bounded upstream responses so the timeout also covers body transfer.
export async function fetchWithTimeout(url, init = {}, options = {}) {
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes || DEFAULT_MAX_RESPONSE_BYTES;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const declaredLength = Number(response.headers.get('Content-Length'));
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      controller.abort();
      throw new Error('Upstream response too large');
    }

    const chunks = [];
    let total = 0;
    if (response.body) {
      const reader = response.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel();
            throw new Error('Upstream response too large');
          }
          chunks.push(value);
        }
      } finally {
        try { reader.releaseLock(); } catch (error) {}
      }
    }

    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const headers = new Headers();
    const contentType = response.headers.get('Content-Type');
    const cacheControl = response.headers.get('Cache-Control');
    if (contentType) headers.set('Content-Type', contentType);
    if (cacheControl) headers.set('Cache-Control', cacheControl);
    const noBodyStatus = response.status === 204 || response.status === 205 || response.status === 304;
    return new Response(noBodyStatus ? null : bytes, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

export function jsonError(message, status = 502) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export async function matchesJsonSchema(response, validator) {
  try {
    return validator(await response.clone().json()) === true;
  } catch (error) {
    return false;
  }
}

// Keep this shared helper module non-public when Pages maps files to routes.
export function onRequest() {
  return new Response('Not Found', { status: 404 });
}
