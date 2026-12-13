# Mozilla 本机翻译：来源与 Cloudflare 配置

任务查询及后续可复用的本机翻译服务使用 Bergamot WASM 引擎和 Mozilla Firefox Translations 的英语到简体中文模型。

## 模型下载与缓存

- 首次传输约 42 MB（约 40 MiB），包含 gzip 模型资源和 Bergamot WASM 运行时；浏览器下载后在本机解压、推理。速度取决于网络与设备。
- 英译简中模型版本固定为 `llmaat_finetune10M_qe8_f2_ByQcSxGXQRqGi-UTxYE43g`；模型包版本固定为 `2026.1125.0`。
- 优先从本站 Cloudflare Pages 静态资源下载；仅本站文件读取、解压或校验失败时，才依次回退到阿里云 npmmirror、ZStatic，并对镜像文件做 SHA-256 校验。本站模型、词典和词表以 gzip 文件拆分托管，单个模型分片约 16 MiB，低于 Pages 单文件 25 MiB 上限；浏览器下载后解压并组装。
- 下载完成后会尝试存入浏览器 Cache Storage，后续使用优先复用缓存。浏览器可能根据自身存储策略清理缓存。
- 全站只使用英语到简体中文这一套模型。中文检索按需把任务字段翻译成中文并建立本地搜索索引，不需要反向模型；索引按任务快照保存在当前浏览器。
- 这个入口用于检验 Mozilla 模型效果和移动端可用性，不代表所有手机都能顺利运行。低内存设备、浏览器限制或网络拦截都可能导致失败。

## 项目内 Cloudflare 路由检查

- `_routes.json` 只把 `/api/*` 路由到 Pages Functions；模型所在的 `/静态资源/翻译模型/*` 不会进入 Function。
- `_headers` 为模型静态资源设置一年缓存与 `immutable`。因此模型文件请求不会消耗 Workers/Pages Functions 的请求额度；浏览器和 Cloudflare 缓存也能减少重复传输。
- 本次检查的是仓库里的 Pages 路由与响应头配置，没有读取 Cloudflare Dashboard 中可能另设的 Cache Rules、WAF 或其他 Zone 规则。

## Cloudflare 使用条款风险判断

- Cloudflare Pages 文档允许单个静态资源最大 25 MiB，并建议更大的文件考虑放到 R2。当前分片低于这个技术上限。
- Pages 文档说明，不调用 Functions 的静态资源请求在免费和付费方案下均免费且不限请求数。这解决的是 Function 额度问题，不等于免除 CDN 使用条款。
- Cloudflare 的 CDN 服务专项条款表示：非 Enterprise 客户通过 CDN 分发视频及其他大文件应使用指定付费服务；若被认为通过 CDN 分发了不成比例数量的大文件，Cloudflare 保留限制 CDN 或限制终端用户访问相关资源的权利，并表示会尽合理努力通知。
- 条款没有说明机器翻译模型是否必然属于该“大文件”类别，也没有给出“不成比例”的定量阈值。因此，不能断言本站静态模型托管一定违规，也不能保证完全没有资源访问被限制的风险。条款明确提到的是 CDN/资源访问限制；它没有表示这种单一用途必然导致整个 Cloudflare 账户封禁。
- 若要把风险降到最低，可先向 Cloudflare 支持确认 Pages 静态模型分片是否适用该条款；Cloudflare Pages 文档推荐 R2 托管超大资源，但需要另行核对 R2 方案的费用和适用条款。

参考：
- [Cloudflare Pages 限制](https://developers.cloudflare.com/pages/platform/limits/)
- [Pages Functions 定价与静态请求](https://developers.cloudflare.com/pages/functions/pricing/)
- [Cloudflare CDN 服务专项条款](https://www.cloudflare.com/service-specific-terms-application-services/)

## 第三方来源与许可证

- Mozilla Firefox Translations 模型：MPL 2.0，模型注册表来自 [Mozilla 模型注册表](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json)。
- Bergamot 翻译引擎：MPL 2.0，源码见 [browsermt/bergamot-translator](https://github.com/browsermt/bergamot-translator)。
- 本试用适配层参考 [runonweb 0.1.0](https://github.com/midudev/runonweb.ai)，MIT 许可证；其中的 Bergamot Worker 代码基于 Bergamot 项目并保留其 MPL 2.0 许可。
- 本地合并脚本由本项目提供，试用版将上游版本固定为 runonweb 0.1.0，Bergamot runtime 固定为 0.4.16。
- 随项目附带 [MIT 许可文本](Mozilla试用MIT许可.txt)和 [MPL 2.0 许可文本](Mozilla试用MPL许可.txt)。Bergamot Worker 上游源码位于 runonweb 的 `src/translate/worker.ts`，本项目只把它打包为浏览器模块并提供轻量适配层。

英译简中模型由本机翻译服务统一管理；移动设备的 WebAssembly 和内存支持仍因浏览器与设备而异。
