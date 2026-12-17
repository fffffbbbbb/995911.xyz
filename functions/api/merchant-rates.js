import { serveCachedUpstream } from './_边缘缓存.js';
import { matchesJsonSchema } from './_请求工具.js';
import { loadMerchantRates, validMerchantRates } from './_商家汇率.js';

export function onRequest(context) {
  if (context.request.method !== 'GET') return new Response('Method Not Allowed', { status: 405 });
  return serveCachedUpstream(context, {
    name: 'merchant-bochk-rates-v1',
    freshTtl: 900,
    staleTtl: 86400,
    clientTtl: 300,
    failMessage: '中银香港牌价暂时不可用，可以手动输入汇率。',
    validate: (response) => matchesJsonSchema(response, validMerchantRates),
    loader: loadMerchantRates,
  });
}
