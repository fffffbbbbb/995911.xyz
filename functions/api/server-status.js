// Cloudflare Pages Function — RSI 服务器状态代理
// 访问: /api/server-status (GET)

import { fetchWithTimeout, jsonError } from './_http.js';

export async function onRequest() {
  try {
    const response = await fetchWithTimeout('https://status.robertsspaceindustries.com/index.json', {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' },
    }, { timeoutMs: 8000, maxBytes: 500_000 });
    if (!response.ok) return jsonError('RSI 服务器状态暂时不可用', 502);

    let payload;
    try { payload = await response.json(); } catch (error) {
      return jsonError('RSI 服务器状态响应格式异常', 502);
    }
    const hasValidSystem = Array.isArray(payload?.systems) && payload.systems.some((system) =>
      system && typeof system.name === 'string' && typeof system.status === 'string'
    );
    if (!hasValidSystem) return jsonError('RSI 服务器状态响应格式异常', 502);

    return new Response(JSON.stringify(payload), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=120',
      },
    });
  } catch (error) {
    return jsonError('RSI 服务器状态请求超时或暂时不可用', 502);
  }
}
