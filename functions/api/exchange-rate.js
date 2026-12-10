// 中国银行指定币种汇率；复用 /api/boc-rates 已缓存的银行页面。
import { getBocRatesPage } from './_中国银行数据.js';
import { jsonError } from './_请求工具.js';

const CURRENCIES = new Set(['美元', '欧元', '日元', '港币', '英镑', '澳大利亚元', '加拿大元', '韩国元', '新台币', '澳门元']);

function parseRates(html, currency) {
  const escaped = currency.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const sellRegex = new RegExp(
    `<td>${escaped}<\\/td>\\s*<td>([\\d.]+)<\\/td>\\s*<td>[\\d.]+<\\/td>\\s*<td>([\\d.]+)<\\/td>`, 'i'
  );
  const buyRegex = new RegExp(
    `<td>${escaped}<\\/td>\\s*<td>([\\d.]+)<\\/td>\\s*<td>[\\d.]+<\\/td>\\s*<td>[\\d.]+<\\/td>\\s*<td>([\\d.]+)<\\/td>`, 'i'
  );
  const sell = html.match(sellRegex);
  const buy = html.match(buyRegex);
  const buyValue = buy ? Number(buy[1]) : NaN;
  const sellValue = sell ? Number(sell[2]) : NaN;
  return Number.isFinite(buyValue) && buyValue > 0 && Number.isFinite(sellValue) && sellValue > 0
    ? { buy: buyValue, sell: sellValue }
    : null;
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const currency = url.searchParams.get('currency') || '美元';
  if (!CURRENCIES.has(currency)) return jsonError('不支持的币种', 400);

  try {
    const firstPage = await getBocRatesPage(context, 0);
    if (!firstPage.ok) return jsonError('无法获取有效的中国银行汇率数据', 502);
    let values = parseRates(await firstPage.text(), currency);
    let usedStale = firstPage.headers.get('X-Data-Stale') === '1';

    if (!values) {
      const secondPage = await getBocRatesPage(context, 1);
      if (!secondPage.ok) return jsonError('无法获取有效的中国银行汇率数据', 502);
      values = parseRates(await secondPage.text(), currency);
      usedStale ||= secondPage.headers.get('X-Data-Stale') === '1';
    }

    if (!values) return jsonError(`找不到 ${currency} 的有效汇率数据`, 404);

    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    };
    if (usedStale) {
      headers['Cache-Control'] = 'no-store';
      headers['X-Data-Stale'] = '1';
    }
    return new Response(JSON.stringify({ currency, ...values, updateTime: new Date().toISOString() }), { headers });
  } catch (error) {
    return jsonError('中国银行汇率请求超时或暂时不可用', 502);
  }
}
