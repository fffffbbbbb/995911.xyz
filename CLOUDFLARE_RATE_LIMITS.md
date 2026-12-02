# Cloudflare API 边缘限流方案

目标区域：`995911.xyz`（Cloudflare Free Website 计划）。限流由区域 WAF 执行，不会随 Pages 静态文件自动部署。

## Free 计划适用规则

Free 计划最多支持 1 条限流规则，规则周期和封锁时长为 10 秒；可按来源 IP 计数，规则表达式可使用请求路径。此规则覆盖所有 `/api/` 路由：

| 设置 | 值 |
| --- | --- |
| 匹配表达式 | `http.request.uri.path matches "^/api/"` |
| 计数特征 | IP 地址 |
| 阈值 | 每 IP 10 秒内 30 次请求 |
| 超限动作 | Block |
| 封锁时长 | 10 秒 |

30 次/10 秒为全 API 共用的突发阈值，给页面初始化、多人共用出口 IP 和手动刷新留出余量；站点现有查询频率限制继续负责较长时间窗口。Free 计划没有缓存请求排除选项，计数器也按 Cloudflare 边缘位置工作，因此它用于限制突发流量，不是精确的全局配额。

Cloudflare 当前计划能力见[限流规则可用性](https://developers.cloudflare.com/waf/rate-limiting-rules/)；区域规则通过 `http_ratelimit` 阶段规则集配置，见[Cloudflare 创建区域限流规则文档](https://developers.cloudflare.com/waf/rate-limiting-rules/create-api/)。

## 应用状态

**尚未写入 Cloudflare，规则当前未生效。** `npx wrangler login` 已成功，且可读取 `995911.xyz` 区域信息；读取 WAF 限流规则集时返回 `403 Authentication error`，所以本次没有修改现有规则。

通过 API 操作需要一个对 `995911.xyz` 区域有 `Zone WAF Read` 和 `Zone WAF Write` 权限的 Cloudflare API Token。也可以在 Cloudflare 仪表盘的 **Security → WAF → Rate limiting rules** 中创建上表规则。创建后应确认规则已启用且区域中的限流规则总数没有超过 Free 计划上限。
