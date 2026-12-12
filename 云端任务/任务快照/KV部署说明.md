# 任务快照 KV 部署说明

## 工作方式

- 任务数据每日北京时间 00:00 开始更新；必要时在 00:05 和 00:10 继续分批。Cron 使用 UTC，因此配置为 `0/5/10 16 * * *`。
- 上游 API 支持每页 200 条。当前约 1832 条任务只需读取 10 页；网页仍每页显示 30 条，翻到新数据页时按需读取对应的 200 条快照页，再在浏览器内切出 30 条。全库搜索时才读取剩余快照页。
- 更新数据先写入带版本号的 KV 键；校验全部页面后才更新 `missions/v1/latest.json`。更新失败会保留旧索引和旧数据。每个版本的数据页和对应边缘缓存保留 7 天，KV 自动清理过期键；保留期也足以让已打开页面在下一次更新后继续读取前一版快照。
- 页面从 `https://995911.xyz/missions/v1/*` 读取。Worker 读取 KV，并使用 Cloudflare 边缘缓存；浏览器缓存版本化数据页。此路径不经过 Pages `/api/*`，也不会触发 R2。
- 本地预览由 `本地预览服务器.mjs` 直接按需读取上游 API，并在本地进程缓存 24 小时；本地预览不需要 Cloudflare KV。

## Cloudflare 免费额度边界

- KV 在 Workers Free 中可用，不需要启用 R2，也不需要购买 R2 订阅。
- 任务快照按当前规模每日约 10 次上游 API 请求、10 次快照写入、少量暂存与索引写入；KV 免费层上限为每日 1,000 次写入、100,000 次读取、1 GB 存储。KV 操作超限时请求会失败，不会自动按量转为付费。
- Worker 免费层另有每日 100,000 次请求上限；即使 Workers Cache 命中并绕过 Worker 代码，该请求仍计入额度。缓存能减少 Worker 执行和 KV 读取，但不会免除请求计数。代码内每 IP 每分钟 60 次限速只在缓存未命中、请求进入 Worker 代码时执行。
- 项目每日使用 3 个任务 Cron；舰队目录使用 1 个 Cron，总计 4 个，低于 Workers Free 每账号 5 个 Cron 触发器的上限。
- 当前快照实测约 5.8 MB；7 天滚动保留约 40.4 MB，约占 KV 1 GB 免费存储的 4%。实际用量可在 Cloudflare Workers & Pages → KV 中查看。

## 已完成的 Cloudflare 资源配置

- KV 命名空间：`995911-mission-snapshots`。
- Worker：`995911-mission-snapshot`。
- 路由：`995911.xyz/missions/v1/*`。
- 冷缓存限速：请求进入 Worker 代码时，每个客户端 IP 每 60 秒最多 60 次；Workers Cache 命中时不执行这段限速代码。
- 定时任务：每天 16:00、16:05、16:10 UTC（北京时间 00:00、00:05、00:10）。

## 部署或更新

在项目根目录运行：

```powershell
npm exec --offline --yes --package=wrangler@4.172.1 -- wrangler deploy --config '云端任务/任务快照/wrangler.jsonc'
```

部署后查看：

1. 打开 `https://995911.xyz/missions/v1/latest.json`，确认返回 `pageSize: 200`、任务总数和快照版本。
2. 从索引中的 `snapshotId` 拼出 `snapshots/<snapshotId>/page-1.json`，确认可读取数据页。
3. 打开网站任务查询：首次显示 30 条；翻页正常；切换全库搜索时才加载其余快照页。
4. 在 Workers & Pages → `995911-mission-snapshot` → Logs 确认定时刷新成功。KV 操作与 Worker 请求配额分别在 Cloudflare 用量面板查看。
