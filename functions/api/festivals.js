// 节日日期变化较少：1 小时边缘缓存；上游故障时最多回退 7 天。
import { fetchWithTimeout } from './_请求工具.js';
import { serveCachedUpstream } from './_边缘缓存.js';

async function isValidFestivals(response) {
  try {
    const payload = await response.json();
    return Array.isArray(payload?.data) && payload.data.some((event) =>
      event && typeof event.en === 'string'
      && Number.isFinite(Date.parse(event.start))
      && Number.isFinite(Date.parse(event.end))
    );
  } catch (error) {
    return false;
  }
}

export function onRequest(context) {
  return serveCachedUpstream(context, {
    name: 'star-citizen-festivals-zh-v1',
    freshTtl: 3600,
    staleTtl: 604800,
    clientTtl: 1800,
    failMessage: '节日数据服务暂时不可用',
    validate: isValidFestivals,
    loader: () => fetchWithTimeout('https://eahi.org/api/eventsTracker/zh/', {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' },
    }, { timeoutMs: 8000, maxBytes: 500_000 }),
  });
}
