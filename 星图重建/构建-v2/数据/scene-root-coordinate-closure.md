# 星图场景根坐标闭环审计

> **基线说明**：以下按根记录直接坐标进行的统计没有应用父容器实例的旋转和平移。后续顶层父容器核验见 [`system-direct-parent-coordinate-audit.md`](system-direct-parent-coordinate-audit.md)。三大星系共找到 807 个容器实例位置闭环，其中 695 个目录记录 ID 曾在本基线标为未确认。因此下方“未确认”只代表本基线算法未闭环，不代表这些位置都错误或不可还原。嵌套父容器链仍未全量核验。

- 数据版本：4.10.3-LIVE.13165946
- 根引用记录：4301
- 一米内吻合：554
- 可核对的不同对象：531
- 星系绝对坐标直接吻合：24
- 母天体坐标加局部根位置吻合：6
- 坐标框架未确认：3747

## 按星系汇总

| 星系 | 根引用 | 一米内吻合 | 绝对坐标 | 天体父级局部 | 地点父级局部 | 未确认 | 去重对象 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| STANTON | 740 | 450 | 20 | 4 | 426 | 290 | 443 |
| NYX | 3413 | 2 | 2 | 0 | 0 | 3411 | 2 |
| PYRO | 148 | 102 | 2 | 2 | 98 | 46 | 86 |

## 可核对样本

| 对象 | 父对象 | 根 | 坐标框架 | 差值（米） | 源容器 |
| --- | --- | --- | --- | ---: | --- |
| "坑地" | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0469 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| "车夫驿站" | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0455 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| <= UNINITIALIZED => | location:ee63a520-43df-4e1c-8af7-8b8df06b3dd2:9a28a1973b | SR-0756 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2c/outpost/abandoned_001_frost_{b7e79c36-2b1d-4054-820d-7f997ffbb9da}.socpak |
| <= UNINITIALIZED => | location:ee63a520-43df-4e1c-8af7-8b8df06b3dd2:9a28a1973b | SR-0683 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/asteroid/bennyhenge.socpak |
| <= UNINITIALIZED => | location:e658b2b1-fae7-4945-89b8-b332f235d59b:c6625cc246 | SR-0096 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2b/outpost/abandoned_002_sand_{b2d98e77-3a2b-480e-970f-ef8430e83ad5}.socpak |
| <= UNINITIALIZED => | location:b41a1bc9-5bca-489b-8273-de90f18ec60d:d171501f5d | SR-0467 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2a/outpost/abandoned_003_dust_{dcb06514-4d69-4cea-923e-5134b0073054}.socpak |
| 弧 ARC L1-A | location:0b8b226a-076f-44fb-a522-dee6b0c4be4c:7682130b26 | SR-0672 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/lagrangepoints/childclouds/childcloud_s3_l1_01.socpak |
| 弧 ARC L2-A | location:6c9dd307-7b70-451f-bb38-9e70c0177f46:8b24bd3fca | SR-0779 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/lagrangepoints/childclouds/childcloud_s3_l2_01.socpak |
| 弧 ARC L3-A | location:8e1e3499-2188-4a1d-97eb-5cd45f66f908:7ec76dfa77 | SR-0078 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/lagrangepoints/childclouds/childcloud_s3_l3_01.socpak |
| 弧 ARC L4-A | location:ba1492c3-5e0a-4e7e-83e8-f55aed92a756:e47be2396b | SR-0599 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/lagrangepoints/childclouds/childcloud_s3_l4_01.socpak |
| 弧 ARC L5-A | location:9320ba84-f110-4589-907f-e85d76e05c44:b0c86e696b | SR-0409 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/lagrangepoints/childclouds/childcloud_s3_l5_01.socpak |
| 阿黛尔幽居 | location:732dedf3-9530-4972-98ab-2fcae64669db:c0dbe62669 | SR-0331 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton4c.socpak |
| 来生 | location:ee63a520-43df-4e1c-8af7-8b8df06b3dd2:9a28a1973b | SR-0267 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton2c.socpak |
| 阿克弯 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0513 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3b.socpak |
| 弧光集团采矿站 045 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0261 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton3b/outpost/arccorp_cluster_001_dust_{4748c9a2-52df-4e97-be98-4c31439fc790}.socpak |
| 弧光集团采矿站 048 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0848 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton3b/outpost/arccorp_cluster_002_dust_{b2a0a7d2-8002-47b3-9c94-1fed03846b2f}.socpak |
| 弧光集团采矿站 056 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0408 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton3b/ugf/arccorp_cluster_003_dust_{424107d5-e0af-4497-ac11-2f2fbc941071}.socpak |
| 弧光集团采矿站 061 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0439 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton3b/ugf/arccorp_cluster_004_dust_{e43b2a37-f470-4e93-8e49-e317e21da116}.socpak |
| 弧光集团采矿站 141 | location:e658b2b1-fae7-4945-89b8-b332f235d59b:c6625cc246 | SR-0112 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2b/outpost/arccorp_cluster_001_sand_{3a6c7432-8835-4444-b7d5-65e1c92db6b0}.socpak |
| 弧光集团采矿站 157 | location:ee63a520-43df-4e1c-8af7-8b8df06b3dd2:9a28a1973b | SR-0275 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2c/outpost/arccorp_cluster_001_frost_{c4f29abd-9e68-4fd7-9a70-a0522884bf50}.socpak |
| 弧光集团加工中心 115 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0247 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3b.socpak |
| 弧光集团加工中心 123 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0113 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3b.socpak |
| 弧光安保站011 | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0808 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 弧光安保站024 | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0100 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 弧光安保站029 | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0496 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 弧光安保站033 | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0690 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 弧光安保站038 | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0219 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 弧光安保站042 | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0601 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 弧光安保站045 | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0214 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 弧光安保站052 | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0818 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 弧光安保站059 | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0241 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 弧光安保站060 | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0179 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 弧光安保站066 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0133 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3b.socpak |
| 弧光安保站074 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0164 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3b.socpak |
| 弧光安保站078 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0411 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3b.socpak |
| 弧光安保站087 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0618 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3b.socpak |
| 弧光安保站089 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0541 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3b.socpak |
| 弧光安保站092 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0640 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3b.socpak |
| 弧光安保站094 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0798 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3b.socpak |
| 弧光安保站101 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0433 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3b.socpak |
| 弧光安保站108 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0392 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3b.socpak |
| 弧光安保站111 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0444 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3b.socpak |
| 18区 | location:35a9f8f5-8f80-4796-83db-7d7362baeb9a:e7eab15eb7 | SR-0773 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/loc/flagship/stanton/a18/a18_city.socpak |
| 阿什本通道援助避难所 | location:b41a1bc9-5bca-489b-8273-de90f18ec60d:d171501f5d | SR-0418 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2a/outpost/em_shelter_002_dust_{89af3bab-7158-4d6a-8939-348a2484d61b}.socpak |
| 阿斯顿岭援助避难所 | location:ee63a520-43df-4e1c-8af7-8b8df06b3dd2:9a28a1973b | SR-0600 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2c/outpost/em_shelter_001_frost_{0485dd7c-0371-470c-b625-99b103ea3fb5}.socpak |
| 碎料 激光站 | location:e658b2b1-fae7-4945-89b8-b332f235d59b:c6625cc246 | SR-0327 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/loc/mod/station/util_a/orbital/layout/util_a_orbital_001_occu_a_final.socpak |
| 碎料 校准站-I | location:e658b2b1-fae7-4945-89b8-b332f235d59b:c6625cc246 | SR-0668 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton2b.socpak |
| 碎料 校准站-II | location:e658b2b1-fae7-4945-89b8-b332f235d59b:c6625cc246 | SR-0291 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton2b.socpak |
| 碎料 校准站-III | location:e658b2b1-fae7-4945-89b8-b332f235d59b:c6625cc246 | SR-0839 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton2b.socpak |
| 拜基尼空间站 | location:35a9f8f5-8f80-4796-83db-7d7362baeb9a:e7eab15eb7 | SR-0071 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/loc/mod/stanton/station/ser/reststop_ext/rs_ext_arc-leo1.socpak |
| 巴尔托盲点 | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0946 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 巴顿公寓援助庇护所 | location:f8f07f5b-1c0e-47c9-aa50-46963065bf18:98e8b92cf4 | SR-0092 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton1b/outpost/em_shelter_002_sand_{0e0960eb-641d-4ad7-845e-d78c855516ae}.socpak |
| 本森采矿前哨站 | location:ee63a520-43df-4e1c-8af7-8b8df06b3dd2:9a28a1973b | SR-0506 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2c/outpost/indy_miner_001_frost_{31e3882d-1e08-48a2-b8a3-035ba38e51d2}.socpak |
| 鄙坡 | location:3304263b-f133-41f8-85e7-79693e5bb2de:23abc79757 | SR-0475 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton4a.socpak |
| 烂尾站 | location:f8f07f5b-1c0e-47c9-aa50-46963065bf18:98e8b92cf4 | SR-0941 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton1b.socpak |
| 丰收水培种植站 | location:e658b2b1-fae7-4945-89b8-b332f235d59b:c6625cc246 | SR-0782 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2b/outpost/indy_farmer_001_sand_{557104e6-a098-47ef-8804-8bd6a4a976ad}.socpak |
| 布里奥的拆船场 | location:e658b2b1-fae7-4945-89b8-b332f235d59b:c6625cc246 | SR-0624 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton2b.socpak |
| 破碎之地 | location:551af60b-7727-4936-acc7-763d25d7a1de:2a485eb3f7 | SR-0873 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton1.socpak |
| 水桶 | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0140 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 巴德种植园 | location:732dedf3-9530-4972-98ab-2fcae64669db:c0dbe62669 | SR-0667 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton4c/outpost/indy_farmer_001_frost_{d855a44f-a730-4c30-8165-ec314b7c4235}.socpak |
| 燃烬地 | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0625 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 十 CRU L1-A | location:cf2fd473-25c6-4ae5-83c7-9d3d479bc8cf:a636d88c1e | SR-0880 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/lagrangepoints/childclouds/childcloud_s2_l1_01.socpak |
| 十 CRU L2-A | location:31aa09fe-9090-4bbf-9cb8-42d0cdc66cf0:84c7f9893a | SR-0445 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/lagrangepoints/childclouds/childcloud_s2_l2_01.socpak |
| 十 CRU L2-B | location:31aa09fe-9090-4bbf-9cb8-42d0cdc66cf0:84c7f9893a | SR-0595 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/lagrangepoints/childclouds/childcloud_s2_l2_02.socpak |
| 十 CRU L2-C | location:31aa09fe-9090-4bbf-9cb8-42d0cdc66cf0:84c7f9893a | SR-0367 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/lagrangepoints/childclouds/childcloud_s2_l2_03.socpak |
| 十 CRU L3-A | location:2083c403-4c40-4727-b392-49976c460028:41eab29a34 | SR-0085 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/lagrangepoints/childclouds/childcloud_s2_l3_01.socpak |
| 十 CRU L4-A | location:c67d1b8f-32ee-4fe1-8a66-bd1bfa04c5c0:3a62fcef9a | SR-0577 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/lagrangepoints/childclouds/childcloud_s2_l4_01.socpak |
| 十 CRU L5-A | location:ae123dcc-6258-4429-9d16-e39dac5a565b:f55f7fd802 | SR-0620 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/lagrangepoints/childclouds/childcloud_s2_l5_01.socpak |
| 赛琳 | location:b41a1bc9-5bca-489b-8273-de90f18ec60d:d171501f5d | SR-0711 | system-coordinate | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2a.socpak |
| 克利俄 | location:2a21d86f-ebf0-4052-a134-c414c9998592:44cce23500 | SR-0145 | system-coordinate | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton4b.socpak |
| 克利俄 | location:2a21d86f-ebf0-4052-a134-c414c9998592:44cce23500 | SR-0146 | system-coordinate | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton4b.socpak |
| 云歇避风港 | location:c15033ab-2eb3-4d6d-b882-0cb336e67ed8:ea4fb43409 | SR-0699 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/loc/flagship/stanton/orison/orison_cluster_hotel/orison_cluster_hotel_001.socpak |
| 结核地 | location:b41a1bc9-5bca-489b-8273-de90f18ec60d:d171501f5d | SR-0370 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton2a.socpak |
| 科瓦莱什配送中心 S1DC06 | location:551af60b-7727-4936-acc7-763d25d7a1de:2a485eb3f7 | SR-0341 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton1.socpak |
| 女巫结社 | location:f3fa9d13-3fdc-41f3-b5e5-25f0b74c0728:20ae1e496e | SR-0281 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton1a.socpak |
| 扬帆镇 | location:551af60b-7727-4936-acc7-763d25d7a1de:2a485eb3f7 | SR-0323 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton1.socpak |
| 戴玛尔 | location:e658b2b1-fae7-4945-89b8-b332f235d59b:c6625cc246 | SR-0884 | system-coordinate | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2b.socpak |
| 戴玛尔 | location:e658b2b1-fae7-4945-89b8-b332f235d59b:c6625cc246 | SR-0885 | system-coordinate | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2b.socpak |
| 迪金斯科研前哨站 | location:ee63a520-43df-4e1c-8af7-8b8df06b3dd2:9a28a1973b | SR-0424 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2c/outpost/rayari_cluster_001_frost_{abab3d3f-fd7b-4cc7-88e4-10c9d39827e8}.socpak |
| 德夫林废品回收站 | location:732dedf3-9530-4972-98ab-2fcae64669db:c0dbe62669 | SR-0686 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton4c.socpak |
| 秘事所 | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0009 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 顿洛山脉援助避难所 | location:e658b2b1-fae7-4945-89b8-b332f235d59b:c6625cc246 | SR-0465 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2b/outpost/em_shelter_002_sand_{6e24684e-250f-48fa-bbfd-632ef5ad19ab}.socpak |
| 杜普里工业制造设施 | location:551af60b-7727-4936-acc7-763d25d7a1de:2a485eb3f7 | SR-0862 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton1.socpak |
| 埃格平原援助避难所 | location:e658b2b1-fae7-4945-89b8-b332f235d59b:c6625cc246 | SR-0336 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2b/outpost/em_shelter_001_sand_{274de548-793d-4fe4-8d0b-17af08eabafc}.socpak |
| "别处" | location:452de0e6-e31d-4e2c-b249-1c4244cb713b:d6ae37e823 | SR-0376 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3a.socpak |
| 至高庭园 | location:c15033ab-2eb3-4d6d-b882-0cb336e67ed8:ea4fb43409 | SR-0074 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/loc/flagship/stanton/orison/orison_cluster_hotel/orison_cluster_hotel_002.socpak |
| 欧忒耳佩 | location:732dedf3-9530-4972-98ab-2fcae64669db:c0dbe62669 | SR-0471 | system-coordinate | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton4c.socpak |
| 埃弗勒斯空间站 | location:551af60b-7727-4936-acc7-763d25d7a1de:2a485eb3f7 | SR-0681 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/loc/mod/stanton/station/ser/reststop_ext/rs_ext_hur-leo1.socpak |
| 密谋地 | location:b41a1bc9-5bca-489b-8273-de90f18ec60d:d171501f5d | SR-0967 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton2a.socpak |
| 芬恩屋 | location:551af60b-7727-4936-acc7-763d25d7a1de:2a485eb3f7 | SR-0585 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton1.socpak |
| 弗拉纳根峪援助避难所 | location:b41a1bc9-5bca-489b-8273-de90f18ec60d:d171501f5d | SR-0790 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2a/outpost/em_shelter_001_dust_{04b9698e-8a0a-41d5-93a9-fd39d5a7bc94}.socpak |
| 加莱特家庭种植站 | location:b41a1bc9-5bca-489b-8273-de90f18ec60d:d171501f5d | SR-0797 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton2a/outpost/indy_farmer_001_dust_{5b634206-c05c-41a3-a966-66e220cc69a7}.socpak |
| 狂乱营地 | location:6f22b292-38d6-4429-b504-99b39514a2f8:306e355c28 | SR-0789 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton1c.socpak |
| 美好时光神庙 | location:d6f1ccd9-fbfb-4086-9608-8466ef2c1c93:f17dcda6c8 | SR-0129 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton3b.socpak |
| 灰猫斯坦顿I生产综合体-B | location:551af60b-7727-4936-acc7-763d25d7a1de:2a485eb3f7 | SR-0698 | entity-relative | 0.000e+0 | Data/ObjectContainers/PU/system/stanton/stanton1.socpak |
| 六角湾 | location:ee63a520-43df-4e1c-8af7-8b8df06b3dd2:9a28a1973b | SR-0571 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/station/motel/grimhex.socpak |
| HDMS-安德森站 | location:f8f07f5b-1c0e-47c9-aa50-46963065bf18:98e8b92cf4 | SR-0737 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton1b/outpost/hurdyn_cluster_003_sand_red_{15005fa9-44ee-42e4-a56b-ccd860c68b27}.socpak |
| HDMS-贝兹德克站 | location:f3fa9d13-3fdc-41f3-b5e5-25f0b74c0728:20ae1e496e | SR-0663 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton1a/outpost/hurdyn_cluster_001_sand_red_{f7c6fe12-a504-4aad-910f-cc9dd059b7e6}.socpak |
| HDMS-埃得蒙德站 | location:551af60b-7727-4936-acc7-763d25d7a1de:2a485eb3f7 | SR-0223 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton1/outpost/hurdyn_cluster_001_sand_red_{bda2afc9-17fb-4e0c-a5bd-a0707821b381}.socpak |
| HDMS-哈德利站 | location:551af60b-7727-4936-acc7-763d25d7a1de:2a485eb3f7 | SR-0728 | entity-relative | 0.000e+0 | Data/objectcontainers/pu/system/stanton/stanton1/outpost/hurdyn_cluster_004_sand_red_{1ce20f9c-67b4-4277-b1df-ce794f5a97e0}.socpak |

## 边界说明

- 位置吻合表示该场景根的位置可映射到星图记录的坐标框架，不代表根内所有几何已完整、朝向已核准或适合实时渲染。
- body-relative 使用唯一 UUID 或 parentId 指向的天体位置加场景根局部位置。entity-relative 使用对象 UUID 指向的父地点位置加场景根局部位置。UUID 若映射到不同位置的多个候选会标为歧义，不做自动选择。
- 四元数、场景根层级变换、模型 LOD、材质和可视效果仍须逐样本核验后才能接入地图。
- 同一对象可能有多个审计根引用，汇总对象数会去重，根引用数不会。

机器可读的完整根引用结果见同目录 `scene-root-coordinate-closure.json`。
