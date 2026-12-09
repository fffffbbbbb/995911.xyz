// Cloudflare Pages Function — 公民档案查询代理
// GET /api/citizen?handle=Tkz02
// 代理 RSI 公民页 HTML，由前端解析成角色卡
//
// 稳定性处理（见 _星际公民请求.js）：最多 6 次尝试、单次 4 秒超时、总计最多 15 秒；
// 成功结果按 handle 分别缓存 30 分钟，另有 7 天兜底（档案变化很慢）。
// 注意：404（玩家不存在）不缓存、不兜底，原样返回给前端。

import { BROWSER_UA, fetchWithRetry, jsonError, serveWithCache } from './_星际公民请求.js';

function isCitizenProfileHtml(html) {
  return /<html\b/i.test(html) && /class=["'][^"']*(?:profile|info)[^"']*["']/i.test(html);
}

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const handle = url.searchParams.get('handle')?.trim();

  if (!handle) return jsonError('缺少参数 handle', 400);
  if (handle.length > 64 || /[\/\\?#\u0000-\u001f]/.test(handle)) {
    return jsonError('handle 格式不正确', 400);
  }

  const profileUrl = `https://robertsspaceindustries.com/en/citizens/${encodeURIComponent(handle)}`;

  return serveWithCache({
    origin: url.origin,
    // 按 handle 分别缓存（RSI 的 handle 不区分大小写，统一转小写做键）
    name: 'citizen/' + handle.toLowerCase(),
    freshTtl: 1800,      // 30 分钟（档案变化很慢）
    staleTtl: 604800,    // 兜底 7 天
    validateCache: async (response) => /text\/html/i.test(response.headers.get('Content-Type') || '')
      && isCitizenProfileHtml(await response.text()),
    failMessage: 'RSI 官网暂时拒绝访问（已自动重试多次），请稍后再试',
    loader: async () => {
      const resp = await fetchWithRetry(profileUrl, {
        headers: {
          'Accept': 'text/html,application/xhtml+xml',
          'User-Agent': BROWSER_UA,
        },
      }, { attempts: 6, timeoutMs: 4000, totalTimeoutMs: 15000, maxBytes: 1_000_000 });

      if (resp.ok) {
        const contentType = resp.headers.get('Content-Type') || '';
        const html = await resp.text();
        if (!/text\/html/i.test(contentType) || !isCitizenProfileHtml(html)) {
          return jsonError('RSI 公民档案响应格式异常', 502);
        }
        return new Response(html, {
          status: resp.status,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      }

      if (resp.status === 404) {
        return jsonError('未找到该玩家', 404);
      }
      return resp;   // 403 等交给 serveWithCache 走兜底逻辑
    },
  });
}
