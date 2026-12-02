// Cloudflare Pages Function — 中国银行汇率 HTML 代理
// 访问: /api/boc-rates (GET)

import { fetchWithTimeout, jsonError } from './_http.js';

export async function onRequest() {
  try {
    const response = await fetchWithTimeout('https://www.boc.cn/sourcedb/whpj/', {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'text/html' },
    }, { timeoutMs: 8000, maxBytes: 1_000_000 });

    if (!response.ok) return jsonError('中国银行汇率服务暂时不可用', 502);
    const html = await response.text();
    if (!/<table\b/i.test(html) || !/美元/.test(html)) {
      return jsonError('中国银行汇率响应格式异常', 502);
    }

    return new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  } catch (error) {
    return jsonError('中国银行汇率服务超时或暂时不可用', 502);
  }
}
