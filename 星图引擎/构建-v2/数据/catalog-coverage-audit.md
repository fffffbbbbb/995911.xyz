# 星图目录覆盖与异常项审计

- 数据版本：4.10.3-LIVE.13165946
- 目录记录：1957
- 有坐标：1919
- 同 UUID 精确坐标继承：6 条；继承项保留来源 ID，且要求 sibling 坐标相差不超过 1 米。
- 坐标来源等级：exact 1918、schematic 25、missing 9、location-cluster-exact 3、location-proxy 1、orbit-derived 1。
- 无坐标记录：38 条，分属 29 个对象身份组。
- 其中 0 条记录有同 UUID 的带坐标记录，38 条没有同 UUID 坐标记录；后者仍需保留为不可定位项。
- ASCII 名称/代码候选：30
- 类型为 unknown：30
- 同 UUID 多记录组：114 组，其中多位置 11 组、单位置 103 组。

## 星系概况

| 星系 | 记录 | 星图模型已绑定 | 有坐标 | 缺坐标 | 有场景根 | UUID 重复组 | 多位置 UUID 组 | 直接父容器唯一位置实例 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 斯坦顿星系 · STANTON | 875 | 854 | 871 | 4 | 747 | 49 | 1 | 172 |
| 尼克斯星系 · NYX | 736 | 729 | 725 | 11 | 619 | 32 | 10 | 568 |
| 派罗星系 · PYRO | 346 | 340 | 323 | 23 | 131 | 33 | 0 | 67 |

## 递归容器位置闭环

此表按 StarMapRecord UUID 追踪标准星系根下的命名 SOC 容器路径。容差为一米，统计包含容器摆放实例与去重目录身份两种口径。

| 星系 | 审计深度 | 摆放实例 | UUID 命中 | 一米内闭环 | 去重目录 ID | 去重坐标 | UUID 与坐标冲突 | 目录无此 UUID |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 斯坦顿星系 · STANTON | 5 | 341 | 326 | 326 | 351 | 326 | 0 | 15 |
| 尼克斯星系 · NYX | 5 | 569 | 569 | 568 | 574 | 568 | 1 | 0 |
| 派罗星系 · PYRO | 5 | 72 | 72 | 72 | 85 | 72 | 0 | 0 |

全量容器路径报告见 [递归 SOC 坐标审计](recursive-soc-coordinate-audit.md)。

## 星图低模绑定覆盖

- 模型库：54 组，覆盖 1923/1957 条目录记录。
- 未绑定：34 条。这里统计的是 DataForge 星图低模分组绑定，不代表行星地表实体或空间站完整实体模型绑定。

| 星系 | 名称 | 类型 | 坐标 | 未绑定原因 | 目录 ID |
| --- | --- | --- | --- | --- | --- |
| STANTON | jumppointlocationsecurity-000 | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:9799fea8e9` |
| STANTON | jumppointlocationsecurity-000 | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:c0892f054e` |
| STANTON | jumppointlocationsecurity-003 | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:6892a4c4bd` |
| STANTON | jumppointlocationsecurity-003 | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:810ddac4d0` |
| STANTON | jumppointturrets | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:9d03fa3106` |
| STANTON | jumppointturrets | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:b4538b8b20` |
| PYRO | jumppointlocationsecurity-004 | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:bae537794f` |
| PYRO | jumppointlocationsecurity-004 | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:e995626744` |
| PYRO | jumppointlocationsecurity-005 | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:203f6d5251` |
| PYRO | jumppointlocationsecurity-005 | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:dfbd2e1af1` |
| PYRO | jumppointturrets | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:50e21ce90f` |
| PYRO | jumppointturrets | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:4a64b00b31` |
| NYX | jumppointlocationsecurity-000 | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:5e2277da07` |
| NYX | jumppointlocationsecurity-000 | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:685e65ce2f` |
| NYX | jumppointlocationsecurity-003 | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:19bdced493` |
| NYX | jumppointlocationsecurity-003 | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:8f92be7759` |
| NYX | jumppointturrets | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:0fa465ce71` |
| NYX | jumppointturrets | unknown | exact | 跃迁点安保或炮塔内部标记，没有独立星图模型组 | `location:no-uuid:212f7538fc` |
| NYX | QV 采矿站区域 | ASTEROID_FIELD | 无 | 派生采集区域没有坐标，无法绑定空间模型 | `celestial:NYX:derived:NYX:qv-extraction` |
| STANTON | 微科星 RSI 活动平台 4 | Manmade | exact | 模型库中没有匹配的星图模型组 | `location:2c3a5644-3f2e-465d-8f13-3de08b776e60:recursive-soc` |
| STANTON | 微科星 RSI 活动平台 2 | Manmade | exact | 模型库中没有匹配的星图模型组 | `location:3f7f974e-cbf4-422c-a856-e6efde9e7512:recursive-soc` |
| STANTON | 微科星 RSI 活动平台 5 | Manmade | exact | 模型库中没有匹配的星图模型组 | `location:4f42ced7-7ecc-4acc-b8c5-fbdd337ea052:recursive-soc` |
| STANTON | 微科星 RSI 活动平台 3 | Manmade | exact | 模型库中没有匹配的星图模型组 | `location:876c8a56-fdb0-4fcf-9e84-0387e0655611:recursive-soc` |
| STANTON | 微科星 RSI 活动平台 1 | Manmade | exact | 模型库中没有匹配的星图模型组 | `location:e1fc6660-cf55-4db0-b477-d7c8c05fbe82:recursive-soc` |
| STANTON | 17区 | Outpost | exact | 模型库中没有匹配的星图模型组 | `location:3425cfc9-15c2-4b35-8618-f6d982dff521:recursive-soc` |
| STANTON | 06区 | Outpost | exact | 模型库中没有匹配的星图模型组 | `location:6bf52a58-f396-48f7-8e66-c4c92ca6bdfb:recursive-soc` |
| STANTON | 11区 | Outpost | exact | 模型库中没有匹配的星图模型组 | `location:6ee3934b-0825-4496-94a9-cc1dd0c194dd:recursive-soc` |
| STANTON | 20区 | Outpost | exact | 模型库中没有匹配的星图模型组 | `location:8c154143-04eb-4ef6-b159-e3f702bf0606:recursive-soc` |
| STANTON | 04区 | Outpost | exact | 模型库中没有匹配的星图模型组 | `location:c5b38575-a40a-49f6-a04c-701c4093ec5b:recursive-soc` |
| STANTON | 赫斯顿 RSI 活动平台 3 | Manmade | exact | 模型库中没有匹配的星图模型组 | `location:2e6bd23f-2c90-4398-aba9-2827ad62b6f2:recursive-soc` |
| STANTON | 赫斯顿 RSI 活动平台 1 | Manmade | exact | 模型库中没有匹配的星图模型组 | `location:3a32ad75-197f-4ef0-a555-0330f4a5175a:recursive-soc` |
| STANTON | 赫斯顿 RSI 活动平台 2 | Manmade | exact | 模型库中没有匹配的星图模型组 | `location:6e1132cc-8abd-429a-8008-2bd1278d4656:recursive-soc` |
| STANTON | 赫斯顿 RSI 活动平台 4 | Manmade | exact | 模型库中没有匹配的星图模型组 | `location:74dbf4cb-5e47-4348-b431-cbff17a364b0:recursive-soc` |
| STANTON | 赫斯顿 RSI 活动平台 5 | Manmade | exact | 模型库中没有匹配的星图模型组 | `location:dfa1d3c8-005c-4c14-b149-a34e3277c95c:recursive-soc` |

## 数据口径

- 同 UUID 的多坐标记录可能是同一可复用任务地点在不同场景中的有效实例，不能仅凭 UUID 删除。
- 本目录只为同系统、同 UUID 且所有精确坐标 sibling 相差不超过 1 m 的 jumpPoint 索引项补入坐标，并保留 coordinateInheritedFrom 来源字段；不同位置或无精确 sibling 的记录不继承坐标。
- ASCII 名称清单包含任务模板、地点代号、跃迁设施内部标记和未初始化占位名，不应统统机器直译。
- 缺坐标记录数是目录记录口径，不等同于缺失地点数。同 UUID 的另一类记录可能已有精确坐标，可由运行时按 UUID 去重展示。
- 没有同 UUID 坐标记录的对象继续保留在目录和搜索中，但不应绘制到猜测位置或参加精确航程估算。
- 星图模型绑定指 DataForge 星图低模分组的对象 ID 关联，不等于完整实体模型、行星地表模型或可步行场景。
- 场景根引用数、坐标目录记录数和可视地图对象数使用不同统计口径。

## 同 UUID 精确坐标继承

| 星系 | 名称 | 记录 ID | 坐标来源记录 | UUID |
| --- | --- | --- | --- | --- |
| STANTON | 泰拉星门 | `jumpPoint:STANTON:1699` | `location:3d909735-063a-46a5-995e-83421908e905:4ed56e0dfa` | `3d909735-063a-46a5-995e-83421908e905` |
| STANTON | 派罗星门 | `jumpPoint:STANTON:1689` | `location:f497eb74-7875-42e6-9694-632cb4a76f8c:ff63939cfa` | `f497eb74-7875-42e6-9694-632cb4a76f8c` |
| PYRO | 斯坦顿星门 | `jumpPoint:PYRO:1740` | `location:5de4be76-7d6c-47e3-ab7b-9d344d27f506:9b3ff7515e` | `5de4be76-7d6c-47e3-ab7b-9d344d27f506` |
| PYRO | 尼克斯星门 | `jumpPoint:PYRO:1739` | `location:80bac534-3e84-4a2d-97c2-3edefa2d5bef:277f2c1ca7` | `80bac534-3e84-4a2d-97c2-3edefa2d5bef` |
| NYX | 派罗星门 | `jumpPoint:NYX:1710` | `location:63105afc-38df-48cc-b570-8eba703a57d7:8568234c14` | `63105afc-38df-48cc-b570-8eba703a57d7` |
| NYX | 卡斯塔星门 | `jumpPoint:NYX:1701` | `location:9328b87c-7722-4924-a7ab-ac314488dd5d:b88a686ccd` | `9328b87c-7722-4924-a7ab-ac314488dd5d` |

## 无坐标记录（按身份区分）

| 星系 | 类型 | 名称 | 目录 ID | 源记录 |
| --- | --- | --- | --- | --- |
| STANTON | MANMADE | 寒宇服务站 042 | `celestial:STANTON:888806701` | `starmap/pu/station/service/starmapobject.cryastroservice.xml` |
| STANTON | MANMADE | 帝国制图中心 探测器 126 | `celestial:STANTON:1933779549` | `starmap/pu/station/research/starmapobject.iccscanhubstation.xml` |
| STANTON | MANMADE | INS-杰里科 | `celestial:STANTON:1345683944` | `starmap/pu/station/security/s4_l1_securitydockstation.xml` |
| STANTON | MANMADE | WIP Refinery_0001 | `celestial:STANTON:3550814285` | `starmap/pu/station/refinery/refinery_0001.xml` |
| PYRO | JUMPPOINT | 派罗星系 · 奥索 | `celestial:PYRO:1742` | `starmap/pu/jumppoint_pyro_oso.xml` |
| PYRO | JUMPPOINT | 派罗星系 · 卡斯塔 | `celestial:PYRO:1743` | `starmap/pu/jumppoint_pyro_castra.xml` |
| PYRO | JUMPPOINT | 派罗星系 · 泰拉 | `celestial:PYRO:1754` | `starmap/pu/jumppoint_pyro_terra.xml` |
| PYRO | JUMPPOINT | 派罗星系 · 卡诺 | `celestial:PYRO:2704` | `starmap/pu/system/pyro/jumppoint_pyro_cano.xml` |
| PYRO | ASTEROID_FIELD | 阿克罗团 | `celestial:PYRO:1753` | `starmap/pu/system/pyro/pyro_akirocluster.xml` |
| PYRO | JUMPPOINT | 派罗星系 · 哈德良 | `celestial:PYRO:1741` | `starmap/pu/jumppoint_pyro_hadrian.xml` |
| PYRO | MANMADE | 焰联-远程站-1-2 | `celestial:PYRO:2866729299` | `starmap/pu/station/reststop/rr_p1_l2.xml` |
| PYRO | MANMADE | 焰联-远程站-1-3 | `celestial:PYRO:2786337813` | `starmap/pu/station/reststop/rr_p1_l3.xml` |
| PYRO | MANMADE | 焰联-远程站-1-5 | `celestial:PYRO:2214909992` | `starmap/pu/station/reststop/rr_p1_l5.xml` |
| PYRO | MANMADE | 焰联-远程站-2-0 | `celestial:PYRO:310485992` | `starmap/pu/station/reststop/rr_p2_leo.xml` |
| PYRO | MANMADE | 焰联-远程站-2-3 | `celestial:PYRO:2914720688` | `starmap/pu/station/reststop/rr_p2_l3.xml` |
| PYRO | MANMADE | 焰联-远程站-3-5 | `celestial:PYRO:1060926055` | `starmap/pu/station/reststop/rr_p3_l5.xml` |
| PYRO | MANMADE | 焰联-远程站-5-1 | `celestial:PYRO:438698958` | `starmap/pu/station/reststop/rr_p5_l1.xml` |
| PYRO | MANMADE | 焰联-远程站-5-3 | `celestial:PYRO:1601081841` | `starmap/pu/station/reststop/rr_p5_l3.xml` |
| PYRO | MANMADE | 焰联-远程站-6-2 | `celestial:PYRO:1730772040` | `starmap/pu/station/reststop/rr_p6_l2.xml` |
| PYRO | MANMADE | R R P1 L4 | `celestial:PYRO:142605476` | `starmap/pu/station/reststop/rr_p1_l4.xml` |
| PYRO | MANMADE | R R P3 L2 | `celestial:PYRO:612514291` | `starmap/pu/station/reststop/rr_p3_l2.xml` |
| PYRO | MANMADE | R R P6 L1 | `celestial:PYRO:2630574634` | `starmap/pu/station/reststop/rr_p6_l1.xml` |
| NYX | JUMPPOINT | 尼克斯星系 · 布莱梅 | `celestial:NYX:1702` | `starmap/pu/system/nyx/jumppoint_nyx_bremen.xml` |
| NYX | JUMPPOINT | 尼克斯星系 · 维吉尔 | `celestial:NYX:1711` | `starmap/pu/system/nyx/jumppoint_nyx_virgil.xml` |
| NYX | ASTEROID_BELT | 冰川环带 | `celestial:NYX:1707` | `starmap/pu/glaciemring.xml` |
| NYX | JUMPPOINT | 尼克斯星系 · 奥丁 | `celestial:NYX:1713` | `starmap/pu/system/nyx/jumppoint_nyx_odin.xml` |
| NYX | ASTEROID_BELT | 基格小行星带 | `celestial:NYX:2627` | `starmap/pu/keegerbelt.xml` |
| NYX | JUMPPOINT | 尼克斯星系 · 托希尔 | `celestial:NYX:1712` | `starmap/pu/system/nyx/jumppoint_nyx_tohil.xml` |
| NYX | ASTEROID_FIELD | QV 采矿站区域 | `celestial:NYX:derived:NYX:qv-extraction` | `无` |
| PYRO | JUMPPOINT | 泰拉星门 | `jumpPoint:PYRO:1754` | `starmap/pu/jumppoint_pyro_terra.xml` |
| PYRO | JUMPPOINT | 卡斯塔星门 | `jumpPoint:PYRO:1743` | `starmap/pu/jumppoint_pyro_castra.xml` |
| PYRO | JUMPPOINT | 卡诺星门 | `jumpPoint:PYRO:2704` | `starmap/pu/system/pyro/jumppoint_pyro_cano.xml` |
| PYRO | JUMPPOINT | 奥索星门 | `jumpPoint:PYRO:1742` | `starmap/pu/jumppoint_pyro_oso.xml` |
| PYRO | JUMPPOINT | 哈德良星门 | `jumpPoint:PYRO:1741` | `starmap/pu/jumppoint_pyro_hadrian.xml` |
| NYX | JUMPPOINT | 不莱梅星门 | `jumpPoint:NYX:1702` | `starmap/pu/system/nyx/jumppoint_nyx_bremen.xml` |
| NYX | JUMPPOINT | 托希尔星门 | `jumpPoint:NYX:1712` | `starmap/pu/system/nyx/jumppoint_nyx_tohil.xml` |
| NYX | JUMPPOINT | 奥丁星门 | `jumpPoint:NYX:1713` | `starmap/pu/system/nyx/jumppoint_nyx_odin.xml` |
| NYX | JUMPPOINT | 维吉尔星门 | `jumpPoint:NYX:1711` | `starmap/pu/system/nyx/jumppoint_nyx_virgil.xml` |

## 未汉化或代号形式的标签候选

| 星系 | 类型 | 标签 | 名称 | 目录 ID |
| --- | --- | --- | --- | --- |
| STANTON | Outpost | `<= UNINITIALIZED =>` | <= UNINITIALIZED => | `location:c0c47e3f-6a2d-41b4-9af5-6eecee5c216e:da59a50ff9` |
| STANTON | PointOfInterest | `<= UNINITIALIZED =>` | <= UNINITIALIZED => | `location:ab7a3bf6-66ec-4981-96a2-5f18696f8f5d:e89aef8563` |
| STANTON | Outpost | `<= UNINITIALIZED =>` | <= UNINITIALIZED => | `location:1d21486a-f80c-44b0-a88b-c642efb42b8c:60d1bc5674` |
| STANTON | Outpost | `<= UNINITIALIZED =>` | <= UNINITIALIZED => | `location:7237311b-a1a8-4f01-9658-b8d9911b3ab7:1c5ed2a2f3` |
| STANTON | Outpost | `NT-999-XX` | NT-999-XX | `location:d7c5c0cc-f037-4fcc-9021-c70dc72dcb09:8dd8f74195` |
| STANTON | Outpost | `NT-999-XXII` | NT-999-XXII | `location:b53701f2-daf7-4c84-a485-be558d55cf98:a20d1f83e9` |
| STANTON | unknown | `NT-999-XV` | UGF_NT-999-XV | `location:283c2048-b815-4222-976f-c7ca5f4c7643:8d2d3bc41c` |
| STANTON | unknown | `NT-999-XVI` | UGF_NT-999-XVI | `location:56cd5c8b-ea2a-408d-8eb6-796106619466:039bc1b013` |
| STANTON | unknown | `TPF` | UGF_TPF | `location:b21063ac-5fb9-4c94-a12b-c0eaf06c0ee8:1dcc732e2d` |
| STANTON | unknown | `jumppointlocationsecurity-000` | jumppointlocationsecurity-000 | `location:no-uuid:9799fea8e9` |
| STANTON | unknown | `jumppointlocationsecurity-000` | jumppointlocationsecurity-000 | `location:no-uuid:c0892f054e` |
| STANTON | unknown | `jumppointlocationsecurity-003` | jumppointlocationsecurity-003 | `location:no-uuid:6892a4c4bd` |
| STANTON | unknown | `jumppointlocationsecurity-003` | jumppointlocationsecurity-003 | `location:no-uuid:810ddac4d0` |
| STANTON | unknown | `jumppointturrets` | jumppointturrets | `location:no-uuid:9d03fa3106` |
| STANTON | unknown | `jumppointturrets` | jumppointturrets | `location:no-uuid:b4538b8b20` |
| PYRO | unknown | `jumppointlocationsecurity-004` | jumppointlocationsecurity-004 | `location:no-uuid:bae537794f` |
| PYRO | unknown | `jumppointlocationsecurity-004` | jumppointlocationsecurity-004 | `location:no-uuid:e995626744` |
| PYRO | unknown | `jumppointlocationsecurity-005` | jumppointlocationsecurity-005 | `location:no-uuid:203f6d5251` |
| PYRO | unknown | `jumppointlocationsecurity-005` | jumppointlocationsecurity-005 | `location:no-uuid:dfbd2e1af1` |
| PYRO | unknown | `jumppointturrets` | jumppointturrets | `location:no-uuid:50e21ce90f` |
| PYRO | unknown | `jumppointturrets` | jumppointturrets | `location:no-uuid:4a64b00b31` |
| NYX | unknown | `jumppointlocationsecurity-000` | jumppointlocationsecurity-000 | `location:no-uuid:5e2277da07` |
| NYX | unknown | `jumppointlocationsecurity-000` | jumppointlocationsecurity-000 | `location:no-uuid:685e65ce2f` |
| NYX | unknown | `jumppointlocationsecurity-003` | jumppointlocationsecurity-003 | `location:no-uuid:19bdced493` |
| NYX | unknown | `jumppointlocationsecurity-003` | jumppointlocationsecurity-003 | `location:no-uuid:8f92be7759` |
| NYX | unknown | `jumppointturrets` | jumppointturrets | `location:no-uuid:0fa465ce71` |
| NYX | unknown | `jumppointturrets` | jumppointturrets | `location:no-uuid:212f7538fc` |
| PYRO | MANMADE | `R R P1 L4` | R R P1 L4 | `celestial:PYRO:142605476` |
| PYRO | MANMADE | `R R P3 L2` | R R P3 L2 | `celestial:PYRO:612514291` |
| PYRO | MANMADE | `R R P6 L1` | R R P6 L1 | `celestial:PYRO:2630574634` |

## 未识别类型记录

| 星系 | 名称 | 目录 ID | 源记录 |
| --- | --- | --- | --- |
| STANTON | 康纳小屋 | `location:a43d3876-87bb-4590-917a-009e08b12deb:6376fd2e41` | `starmap/pu/system/stanton/stanton2c/ugf/stanton2c_connor's.xml` |
| STANTON | NT-999-XV | `location:283c2048-b815-4222-976f-c7ca5f4c7643:8d2d3bc41c` | `starmap/pu/system/stanton/stanton2a/ugf/stanton2a _nt-999-xv.xml` |
| STANTON | NT-999-XVI | `location:56cd5c8b-ea2a-408d-8eb6-796106619466:039bc1b013` | `starmap/pu/system/stanton/stanton2b/ugf/stanton2b _nt-999-xvi.xml` |
| STANTON | 运营仓库 莉瑞娅-5 | `location:30015aaf-cd7e-481e-8768-f5555d6f67bc:1d6b0f2391` | `starmap/pu/system/stanton/stanton3a/ugf/stanton3a_oldsecdep.xml` |
| STANTON | 克里斯卡安保站 | `location:072633aa-8f5b-4f3a-a102-706cf8b69569:7e0efdc0f6` | `starmap/pu/system/stanton/stanton2a/ugf/stanton2a _securitypostcriska.xml` |
| STANTON | 迪普尔安保站 | `location:c3f16253-2044-434d-94dc-00fa66fc86ac:0209465f26` | `starmap/pu/system/stanton/stanton2a/ugf/stanton2a _securitypostdipur.xml` |
| STANTON | 莱斯平安保站 | `location:2826c893-db78-4a7c-a8f6-afe638fb9e7a:0852a6e891` | `starmap/pu/system/stanton/stanton2a/ugf/stanton2a _securitypostlespin.xml` |
| STANTON | 莫鲁托安保站 | `location:1e31fa99-33de-43f3-b5e6-3911e9bb269f:6da2efc452` | `starmap/pu/system/stanton/stanton2b/ugf/stanton2b _securitypostmoluto.xml` |
| STANTON | 普拉沙德安保站 | `location:0a45921e-eab4-4659-b2d7-0ecc652a2556:ede1650d42` | `starmap/pu/system/stanton/stanton2b/ugf/stanton2b _securitypostprashad.xml` |
| STANTON | 塔库赖安保站 | `location:eeeca6fc-5eb4-4d41-8d5c-bcdfae0be0b7:f33382630a` | `starmap/pu/system/stanton/stanton2b/ugf/stanton2b _securitypostthaquray.xml` |
| STANTON | TPF | `location:b21063ac-5fb9-4c94-a12b-c0eaf06c0ee8:1dcc732e2d` | `starmap/pu/system/stanton/stanton2b/ugf/stanton2b _tpf.xml` |
| STANTON | 庭园 | `location:a0892e18-7c6b-448b-bef5-e14ee2451c83:8a8441bb35` | `starmap/pu/system/stanton/stanton2b/ugf/stanton2b _thegarden.xml` |
| STANTON | jumppointlocationsecurity-000 | `location:no-uuid:9799fea8e9` | `无` |
| STANTON | jumppointlocationsecurity-000 | `location:no-uuid:c0892f054e` | `无` |
| STANTON | jumppointlocationsecurity-003 | `location:no-uuid:6892a4c4bd` | `无` |
| STANTON | jumppointlocationsecurity-003 | `location:no-uuid:810ddac4d0` | `无` |
| STANTON | jumppointturrets | `location:no-uuid:9d03fa3106` | `无` |
| STANTON | jumppointturrets | `location:no-uuid:b4538b8b20` | `无` |
| PYRO | jumppointlocationsecurity-004 | `location:no-uuid:bae537794f` | `无` |
| PYRO | jumppointlocationsecurity-004 | `location:no-uuid:e995626744` | `无` |
| PYRO | jumppointlocationsecurity-005 | `location:no-uuid:203f6d5251` | `无` |
| PYRO | jumppointlocationsecurity-005 | `location:no-uuid:dfbd2e1af1` | `无` |
| PYRO | jumppointturrets | `location:no-uuid:50e21ce90f` | `无` |
| PYRO | jumppointturrets | `location:no-uuid:4a64b00b31` | `无` |
| NYX | jumppointlocationsecurity-000 | `location:no-uuid:5e2277da07` | `无` |
| NYX | jumppointlocationsecurity-000 | `location:no-uuid:685e65ce2f` | `无` |
| NYX | jumppointlocationsecurity-003 | `location:no-uuid:19bdced493` | `无` |
| NYX | jumppointlocationsecurity-003 | `location:no-uuid:8f92be7759` | `无` |
| NYX | jumppointturrets | `location:no-uuid:0fa465ce71` | `无` |
| NYX | jumppointturrets | `location:no-uuid:212f7538fc` | `无` |

## 重复 UUID 多位置样本

| 星系 | UUID | 记录数 | 不同位置数 | 名称 |
| --- | --- | ---: | ---: | --- |
| NYX | `57cbf576-4f78-401b-881d-7ff52f2666a8` | 122 | 122 | 凯格尔带任务地点 |
| NYX | `71a74381-0078-493a-84bb-03eb82e88a12` | 120 | 120 | 格拉西姆环任务地点 |
| NYX | `f0551966-135c-41bd-a1b2-b79d30503c95` | 90 | 90 | 小行星群 |
| NYX | `d9fed388-6aaa-40a5-837f-51a54fd9f0d3` | 90 | 90 | 基格小行星带小行星群 |
| NYX | `7ee7edbf-1b77-4fb5-9fa3-d2b86ba99052` | 52 | 52 | 小行星采矿基地 |
| NYX | `6b14c5fc-68e9-4bc6-ae12-1a27eb036b81` | 45 | 45 | 小行星采矿基地 |
| NYX | `1140b5a3-48a9-4028-ae85-1d50bc400a18` | 43 | 43 | 冰碛帮基地 |
| NYX | `a22029a8-e78c-4232-817e-59f6e1b7517e` | 20 | 20 | QV 物流站点 |
| NYX | `42f77630-6ab2-403b-8443-0dc2c35c8d61` | 10 | 10 | QV碎岩站 |
| NYX | `d7e52f94-d2b6-4c50-be3e-1901968491a5` | 5 | 5 | QV 物流站点 |
| STANTON | `23098c21-935e-425a-a2bd-6e25b6e3d6b3` | 2 | 2 | 远见中心 |

机器可读详情见 `catalog-coverage-audit.json`。
