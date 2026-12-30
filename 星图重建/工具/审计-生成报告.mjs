// 由 星图资产审计清单.json 及容器摘要生成第一阶段中文审计报告。
// 用法: node 审计-生成报告.mjs
// 只读审计产物，不修改工作区星图数据、旧版脚本、本地资源或模型。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(here, '..', '..');
const auditDir = path.join(project, '星图重建', '审计');
const data = JSON.parse(fs.readFileSync(path.join(auditDir, '星图资产审计清单.json'), 'utf8'));
const summaryIndex = JSON.parse(fs.readFileSync(path.join(auditDir, '容器摘要索引.json'), 'utf8'));
const { summary: S, items, sceneRoots, unmatchedSceneRoots } = data;
const C = S.coverage;
const R = S.sceneRoots;
const K = S.containers;
const B = S.bodyMeshes;

const fmt = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('en-US'));
const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : '—');
const CN = {
  geometry_linked: '容器已读且有放置',
  geometry_partial: '部分已读 / 部分有放置',
  geometry_empty: '容器已读但 0 放置',
  geometry_timeout: '容器读取超时',
  container_missing: '目标容器缺失',
  geometry_error: '容器读取错误',
  no_container_reference: '场景根无容器引用',
  no_scene_root: '有记录但无场景根',
  record_missing: '无 StarMapObject 记录',
  no_uuid: '无 UUID',
};
const label = (s) => CN[s] ?? S.statusLabels?.[s] ?? s;
const kindLabel = { location: '地点', celestial: '天体', jumpPoint: '跳跃点' };
const SYSTEM_ORDER = ['STANTON', 'PYRO', 'NYX'];
const statusOrder = S.statusOrder ?? Object.keys(CN);
const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
const table = (headers, rows) => [
  `| ${headers.map(cell).join(' | ')} |`,
  `| ${headers.map(() => '---').join(' | ')} |`,
  ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`),
].join('\n');
const nonZeroStatuses = (row, order = statusOrder) => order.filter((s) => (row[s] ?? 0) > 0).map((s) => `${label(s)} ${fmt(row[s])}`).join('；') || '—';
const statusColumn = (row, s) => (row[s] ? fmt(row[s]) : '0');
const rootById = new Map(sceneRoots.map((r) => [r.rootId, r]));
const tail = (p, n = 1) => (p ? String(p).split('/').slice(-n).join('/') : '—');
const shortContainer = (p) => String(p ?? '').replace(/^Data\/objectcontainers\//i, '');
const uniq = (a) => [...new Set(a)];
const findLoc = (name) => items.find((i) => i.kind === 'location' && i.name === name);
const findCel = (name) => items.find((i) => i.kind === 'celestial' && i.name === name);
const byPrefix = (id) => items.find((i) => i.auditId.startsWith(id));
const primaryRootsOf = (it) => (it?.primarySceneRootIds ?? []).map((id) => rootById.get(id)).filter(Boolean);
const rootDesc = (it) => {
  const roots = primaryRootsOf(it);
  if (!roots.length) return '—';
  return roots.map((r) => `${r.rootId} · ${r.class}${r.ownContainer ? `（own \`${tail(r.ownContainer)}\`）` : `（${r.childCount} 个子容器）`}`).join('；');
};
const directDesc = (it) => {
  const ev = it?.modelEvidence;
  if (!ev) return '—';
  return ev.directContainers.map((d) => `\`${tail(d.container, 2)}\`（${CN[d.status] ?? d.status}）`).join('、');
};
const modelSummary = (it) => {
  const ev = it?.modelEvidence;
  if (!ev) return '—';
  return `${fmt(ev.placementTotal)} / ${fmt(ev.distinctModelPaths)}（资产 ${fmt(ev.assetModelPaths)}，内嵌 Brush ${fmt(ev.embeddedBrushPaths)}）`;
};
const containerSummaryFor = (container) => {
  const entry = summaryIndex.items?.[container.toLowerCase()];
  if (!entry || entry.status !== 'complete' || !entry.file) return null;
  try { return JSON.parse(fs.readFileSync(path.join(auditDir, entry.file), 'utf8')); } catch { return null; }
};
const auditTime = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'long', timeStyle: 'medium' }).format(new Date(S.auditedAt));
const L = [];
const p = (...xs) => L.push(...xs);

p('# 星图功能重建 · 第一阶段：资产与对象关联审计报告', '');
p(`- 审计时间：${auditTime}（Asia/Shanghai；审计产物时间戳 \`${S.auditedAt}\`）`);
p(`- 星图数据版本：\`${S.sourceVersion}\`，系统范围：STANTON / PYRO / NYX`);
p(`- 本地资源目录：\`${S.sources.extractedRoot}\``);
p('- 交付性质：方案第 1 步“星图模型、材质、贴图、场景引用和坐标的审计清单”。本阶段**不修改旧版星图、不生成或替换任何星图模型、不切换入口**。', '');
p('> **阅读约定**：本报告把“星图记录中的几何路径”“场景容器里确实有模型放置”“天体本体网格”严格分开。下文的“已到模型层”仅指该对象的直接目标容器已读完且至少有一条模型放置，**不等于**已经确认站体外壳或天体本体模型、也不等于已经完成减面或可渲染。', '');

// ---------- 一、结论 ----------
const withRec = C.withDataForgeRecord, totalRows = C.totalObjects, withRoot = C.withSceneRoot;
const byKind = (kind) => C.statusCountsByKind[kind] ?? {};
const rowOf = (kind, type) => C.typeMatrix.find((r) => r.kind === kind && r.type === type);
const rb = C.recordBreakdown;
const outposts = rowOf('location', 'Outpost');
const stat = (s) => fmt(C.statusCountsAll[s] ?? 0);
const kindStat = (k, s) => fmt(byKind(k)[s] ?? 0);
p('## 一、结论摘要', '');
p('**阶段判定：场景设施侧已经形成可复核的 `UUID → 场景根 → 容器 → 模型放置` 链路；星体本体侧尚未形成 `UUID → 模型` 闭环。建议“有条件继续”：可对证据最完整的设施做受控试点，但不能按 1,804 个地点 / 123 个天体现状批量生成。**', '');
p(`1. **A｜星图记录闭环**：工作区 ${fmt(totalRows)} 条对象行中 ${fmt(withRec)} 条命中 DataForge \`StarMapObject.__ref\`（${pct(withRec, totalRows)}）。地点 ${fmt(rb.location.withRecord)}/${fmt(rb.location.rows)} 行有记录（${fmt(rb.location.withoutUuid)} 行无 UUID），天体 ${fmt(rb.celestial.withRecord)}/${fmt(rb.celestial.total)}（NYX 派生区域 \`QV_EXTRACTION\` 无标准 UUID），跳跃点 ${fmt(rb.jumpPoint.withRecord)}/${fmt(rb.jumpPoint.total)}。共索引 ${fmt(S.records.rawRecords)} 条 \`StarMapObject\`；其中 ${fmt(C.recordsAll.notInWorkspace)} 个 UUID 未进入当前工作区（模板、活动、私有采矿点等，属于范围外记录，不是审计遗漏）。`);
p(`2. **B｜场景根闭环**：全量解析 10,698 个 \`.socpak\`、37,637 个根级实体，得到 ${fmt(R.totalWithStarMapRecord)} 个带 \`starMapRecord\` 的根、${fmt(R.uniqueStarMapRecord)} 个唯一 UUID；其中 ${fmt(R.matchedWorkspaceRoots)} 个根对应工作区的 ${fmt(C.uniqueUuidsWithSceneRoot)} 个唯一 UUID。另有 ${fmt(R.unmatchedWorkspaceRoots)} 个根（${fmt(R.unmatchedWorkspaceUniqueStarMapRecord)} 个唯一 UUID）不在当前工作区，单独列出。按对象行统计，有场景根 ${fmt(withRoot)} 行；无场景根 ${stat('no_scene_root')} 行，其中地点 ${kindStat('location', 'no_scene_root')}、天体 ${kindStat('celestial', 'no_scene_root')}、跳跃点 ${kindStat('jumpPoint', 'no_scene_root')}。`);
p(`3. **C｜容器→模型放置**：被根引用的 ${fmt(K.totalReferenced)} 个容器中，${fmt(K.complete)} 个已成功读取，${fmt(K.missing)} 个不存在、${fmt(K.timeout)} 个超时；已读容器中 ${fmt(K.completeWithGeometry)} 个有放置、${fmt(K.completeZeroGeometry)} 个为 0 放置。已读容器合计 ${fmt(K.placementTotal)} 条放置，去重后 ${fmt(K.uniqueAllModels)} 条模型路径（普通资产 ${fmt(K.uniqueAssetModels)}，嵌入式 Brush ${fmt(K.uniqueEmbeddedBrushModels)}）；另有 ${fmt(K.assetModelMissingCount)} 条普通资产路径在 \`Data/\` 下找不到文件，${fmt(K.warningTotal)} 条容器读取告警。`);
p(`4. **D｜天体本体网格**：真正由原生模型加载器探测到且位于对应天体目录的候选只有 ${fmt(B.candidateProbed)} 个——${B.candidateNames.join('、')}；**按 UUID 闭环的本体候选为 ${fmt(B.bodyMeshCandidateClosedByUuid ?? 0)} 个**。${fmt(B.notLocated)} 个 PLANET/SATELLITE/STAR 尚未定位本体网格（PLANET ${fmt(B.notLocatedByType?.PLANET ?? 0)}、SATELLITE ${fmt(B.notLocatedByType?.SATELLITE ?? 0)}、STAR ${fmt(B.notLocatedByType?.STAR ?? 0)}）；三颗恒星的场景容器都是无 \`.soc\` 的空轨道容器；另有 ${fmt(B.regionNotSingleMesh)} 个区域型天体/ASTEROID 不按单一网格处理。`);
p('5. **旧产物**：既有 20 个哈希名 GLB 与 3 个 rebuild-preview GLB 全部是单网格、零贴图、零图片，材质名为 `quantum_travel_icon_*`、`base`、`default`、`glow_*` 等；与星图记录中全部 30 个 UI 标记/全息球路径相互印证。它们**不进入场景模型清单**，详见《既有GLB复核.json》。');
p(`6. **设施侧的可继续性**：${fmt(outposts?.total ?? 0)} 条 \`Outpost\` 行中 ${fmt(outposts?.geometry_linked ?? 0)} 条到达“有放置”、${fmt(outposts?.geometry_partial ?? 0)} 条部分（Checkmate Clinic 缺一个模块）；这一层已可按 UUID 回查到场景容器和放置统计，但容器内容大量混入内景、灯光、楼梯、管线与货架，**必须做外壳筛选与模块归并后才能进入重建试点**。`, '');

p('### 建议的下一步边界', '');
p('- **可先做**：按本清单筛选 `geometry_linked`、主层为 PU、直接目标容器全部读取且模块清晰的代表性设施（如 Everus Harbor、Attritus OLP/PAF 等），做“按放置变换抽取模块 + 筛除外壳之外的内景/装饰”的小范围试导出与人工复核。');
p(`- **不可直接做**：把 ${stat('geometry_linked')} 条“有放置”的行当作 ${stat('geometry_linked')} 个已确认站体模型直接减面；把 EA 根/系统容器当行星网格；把 UI 全息球或旧 GLB 填进星体；把 \`starMapGeomPath\` 当实际模型路径。`);
p(`- **必须先补证**：星体本体（尤其 Hurston、ArcCorp、microTech、三颗恒星及 ${fmt(B.notLocated)} 个未定位的天体）、跳跃点场景、${fmt(R.unmatchedWorkspaceRoots)} 个未匹配场景根、${fmt(items.filter((i) => i.kind === 'location' && i.overallStatus === 'no_scene_root').length)} 个无根地点、${fmt(K.missing)} 个缺失容器、${fmt(K.timeout)} 个超时容器以及 ${fmt(K.assetModelMissingCount)} 条缺失资产路径。`, '');

// ---------- 二、范围与来源 ----------
p('## 二、数据源、范围与可复现输入', '');
p('### 2.1 输入与原始数量', '');
p(table(['数据源 / 产物', '位置或路径', '本阶段核实到的事实'], [
  ['工作区星图数据', '`星图数据/locations-index.json`、`星图数据/系统/{STANTON,PYRO,NYX}.json`、`galaxy.json`', `1,804 条地点行（806/293/705）、123 个天体（52/46/25）、16 条系统跳跃点（3/7/6）、1,198 个唯一地点 UUID；地点行按 instanceId 与系统 JSON 逐项核对，字段/坐标一致；18 行无 UUID，11 组/599 行共享 UUID。`],
  ['DataForge 全量导出', '`D:\\StarCitizen_P4K_Extract_2026-12-27\\starmap-rebuild-work\\libs\\foundry\\records`', '由 `Game2.dcb`（356,906,895B）经 unforge 导出 66,770 个 XML、222 个类别；`starmap` 2,138 个（2,133 个 `StarMapObject` + 5 个辅助根），`entities` 28,665 个。'],
  ['场景容器扫描', '`extracted/Data/ObjectContainers/**/*.socpak`', '10,698 个 `.socpak` 的 manifest 全部解析，根级实体 37,637，带 `starMapRecord` 的根 979，解析失败 0；容器清单见《容器清单.json》。'],
  ['容器摘要读取', `\`extracted/Data/...\` 中被根引用的 ${fmt(K.totalReferenced)} 个容器`, `${fmt(K.complete)} 完成、${fmt(K.missing)} 缺失、${fmt(K.timeout)} 超时、${fmt((K.error ?? 0) + (K.pending ?? 0))} 错误/待处理；${fmt(K.completeWithGeometry)} 个有放置、${fmt(K.completeZeroGeometry)} 个已读但 0 放置；共 ${fmt(K.placementTotal)} 条放置；详见《容器摘要索引.json》与《容器模型汇总.csv》。`],
  ['原生模型探针', '`D:\\cargo-grid-research\\inspect\\bin\\Debug\\net10.0\\inspect.dll` + unp4k.archive ModelLoader', '仅探测了 4 个 Stanton 星体本体 `.cgf`（Crusader、Daymar、Cellin、Yela）；均为直接文件加载结果，不含贴图导出/减面，不代表已完成绑定。'],
  ['旧 GLB 复核', '`星图重建/模型/` 20 个 + `星图模型/rebuild-preview/` 3 个', '均单 node/单 mesh、0 textures/0 images；材质为 UI 标记名；无生成脚本/清单可追溯；详见《既有GLB复核.json》。'],
], []));

p('### 2.2 星图记录里的“模型路径”不是场景模型', '');
p(`星图记录索引命中 2,133 个 \`StarMapObject\`；其中 2,126 条带 \`starMapGeomPath\`，共 30 个不同字面路径，**去重检查后 100% 是 \`Objects/UI/Starmap/**\` 标记/站点图标、\`Objects/UI/holo/.../ui_hs_planetary_sphere*.cgf\` 全息球或 \`quantum_travel / landingzone / general / distress / youarehere\` 等 UI 图标**。它们的 \`starMapMaterialPath\` 也落在 UI/Starmap 材质目录。典型对照如下：`, '');
const uiExamples = [
  findLoc('Everus Harbor'),
  findLoc('Attritus OLP'),
  findLoc('Daymar'),
  findCel('Stanton'),
].filter(Boolean);
p(table(['对象', 'StarMapObject 记录', 'starMapGeomPath（UI）', 'starMapMaterialPath（UI）'], uiExamples.map((it) => [
  `${it.name}${it.nameZh ? `（${it.nameZh}）` : ''}`,
  `\`${it.record?.recordPath ?? '—'}\``,
  `\`${it.record?.starMapGeomPath ?? '—'}\``,
  `\`${it.record?.starMapMaterialPath ?? '—'}\``,
])), '');
p(`> 结论：这些路径只能作为“该对象在星图中如何被 UI 展示”的线索，**不能**作为第 2 步的站体/星体场景模型来源。旧版 23 个 GLB 无贴图、单网格且材质为 UI 标记名，也与这一结论一致；由于没有生成脚本，本阶段只做 GLB 结构/材质级复核，未声称逐字节复现其来源。`, '');

// ---------- 三、审计口径 ----------
p('## 三、审计口径：A / B / C / D 四层，不混为一谈', '');
p(table(['层级', '回答的问题', '判定证据', '不构成 / 边界'], [
  ['A 星图记录闭环', '工作区对象能否按 UUID 找到 DataForge 星图记录？', '`workspace.uuid === StarMapObject.__ref`；location/ celestial/ jumpPoint 分别核对。', 'A 闭环只证明“星图定义存在”；不证明实体、场景或模型存在。'],
  ['B 场景根闭环', '该 UUID 是否出现在 .socpak manifest 根级实体的 `starMapRecord` 上？', '`starMapRecord === workspace.uuid`；只取根级 `<ChildObjectContainers><Child starMapRecord="...">`；同 UUID 多根时报告全部根，并按 `PU > EA > OTHER` 选择“主用根”。', 'EA 根多为环境/区域全局容器；EA 根的位置/朝向不能当设施实例坐标。根多不等于模型多。'],
  ['C 容器→模型放置', '主用根指向的容器里实际有哪些模型放置？', '有 `own Name` 的根以 own 容器为直接目标；无 own Name 的根以全部子容器为直接目标；有 own 的根的 children 只作关联目标。对每个直接目标调用 `ObjectContainer.Read`（`IncludeChildren=true`，递归读取内部子容器，最多 8 层），再汇总路径、放置数、材质覆盖、告警。', '“有放置”只表示该直接目标容器已成功读取且 PlacementCount>0；不等于外壳筛选完成、不等于内景被剔除、不等于每个放置都有可加载的外部资产；`//Brush/` 与 `objectcontainers/` 路径是嵌入 Brush，不是 `Data/` 下独立模型。'],
  ['D 天体本体网格', '除场景容器外，是否已经按 UUID 确认星体本体的原生网格？', '独立于容器：检查对应天体目录中的 `.cgf/.cgfm`，用原生 ModelLoader 实际加载打印 BOUNDS/triangles/nodes；并核对 DataForge starmap/系统/模板记录是否直接引用该模型。', '当前 4 个只有“命名目录对应 + 可加载”的候选，DataForge 记录没有直接模型引用；不能把候选或 UI 全息球/EA 容器称为已闭环本体。'],
], []));

p('### 3.1 状态枚举（审计对象行）', '');
p(table(['状态代码', '本报告含义'], statusOrder.map((s) => [`\`${s}\``, label(s)])), '');
p('> 行统计包含地点、天体、跳跃点三类；同一 UUID 可能同时出现在地点行与天体行（例如卫星/行星既有地点行又有 `celestialObjects` 行），因此**行数 > 唯一 UUID 数**。`uniqueStatusCounts` 以 UUID 首次出现去重，用于避免重复计数。', '');

// ---------- 四、覆盖 ----------
p('## 四、覆盖总览', '');
p('### 4.1 按对象行看的闭环漏斗', '');
const kindOrder = [['location', '地点'], ['celestial', '天体'], ['jumpPoint', '跳跃点']];
const totalSc = C.statusCountsAll;
const funnelRows = kindOrder.map(([k, lab]) => {
  const arr = items.filter((i) => i.kind === k);
  const sc = byKind(k);
  return [lab, fmt(arr.length), fmt(arr.filter((i) => i.uuid).length), fmt(arr.filter((i) => i.record).length), fmt(arr.filter((i) => i.sceneRootIds.length > 0).length),
    fmt(sc.geometry_linked ?? 0), fmt(sc.geometry_partial ?? 0), fmt(sc.geometry_empty ?? 0), fmt(sc.geometry_timeout ?? 0), fmt(sc.no_scene_root ?? 0), fmt(sc.no_uuid ?? 0)];
});
funnelRows.push(['合计', fmt(totalRows), fmt(C.withOrWithoutUuid.withUuid), fmt(C.withDataForgeRecord), fmt(C.withSceneRoot),
  fmt(totalSc.geometry_linked ?? 0), fmt(totalSc.geometry_partial ?? 0), fmt(totalSc.geometry_empty ?? 0), fmt(totalSc.geometry_timeout ?? 0), fmt(totalSc.no_scene_root ?? 0), fmt(totalSc.no_uuid ?? 0)]);
p(table(['对象类别', '行数', '有 UUID', '命中 StarMapObject', '有场景根', '有放置', '部分', '空容器', '超时', '无场景根', '无 UUID'], funnelRows), '');
p(`- **A**：${fmt(C.withDataForgeRecord)}/${fmt(totalRows)}（${pct(C.withDataForgeRecord, totalRows)}）有记录；无记录状态 \`record_missing\` 为 ${fmt(totalSc.record_missing ?? 0)}（NYX 派生记录不再被误判为缺记录，应归入无 UUID）。`);
p(`- **B**：${fmt(C.withSceneRoot)}/${fmt(totalRows)}（${pct(C.withSceneRoot, totalRows)}）行有场景根；${fmt(totalSc.no_scene_root)} 行没有映射到任何带 \`starMapRecord\` 的根。`);
p(`- **C**：${fmt(totalSc.geometry_linked)} 行到“容器已读且有放置”（${pct(totalSc.geometry_linked, totalRows)}）；另有 ${fmt(totalSc.geometry_partial)} 行部分、${fmt(totalSc.geometry_empty)} 行已读但 0 放置、${fmt(totalSc.geometry_timeout)} 行超时。`);
p(`- 若去掉无 UUID 的行作为分母，A 的记录命中为 ${fmt(withRec)}/${fmt(totalRows - (totalSc.no_uuid ?? 0))} = ${pct(withRec, totalRows - (totalSc.no_uuid ?? 0))}；B 的有场景根为 ${fmt(withRoot)}/${fmt(totalRows - (totalSc.no_uuid ?? 0))} = ${pct(withRoot, totalRows - (totalSc.no_uuid ?? 0))}。两种口径都保留，避免把 19 行无 UUID 误算成记录失效。`, '');

p('### 4.2 对象行 vs 唯一对象', '');
const u = C.uniqueStatusCounts;
p(table(['口径', '数量', '有放置', '部分', '空容器', '超时', '无场景根', '无 UUID/无记录说明'], [
  ['对象行（1,943）', fmt(totalRows), fmt(totalSc.geometry_linked ?? 0), fmt(totalSc.geometry_partial ?? 0), fmt(totalSc.geometry_empty ?? 0), fmt(totalSc.geometry_timeout ?? 0), fmt(totalSc.no_scene_root ?? 0), `no_uuid ${fmt(totalSc.no_uuid ?? 0)}；record_missing ${fmt(totalSc.record_missing ?? 0)}`],
  ['唯一 UUID', fmt(u.total), fmt(u.geometry_linked ?? 0), fmt(u.geometry_partial ?? 0), fmt(u.geometry_empty ?? 0), fmt(u.geometry_timeout ?? 0), fmt(u.no_scene_root ?? 0), `有记录 ${fmt(C.uniqueUuidsWithRecord)}；有场景根 ${fmt(C.uniqueUuidsWithSceneRoot)}`],
]), '');
p(`> 唯一 UUID 口径下，${fmt(u.geometry_linked)}/${fmt(u.total)}（${pct(u.geometry_linked, u.total)}）到达“有放置”；同时有 ${fmt(u.no_scene_root)} 个唯一 UUID（${pct(u.no_scene_root, u.total)}）完全没有场景根。两条结论必须并列阅读。`, '');

p('### 4.3 按系统 × 对象类别', '');
const sysRows = [...C.systemKindMatrix].sort((a, b) => SYSTEM_ORDER.indexOf(a.system) - SYSTEM_ORDER.indexOf(b.system) || kindOrder.findIndex(([k]) => k === a.kind) - kindOrder.findIndex(([k]) => k === b.kind));
const statusCols = ['geometry_linked', 'geometry_partial', 'geometry_empty', 'geometry_timeout', 'no_scene_root', 'no_uuid'];
const sysTableRows = sysRows.map((r) => [r.system, kindLabel[r.kind] ?? r.kind, fmt(r.total), fmt(r.geometry_linked ?? 0), fmt(r.geometry_partial ?? 0), fmt(r.geometry_empty ?? 0), fmt(r.geometry_timeout ?? 0), fmt(r.no_scene_root ?? 0), fmt(r.no_uuid ?? 0), fmt(r.total - statusCols.reduce((a, s) => a + (r[s] ?? 0), 0))]);
const sumSys = (s) => sysRows.reduce((a, r) => a + (r[s] ?? 0), 0);
sysTableRows.push(['合计', '—', fmt(sumSys('total')), fmt(sumSys('geometry_linked')), fmt(sumSys('geometry_partial')), fmt(sumSys('geometry_empty')), fmt(sumSys('geometry_timeout')), fmt(sumSys('no_scene_root')), fmt(sumSys('no_uuid')), fmt(sumSys('total') - statusCols.reduce((a, s) => a + sumSys(s), 0))]);
p(table(['系统', '类别', '行数', '有放置', '部分', '空容器', '超时', '无场景根', '无 UUID', '其他'], sysTableRows), '');
const sysLoc = (system) => C.systemKindMatrix.find((r) => r.system === system && r.kind === 'location') ?? {};
p(`**读法**：STANTON 的设施覆盖最好（${fmt(sysLoc('STANTON').total)} 条地点中 ${fmt(sysLoc('STANTON').geometry_linked ?? 0)} 条有放置）；PYRO 的 ${fmt(sysLoc('PYRO').total)} 条地点中 ${fmt(sysLoc('PYRO').geometry_linked ?? 0)} 条有放置、${fmt(sysLoc('PYRO').no_scene_root ?? 0)} 条无场景根；NYX 的 ${fmt(sysLoc('NYX').total)} 条地点中 ${fmt(sysLoc('NYX').geometry_linked ?? 0)} 条有放置、${fmt(sysLoc('NYX').no_scene_root ?? 0)} 条无场景根。三颗恒星所在的天体行都是“已读但 0 放置”。`, '');

p('### 4.4 按类型看的闭环状态', '');
for (const [kind, heading] of [['location', '地点行'], ['celestial', '天体行'], ['jumpPoint', '跳跃点行']]) {
  const rows = C.typeMatrix.filter((r) => r.kind === kind).sort((a, b) => b.total - a.total);
  if (!rows.length) continue;
  p(`**${heading}**`, '');
  p(table(['类型', '行数', '状态分布'], rows.map((r) => [r.type, fmt(r.total), nonZeroStatuses(r)])), '');
}
p('**重点**：', '');
const ot = rowOf('location', 'Outpost');
p(`- \`Outpost\` ${fmt(ot?.total ?? 0)} 行：${fmt(ot?.geometry_linked ?? 0)} 行“容器已读且有放置”，${fmt(ot?.geometry_partial ?? 0)} 行部分（PYRO / Checkmate Clinic 缺一个模块容器）；未出现无场景根的 Outpost。`);
const ast = rowOf('location', 'Asteroid'), astq = rowOf('location', 'Asteroid_ValidQT');
p(`- \`Asteroid\` ${fmt(ast?.total ?? 0)} 行：${fmt(ast?.geometry_linked ?? 0)} 行有放置、${fmt(ast?.no_scene_root ?? 0)} 行无场景根；\`Asteroid_ValidQT\` ${fmt(astq?.total ?? 0)} 行：${fmt(astq?.geometry_linked ?? 0)} 行有放置、${fmt(astq?.no_scene_root ?? 0)} 行无场景根。小行星区域是“多实例/区域型资产”，不能用单一球体或单一 GLB 概括。`);
const poi = rowOf('location', 'PointOfInterest');
p(`- \`PointOfInterest\` ${fmt(poi?.total ?? 0)} 行：${fmt(poi?.geometry_linked ?? 0)} 行有放置、${fmt(poi?.geometry_empty ?? 0)} 行空容器（Stanton 的 Bevic Convention Center 与两行 Vision Center）；这 ${fmt(poi?.geometry_empty ?? 0)} 行的容器已成功读取但 0 放置，不是读取失败。`);
const jp = rowOf('jumpPoint', 'JUMPPOINT');
p(`- 跳跃点 ${fmt(jp?.total ?? 0)} 行全部 \`no_scene_root\`；记录中的几何路径是 \`general_icon_1_b.cgf\` 图标，不是跳跃点场景模型。`);
const mm = rowOf('celestial', 'MANMADE'), pl = rowOf('celestial', 'PLANET'), sat = rowOf('celestial', 'SATELLITE'), st = rowOf('celestial', 'STAR');
p(`- MANMADE 天体 ${fmt(mm?.total ?? 0)} 只中 ${fmt(mm?.geometry_linked ?? 0)} 有放置、${fmt(mm?.no_scene_root ?? 0)} 无场景根；PLANET ${fmt(pl?.total ?? 0)} 只中 ${fmt(pl?.geometry_linked ?? 0)} 有放置、${fmt(pl?.geometry_partial ?? 0)} 部分、${fmt(pl?.no_scene_root ?? 0)} 无场景根；SATELLITE ${fmt(sat?.total ?? 0)} 只中 ${fmt(sat?.geometry_linked ?? 0)} 有放置、${fmt(sat?.no_scene_root ?? 0)} 无场景根；STAR ${fmt(st?.total ?? 0)} 只全部空容器。`, '');

// ---------- 五、场景根与容器 ----------
p('## 五、场景根与容器：证据是怎么接起来的', '');
p('### 5.1 场景根统计', '');
p(table(['指标', '数值'], [
  ['全库 .socpak 扫描 / 解析', `10,698 / 10,698（failures 0）`],
  ['根级实体总数', '37,637'],
  ['带 `starMapRecord` 的根 / 唯一 UUID', `${fmt(R.totalWithStarMapRecord)} / ${fmt(R.uniqueStarMapRecord)}`],
  ['同 UUID 多根组 / 涉及根数', `${fmt(R.multiRootUuidGroups)} 组 / ${fmt(R.rootsInMultiRootGroups)} 根`],
  ['匹配当前工作区的根 / 唯一 UUID', `${fmt(R.matchedWorkspaceRoots)} / ${fmt(C.uniqueUuidsWithSceneRoot)}`],
  ['不在当前工作区的根 / 唯一 UUID', `${fmt(R.unmatchedWorkspaceRoots)} / ${fmt(R.unmatchedWorkspaceUniqueStarMapRecord)}`],
  ['根层分布', `PU ${fmt(R.byLayer.PU ?? 0)}；EA ${fmt(R.byLayer.EA ?? 0)}${R.byLayer.OTHER ? `；OTHER ${fmt(R.byLayer.OTHER)}` : ''}`],
  ['有 own 容器的根 / 无 own 的根', `${fmt(R.ownNameRoots)} / ${fmt(R.noOwnNameRoots)}`],
  ['子容器引用总数 / 唯一子容器名', `${fmt(R.childRefTotal)} / ${fmt(R.childRefUniqueContainers)}`],
  ['被根/子引用到的唯一目标容器', fmt(R.rootReferencedUniqueContainers)],
  ['主用根数', fmt(R.primaryRootsUsed)],
  ['根类 GUID → DataForge EntityClass 映射', `${fmt(R.classGuidMapped)} / ${fmt(R.totalWithStarMapRecord)}（未映射 ${fmt(R.classGuidUnmapped)}）`],
  ['主层（按行）', nonZeroStatuses(C.primaryLayerByRow, Object.keys(C.primaryLayerByRow))],
  ['主层（按唯一 UUID）', nonZeroStatuses(C.primaryLayerByUniqueUuid, Object.keys(C.primaryLayerByUniqueUuid))],
], []));
p('');
p('**根类分布**：', '');
p(table(['根类', '根数'], Object.entries(R.byClass).sort((a, b) => b[1] - a[1]).map(([k, v]) => [`\`${k}\``, fmt(v)])), '');
p(`- **为什么分 PU 与 EA**：PU 根是地点/设施的主绑定层；EA 根多为环境/区域全局容器（例如 Stanton 星的 20 个 EA global 根、Daymar 的 2 个 EA 根）。主用根优先 PU；只有不存在 PU 根时才使用 EA。`);
p(`- **未匹配工作区的 68 个根**（唯一 UUID 51 个）：PU 67、EA 1；根类为 \`RastarLocationEntity\` 14、\`LocationObjectContainer\` 53、\`ObjectContainerModifier\` 1。它们完整保留在 JSON 的 \`unmatchedSceneRoots\` 中，不参与当前工作区对象的状态统计，也未被强行指派给相近地点。示例：`);
const unmatchedExamples = unmatchedSceneRoots.slice(0, 6).map((r) => `\`${r.entityName || r.guid || '—'}\`（${r.class || '—'}，\`${shortContainer(r.socpak)}\`）`);
p(`  ${unmatchedExamples.join('；')}。`, '');

p('### 5.2 容器读取覆盖与体量', '');
p(table(['指标', '数值'], [
  ['被引用目标容器', fmt(K.totalReferenced)],
  ['已读完成', `${fmt(K.complete)}（${pct(K.complete, K.totalReferenced)}）`],
  ['缺失 / 超时 / 错误 / 待读', `${fmt(K.missing)} / ${fmt(K.timeout)} / ${fmt(K.error)} / ${fmt(K.pending)}`],
  ['已读且有放置 / 已读但 0 放置', `${fmt(K.completeWithGeometry)} / ${fmt(K.completeZeroGeometry)}`],
  ['放置总数（按容器文件汇总）', fmt(K.placementTotal)],
  ['其中 Brush / Entity 放置', `${fmt(K.brushPlacementTotal)} / ${fmt(K.entityPlacementTotal)}`],
  ['未归属到模型的放置数', fmt(K.unattributedPlacements)],
  ['唯一模型路径（全部 / 资产 / 嵌入 Brush）', `${fmt(K.uniqueAllModels)} / ${fmt(K.uniqueAssetModels)} / ${fmt(K.uniqueEmbeddedBrushModels)}`],
  ['普通资产路径缺失数', fmt(K.assetModelMissingCount)],
  ['容器告警总数', fmt(K.warningTotal)],
  ['被引用但未索引 / 已索引但未被引用', `${fmt(K.referencedNotIndexed ?? 0)} / ${fmt(K.indexedNotReferenced ?? 0)}`],
], []));
p('');
p('**体量最大的 15 个已读容器**（`Data/objectcontainers/` 前缀省略；数字为容器摘要返回值，含递归子容器）：', '');
p(table(['容器', '放置数', '唯一模型路径', 'Brush 放置', 'Entity 放置', '告警'], (K.topContainers ?? []).map((c) => [
  `\`${shortContainer(c.container)}\``, fmt(c.placementCount), fmt(c.distinctModels), fmt(c.brushPlacements), fmt(c.entityPlacements), fmt(c.warningCount),
])), '');
p('> 同一个场景可能由多个容器文件表达（例如 `rs_ext_pyro2_l4` 与 `lagrangepoints/pyro2_l4` 汇总值相同），上表的放置数按“被引用到的容器文件”相加，**不是去重后的渲染实例数**。此外，`ReadSummary` 以 `IncludeChildren=true` 读取，容器统计可能包含其递归引用的子容器；后续做真实实例化/去重必须从放置变换重新计算，不能直接拿本表相加当最终三角面数或实例数。', '');

p('### 5.3 告警、缺失与已知盲区', '');
const wb = K.warningBuckets ?? {};
if (wb.noSoc) {
  p(table(['告警桶（按每个容器首条告警归类）', '容器数', '告警条数', '解释'], [
    ['`no .soc`', fmt(wb.noSoc?.containers), fmt(wb.noSoc?.warnings), '容器只有 manifest / 空壳 prefab，没有可读的 `.soc`；星体空轨道容器也落在此类。'],
    ['`child container not found`', fmt(wb.childContainerNotFound?.containers), fmt(wb.childContainerNotFound?.warnings), 'manifest 中 streaming 根的空 name 子项或命名 external 子项未找到；相关 RastarLocationEntity 已作为独立根登记。'],
    ['`unknown kind`', fmt(wb.unknownPlacementKind?.containers), fmt(wb.unknownPlacementKind?.warnings), '容器中有未知类型的放置未读，汇总可能低估。'],
    ['其他', fmt(wb.other?.containers), fmt(wb.other?.warnings), '未归入以上三类的告警。'],
  ]), '');
  p(`- \`unknown kind\` 仅涉及 Levski 相关容器：${(K.unknownPlacementKindContainers ?? []).map((c) => `\`${shortContainer(c)}\``).join('、')}。因此 Levski 的放置/模型合计可能偏低，**不能把 Levski 当前统计当作完整模型集**。`);
}
p(`- \`已读但 0 放置\` 的 ${fmt(K.completeZeroGeometry)} 个容器是“成功读取且没有放置”，不等同于“读取失败”，也不等同于“该对象没有模型”；例如一些容器只承载引用关系，真正的几何在其子容器或其他模块。`);
p(`- ${fmt(K.missing)} 个缺失容器（路径中的目标容器在本地资源目录中不存在）：`);
for (const c of K.missingContainers ?? []) p(`  - \`${c}\``);
if ((K.timeoutContainers ?? []).length) {
  p(`- ${fmt(K.timeout)} 个超时容器（最终索引口径）：`);
  for (const c of K.timeoutContainers ?? []) p(`  - \`${c}\``);
} else {
  p('- 超时容器：0。初次 30 秒并发运行时超时的 5 个容器（`orison_all`、`stanton1`–`stanton4`）已全部用 180 秒顺序重试完成，最终索引无超时。', '');
}
p(`- ${fmt(K.assetModelMissingCount)} 条普通资产路径在 \`Data/\` 下不存在；按前缀统计如下：`, '');
const prefixRows = Object.entries(K.assetModelMissingByPrefix ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => [`\`${k}\``, fmt(v)]);
if (prefixRows.length) p(table(['缺失路径前缀（前 3 段）', '路径数'], prefixRows), '');
p('  示例：' + (K.assetModelMissingSample ?? []).slice(0, 6).map((x) => `\`${x}\``).join('；') + `。这些多为 \`_dmg_a.cgf\` 损坏态、行星植被/地质、设施内部件；完整 ${fmt(K.assetModelMissingCount)} 条在 JSON 的 \`summary.containers.assetModelMissingPaths\`。**它们不阻断“容器层绑定”的统计，但在批量导出时必须排除或补齐来源，不能静默换成别的模型。**`);
p('');

// ---------- 六、天体本体证据 ----------
p('## 六、天体本体几何证据（D 层）', '');
p(`当前不是“123 个天体都找到了模型”。实际工作区 123 个天体行：只有 ${fmt(B.candidateProbed)} 个有原生几何探针候选，${fmt(B.notLocated)} 个尚未定位本体网格，另有 ${fmt(B.regionNotSingleMesh)} 个区域型记录按“多场景/多实例、不是单一网格”处理；**按 UUID 确认的本体候选为 ${fmt(B.bodyMeshCandidateClosedByUuid ?? 0)} 个**。`, '');
p('### 6.1 四个已加载的原生候选（仍不是 UUID 闭环）', '');
const candidateRows = ['Crusader', 'Daymar', 'Cellin', 'Yela'].map((name) => {
  const cel = findCel(name);
  const c0 = cel?.bodyMeshEvidence?.candidates?.[0];
  if (!c0) return [name, '—', '—', '—', '—'];
  const pr = c0.probe ?? {};
  const bb = pr.bounds ? `min [${pr.bounds.min.join(', ')}]，max [${pr.bounds.max.join(', ')}]` : '—';
  return [
    `${name}（${cel.type}）`,
    `\`${c0.mainModelPath}\``,
    `${fmt(pr.triangles)} / ${fmt(pr.nodes)}${c0.lodProbes?.length ? `；LOD：${c0.lodProbes.map((l) => `${l.file} ${fmt(l.triangles)}`).join('、')}` : ''}`,
    `${fmt(c0.materialFiles?.length ?? 0)} 个 .mtl、${fmt(c0.textureFileCount ?? 0)} 个 DDS（目录统计，未导出）`,
    bb,
  ];
});
p(table(['天体', '候选主模型', '主模型 triangles / nodes；LOD 探针', '材质 / 贴图线索', 'BOUNDS（模型局部坐标）'], candidateRows), '');
p('**为何只算候选**：这四个 `.cgf` 位于各自名称对应的 `planet/stanton/{crusader,daymar,cellin,yela}` 目录且可由 ModelLoader 读取；但 DataForge 的 `starmap`、`planets` 模板、`ssolarsystem` 记录和全库 66,770 个 XML 中，按 `3d_planet_stanton|3d_planet_hurston|...` 名称搜索没有任何直接命中。没有找到“实体/星图 UUID → 该模型路径”的中间引用，因此不把“文件存在 + 名称对应”升级为“UUID→模型闭环”。');
p('- Daymar 的 `.cgf` 主模型 31,574 tri（1 node），`.cgfm` 同值；`_lod1.cgfm` 14,869 tri、`_lod2.cgfm` 7,115 tri；同目录还有 lod1–lod5 的 `.cgf/.cgfm`。`.cgf` 的 lod 文件仅约 144B 占位，真实低模几何在 `.cgfm`，后续减面/分级时不能只看 cgf 或用占位文件。');
p('- Crusader 主模型 148,032 tri、4 nodes（气球巨的壳/大气/其它子网格需进一步拆分）；Cellin 21,972 tri；Yela 24,484 tri。4 个是否包含程序化地表/云层/大气多部件，尚未逐材质拆分。');
p('- 上述只有文件加载探针，未导出 GLB、未减面、未做贴图压缩；`materialFiles`/`textureFileCount` 是该天体目录的文件统计，不是按材质槽精确对应。', '');

p('### 6.2 31 个尚未定位本体网格的 PLANET / SATELLITE / STAR', '');
p(table(['类别', '数量', '系统 / 天体'], [['PLANET', B.notLocatedByType?.PLANET ?? 0, B.notLocatedNames.filter((n) => { const b = items.find((i) => i.kind === 'celestial' && `${i.system}/${i.name}` === n); return b?.type === 'PLANET'; }).map((n) => n.split('/')[1]).join('、')],
  ['SATELLITE', B.notLocatedByType?.SATELLITE ?? 0, B.notLocatedNames.filter((n) => { const b = items.find((i) => i.kind === 'celestial' && `${i.system}/${i.name}` === n); return b?.type === 'SATELLITE'; }).map((n) => n.split('/')[1]).join('、')],
  ['STAR', B.notLocatedByType?.STAR ?? 0, B.notLocatedNames.filter((n) => { const b = items.find((i) => i.kind === 'celestial' && `${i.system}/${i.name}` === n); return b?.type === 'STAR'; }).map((n) => n.split('/')[1]).join('、')]], []));
p(`按系统列出：${B.notLocatedNames.join('；')}。`, '');
p(`- **三颗恒星**：Stanton / Pyro / Nyx 的场景根（如 Stanton 的 21 个根）都指向 \`stantonstar / pyrostar / nyxstar\` 一类的空轨道/空壳容器；以 Stanton 为例，主用根 SR-0213 的 own 容器 \`pu/system/stanton/stantonstar.socpak\` 只有 manifest 指向空轨道容器，无 \`.soc\`、0 放置。因此恒星本体网格仍未找到，不能把 EA global 根或系统容器冒充恒星网格。`);
p(`- **Hurston / ArcCorp / microTech 等**：该目录未发现对应的 \`3d_planet_stanton_*.cgf\`；\`stanton\` 根目录可见 \`planet_arccorp_01.mtl\`、\`Accorp_Moon.cgf\`、\`Arccorp_Nebula.cgf\`、\`BM_BG_Planet_*\` 等线索，但均未被 UUID/场景记录证实为这三颗行星的本体网格。其余 \`planet/\` 目录（fora/hadur/leir/nemo/oberon/osiris/rhetor/rihlah/tiber/volcanic/destroyed_broken_moon_01）只含模板材质、小行星或损坏卫星资产，不能拿来替代。`, '');
p('### 6.3 区域型记录（4 个）', '');
p(`${B.regionNames.join('、')}。它们是星图上的区域/资源带/活动区（如 Akiro Cluster、Glaciem Ring、Keeger Belt、QV Extraction Station Area），不按单一实体网格处理；其中 NYX 的 QV Extraction Station Area 是派生记录（\`code=QV_EXTRACTION\`、无标准 UUID），本审计将其列为 \`no_uuid\`，不误判为“缺 DataForge 记录”。`, '');

// ---------- 七、代表对象 ----------
p('## 七、代表对象逐项核对', '');
p('### 7.1 设施：Everus Harbor、Attritus OLP 与 PAF 模块组', '');
const ever = byPrefix('location:ab29f65e-c792-4b1f-b23d-5810cb0ef416');
const olp = findLoc('Attritus OLP');
const pafs = ['Attritus PAF-I', 'Attritus PAF-II', 'Attritus PAF-III'].map(findLoc).filter(Boolean);
const representatives = [ever, olp, ...pafs].filter(Boolean);
p(table(['对象', '状态', '主层', '主用根 / 类', '直接目标容器', '放置 / 唯一模型路径（资产 / 内嵌）', '告警'], representatives.map((it) => {
  const ev = it.modelEvidence;
  return [`${it.name}${it.nameZh ? `（${it.nameZh}）` : ''}`, label(it.overallStatus), it.primaryRootLayer ?? '—', rootDesc(it), directDesc(it), ev ? `${fmt(ev.placementTotal)} / ${fmt(ev.distinctModelPaths)}（${fmt(ev.assetModelPaths)} / ${fmt(ev.embeddedBrushPaths)}）` : '—', ev ? fmt(ev.warningCount) : '—'];
})), '');
if (ever) {
  p(`- **Everus Harbor**：UUID \`${ever.uuid}\`，记录 \`${ever.record?.recordPath}\`（UI 几何仅为 \`${tail(ever.record?.starMapGeomPath)}\`）。PU 根 ${ever.primarySceneRootIds.join('/')} 的 own 容器为 \`${shortContainer(primaryRootsOf(ever)[0]?.ownContainer)}\`；该容器已读完，${fmt(ever.modelEvidence.placementTotal)} 条放置、${fmt(ever.modelEvidence.distinctModelPaths)} 条唯一路径（${fmt(ever.modelEvidence.assetModelPaths)} 资产 + ${fmt(ever.modelEvidence.embeddedBrushPaths)} 嵌入式 Brush），${fmt(ever.modelEvidence.materialOverrideCount)} 种材质覆盖，0 告警。`);
  const evd = containerSummaryFor(primaryRootsOf(ever)[0]?.ownContainer);
  const ext = (evd?.Models ?? []).filter((m) => /core_c_ring_lrg|core_b\/core_b_|addon_hngr|addon_hangar|addon_solar_arm|docking_lobby_ext|docking\/ext/i.test(m.Path)).sort((a, b) => b.Placements - a.Placements).slice(0, 8);
  if (ext.length) p(`  可从该容器筛出的站体外部结构候选包括：${ext.map((m) => `\`${tail(m.Path)}\` ×${fmt(m.Placements)}`).join('、')}。但完整容器同时含大量楼梯、灯光、楼板、货架等内部/装饰件，**不能把 46,871 条放置整体当成外壳**。`);
  p(`  放置数最高的模型：${(ever.modelEvidence.topModels ?? []).slice(0, 5).map((m) => `\`${tail(m.path)}\` ×${fmt(m.placements)}`).join('、')}。`);
}
if (olp) {
  p(`- **Attritus OLP（碎料 激光站）**：UUID \`${olp.uuid}\`，记录 \`${olp.record?.recordPath}\`。此前容易漏掉的对象现已通过 stanton2b 根的 own 容器 \`${shortContainer(primaryRootsOf(olp)[0]?.ownContainer)}\` 绑定（根 SR-0327，类 ObjectContainerModifier）；容器已读，${fmt(olp.modelEvidence.placementTotal)} 条放置 / ${fmt(olp.modelEvidence.distinctModelPaths)} 条模型路径，${fmt(olp.modelEvidence.warningCount)} 条告警。前 5 个模型：${(olp.modelEvidence.topModels ?? []).slice(0, 5).map((m) => `\`${tail(m.path)}\` ×${fmt(m.placements)}`).join('、')}。`);
}
for (const it of pafs) {
  const roots = primaryRootsOf(it);
  p(`- **${it.name}**：UUID \`${it.uuid}\`，PU 根 ${it.primarySceneRootIds.join('/')}（\`${roots[0]?.class}\`，${roots[0]?.childCount ?? 0} 个子容器 → 去重后 ${it.modelEvidence.directContainers.length} 个直接目标），${it.modelEvidence.counts?.complete ?? 0}/${it.modelEvidence.counts?.total ?? 0} 个直接目标读完、${it.modelEvidence.counts?.linked ?? 0} 个有放置；共 ${fmt(it.modelEvidence.placementTotal)} 条放置 / ${fmt(it.modelEvidence.distinctModelPaths)} 条模型路径，${fmt(it.modelEvidence.warningCount)} 条告警。它是按 16–17 个模块容器组装的复合设施，不是单一站体 GLB。`);
}
p('');

p('### 7.2 天体与恒星：容器有数据 ≠ 本体网格已绑定', '');
const bodyRows = [findLoc('Daymar'), findLoc('Hurston'), findLoc('Stanton'), findLoc('Crusader')].filter(Boolean).map((it) => {
  const cel = findCel(it.name);
  const ev = it.modelEvidence;
  const bm = cel?.bodyMeshEvidence;
  let bodyText = '—';
  if (bm?.status === 'candidate_probed_not_uuid_closed') {
    const c0 = bm.candidates?.[0];
    bodyText = `候选 \`${c0.mainModelPath}\`，${fmt(c0.probe?.triangles)} tri / ${fmt(c0.probe?.nodes)} nodes；UUID→本体模型未闭环。`;
  } else if (bm?.status === 'not_located') {
    bodyText = bm.note ?? '尚未定位本体网格。';
  } else if (bm?.status) bodyText = bm.note ?? bm.status;
  const roots = it.sceneRootIds.length;
  return [
    `${it.name}${it.nameZh ? `（${it.nameZh}）` : ''} / ${it.type}`,
    label(it.overallStatus),
    `${it.primaryRootLayer ?? '—'}${roots > 1 ? `；共 ${roots} 个根` : ''}`,
    ev ? `${ev.counts?.total ?? 0} 个直接目标：${ev.directContainers?.map((d) => `${tail(d.container, 2)}（${CN[d.status] ?? d.status}）`).join('、')}` : '—',
    ev ? `${fmt(ev.placementTotal)} 条放置；${fmt(ev.distinctModelPaths)} 条路径` : '—',
    bodyText,
  ];
});
p(table(['对象 / 类型', '场景状态', '主层', '直接目标容器', '容器级证据', '本体网格证据（独立于容器）'], bodyRows), '');
const dmLoc = findLoc('Daymar');
p(`- **Daymar**：EA 根 SR-0884/0885 都 own \`stanton2b.socpak\`（根 pos 为系统级坐标，不当地点实例坐标），直接容器${dmLoc?.overallStatus === 'geometry_linked' ? '已读完' : '当前为' + label(dmLoc?.overallStatus)}，${fmt(dmLoc?.modelEvidence?.placementTotal)} 条放置/${fmt(dmLoc?.modelEvidence?.distinctModelPaths)} 条路径——但最高频的是天花板、灯、楼梯、停机坪贴花等基地/区域内景件；这些是地点/区域容器数据，**不是 Daymar 本体网格**。Daymar 的候选主模型另有 31,574 tri（已独立探测，见 6.1），仍缺 UUID→本体模型的记录级证据。`);
p(`- **Hurston**：EA 根 SR-0343/0344 的 own 是 \`stanton1.socpak\`，SR-0345 的 own 是 \`thegooddr/planet.socpak\`；当前状态为 ${label(findLoc('Hurston')?.overallStatus)}（见上表）。不论 \`stanton1\` 重试结果如何，Hurston 本体网格都尚未定位（\`not_located\`）。`);
p(`- **Stanton（恒星）**：21 个根中只有 SR-0213 为 PU 主用根，own 为 \`pu/system/stanton/stantonstar.socpak\`，0 放置、1 条 \`no .soc\` 告警；其余 20 个 EA global 根只是环境/系统关联。**绝不能把 21 个根或 EA 容器当恒星本体。**`);
p(`- **Crusader**：\`no_scene_root\`，没有任何带其 UUID 的场景根；因此它的 148,032 tri / 4 nodes 原生候选（见 6.1）只能作为待核实候选，不能声称已绑定。`, '');

p('### 7.3 跳跃点与区域型对象', '');
p(`16 条跳跃点行全部为 \`no_scene_root\`，无场景模型绑定；其星图记录几何为通用图标 \`general_icon_1_b.cgf\`。跳跃点的连线/通行关系仍以原星图数据和 ${'`galaxy.json`'} 为准，本阶段不改动；若要重建 3D 跳跃点，需要另行从游戏场景/实体中追实际环境模型与实例位置，不能拿图标或粒子特效充当模型。`, '');
p('');

// ---------- 八、待核实清单 ----------
p('## 八、待核实清单与后续动作', '');
const emptyItems = items.filter((i) => i.overallStatus === 'geometry_empty');
const partialItems = items.filter((i) => i.overallStatus === 'geometry_partial');
const timeoutItems = items.filter((i) => i.overallStatus === 'geometry_timeout');
const noRootByKind = kindOrder.map(([k, lab]) => `${lab} ${fmt(items.filter((i) => i.kind === k && i.overallStatus === 'no_scene_root').length)}`).join('、');
p('### 8.1 证据缺口（按优先级）', '');
p(`1. **星体本体未闭环**：${fmt(B.notLocated)} 个未定位（PLANET ${fmt(B.notLocatedByType?.PLANET ?? 0)} / SATELLITE ${fmt(B.notLocatedByType?.SATELLITE ?? 0)} / STAR ${fmt(B.notLocatedByType?.STAR ?? 0)}）+ ${fmt(B.candidateProbed)} 个候选未闭环 + ${fmt(B.regionNotSingleMesh)} 个区域型。影响：无法为 Hurston、ArcCorp、microTech、三颗恒星等生成/分级加载“真实星体低模”；这是方案第 2 步最需要先补的证据链。`);
p(`2. **无场景根**：${fmt(totalSc.no_scene_root)} 行（${noRootByKind}）；其中跳跃点 ${fmt(rowOf('jumpPoint', 'JUMPPOINT')?.no_scene_root ?? 0)}/${fmt(rowOf('jumpPoint', 'JUMPPOINT')?.total ?? 0)}、PYRO 地点 ${fmt(sysLoc('PYRO').no_scene_root ?? 0)} 条、部分小行星与 POI。需区分“本来没有独立场景网格”“实体通过任务/动态生成”“场景根未被 manifest 根携带（在 streaming/子层）”“数据版本未覆盖”四类原因；未确认前不放到猜测位置/不套相似模型。`);
p(`3. **未匹配工作区的场景根**：${fmt(R.unmatchedWorkspaceRoots)} 个根 / ${fmt(R.unmatchedWorkspaceUniqueStarMapRecord)} 个唯一 UUID；这些根可能是活动、私有采矿点、测试/其它系统/版本差异。全部列入 JSON，供逐项判断是否纳入后续范围，不强行归类。`);
p(`4. **容器未读/缺失**：当前 ${fmt(K.missing)} 个缺失、${fmt(K.timeout)} 个超时；另有 ${fmt(K.completeZeroGeometry)} 个已读但 0 放置。缺失容器将使所在对象最多停留在 \`geometry_partial\`（如 Checkmate Clinic）；若仍有超时容器，必须在重试完成前标为待读，不能推断有/无模型。`);
p(`5. **模型资产缺失**：${fmt(K.assetModelMissingCount)} 条普通资产路径在 \`Data/\` 不存在；多为损坏态、行星植被/地质、内部件。生成阶段必须按清单排除或补源，不能跳过校验继续减面。`);
p(`6. **容器内容混杂**：高体量容器（Everus 46,871、lorville 351,524、Orison 酒店分部 150k–208k 等）包含大量内景/道具/灯光/植物；直接对整容器减面既昂贵又不能得到可见外壳。需要“按放置变换 + 模块/材质/包围盒”筛选外壳与必须结构，再进行实例化。`);
p(`7. **已知读取限制**：Levski 相关 3 个容器存在 \`unknown kind\` 放置（17 条告警），当前合计可能偏低；\`//Brush/\` 与 \`objectcontainers/...\` 模型是嵌入几何，不能按普通资产路径加载；容器摘要只输出聚合，不含逐放置变换，后续生成必须另写提取器读取完整 placements/materials。`);
if (partialItems.length || emptyItems.length || timeoutItems.length) {
  p('', '**当前异常对象名单（据本次审计）**：', '');
  if (partialItems.length) p(`- 部分已读（${partialItems.length} 行）：${partialItems.map((i) => `${i.kind === 'location' ? '地点' : '天体'} ${i.system}/${i.name}（${i.auditId}）`).join('；')}。`);
  if (emptyItems.length) p(`- 已读但 0 放置（${emptyItems.length} 行）：${uniq(emptyItems.map((i) => `${i.kind === 'location' ? '地点' : '天体'} ${i.system}/${i.name}`)).join('；')}。`);
  if (timeoutItems.length) p(`- 超时（${timeoutItems.length} 行）：${uniq(timeoutItems.map((i) => `${i.kind === 'location' ? '地点' : '天体'} ${i.system}/${i.name}（${i.auditId}）`)).join('；')}。`);
  const noUuidNames = uniq(items.filter((i) => i.overallStatus === 'no_uuid').map((i) => `${i.kind === 'location' ? '地点' : '天体'} ${i.system}/${i.name || i.id}`));
  if (noUuidNames.length) p(`- 无 UUID（${items.filter((i) => i.overallStatus === 'no_uuid').length} 行；去重后 ${noUuidNames.length} 个名称）：${noUuidNames.slice(0, 12).join('；')}${noUuidNames.length > 12 ? ' 等' : ''}。`);
}
p('');

p('### 8.2 面向第 2–4 步的建议顺序', '');
p('1. **先补星体与恒星本体证据链**：从 DataForge `entities`（EntityClass 的 `SGeometryResourceParams` 等）、专用场景/行星容器、环境记录继续追踪 Hurston / ArcCorp / microTech / 恒星及剩余天体的真实几何引用；对 Daymar/Crusader/Cellin/Yela 的候选补上记录级引用。对程序化地表，按用户方案从实际地表区块与材质构建分层球体，不套用其他行星网格。');
p('2. **以“外壳可提取性”为门槛筛选设施试点**：优先选直接目标容器均已读、PU 主层、模块清晰的设施（Everus、Attritus OLP/PAF 等）；先输出带放置变换的实例列表，筛出站体核心环/核心段/机库/对接/平台等外部结构，剔除室内件与装饰，核对材质/UV/法线，再谈减面。不要先批量处理 10,698 个 `.socpak` 或 351k 放置的 Lorville。');
p(`3. **补齐基础设施**：对 ${fmt(K.missing)} 个缺失容器${(K.timeout ?? 0) > 0 ? `、${fmt(K.timeout)} 个超时容器` : ''}、${fmt(K.assetModelMissingCount)} 条缺失资产路径逐项定性；对 Levski 的 unknown kind 先修读取器/补类型再统计。`);
p('4. **再做连续缩放/标签/搜索/航程接入**：本阶段清单已保留原始 `position`、`parent`、`starMapRecord`、`pos/rot` 等字段，但不重算坐标；详情、距离、油耗仍应读原始数据层。无可靠坐标/未闭环对象不可参与实际距离与油耗计算，UI 必须给出原因。');
p('5. **保持旧版可回退**：新版通过视觉/坐标/尺寸/性能验收前不切换入口；本阶段未改动旧星图与测试。', '');

// ---------- 九、产物与复现 ----------
p('## 九、产物清单、字段说明与复现', '');
p('### 9.1 本阶段产物', '');
const fileSize = (rel) => { try { return `${(fs.statSync(path.join(project, rel)).size / 1024 / 1024).toFixed(2)} MB`; } catch { return '—'; } };
p(table(['产物', '内容 / 用途'], [
  ['`星图重建/审计/星图资产审计清单.json`', `主清单（schema \`starmap-asset-audit-1.0\`，${fileSize('星图重建/审计/星图资产审计清单.json')}）：\`summary\` + \`items\`（1,943 行）+ \`sceneRoots\`（979 根）+ 未匹配根/记录列表。`],
  ['`星图重建/审计/星图资产审计清单.csv`', `1,943 行主表（UTF-8 BOM，中文表头）；一行对应一条地点/天体/跳跃点，含记录、根数、状态、放置/模型统计、代表模型、本体状态。`],
  ['`星图重建/审计/容器模型汇总.csv`', `${fmt(K.totalReferenced)} 个被引用容器的状态、放置数、模型数、材质覆盖、告警、被引用次数等（供筛选）。`],
  ['`星图重建/审计/容器清单.json`', `全量 .socpak manifest 扫描结果：10,698 文件、37,637 根实体、979 个 starMapRecord 根及子项/位置/旋转。`],
  ['`星图重建/审计/容器摘要索引.json` + `容器摘要/`', `${fmt(K.totalReferenced)} 个目标的读取状态与 ${fmt(K.complete)} 份有界容器摘要（路径、放置数、材质覆盖、告警）。`],
  ['`星图重建/审计/星图记录索引.json`', '2,138 个 starmap XML / 2,133 条 StarMapObject 的 UUID、类型、UI 几何/材质/图标等记录级索引。'],
  ['`星图重建/审计/既有GLB复核.json`', '旧 20+3 个 GLB 的网格/材质/贴图/尺寸复核。'],
  ['`星图重建/工具/StarmapAudit/`', '自建 .NET 10 工具：全量 manifest 扫描（scan）、有界单容器摘要（one）、批量摘要（summarize）；是本次场景根与容器统计的生成器。'],
  ['`星图重建/工具/审计-*.mjs`', 'Node 审计脚本：星图记录索引、既有 GLB 复核、容器摘要编排、清单构建、本报告生成。'],
], []));
p('');
p('**主清单字段摘要**：', '');
p('- `items[]`：`auditId`、`kind`（location/celestial/jumpPoint）、`system`、`type`、`name/nameZh`、`uuid/instanceId`、`parent*`、`position/positionSource/coordinateQuality`、`record`（记录路径/标签/名称/UI geom/材质/图标等）、`sceneRootIds/primarySceneRootIds/primaryRootLayer/rootLayers`、`modelEvidence`（直接目标容器明细、放置统计、模型路径/资产/内嵌 Brush、材质覆盖、前 30 模型、告警样本）、`overallStatus/blockingReasons`、`bodyMeshEvidence`（仅天体）。');
p('- `sceneRoots[]`：`rootId`、`layer`、`socpak`、`manifest`、`starMapRecord`、`matchedWorkspace`、`entityName`、`class/classGuid/classRecord`、`guid/pos/rot`、`ownContainer`、`children[]`（每项含 name/entityName/class/guid/pos/rot）、`referencedContainerNames`。');
p('- `summary`：覆盖与逐层统计、记录统计、根统计、容器统计（含失败/超时/缺失/缺失模型路径/告警桶）、天体证据汇总、状态枚举与口径说明。所有数字由构建脚本从产物重算，不手工填写。', '');

p('### 9.2 复现命令（在工作区根目录执行）', '');
p('```powershell');
p(`$d = 'D:\\cargo-grid-research\\dotnet\\dotnet.exe'`);
p(`$dll = '星图重建\\工具\\StarmapAudit\\bin\\Release\\net10.0\\StarmapAudit.dll'`);
p(`$root = 'D:\\StarCitizen_P4K_Extract_2026-12-27\\extracted'`);
p('');
p(`# 1) 构建 .NET 审计工具（首次或修改 Program.cs 后）`);
p(`& $d build '星图重建\\工具\\StarmapAudit\\StarmapAudit.csproj' -c Release --nologo -v minimal`);
p('');
p(`# 2) 全量 manifest 扫描（约 30 秒；生成 容器清单.json）`);
p(`& $d $dll scan $root '星图重建\\审计\\容器清单.json'`);
p('');
p(`# 3) 容器摘要：先 priority 再 deferred；可断点续跑`);
p(`node '星图重建\\工具\\审计-容器模型摘要.mjs' --stage priority --concurrency 4 --timeout 30000`);
p(`node '星图重建\\工具\\审计-容器模型摘要.mjs' --stage deferred --concurrency 4 --timeout 30000`);
p(`# 可选：仅重试 timeout/error，顺序、3 分钟超时（重试后可能改善计时盲区）`);
p(`node '星图重建\\工具\\审计-容器模型摘要.mjs' --stage all --retry-timeout --concurrency 1 --timeout 180000`);
p('');
p(`# 4) 记录索引、构建清单、生成报告`);
p(`node '星图重建\\工具\\审计-星图记录索引.mjs'`);
p(`node '星图重建\\工具\\审计-构建清单.mjs'`);
p(`node '星图重建\\工具\\审计-生成报告.mjs'`);
p('```', '');
p('- DataForge 全量导出在资源导出目录完成：在 `D:\\StarCitizen_P4K_Extract_2026-12-27\\starmap-rebuild-work\\` 中链接 `Game2.dcb` 后运行 `D:\\StarCitizen_P4K_Extract_2026-12-27\\tool\\unforge.cli.exe <work>\\Game2.dcb`，生成 `libs/foundry/records`。本报告使用的记录目录含 66,770 个 XML（222 个类别）。');
p('- 原生探针命令：`& $d \'D:\\cargo-grid-research\\inspect\\bin\\Debug\\net10.0\\inspect.dll\' $root \'Data/Objects/space/3d/planet/stanton/daymar/3d_planet_stanton_Daymar.cgf\'`。');
p('- 脚本中的资源/记录绝对路径是本次机器的路径（`D:\\StarCitizen_P4K_Extract_2026-12-27\\...`）；换机复现时修改对应常量/参数即可。', '');

p('### 9.3 已知限制（避免过度解读）', '');
p('1. 本审计是**关联与统计审计**，不是模型质量验收：没有对所有 GLB/cgf 做视觉检查、没有生成贴图/减面结果、没有做三角面预算和帧率测试。');
p('2. “容器已读且有放置”使用 `ObjectContainer.Read` 的模型路径/放置计数；`IncludeChildren=true`、最大深度 8；同一场景可能在多个容器文件中重复出现，汇总不是场景去重实例数，也不直接等于最终渲染三角面数。');
p('3. 容器摘要只有聚合（路径/次数/材质覆盖/告警），**没有输出每个放置的矩阵**；本阶段未据此计算世界坐标、包围盒或实例变换。原始 `pos/rot` 保留在根/子项与工作区数据中，后续建模要先补完整的放置变换提取。');
p('4. 根级 `starMapRecord` 匹配是精确 UUID（大小写归一）；没有做模糊/名称匹配。未匹配根单独列出，不对应到相似地点。');
p('5. 对星体的“未定位”是“在本阶段已扫描的资源目录/记录中没有找到按名称/目录/记录可对应的本体网格”，不是证明游戏运行时不存在该资产；需要后续按 EntityClass/环境/专用场景记录继续追踪。');
p('6. UI `starMapGeomPath/starMapMaterialPath` 只作展示线索；旧 GLB 的复核是 GLB JSON 结构/材质/贴图级，不是对 UI cgf 的逐字节比对。');
p('7. 旧星图与旧版数据/模型未改动；本阶段没有执行“减面、贴图转换、LOD 分级、搜索 UI、航程计算接入”等后续步骤。', '');
p('---');
p(`*报告由 \`星图重建/工具/审计-生成报告.mjs\` 自动生成；审计产物时间 \`${S.auditedAt}\`。若重跑容器重试/重扫，请重新运行构建与报告脚本，以磁盘 JSON 为准。*`);

const outPath = path.join(auditDir, '星图资产审计报告.md');
fs.writeFileSync(outPath, L.join('\n') + '\n', 'utf8');
console.log('REPORT_WRITTEN', outPath, fs.statSync(outPath).size, 'bytes');
