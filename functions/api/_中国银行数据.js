import { fetchWithTimeout } from './_请求工具.js';
import { serveCachedUpstream } from './_边缘缓存.js';

const PAGES = [
  'https://www.boc.cn/sourcedb/whpj/',
  'https://www.boc.cn/sourcedb/whpj/index_1.html',
];

async function isRatesTable(response) {
  try {
    const contentType = response.headers.get('Content-Type') || '';
    const html = await response.text();
    return /text\/html/i.test(contentType) && /<table\b/i.test(html);
  } catch (error) {
    return false;
  }
}

export function getBocRatesPage(context, page = 0) {
  const index = Number(page);
  if (!Number.isInteger(index) || !PAGES[index]) {
    return Promise.resolve(new Response('Not Found', { status: 404 }));
  }

  return serveCachedUpstream(context, {
    name: `boc-whpj-page-${index}-v1`,
    freshTtl: 900,
    staleTtl: 86400,
    clientTtl: 300,
    failMessage: '中国银行汇率服务暂时不可用',
    validate: isRatesTable,
    loader: () => fetchWithTimeout(PAGES[index], {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'text/html' },
    }, { timeoutMs: 8000, maxBytes: 1_000_000 }),
  });
}

export function onRequest() {
  return new Response('Not Found', { status: 404 });
}
