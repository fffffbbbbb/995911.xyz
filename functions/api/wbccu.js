// Cloudflare Pages Function — WBCCU 查询代理（两步：取令牌 → GraphQL 查船）
//
// 稳定性处理（见 _星际公民请求.js）：RSI 主域会对来自 Cloudflare 机房出口 IP 的请求概率性返回 403，
// 两步调用共用 20 秒请求时限，成功结果缓存最多 1 小时，并在北京时间午夜前到期，另有 7 天兜底数据。
// 注意：WBCCU 需要连续两次调用都成功，所以两步都必须带重试。

import { BROWSER_UA, fetchWithRetry, jsonError, serveWithCache } from './_星际公民请求.js';
import { matchesJsonSchema } from './_请求工具.js';

const TOKEN_URL = 'https://robertsspaceindustries.com/api/account/v2/setAuthToken';
const GRAPHQL_URL = 'https://robertsspaceindustries.com/pledge-store/api/upgrade/graphql';
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const WBCCU_CACHE_TTL_SECONDS = 60 * 60;

function getSecondsUntilBeijingMidnight(now = Date.now()) {
  const beijingNow = new Date(now + BEIJING_OFFSET_MS);
  const nextMidnight = Date.UTC(
    beijingNow.getUTCFullYear(),
    beijingNow.getUTCMonth(),
    beijingNow.getUTCDate() + 1
  ) - BEIJING_OFFSET_MS;
  return Math.max(1, Math.ceil((nextMidnight - now) / 1000));
}

const GRAPHQL_QUERY = `query filterShips($fromId: Int, $toId: Int, $fromFilters: [FilterConstraintValues], $toFilters: [FilterConstraintValues]) {
        from(to: $toId, filters: $fromFilters) { ships { id } }
        to(from: $fromId, filters: $toFilters) {
          featured { reason style tagLabel tagStyle footNotes shipId }
          ships { id skus { id price upgradePrice unlimitedStock showStock available availableStock } }
        }
      }`;

function isWbccuPayload(data) {
  const ships = Array.isArray(data)
    ? data[0]?.data?.to?.ships
    : data?.data?.to?.ships || data?.ships;
  return Array.isArray(ships) && ships.every((ship) =>
    ship && (typeof ship.id === 'number' || typeof ship.id === 'string')
    && Array.isArray(ship.skus)
    && ship.skus.every((sku) => sku && Number.isFinite(Number(sku.price)))
  );
}

export async function onRequest(context) {
  const { request } = context;

  return serveWithCache({
    origin: new URL(request.url).origin,
    name: 'wbccu',
    freshName: 'wbccu-hourly-midnight-v2', // 固定边缘缓存键，午夜前到期以确保日切后刷新
    freshTtl: Math.min(WBCCU_CACHE_TTL_SECONDS, getSecondsUntilBeijingMidnight()),
    staleTtl: 604800,    // 兜底 7 天
    validateCache: (response) => matchesJsonSchema(response, isWbccuPayload),
    failMessage: 'RSI 服务器暂时拒绝访问（已自动重试多次），请稍后再试',
    loader: async () => {
      const deadline = Date.now() + 20000;
      const retryOptions = () => ({
        attempts: 6,
        timeoutMs: 4000,
        totalTimeoutMs: Math.max(1, deadline - Date.now()),
        maxBytes: 1_000_000,
      });

      // 第一步：获取匿名令牌
      const tokenResp = await fetchWithRetry(TOKEN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'User-Agent': BROWSER_UA,
        },
      }, retryOptions());

      if (!tokenResp.ok) return tokenResp;   // 交给 serveWithCache 走兜底逻辑

      let authToken = null;
      try {
        authToken = (await tokenResp.json())?.data;
      } catch (error) {
        authToken = null;
      }
      if (!authToken) return jsonError('RSI 令牌解析失败，请稍后再试', 502);

      // 第二步：查询所有舰船的价格与折扣
      const response = await fetchWithRetry(GRAPHQL_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'User-Agent': BROWSER_UA,
          'Cookie': 'Rsi-Account-Auth=' + authToken,
        },
        body: JSON.stringify([{
          operationName: 'filterShips',
          variables: { fromFilters: [], toFilters: [] },
          query: GRAPHQL_QUERY,
        }]),
      }, retryOptions());
      if (!response.ok) return response;

      if (!await matchesJsonSchema(response, isWbccuPayload)) return jsonError('RSI 舰船数据格式异常', 502);
      return response;
    },
  });
}
