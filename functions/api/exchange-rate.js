// Cloudflare Pages Function — 中国银行外汇牌价 JSON 接口
// 访问: /api/exchange-rate?currency=美元

import { fetchWithTimeout, jsonError } from './_请求工具.js';

const CURRENCIES = new Set(['美元', '欧元', '日元', '港币', '英镑', '澳大利亚元', '加拿大元', '韩国元', '新台币', '澳门元']);

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const currency = url.searchParams.get('currency') || '美元';
  if (!CURRENCIES.has(currency)) return jsonError('不支持的币种', 400);

  try {
    const pages = await Promise.allSettled([
      fetchWithTimeout('https://www.boc.cn/sourcedb/whpj/', {
        headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'text/html' },
      }, { timeoutMs: 8000, maxBytes: 1_000_000 }),
      fetchWithTimeout('https://www.boc.cn/sourcedb/whpj/index_1.html', {
        headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'text/html' },
      }, { timeoutMs: 8000, maxBytes: 1_000_000 }),
    ]);

    const successfulResponses = pages
      .filter((result) => result.status === 'fulfilled' && result.value.ok)
      .map((result) => result.value);
    const combined = (await Promise.all(successfulResponses.map((response) => response.text()))).join('\n');
    if (!combined || !/<table\b/i.test(combined)) {
      return jsonError('无法获取有效的中国银行汇率数据', 502);
    }

    const sellRegex = new RegExp(
      `<td>${currency}<\\/td>\\s*<td>([\\d.]+)<\\/td>\\s*<td>[\\d.]+<\\/td>\\s*<td>([\\d.]+)<\\/td>`, 'i'
    );
    const buyRegex = new RegExp(
      `<td>${currency}<\\/td>\\s*<td>([\\d.]+)<\\/td>\\s*<td>[\\d.]+<\\/td>\\s*<td>[\\d.]+<\\/td>\\s*<td>([\\d.]+)<\\/td>`, 'i'
    );
    const sellMatch = combined.match(sellRegex);
    const buyMatch = combined.match(buyRegex);
    const buy = buyMatch ? Number(buyMatch[1]) : NaN;
    const sell = sellMatch ? Number(sellMatch[2]) : NaN;
    if (!Number.isFinite(buy) || buy <= 0 || !Number.isFinite(sell) || sell <= 0) {
      return jsonError(`找不到 ${currency} 的有效汇率数据`, 404);
    }

    return new Response(JSON.stringify({ currency, buy, sell, updateTime: new Date().toISOString() }), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  } catch (error) {
    return jsonError('中国银行汇率请求超时或暂时不可用', 502);
  }
}
