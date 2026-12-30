# 尼克斯德尔塔站重复挂载审计

## 结论

同一星图记录 UUID `4939d2da-c098-4d4c-9272-ead91cbb5fa4` 在两个不同 SOC 包中引用了同一个站点容器 `rs_asmbl_keeger_02.socpak`。两处 placement GUID 和局部位置不同。现有证据足以确认存在重复挂载冲突，尚不足以判断哪个挂载是有效游戏位置、哪个是遗留内容。

V2 目录沿用 4.10.3 星图快照中的单个德尔塔站坐标，不按两个 SOC 挂载重复绘制，也不把地图对象自动吸附到其中任一局部位置。

## 对照数据

| 证据 | 内容 |
| --- | --- |
| 星图记录 | `People's Service Station Delta`，记录坐标约 `(-6,432,457,406, -47,567,013,167, 13,905)` 米 |
| L1 SOC | `nyx1_l1.socpak` 引用站点容器，placement GUID `42f1be51-a8d8-27ae-c3b1-6378db1c6eaf`，局部位置 `(-5,085.90, -3,003.70, 254.01)` 米 |
| 基格 SOC | `keeger_segment_social_002.socpak` 引用同一个站点容器，placement GUID `4ced1e76-a93b-9029-a091-fbc76b5834b4`，局部位置 `(14,426.55, -20,048.20, 7,142.66)` 米 |
| L1 变换审计 | 合成后的落点与目录星图坐标相差约 `45,610,113,146` 米 |
| 基格父级 | SOC 片段本身有局部放置，但尚未找到可验证的全局父级变换，不能和星图坐标做最终比较 |

## 本地资源证据

提取目录中以下包内 XML 都将 `starMapRecord` 指向同一个 UUID，并将站点几何容器指向同一个路径。

- `Data/ObjectContainers/PU/system/nyx/lagrangepoints/nyx1_l1.socpak` 内的 `nyx1_l1.xml`
- `Data/ObjectContainers/PU/system/nyx/keegerbelt/keeger_segment_social_002.socpak` 内的 `keeger_segment_social_002.xml`

两条记录有不同的放置 GUID、旋转和局部坐标。目录的来源记录 `starmap/pu/asteroidclusterbase_nyx_social_keeger_002.xml` 把德尔塔站作为尼克斯星系的地图对象。星图目录坐标来自快照中的 `locations-index/system locations`。

## 解释与限制

两条 SOC 引用可能对应重复关卡摆放、替代场景或同一逻辑地图记录的不同挂载。当前无法从这些 SOC 包本身确认玩家运行时会加载哪一处，也无法证明其中一处已被废弃。L1 的距离差不应直接解释为星图坐标生成错误，基格片段的局部位置也不能直接当成星系坐标。

后续若找到基格片段的顶层场景引用和完整变换链，再分别计算其世界位置，并和星图记录、关卡启用条件交叉核对。在此之前，保留冲突标注，不修改源目录坐标、不做最近点吸附、不添加第二个地图图标。
