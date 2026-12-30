# 星际星图维护说明

本目录现在只保留已接入主站的星图运行页、必要的数据/模型构建工具，以及本地重建所需的源资产。旧版星图与 Area18、埃弗勒斯、PAF、避难所等试验场景已从成品维护路径移除。

## 线上运行文件

主站入口由“星图新版入口”打开本目录的运行页。运行需要以下资源：

- 运行时/index.html、运行时/starmap.js、运行时/starmap.css
- 数据/starmap-catalog.json
- 运行时/模型/starmap-model-library.json 和运行时/模型/starmap-model-library.glb.gz
- 主站共享的 脚本/第三方/three.min.js

浏览器只取 gzip 模型库，目录和模型在本地缓存。模型打包脚本不会再生成额外的未压缩 GLB。

## 本地重建

重建星图目录需要根目录的 星图数据/ 快照，以及 ../审计/星图资产审计清单.json、../审计/星图记录索引.json、数据/recursive-soc-coordinate-audit.json。坐标审计和模型关联所引用的原始资源文件仍需位于当初审计清单记录的本地资源路径。

模型库重建还需要 原始提取/star-map-geometry-asset-list.json、star-map-geometry-export-256/、star-map-geometry-export-256-optimized/ 和 star-map-surface-textures-512/。这些是维护源资产，不属于网站发布文件。

```powershell
node '星图引擎/构建-v2/工具/生成星图引擎数据目录.mjs'
node '星图引擎/构建-v2/工具/打包星图模型库.mjs'
node --test '测试/星图数据测试.mjs'
```

浏览器回归使用 Edge 和本地预览服务，截图、临时 profile 与运行报告会落在系统临时目录，不写入运行资产。

## 发布边界

部署只需纳入上面的运行资源、主站入口改动与相关共享依赖。完整资产审计 JSON、原始几何/贴图源、中间缓存和本地 .NET 编译目录不应提交或上传。尤其审计清单超过 Pages 单文件限制，仓库忽略规则已将这些仅供本地维护的文件排除。
