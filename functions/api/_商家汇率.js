import { fetchWithTimeout, jsonError } from './_请求工具.js';

export const BOCHK_RATES_URL = 'https://www.bochk.com/whk/rates/exchangeRatesHKD/exchangeRatesHKD-input.action?lang=cn';

function cellText(html) {
  return html.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/gi, ' ').trim();
}

export function parseMerchantRates(html) {
  if (typeof html !== 'string') return null;
  const rates = {};
  for (const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => cellText(cell[1]));
    const name = (cells[0] || '').replace(/\s/g, '').replace(/（/g, '(').replace(/）/g, ')');
    const key = name === '美元' ? 'usd' : name === '人民币(在岸)' ? 'cny' : null;
    if (!key || cells.length < 3 || !cells.slice(1, 3).every((value) => /^\d+(?:\.\d+)?$/.test(value))) continue;
    rates[key] = { sell: Number(cells[1]), buy: Number(cells[2]) };
  }
  if (!['usd', 'cny'].every((key) => validQuote(rates[key]))) return null;
  const updated = html.match(/资料更新于香港时间[：:]\s*([\d/]+\s+[\d:]+)/);
  return { ...rates, sourceUpdatedAt: updated?.[1] || null };
}

function validQuote(quote) {
  return Boolean(quote && Number.isFinite(quote.sell) && quote.sell > 0
    && Number.isFinite(quote.buy) && quote.buy > 0 && quote.sell < 100 && quote.buy < 100);
}

export function validMerchantRates(data) {
  return Boolean(data && validQuote(data.usd) && validQuote(data.cny) && typeof data.fetchedAt === 'string');
}

export async function loadMerchantRates() {
  try {
    const response = await fetchWithTimeout(BOCHK_RATES_URL, {
      headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html' },
    }, { timeoutMs: 8000, maxBytes: 1_500_000 });
    if (!response.ok) return jsonError('中银香港牌价暂时不可用。');
    const rates = parseMerchantRates(await response.text());
    if (!rates) return jsonError('中银香港牌价格式暂时无法识别。');
    return Response.json({ ...rates, fetchedAt: new Date().toISOString() });
  } catch (error) {
    return jsonError('中银香港牌价暂时不可用。');
  }
}

export function onRequest() {
  return new Response('Not Found', { status: 404 });
}
