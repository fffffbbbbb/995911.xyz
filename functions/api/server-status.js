// RSI 服务器状态：2 分钟边缘缓存；短暂故障时最多回退 1 小时。
import { fetchWithTimeout } from './_请求工具.js';
import { serveCachedUpstream } from './_边缘缓存.js';

async function isValidStatus(response) {
  try {
    const payload = await response.json();
    return Array.isArray(payload?.systems) && payload.systems.some((system) =>
      system && typeof system.name === 'string' && typeof system.status === 'string'
    );
  } catch (error) {
    return false;
  }
}

export function onRequest(context) {
  return serveCachedUpstream(context, {
    name: 'rsi-server-status-v1',
    freshTtl: 120,
    staleTtl: 3600,
    clientTtl: 60,
    failMessage: 'RSI 服务器状态暂时不可用',
    validate: isValidStatus,
    loader: () => fetchWithTimeout('https://status.robertsspaceindustries.com/index.json', {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' },
    }, { timeoutMs: 8000, maxBytes: 500_000 }),
  });
}
