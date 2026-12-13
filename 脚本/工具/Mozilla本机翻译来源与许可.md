# Mozilla 本机翻译试用：来源与说明

任务查询里的 Mozilla 试用入口使用 Bergamot WASM 引擎和 Mozilla Firefox Translations 的英语到简体中文模型。

## 加载与缓存

- 首次加载约下载 55 MB（约 52.6 MiB），其中包含约 50 MB 的模型文件和约 5 MB 的 WASM 引擎；具体时间取决于网络和设备。
- 英译简中模型版本固定为 `llmaat_finetune10M_qe8_f2_ByQcSxGXQRqGi-UTxYE43g`；已与 2026-12-13 的 Mozilla 注册表核对，版本标识一致。
- 模型优先从阿里云赞助的 npmmirror 固定包路径 `registry.npmmirror.com/@langle/mt-en-zh/2026.1125.0/files/` 下载；模型包的版本固定为 `2026.1125.0`。npmmirror 是公共 npm 镜像，不是本项目专属 CDN。
- 42 MiB 模型分为 6 个分片；模型分片、词典和词表均逐文件校验大小及 SHA-256。阿里源不可用或校验失败时依次回退到 ZStatic 和项目 `静态资源/翻译模型/英译简中-v1/` 中的 gzip 备用模型。本站拆分文件用于满足 Cloudflare Pages 单文件 25 MiB 限制，浏览器下载后拼接并解压。Bergamot WASM 运行时仍由项目静态资源提供。
- 模型与运行时下载不经过本网站的 Worker、KV、任务 API 或翻译 API。公共源不能保证一直可用；如 npmmirror 和 ZStatic 都不可用，站内 Cloudflare Pages 备用资源仍可供下载。
- 为比较新源速度，本次更新了浏览器模型缓存键，首次打开会重新下载约 55 MB；页面会显示当前来源、实时均速和本次准备耗时。下载完成后会尝试存入浏览器 Cache Storage，后续使用会复用缓存。浏览器可能按自己的存储策略清理缓存。
- 试用只开启英语到简体中文。中文检索仍按现有逻辑处理，不会因为试用按钮而额外下载反向模型。
- 这个入口用于检验 Mozilla 模型效果和移动端可用性，不代表所有手机都能顺利运行。低内存设备、浏览器限制或网络拦截都可能导致失败。

## 第三方来源与许可证

- Mozilla Firefox Translations 模型：MPL 2.0，模型注册表来自 [Mozilla 模型注册表](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json)。
- Bergamot 翻译引擎：MPL 2.0，源码见 [browsermt/bergamot-translator](https://github.com/browsermt/bergamot-translator)。
- 本试用适配层参考 [runonweb 0.1.0](https://github.com/midudev/runonweb.ai)，MIT 许可证；其中的 Bergamot Worker 代码基于 Bergamot 项目并保留其 MPL 2.0 许可。
- 本地合并脚本由本项目提供，试用版将上游版本固定为 runonweb 0.1.0，Bergamot runtime 固定为 0.4.16。
- 随项目附带 [MIT 许可文本](Mozilla试用MIT许可.txt)和 [MPL 2.0 许可文本](Mozilla试用MPL许可.txt)。Bergamot Worker 上游源码位于 runonweb 的 `src/translate/worker.ts`，本项目只把它打包为浏览器模块并提供轻量适配层。

本入口只用于前端体验验证；决定长期使用前，应进一步评估上游维护状态、各浏览器存储策略与移动设备内存表现。
