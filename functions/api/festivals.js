// Cloudflare Pages Function — 星际公民节日倒计时数据
// 访问: /api/festivals (GET)

import { fetchWithTimeout, jsonError } from './_http.js';

export async function onRequest() {
  try {
    const response = await fetchWithTimeout('https://eahi.org/api/eventsTracker/zh/', {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' },
    }, { timeoutMs: 8000, maxBytes: 500_000 });
    if (!response.ok) return jsonError('节日数据服务暂时不可用', 502);

    let payload;
    try { payload = await response.json(); } catch (error) {
      return jsonError('节日数据响应格式异常', 502);
    }
    const hasValidEvent = Array.isArray(payload?.data) && payload.data.some((event) =>
      event && typeof event.en === 'string'
      && Number.isFinite(Date.parse(event.start))
      && Number.isFinite(Date.parse(event.end))
    );
    if (!hasValidEvent) return jsonError('节日数据响应格式异常', 502);

    return new Response(JSON.stringify(payload), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  } catch (error) {
    return jsonError('节日数据服务超时或暂时不可用', 502);
  }
}
