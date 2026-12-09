// Cloudflare Pages Function — 募集资金 / 玩家数统计（官方 RSI API）
//
// 稳定性处理（见 _星际公民请求.js）：RSI 主域会对来自 Cloudflare 机房出口 IP 的请求概率性返回 403，
// 这里用「最多 6 次尝试 + 总计 15 秒超时 + 30 分钟边缘缓存 + 7 天兜底」减少短暂故障影响。

import { BROWSER_UA, fetchWithRetry, jsonError, serveWithCache } from './_星际公民请求.js';
import { matchesJsonSchema } from './_请求工具.js';

const RSI_URL = 'https://robertsspaceindustries.com/api/stats/getCrowdfundStats';
const RSI_BODY = JSON.stringify({ chart: 'day', fans: true, funds: true, alpha_slots: true, fleet: true });

function isCrowdfundPayload(data) {
  const rawFunds = data?.data?.funds;
  const rawFans = data?.data?.fans;
  const validNumber = (value) => (typeof value === 'number'
    || (typeof value === 'string' && value.trim() !== '')) && Number.isFinite(Number(value));
  return validNumber(rawFunds) && Number(rawFunds) >= 0
    && validNumber(rawFans) && Number(rawFans) >= 0;
}

export async function onRequest(context) {
  const { request } = context;

  return serveWithCache({
    origin: new URL(request.url).origin,
    name: 'crowdfund-stats',
    freshTtl: 1800,      // 30 分钟内直接命中缓存，不再抓 RSI
    staleTtl: 604800,    // 抓取彻底失败时，最多回退到 7 天前的数据
    validateCache: (response) => matchesJsonSchema(response, isCrowdfundPayload),
    failMessage: 'RSI 服务器暂时拒绝访问（已自动重试多次），请稍后再试',
    loader: async () => {
      const response = await fetchWithRetry(RSI_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'User-Agent': BROWSER_UA,
        },
        body: RSI_BODY,
      }, { attempts: 6, timeoutMs: 4000, totalTimeoutMs: 15000 });
      if (!response.ok) return response;

      if (!await matchesJsonSchema(response, isCrowdfundPayload)) {
        return jsonError('RSI 众筹数据格式异常', 502);
      }
      return response;
    },
  });
}
