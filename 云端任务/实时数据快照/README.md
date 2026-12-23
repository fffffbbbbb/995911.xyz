
# 按需实时数据快照

Worker 为 WBCCU、RSI 平台/PU/AC 状态、众筹、汇率和节日提供同源 API。正常时不由 Cron 轮询上游。客户访问时先读取缓存，过期后才触发一次全局协调的上游刷新。

## 数据有效期

| 数据 | 最长新鲜期 | 触发方式 |
| --- | ---: | --- |
| WBCCU | 4 小时 | 第一次访问过期快照时刷新 |
| RSI 状态 | 10 分钟 | 第一次访问过期快照时刷新 |
| 众筹资金与人数 | 4 小时 | 第一次访问过期快照时刷新 |
| 中国银行汇率 | 4 小时 | 第一次访问过期快照时刷新 |
| 节日 | 12 小时 | 第一次访问过期快照时刷新 |

有效期沿用原来的基本更新间隔。额外整点计划已移除。没有客户访问时不会按时钟请求上游。过期后的第一次访问会触发刷新，因此长时间无人访问时，数据会保持旧值直到下一位访客到来。

## 请求过程

1. 页面先显示浏览器 <code>localStorage</code> 快照。快照仍在有效期内时，不请求 API。
2. 快照到期后，页面请求原有 <code>/api/...</code> 路径。Cloudflare Worker 先检查当前边缘地点的短期缓存。
3. 边缘缓存未命中时，请求按数据类型命名的单个 Durable Object。该对象在 Cloudflare 全球范围内协调同一类型的刷新，并把并发访客合并到同一次上游请求。
4. 快照仍新鲜时，直接返回共享快照。过期或从未初始化时，才读取上游并校验数据。
5. 内容变化时覆盖该类型现有 KV 键。内容不变时不写 KV。成功检查时间仍更新在 Durable Object 状态中。
6. 边缘返回时间到期后，前台页面会再次检查。浏览器从后台恢复或错过有效期后，会立即检查，不会继续等下一个旧计划时刻。

## 数据保存和时间字段

- <code>LIVE_DATA</code> KV 每种数据只保存一份当前快照。内容变化时覆盖同一个键，不保存历史版本。
- SQLite Durable Object 每类数据保存当前快照检查状态、并发协调和重试状态。每类一个对象，不按访客累积记录。
- <code>caches.default</code> 是各边缘地点的短期响应缓存。它会自然过期，不能作为权威持久数据。
- 浏览器 <code>localStorage</code> 使用缓存版本 9。旧的定时快照会在首次访问时失效并重新检查。
- <code>X-Snapshot-Checked-At</code> 表示最近一次成功检查时间。
- <code>X-Snapshot-Updated-At</code> 表示上游内容最后一次变化时间。
- <code>X-Snapshot-Refresh-At</code> 表示下一次允许检查时间。
- <code>X-Data-Stale: 1</code> 表示正在展示旧快照或上游检查失败。

页面显示完整北京时间年月日和时分。可见时间标记最近检查，标题或辅助信息提供内容变化时间。

## 上游故障处理

- 每次上游调用最多尝试两次。
- 若已有成功快照，故障时继续返回旧数据并设置 <code>X-Data-Stale: 1</code>，不覆盖可用数据。
- 首次没有快照且上游失败时返回 HTTP 503。
- Durable Object 会安排重试，间隔依次为 1、2、5、15、30、60 分钟。重试成功后清除故障状态。
- 自动重试只会在某类数据曾被访问并触发过刷新失败后启动，不会形成常驻定时轮询。

## 部署和路由

生产 Worker <code>995911-live-data-snapshot</code> 继续处理五个精确 API 路径，KV 命名空间仍使用现有 <code>LIVE_DATA</code>。配置已移除 Cron，新增 SQLite Durable Object 绑定和首次创建迁移。

部署命令为 <code>npx wrangler deploy --config "云端任务/实时数据快照/wrangler.jsonc"</code>。

首次部署会创建 SQLite Durable Object 类。根目录 <code>_routes.json</code> 仍排除这五个路径，其他 <code>/api/*</code> Pages Functions 不受影响。部署后逐个访问五个接口，确认响应含 <code>X-Snapshot-Source: durable-object</code>、<code>X-Snapshot-Checked-At</code> 和 <code>X-Snapshot-Refresh-At</code>。

## 资源使用特点

- 不再每分钟触发 Cron，也不再产生每分钟检查五类快照的 KV 读取。
- 上游刷新次数由实际访问和各自有效期决定。没有访问时为零，有访客且快照过期时，同一类型并发访问共享一次刷新。
- KV 只在首个快照或内容变化时写入。检查时间由 Durable Object 单独保存。
- Worker 路由仍会收到客户 API 请求。浏览器缓存和边缘缓存减少重复读取，边缘缓存命中仍会经过 Worker。
