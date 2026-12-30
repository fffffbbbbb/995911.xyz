/*
 * 星图资产审计清单构建器（第一步：资产与对象关联）
 *
 * 输入（均为本仓库或本地资源导出的静态产物）：
 *   星图数据/locations-index.json、星图数据/系统/*.json、星图数据/galaxy.json
 *   星图重建/审计/星图记录索引.json           DataForge Starmap 记录
 *   星图重建/审计/容器清单.json              所有 .socpak 的 starMapRecord 场景根
 *   星图重建/审计/容器摘要索引.json + 容器摘要/*.json
 *   资源根/Data/ObjectContainers/...         仅用于校验模型文件是否存在
 *
 * 输出：
 *   星图重建/审计/星图资产审计清单.json
 *   星图重建/审计/星图资产审计清单.csv
 *   星图重建/审计/容器模型汇总.csv
 *   星图重建/审计/星图资产审计报告.md
 *
 * 约定：任何未读取/超时/文件缺失都不视为“无模型”；只用已完成的容器摘要判断几何。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const countBy = (arr, fn) => arr.reduce((m, x) => { const k = fn(x); m[k] = (m[k] ?? 0) + 1; return m; }, {});

const TOOL_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(TOOL_DIR, '..', '..');
const AUDIT_DIR = path.join(PROJECT_ROOT, '星图重建', '审计');
const EXTRACTED = 'D:/StarCitizen_P4K_Extract_2026-12-27/extracted';
const RECORDS_DIR = 'D:/StarCitizen_P4K_Extract_2026-12-27/starmap-rebuild-work/libs/foundry/records';
const SYSTEMS = ['STANTON', 'PYRO', 'NYX'];

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const low = (s) => String(s ?? '').toLowerCase();
const norm = (s) => String(s ?? '').replace(/\\/g, '/');
const fmt = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : '—');
const uniq = (arr) => [...new Set(arr)];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isEmbeddedBrushPath = (p) => {
  const s = norm(p);
  return /\/\/brush\//i.test(s) || /^objectcontainers\//i.test(s);
};

const STATUS_LABEL = {
  no_uuid: '无 UUID，无法关联',
  record_missing: '无 DataForge 星图记录',
  no_scene_root: '有记录但无场景根',
  no_container_reference: '场景根无可解析容器',
  container_missing: '目标容器缺失',
  geometry_timeout: '容器未读完（超时）',
  geometry_error: '容器读取错误',
  geometry_empty: '容器已读但无几何',
  geometry_partial: '部分绑定/部分已读',
  geometry_linked: '容器→模型绑定已闭环',
};
const STATUS_ORDER = [
  'geometry_linked', 'geometry_partial', 'geometry_empty', 'geometry_timeout',
  'container_missing', 'geometry_error', 'no_container_reference', 'no_scene_root',
  'record_missing', 'no_uuid',
];
const KIND_LABEL = { location: '地点', celestial: '天体', jumpPoint: '跳跃点' };

// ---------- 读取输入 ----------
const locIndex = readJson(path.join(PROJECT_ROOT, '星图数据', 'locations-index.json'));
const galaxy = readJson(path.join(PROJECT_ROOT, '星图数据', 'galaxy.json'));
const systemDocs = Object.fromEntries(SYSTEMS.map((s) => [s, readJson(path.join(PROJECT_ROOT, '星图数据', '系统', `${s}.json`))]));
const recordIndex = readJson(path.join(AUDIT_DIR, '星图记录索引.json'));
const manifest = readJson(path.join(AUDIT_DIR, '容器清单.json'));
const summaryIndex = readJson(path.join(AUDIT_DIR, '容器摘要索引.json'));
const sourceVersion = locIndex.sourceVersion ?? galaxy.sourceVersion ?? null;

const recordsByRef = new Map(recordIndex.records.map((r) => [low(r.ref), r]));
const manifestRoots = manifest.Roots ?? [];
const summaryEntries = summaryIndex.items ?? {};

// ---------- 工作区地点：locations-index 与系统 JSON 合并（保留系统 JSON 的 coordinateQuality/parentName 等） ----------
const systemLocations = new Map();
for (const s of SYSTEMS) for (const row of systemDocs[s].locations ?? []) systemLocations.set(row.instanceId, row);
const mergedLocations = locIndex.locations.map((row) => ({ ...row, ...(systemLocations.get(row.instanceId) ?? {}) }));
const unresolvedLookup = mergedLocations.filter((r) => !systemLocations.has(r.instanceId));
const fieldMismatches = [];
for (const row of mergedLocations) {
  const sys = systemLocations.get(row.instanceId);
  if (!sys) continue;
  for (const f of ['uuid', 'name', 'type', 'system']) if ((row[f] ?? null) !== (sys[f] ?? null)) fieldMismatches.push({ instanceId: row.instanceId, field: f });
  if (JSON.stringify(row.position) !== JSON.stringify(sys.position)) fieldMismatches.push({ instanceId: row.instanceId, field: 'position' });
}
const locationUuidGroups = new Map();
for (const row of mergedLocations) {
  if (!row.uuid) continue;
  const k = low(row.uuid);
  if (!locationUuidGroups.has(k)) locationUuidGroups.set(k, []);
  locationUuidGroups.get(k).push(row);
}
const duplicateLocationGroups = [...locationUuidGroups.entries()].filter(([, rows]) => rows.length > 1);
const duplicateLocationRows = duplicateLocationGroups.reduce((a, [, rows]) => a + rows.length, 0);
const sysLocationTotal = SYSTEMS.reduce((a, s) => a + (systemDocs[s].locations?.length ?? 0), 0);

// ---------- 读取已完成的容器摘要（只认 status=complete 且有文件的） ----------
const containerRecords = new Map();
for (const [key, entry] of Object.entries(summaryEntries)) {
  let summary = null;
  if (entry.status === 'complete' && entry.file) {
    try { summary = readJson(path.join(AUDIT_DIR, norm(entry.file))); }
    catch (e) { entry.status = 'error'; entry.error = `summary read failed: ${e.message}`; }
  }
  containerRecords.set(key, { entry, summary });
}

// ---------- 文件存在性缓存（仅用于非嵌入式模型的 Data/<path> 校验） ----------
const assetCache = new Map();
function assetExists(modelPath) {
  const key = norm(modelPath);
  if (assetCache.has(key)) return assetCache.get(key);
  let ok = false;
  try {
    const full = path.isAbsolute(key) ? key : path.join(EXTRACTED, 'Data', key);
    ok = fs.existsSync(full);
  } catch { ok = false; }
  assetCache.set(key, ok);
  return ok;
}

// ---------- 实体类 GUID → DataForge EntityClass 记录（只读每个 XML 的首个标签） ----------
const neededClassGuids = new Set();
for (const r of manifestRoots) {
  if (r.ClassGuid) neededClassGuids.add(low(r.ClassGuid));
  for (const c of r.Children ?? []) if (c.ClassGuid) neededClassGuids.add(low(c.ClassGuid));
}
const classByGuid = new Map();
function walkXml(dir, out = []) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, d.name);
    if (d.isDirectory()) walkXml(full, out);
    else if (d.isFile() && d.name.toLowerCase().endsWith('.xml')) out.push(full);
  }
  return out;
}
try {
  const entityDir = path.join(RECORDS_DIR, 'entities');
  for (const f of walkXml(entityDir)) {
    let fd;
    try {
      fd = fs.openSync(f, 'r');
      const buf = Buffer.alloc(1200);
      const n = fs.readSync(fd, buf, 0, buf.length, 0);
      const m = buf.toString('utf8', 0, n).match(/__ref="([0-9a-fA-F-]{36})"/);
      if (m && neededClassGuids.has(low(m[1]))) classByGuid.set(low(m[1]), { recordPath: norm(path.relative(RECORDS_DIR, f)).replace(/^entities\//, 'entities/'), ref: m[1] });
    } catch { /* 单个实体类读取失败不影响绑定统计 */ }
    finally { if (fd !== undefined) fs.closeSync(fd); }
  }
} catch (e) { console.warn('ENTITY_CLASS_INDEX_WARN', e.message); }
const classInfo = (guid) => (guid ? classByGuid.get(low(guid)) ?? null : null);

// ---------- 场景根整理 ----------
const layerOf = (socpak) => {
  const s = `/${norm(socpak).toLowerCase()}`;
  if (s.includes('/pu/')) return 'PU';
  if (s.includes('/ea/')) return 'EA';
  return 'OTHER';
};
const roots = manifestRoots.map((raw, i) => {
  const own = raw.Name && String(raw.Name).trim() ? raw.Name : null;
  const children = raw.Children ?? [];
  const direct = own
    ? [{ name: own, role: 'own', entityName: raw.EntityName ?? '', class: raw.Class ?? '', guid: raw.Guid ?? '', pos: raw.Pos ?? '', rot: raw.Rot ?? '' }]
    : children.map((c) => ({ name: c.Name, role: 'child', entityName: c.EntityName ?? '', class: c.Class ?? '', guid: c.Guid ?? '', pos: c.Pos ?? '', rot: c.Rot ?? '' }));
  const root = {
    rootId: `SR-${String(i + 1).padStart(4, '0')}`,
    layer: layerOf(raw.Socpak),
    socpak: raw.Socpak,
    manifest: raw.Manifest,
    starMapRecord: raw.StarMapRecord ?? null,
    entityName: raw.EntityName ?? '',
    class: raw.Class ?? '',
    classGuid: raw.ClassGuid ?? '',
    classRecord: classInfo(raw.ClassGuid),
    guid: raw.Guid ?? '',
    pos: raw.Pos ?? '',
    rot: raw.Rot ?? '',
    ownContainer: own,
    external: raw.External ?? null,
    directContainerNames: uniq(direct.map((t) => t.name).filter(Boolean)),
    children: children.map((c) => ({
      name: c.Name ?? '', entityName: c.EntityName ?? '', class: c.Class ?? '',
      classGuid: c.ClassGuid ?? '', classRecord: classInfo(c.ClassGuid), guid: c.Guid ?? '', pos: c.Pos ?? '', rot: c.Rot ?? '',
    })),
    _direct: direct,
    referencedContainerNames: uniq([own, ...children.map((c) => c.Name)].filter(Boolean)),
    matchedWorkspace: false,
  };
  return root;
});
const rootById = new Map(roots.map((r) => [r.rootId, r]));
const rootsByUuid = new Map();
for (const r of roots) {
  if (!r.starMapRecord) continue;
  const k = low(r.starMapRecord);
  if (!rootsByUuid.has(k)) rootsByUuid.set(k, []);
  rootsByUuid.get(k).push(r);
}

// 所有被根/子容器引用的目标容器：运行器索引必须覆盖
const containerUsage = new Map();
for (const r of roots) for (const name of r.referencedContainerNames) {
  const k = low(name);
  if (!containerUsage.has(k)) containerUsage.set(k, { rootIds: new Set(), uuids: new Set() });
  containerUsage.get(k).rootIds.add(r.rootId);
  if (r.starMapRecord) containerUsage.get(k).uuids.add(low(r.starMapRecord));
}
const referencedKeys = new Set([...containerUsage.keys()]);
const indexKeys = new Set(Object.keys(summaryEntries));
const referencedNotIndexed = [...referencedKeys].filter((k) => !indexKeys.has(k));
const indexedNotReferenced = [...indexKeys].filter((k) => !referencedKeys.has(k));

// ---------- 容器总览指标 ----------
const containerStats = {
  totalReferenced: referencedKeys.size,
  indexed: summaryEntries ? Object.keys(summaryEntries).length : 0,
  complete: 0, missing: 0, timeout: 0, error: 0, pending: 0,
  completeWithGeometry: 0, completeZeroGeometry: 0,
  placementTotal: 0, brushPlacementTotal: 0, entityPlacementTotal: 0,
  warningTotal: 0,
  uniqueAllModels: new Set(), uniqueAssetModels: new Set(), uniqueEmbeddedBrushModels: new Set(),
  unattributedPlacements: 0,
};
const completedContainerList = [];
for (const [key, { entry, summary }] of containerRecords) {
  if (entry.status === 'complete' && summary) {
    containerStats.complete++;
    completedContainerList.push({ key, entry, summary });
    if ((summary.PlacementCount ?? 0) > 0) containerStats.completeWithGeometry++; else containerStats.completeZeroGeometry++;
    containerStats.placementTotal += summary.PlacementCount ?? 0;
    containerStats.brushPlacementTotal += summary.BrushPlacements ?? 0;
    containerStats.entityPlacementTotal += summary.EntityPlacements ?? 0;
    containerStats.warningTotal += summary.WarningCount ?? 0;
    let attributed = 0;
    for (const m of summary.Models ?? []) {
      attributed += m.Placements ?? 0;
      const p = norm(m.Path);
      containerStats.uniqueAllModels.add(p);
      if (isEmbeddedBrushPath(p)) containerStats.uniqueEmbeddedBrushModels.add(p);
      else containerStats.uniqueAssetModels.add(p);
    }
    containerStats.unattributedPlacements += (summary.PlacementCount ?? 0) - attributed;
  } else if (entry.status === 'missing') containerStats.missing++;
  else if (entry.status === 'timeout') containerStats.timeout++;
  else if (entry.status === 'error') containerStats.error++;
  else containerStats.pending++;
}
let assetModelMissing = [];
for (const p of containerStats.uniqueAssetModels) if (!assetExists(p)) assetModelMissing.push(p);
assetModelMissing = assetModelMissing.sort();
const assetModelMissingByPrefix = countBy(assetModelMissing, (p) => p.split('/').slice(0, 3).join('/'));
const warningBuckets = {
  noSoc: { containers: 0, warnings: 0 },
  childContainerNotFound: { containers: 0, warnings: 0 },
  unknownPlacementKind: { containers: 0, warnings: 0 },
  other: { containers: 0, warnings: 0 },
};
const unknownPlacementKindContainers = [];
for (const { entry, summary } of completedContainerList) {
  const wc = summary.WarningCount ?? 0;
  if (!wc) continue;
  const first = (summary.Warnings ?? [])[0] ?? '';
  const bucket = /no \.soc/i.test(first) ? 'noSoc'
    : /child container not found/i.test(first) ? 'childContainerNotFound'
      : /unknown kind/i.test(first) ? 'unknownPlacementKind' : 'other';
  warningBuckets[bucket].containers++;
  warningBuckets[bucket].warnings += wc;
  if (/unknown kind/i.test((summary.Warnings ?? []).join('\n'))) unknownPlacementKindContainers.push(entry.container);
}
const topContainers = [...completedContainerList]
  .sort((a, b) => (b.summary.PlacementCount ?? 0) - (a.summary.PlacementCount ?? 0))
  .slice(0, 15)
  .map((c) => ({ container: c.entry.container, placementCount: c.summary.PlacementCount ?? 0, distinctModels: c.summary.DistinctModels ?? 0, brushPlacements: c.summary.BrushPlacements ?? 0, entityPlacements: c.summary.EntityPlacements ?? 0, warningCount: c.summary.WarningCount ?? 0 }));
const timeoutContainers = Object.values(summaryEntries).filter((e) => e.status === 'timeout').map((e) => e.container).sort();
const missingContainers = Object.values(summaryEntries).filter((e) => e.status === 'missing').map((e) => e.container).sort();

// ---------- 证据聚合 ----------
function buildEvidence(targets) {
  const details = [];
  const modelMap = new Map();
  const materialSet = new Set();
  const warningSample = [];
  let placementTotal = 0, brushPlacements = 0, entityPlacements = 0;
  let warningCount = 0, completeCount = 0, linkedCount = 0;
  for (const t of targets) {
    const rec = containerRecords.get(low(t.name));
    const entry = rec?.entry;
    const summary = rec?.summary ?? null;
    const status = entry?.status ?? 'not_indexed';
    if (status === 'complete' && summary) {
      completeCount++;
      if ((summary.PlacementCount ?? 0) > 0) linkedCount++;
      placementTotal += summary.PlacementCount ?? 0;
      brushPlacements += summary.BrushPlacements ?? 0;
      entityPlacements += summary.EntityPlacements ?? 0;
      warningCount += summary.WarningCount ?? 0;
      for (const w of summary.Warnings ?? []) if (warningSample.length < 5) warningSample.push(w);
      for (const m of summary.MaterialOverrides ?? []) materialSet.add(m);
      for (const m of summary.Models ?? []) {
        const p = norm(m.Path);
        const embedded = isEmbeddedBrushPath(p);
        const cur = modelMap.get(p) ?? { placements: 0, containers: 0, embedded, assetFileExists: null };
        cur.placements += m.Placements ?? 0;
        cur.containers += 1;
        modelMap.set(p, cur);
      }
    }
    details.push({
      container: t.name, role: t.role, entityName: t.entityName ?? '', class: t.class ?? '', guid: t.guid ?? '',
      rootIds: t.rootIds ?? [],
      status, exists: entry?.exists ?? null, placementCount: entry?.placementCount ?? null,
      distinctModels: entry?.distinctModels ?? null, warningCount: entry?.warningCount ?? null,
      error: entry?.error ?? null,
    });
  }
  const topModels = [...modelMap.entries()]
    .sort((a, b) => b[1].placements - a[1].placements || a[0].localeCompare(b[0]))
    .slice(0, 30)
    .map(([p, v]) => ({ path: p, placements: v.placements, containers: v.containers, embeddedBrush: v.embedded, assetFileExists: v.embedded ? null : assetExists(p) }));
  let assetModels = 0, embeddedModels = 0;
  for (const [, v] of modelMap) { if (v.embedded) embeddedModels++; else assetModels++; }
  const counts = { total: details.length, complete: completeCount, linked: linkedCount };
  for (const d of details) if (d.status !== 'complete') counts[d.status] = (counts[d.status] ?? 0) + 1;
  return {
    counts,
    directContainers: details,
    placementTotal, brushPlacements, entityPlacements, warningCount, warningsSample: warningSample,
    distinctModelPaths: modelMap.size, assetModelPaths: assetModels, embeddedBrushPaths: embeddedModels,
    materialOverrideCount: materialSet.size, topModels,
  };
}

function bindObject(uuid, record) {
  const allRoots = uuid ? (rootsByUuid.get(low(uuid)) ?? []) : [];
  const layers = uniq(allRoots.map((r) => r.layer));
  let primaryRoots = [];
  if (allRoots.length) {
    if (layers.includes('PU')) primaryRoots = allRoots.filter((r) => r.layer === 'PU');
    else if (layers.includes('EA')) primaryRoots = allRoots.filter((r) => r.layer === 'EA');
    else primaryRoots = allRoots.slice();
  }
  const primaryIds = new Set(primaryRoots.map((r) => r.rootId));
  const targetMap = new Map();
  for (const r of primaryRoots) for (const t of r._direct) {
    const k = low(t.name);
    if (!targetMap.has(k)) targetMap.set(k, { ...t, rootIds: [] });
    targetMap.get(k).rootIds.push(r.rootId);
  }
  const targets = [...targetMap.values()];
  const evidence = targets.length ? buildEvidence(targets) : null;
  const out = {
    sceneRootIds: allRoots.map((r) => r.rootId),
    primarySceneRootIds: [...primaryIds],
    primaryRootLayer: primaryRoots.length ? uniq(primaryRoots.map((r) => r.layer)).join('+') : null,
    rootLayers: layers,
    modelEvidence: evidence,
    overallStatus: null,
    blockingReasons: [],
  };
  const reasons = out.blockingReasons;
  if (!uuid) { out.overallStatus = 'no_uuid'; reasons.push('工作区记录没有 UUID，无法按 UUID 关联 DataForge 记录与场景根。'); return out; }
  if (!record) { out.overallStatus = 'record_missing'; reasons.push('DataForge starmap 记录中没有 __ref 等于该 UUID 的 StarMapObject。'); return out; }
  if (!allRoots.length) { out.overallStatus = 'no_scene_root'; reasons.push('扫描全部 .socpak manifest，没有根级实体的 starMapRecord 等于该 UUID。'); return out; }
  if (!targets.length) { out.overallStatus = 'no_container_reference'; reasons.push('存在场景根，但根没有 own name，也没有可解析的 ChildObjectContainers/Child。'); return out; }
  const pending = evidence.directContainers.filter((d) => ['timeout', 'pending', 'not_indexed'].includes(d.status));
  const missing = evidence.directContainers.filter((d) => d.status === 'missing');
  const errors = evidence.directContainers.filter((d) => d.status === 'error');
  const unresolved = [...pending, ...missing, ...errors];
  const describe = (arr) => arr.slice(0, 4).map((d) => d.container.split('/').pop()).join('、') + (arr.length > 4 ? ` 等 ${arr.length} 个` : '');
  if (evidence.counts.linked > 0) {
    if (!unresolved.length) out.overallStatus = 'geometry_linked';
    else {
      out.overallStatus = 'geometry_partial';
      if (pending.length) reasons.push(`部分直接目标容器未读完（${describe(pending)}）；已读部分已产生几何，不能据此判定全部绑定。`);
      if (missing.length) reasons.push(`部分直接目标容器不存在（${describe(missing)}）。`);
      if (errors.length) reasons.push(`部分直接目标容器读取错误（${describe(errors)}）。`);
    }
  } else if (pending.length && evidence.counts.complete === 0) {
    out.overallStatus = 'geometry_timeout';
    reasons.push(`直接目标容器尚未读完（${describe(pending)}）；当前零几何不代表没有模型。`);
    if (missing.length) reasons.push(`另有目标容器不存在（${describe(missing)}）。`);
  } else if (errors.length && evidence.counts.complete === 0) {
    out.overallStatus = 'geometry_error';
    reasons.push(`直接目标容器读取错误（${describe(errors)}）。`);
  } else if (missing.length || pending.length || errors.length) {
    out.overallStatus = missing.length && !pending.length && !errors.length ? 'container_missing' : 'geometry_partial';
    if (pending.length) reasons.push(`部分直接目标容器未读完（${describe(pending)}）；当前零几何不代表没有模型。`);
    if (missing.length) reasons.push(`目标容器不存在（${describe(missing)}）。`);
    if (errors.length) reasons.push(`目标容器读取错误（${describe(errors)}）。`);
  } else {
    out.overallStatus = 'geometry_empty';
    reasons.push('全部直接目标容器均已读取，但 PlacementCount 为 0（可能只有 manifest/空轨道容器，或缺少 .soc 实体几何）。');
    if (evidence.warningsSample.length) reasons.push(`告警示例：${evidence.warningsSample[0]}`);
  }
  return out;
}

// ---------- 天体本体网格独立证据（仅限已实际加载探测的候选；不把候选说成已闭环绑定） ----------
const bodyProbeSpecs = [
  {
    uuid: 'c15033ab-2eb3-4d6d-b882-0cb336e67ed8', name: 'Crusader', cgf: 'Data/Objects/space/3d/planet/stanton/crusader/3d_planet_stanton_crusader.cgf',
    bounds: { min: [-12537.186, -12537.151, -9131.586], max: [12537.186, 12537.151, 9093.594] }, triangles: 148032, nodes: 4, loadout: 'none',
  },
  {
    uuid: 'e658b2b1-fae7-4945-89b8-b332f235d59b', name: 'Daymar', cgf: 'Data/Objects/space/3d/planet/stanton/daymar/3d_planet_stanton_Daymar.cgf',
    bounds: { min: [-18201.28, -18208.174, -18201.28], max: [18208.174, 18208.174, 18208.172] }, triangles: 31574, nodes: 1, loadout: 'none',
    lodProbes: [{ file: '3d_planet_stanton_Daymar_lod1.cgfm', triangles: 14869 }, { file: '3d_planet_stanton_Daymar_lod2.cgfm', triangles: 7115 }],
    note: 'lod *.cgf 仅约 144B 占位；可加载的较低面数几何在对应的 *.cgfm（Daymar lod1/lod2 已用 inspect 实测）。',
  },
  {
    uuid: 'b41a1bc9-5bca-489b-8273-de90f18ec60d', name: 'Cellin', cgf: 'Data/Objects/space/3d/planet/stanton/cellin/3d_planet_stanton_Cellin.cgf',
    bounds: { min: [-6805.251, -6777.172, -6828.338], max: [6806.896, 6816.7837, 6828.338] }, triangles: 21972, nodes: 1, loadout: 'none',
  },
  {
    uuid: 'ee63a520-43df-4e1c-8af7-8b8df06b3dd2', name: 'Yela', cgf: 'Data/Objects/space/3d/planet/stanton/yela/3d_planet_stanton_yela.cgf',
    bounds: { min: [-9045.028, -9045.028, -9045.028], max: [9045.028, 9053.408, 9049.129] }, triangles: 24484, nodes: 1, loadout: 'none',
  },
];
// 探测记录按天体名称/目录对应；uuid 仅作展示字段，实际关联以探测到的系统天体（按名称）为准。
const probeByBodyKey = new Map();
for (const spec of bodyProbeSpecs) {
  const body = SYSTEMS.flatMap((s) => systemDocs[s].celestialObjects ?? []).find((b) => b.name === spec.name && b.type === 'SATELLITE' || (b.name === spec.name && b.type === 'PLANET'));
  if (!body) continue;
  const dir = path.dirname(path.join(EXTRACTED, spec.cgf));
  let files = [];
  try { files = fs.readdirSync(dir); } catch { files = []; }
  const cgfBase = path.basename(spec.cgf, '.cgf');
  const materialFiles = files.filter((f) => f.toLowerCase().endsWith('.mtl')).sort();
  const textureFileCount = files.filter((f) => /\.dds(\.|$)/i.test(f)).length;
  const lods = files.filter((f) => new RegExp(`^${cgfBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}_lod\\d+\\.(cgf|cgfm)$`, 'i').test(f)).sort();
  probeByBodyKey.set(low(body.sourceUuid ?? body.code ?? ''), {
    status: 'candidate_probed_not_uuid_closed',
    bindingStatus: 'unconfirmed',
    candidateCount: 1,
    candidates: [{
      mainModelPath: spec.cgf,
      mainModelBytes: fs.existsSync(path.join(EXTRACTED, spec.cgf)) ? fs.statSync(path.join(EXTRACTED, spec.cgf)).size : null,
      materialFiles,
      textureFileCount,
      lodFiles: lods,
      lodProbes: spec.lodProbes ?? [],
      probe: { tool: 'unp4k.archive / inspect.dll', loadout: spec.loadout, bounds: spec.bounds, triangles: spec.triangles, nodes: spec.nodes },
    }],
    note: '几何文件可由 ModelLoader 加载且位于该天体的命名目录，但 DataForge starmap/系统记录没有直接模型引用；尚不能称为 UUID→模型闭环绑定。' + (spec.note ? ` ${spec.note}` : ''),
  });
}
function bodyMeshEvidenceFor(body) {
  if (!body) return null;
  const key = low(body.sourceUuid ?? body.code ?? '');
  if (probeByBodyKey.has(key)) return probeByBodyKey.get(key);
  if (['PLANET', 'SATELLITE', 'STAR'].includes(body.type)) {
    return {
      status: 'not_located',
      candidateCount: 0,
      note: body.type === 'STAR'
        ? '尚未定位恒星本体网格。Stanton 的 stantonstar.socpak 只有 manifest（无 .soc，指向空轨道容器），不是恒星网格。'
        : '尚未在本地资源库中找到与该天体名称/目录可对应的可加载本体网格；不能以星图 UI 全息球、系统容器或其它天体的网格替代。',
    };
  }
  if (['ASTEROID_FIELD', 'ASTEROID_BELT'].includes(body.type)) {
    return { status: 'region_not_single_mesh', candidateCount: 0, note: '区域型天体，由多个场景/实例组成；本阶段不把它视作单一本体网格，其组成资产需单独核实。' };
  }
  return null;
}

// ---------- 组装审计对象 ----------
const items = [];
// 地点（1804 行，其中同一 UUID 可重复出现）
for (const row of mergedLocations) {
  const uuid = row.uuid ?? null;
  const record = uuid ? recordsByRef.get(low(uuid)) ?? null : null;
  const bind = bindObject(uuid, record);
  items.push({
    auditId: `location:${row.instanceId}`,
    kind: 'location', kindLabel: KIND_LABEL.location,
    system: row.system, type: row.type, name: row.name, nameZh: row.nameZh ?? null,
    uuid, instanceId: row.instanceId,
    parentUuid: row.parentUuid ?? null, parentName: row.parentName ?? null, parentNameZh: row.parentNameZh ?? null,
    bodyUuid: row.bodyUuid ?? null, bodyId: row.bodyId ?? null, bodyNameZh: row.bodyNameZh ?? null,
    position: row.position ?? null, positionSource: 'locations-index/system locations',
    coordinateQuality: row.coordinateQuality ?? null, hidden: row.hidden ?? null, qtValid: row.qtValid ?? null,
    duplicateUuidRowCount: uuid ? (locationUuidGroups.get(low(uuid))?.length ?? 1) : null,
    record, ...bind,
    bodyMeshEvidence: null,
  });
}

// 天体（123 个，来自三个系统 JSON 的 celestialObjects）
for (const s of SYSTEMS) {
  for (const body of systemDocs[s].celestialObjects ?? []) {
    // 只有标准 UUID 才作为对象 UUID；NYX 的派生区域记录 code=QV_EXTRACTION 不是 UUID，
    // 不能拿它去查 DataForge，也不能当成 record_missing。
    const uuid = UUID_RE.test(String(body.sourceUuid ?? '')) ? body.sourceUuid : null;
    const record = uuid ? recordsByRef.get(low(uuid)) ?? null : null;
    const bind = bindObject(uuid, record);
    items.push({
      auditId: `celestial:${s}:${body.id}`,
      kind: 'celestial', kindLabel: KIND_LABEL.celestial,
      system: s, type: body.type, subType: body.subType ?? null,
      name: body.name, nameZh: body.nameZh ?? null, uuid,
      id: body.id, code: body.code ?? null,
      parentId: body.parentId ?? null, designation: body.designation ?? null,
      radiusMeters: body.radiusMeters ?? null, size: body.size ?? null,
      anchorUuid: body.anchorUuid ?? null, anchorSourceName: body.anchorSourceName ?? null,
      position: body.anchorPosition ?? null, positionSource: 'celestialObjects.anchorPosition',
      coordinateQuality: body.coordinateQuality ?? null,
      appearance: body.appearance ?? null, affiliation: body.affiliation ?? null,
      record, ...bind,
      bodyMeshEvidence: bodyMeshEvidenceFor(body),
    });
  }
}

// 跳跃点（16 条，来自系统 JSON 的 jumpPoints）
for (const s of SYSTEMS) {
  for (const jp of systemDocs[s].jumpPoints ?? []) {
    const uuid = jp.sourceUuid ?? null;
    const record = uuid ? recordsByRef.get(low(uuid)) ?? null : null;
    const bind = bindObject(uuid, record);
    items.push({
      auditId: `jumpPoint:${s}:${jp.id}`,
      kind: 'jumpPoint', kindLabel: KIND_LABEL.jumpPoint,
      system: s, type: 'JUMPPOINT', name: jp.fromName && jp.toName ? `${jp.fromName} → ${jp.toName}` : `JumpPoint ${jp.id}`,
      nameZh: null, uuid, id: jp.id,
      from: jp.from ?? null, to: jp.to ?? null, fromName: jp.fromName ?? null, toName: jp.toName ?? null,
      fromCode: jp.fromCode ?? null, toCode: jp.toCode ?? null, fromStatus: jp.fromStatus ?? null, toStatus: jp.toStatus ?? null,
      direction: jp.direction ?? null, size: jp.size ?? null,
      position: null, positionSource: 'jumpPoints 无 position 字段', coordinateQuality: null,
      record, ...bind,
      bodyMeshEvidence: null,
    });
  }
}

// 记录关联口径（按工作区对象实际计数，不用中间集合估算）
const recordBreakdown = {
  location: {
    rows: mergedLocations.length,
    withUuid: mergedLocations.filter((r) => r.uuid).length,
    withoutUuid: mergedLocations.filter((r) => !r.uuid).length,
    withRecord: items.filter((i) => i.kind === 'location' && i.record).length,
    uniqueUuid: locationUuidGroups.size,
    uniqueWithRecord: [...locationUuidGroups.keys()].filter((k) => recordsByRef.has(k)).length,
  },
  celestial: {
    total: items.filter((i) => i.kind === 'celestial').length,
    withUuid: items.filter((i) => i.kind === 'celestial' && i.uuid).length,
    withoutUuid: items.filter((i) => i.kind === 'celestial' && !i.uuid).length,
    withRecord: items.filter((i) => i.kind === 'celestial' && i.record).length,
  },
  jumpPoint: {
    total: items.filter((i) => i.kind === 'jumpPoint').length,
    withUuid: items.filter((i) => i.kind === 'jumpPoint' && i.uuid).length,
    withRecord: items.filter((i) => i.kind === 'jumpPoint' && i.record).length,
  },
};

// 工作区 UUID 覆盖与未匹配根
const objectByUuid = new Map();
for (const it of items) {
  if (!it.uuid) continue;
  const k = low(it.uuid);
  if (!objectByUuid.has(k)) objectByUuid.set(k, []);
  objectByUuid.get(k).push(it);
}
for (const r of roots) r.matchedWorkspace = r.starMapRecord ? objectByUuid.has(low(r.starMapRecord)) : false;
const unmatchedRoots = roots.filter((r) => r.starMapRecord && !r.matchedWorkspace);
const matchedRecordRefs = new Set([...objectByUuid.keys()].filter((k) => recordsByRef.has(k)));
const unmatchedRecordRefs = [...recordsByRef.keys()].filter((k) => !matchedRecordRefs.has(k));
const rootUniqueUuids = new Set(roots.filter((r) => r.starMapRecord).map((r) => low(r.starMapRecord)));
const rootUuidGroups = new Map();
for (const r of roots) if (r.starMapRecord) {
  const k = low(r.starMapRecord);
  if (!rootUuidGroups.has(k)) rootUuidGroups.set(k, []);
  rootUuidGroups.get(k).push(r);
}
const multiRootUuidGroups = [...rootUuidGroups.entries()].filter(([, arr]) => arr.length > 1);

// 统计
const statusCountsAll = Object.fromEntries(STATUS_ORDER.map((s) => [s, items.filter((i) => i.overallStatus === s).length]));
const statusCountsByKind = Object.fromEntries(['location', 'celestial', 'jumpPoint'].map((kind) => [kind, Object.fromEntries(STATUS_ORDER.map((s) => [s, items.filter((i) => i.kind === kind && i.overallStatus === s).length]))]));
const statusCountsBySystem = Object.fromEntries(SYSTEMS.map((s) => [s, Object.fromEntries(STATUS_ORDER.map((st) => [st, items.filter((i) => i.system === s && i.overallStatus === st).length]))]));
const withRoots = items.filter((i) => i.sceneRootIds.length > 0);
const withRecord = items.filter((i) => i.record);
const primaryLayerCountsItems = countBy(withRoots, (i) => i.primaryRootLayer ?? 'NONE');
const primaryLayerCountsUnique = (() => {
  const byUuid = new Map();
  for (const i of withRoots) if (i.uuid) {
    const k = low(i.uuid);
    const cur = byUuid.get(k) ?? { layers: new Set(), kinds: new Set(), name: i.name };
    (i.primaryRootLayer ?? 'NONE').split('+').forEach((l) => cur.layers.add(l));
    cur.kinds.add(i.kind);
    byUuid.set(k, cur);
  }
  return countBy([...byUuid.values()], (v) => [...v.layers].sort().join('+'));
})();
const layerRows = withRoots.reduce((m, i) => { for (const l of i.rootLayers ?? []) m[l] = (m[l] ?? 0) + 1; return m; }, {});
const typeMatrix = (() => {
  const m = new Map();
  for (const it of items) {
    const k = `${it.kind}|${it.type}`;
    if (!m.has(k)) m.set(k, { kind: it.kind, type: it.type, total: 0 });
    const r = m.get(k); r.total++;
    for (const s of STATUS_ORDER) if (it.overallStatus === s) r[s] = (r[s] ?? 0) + 1;
  }
  return [...m.values()].sort((a, b) => b.total - a.total || a.kind.localeCompare(b.kind));
})();
const systemKindMatrix = (() => {
  const m = new Map();
  for (const it of items) {
    const k = `${it.system}|${it.kind}`;
    if (!m.has(k)) m.set(k, { system: it.system, kind: it.kind, total: 0 });
    const r = m.get(k); r.total++;
    for (const s of STATUS_ORDER) if (it.overallStatus === s) r[s] = (r[s] ?? 0) + 1;
  }
  return [...m.values()];
})();
const rootClassCounts = countBy(roots, (r) => r.class || '(none)');
const rootClassRecordCount = roots.filter((r) => r.classRecord).length;
const primaryRootCount = roots.filter((r) => items.some((i) => i.primarySceneRootIds.includes(r.rootId))).length;
const rowCount = (status) => items.filter((i) => i.overallStatus === status).length;
const uniqueStatusCounts = (() => {
  const byUuid = new Map();
  for (const i of items) {
    if (!i.uuid) continue;
    if (!byUuid.has(low(i.uuid))) byUuid.set(low(i.uuid), i.overallStatus);
  }
  const m = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0]));
  for (const s of byUuid.values()) m[s] = (m[s] ?? 0) + 1;
  return { total: byUuid.size, ...m };
})();
const bodySummary = (() => {
  const bodies = items.filter((i) => i.kind === 'celestial');
  const probed = bodies.filter((b) => b.bodyMeshEvidence?.status === 'candidate_probed_not_uuid_closed');
  const notLocated = bodies.filter((b) => b.bodyMeshEvidence?.status === 'not_located');
  const region = bodies.filter((b) => b.bodyMeshEvidence?.status === 'region_not_single_mesh');
  return {
    total: bodies.length,
    candidateProbed: probed.length, candidateUuids: probed.map((b) => b.uuid), candidateNames: probed.map((b) => b.name),
    notLocated: notLocated.length, notLocatedNames: notLocated.map((b) => `${b.system}/${b.name}`),
    notLocatedByType: countBy(notLocated, (b) => b.type),
    regionNotSingleMesh: region.length, regionNames: region.map((b) => `${b.system}/${b.name}`),
    bodyMeshCandidateClosedByUuid: 0,
  };
})();
const warnings = [];
if (unresolvedLookup.length) warnings.push(`locations-index 有 ${unresolvedLookup.length} 行无法在 system locations 中找到 instanceId`);
if (fieldMismatches.length) warnings.push(`locations-index 与 system locations 字段不一致 ${fieldMismatches.length} 处`);
if (referencedNotIndexed.length) warnings.push(`有 ${referencedNotIndexed.length} 个被场景根引用的容器未出现在摘要索引中`);
if (indexedNotReferenced.length) warnings.push(`摘要索引中有 ${indexedNotReferenced.length} 个容器未被当前根引用`);
if (assetModelMissing.length) warnings.push(`已读容器中有 ${assetModelMissing.length} 个非嵌入式模型路径在 Data/ 下找不到文件`);
if (containerStats.unattributedPlacements !== 0) warnings.push(`已读摘要中未归属到 Models 的放置数合计 ${containerStats.unattributedPlacements}`);
if (locIndex.locations.length !== sysLocationTotal) warnings.push(`locations-index(${locIndex.locations.length}) 与系统 locations 合计(${sysLocationTotal}) 不一致`);

// ---------- 序列化根（正常化：items 通过 rootId 引用） ----------
const sceneRootsOut = roots.map((r) => ({
  rootId: r.rootId, layer: r.layer, socpak: r.socpak, manifest: r.manifest,
  starMapRecord: r.starMapRecord, matchedWorkspace: r.matchedWorkspace,
  entityName: r.entityName, class: r.class, classGuid: r.classGuid, classRecord: r.classRecord,
  guid: r.guid, pos: r.pos, rot: r.rot, external: r.external,
  ownContainer: r.ownContainer, directContainerNames: r.directContainerNames,
  childCount: r.children.length, children: r.children,
  referencedContainerNames: r.referencedContainerNames,
}));
for (const r of sceneRootsOut) delete r._direct;

const summary = {
  auditedAt: new Date().toISOString(),
  sourceVersion,
  sources: {
    workspace: ['星图数据/locations-index.json', '星图数据/系统/STANTON.json', '星图数据/系统/PYRO.json', '星图数据/系统/NYX.json', '星图数据/galaxy.json'],
    recordsSourceDir: recordIndex.sourceDir,
    recordsIndex: '星图重建/审计/星图记录索引.json',
    manifestIndex: '星图重建/审计/容器清单.json',
    containerSummaryIndex: '星图重建/审计/容器摘要索引.json',
    extractedRoot: EXTRACTED,
    entityRecordsDir: RECORDS_DIR + '/entities',
  },
  workspace: {
    systems: SYSTEMS, galaxy: galaxy.systems?.map((s) => ({ code: s.code, name: s.name, nameZh: s.nameZh, coordinateQuality: s.coordinateQuality })) ?? [],
    locations: {
      rows: mergedLocations.length, systemLocationsRows: sysLocationTotal,
      uniqueUuid: new Set(mergedLocations.filter((r) => r.uuid).map((r) => low(r.uuid))).size,
      rowsWithUuid: mergedLocations.filter((r) => r.uuid).length,
      rowsWithoutUuid: mergedLocations.filter((r) => !r.uuid).length,
      duplicateUuidGroups: duplicateLocationGroups.length, rowsInDuplicateUuidGroups: duplicateLocationRows,
      coordinateQuality: countBy(mergedLocations, (r) => r.coordinateQuality ?? 'missing'),
    },
    celestialObjects: { total: 123, bySystem: Object.fromEntries(SYSTEMS.map((s) => [s, systemDocs[s].celestialObjects?.length ?? 0])), byType: countBy(items.filter((i) => i.kind === 'celestial'), (i) => i.type) },
    jumpPoints: { total: 16, bySystem: Object.fromEntries(SYSTEMS.map((s) => [s, systemDocs[s].jumpPoints?.length ?? 0])) },
    galaxyJumpPointConnections: galaxy.jumpPoints?.length ?? null,
    galaxyCoordinateConnections: galaxy.coordinateConnections?.length ?? null,
  },
  coverage: {
    totalObjects: items.length,
    byKind: countBy(items, (i) => i.kind),
    withOrWithoutUuid: { withUuid: items.filter((i) => i.uuid).length, withoutUuid: items.filter((i) => !i.uuid).length },
    withDataForgeRecord: withRecord.length,
    withSceneRoot: withRoots.length,
    uniqueObjectUuids: objectByUuid.size,
    uniqueUuidsWithRecord: matchedRecordRefs.size,
    uniqueUuidsWithSceneRoot: withRoots.filter((i) => i.uuid).reduce((set, i) => set.add(low(i.uuid)), new Set()).size,
    locationUuidRecord: { uniqueLocationUuids: locationUuidGroups.size, uniqueLocationUuidsWithRecord: [...locationUuidGroups.keys()].filter((k) => recordsByRef.has(k)).length },
    recordBreakdown,
    recordsAll: { records: recordsByRef.size, workspaceMatched: matchedRecordRefs.size, notInWorkspace: unmatchedRecordRefs.length },
    rootLayersByRow: layerRows,
    primaryLayerByRow: primaryLayerCountsItems,
    primaryLayerByUniqueUuid: primaryLayerCountsUnique,
    statusCountsAll, statusCountsByKind, statusCountsBySystem, uniqueStatusCounts,
    typeMatrix, systemKindMatrix,
  },
  records: {
    rawRecords: recordsByRef.size, uniqueRecords: recordIndex.uniqueRefs,
    nonStarMapRecords: recordIndex.xmlFiles - recordIndex.starMapObjectCount,
    recordTagTop: Object.fromEntries(Object.entries(countBy(recordIndex.records, (r) => r.recordTag)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12)),
    distinctGeomPaths: recordIndex.distinctGeomPaths, navIconCounts: recordIndex.navIconCounts, workspaceMatchedRefs: matchedRecordRefs.size,
  },
  sceneRoots: {
    totalWithStarMapRecord: roots.length, uniqueStarMapRecord: rootUniqueUuids.size,
    multiRootUuidGroups: multiRootUuidGroups.length, rootsInMultiRootGroups: multiRootUuidGroups.reduce((a, [, x]) => a + x.length, 0),
    matchedWorkspaceRoots: roots.filter((r) => r.matchedWorkspace).length,
    unmatchedWorkspaceRoots: unmatchedRoots.length,
    unmatchedWorkspaceUniqueStarMapRecord: new Set(unmatchedRoots.map((r) => low(r.starMapRecord))).size,
    byLayer: countBy(roots, (r) => r.layer), byClass: rootClassCounts,
    primaryRootsUsed: primaryRootCount,
    classGuidMapped: rootClassRecordCount, classGuidUnmapped: roots.length - rootClassRecordCount,
    childRefTotal: roots.reduce((a, r) => a + r.children.length, 0),
    childRefUniqueContainers: new Set(roots.flatMap((r) => r.children.map((c) => low(c.name)))).size,
    ownNameRoots: roots.filter((r) => r.ownContainer).length, noOwnNameRoots: roots.filter((r) => !r.ownContainer).length,
    rootReferencedUniqueContainers: referencedKeys.size,
  },
  containers: {
    ...containerStats,
    uniqueAllModels: containerStats.uniqueAllModels.size, uniqueAssetModels: containerStats.uniqueAssetModels.size, uniqueEmbeddedBrushModels: containerStats.uniqueEmbeddedBrushModels.size,
    assetModelMissingCount: assetModelMissing.length, assetModelMissingSample: assetModelMissing.slice(0, 30),
    assetModelMissingPaths: assetModelMissing, assetModelMissingByPrefix,
    warningBuckets, unknownPlacementKindContainers,
    topContainers, timeoutContainers, missingContainers,
    summaryIndexGeneratedAt: summaryIndex.generatedAt, runnerTimeoutMs: summaryIndex.timeoutMs, runnerConcurrency: summaryIndex.concurrency,
    referencedNotIndexed, indexedNotReferenced,
  },
  bodyMeshes: bodySummary,
  warnings,
  statusLabels: STATUS_LABEL,
  statusOrder: STATUS_ORDER,
  notes: [
    'A. 星图记录闭环：workspace UUID ↔ DataForge StarMapObject.__ref。',
    'B. 场景根闭环：StarMapObject.__ref ↔ .socpak manifest 根级 RastarLocationEntity/LocationObjectContainer/... 的 starMapRecord；主要绑定层优先 PU，否则 EA，否则 OTHER。',
    'C. 容器→模型闭环：主要根的直接目标容器（根有 own name 时用 own name；无 own name 时用全部子容器；own name 的 children 仅列为关联目标，不当作该对象本体几何）→ 容器摘要的模型放置。',
    'D. 天体本体网格：独立于场景容器，只认实际加载探测；4 条为候选（candidate_probed_not_uuid_closed），不是 UUID→模型闭环。',
    '超时/缺失/未读容器均不按“无模型”计入；geometry_empty 仅表示目标容器已成功读取且 PlacementCount=0。',
    '星图记录中的 starMapGeomPath/starMapMaterialPath 是 UI 标记/全息球线索，不参与场景模型证据。',
    '路径/位置/旋转/缩放保持原始值；本清单不做坐标重算、不修改任何模型或旧版星图。',
  ],
};

// ---------- 写 JSON ----------
const outPath = path.join(AUDIT_DIR, '星图资产审计清单.json');
fs.writeFileSync(outPath, JSON.stringify({
  schemaVersion: 'starmap-asset-audit-1.0',
  summary,
  items,
  sceneRoots: sceneRootsOut,
  unmatchedSceneRootIds: unmatchedRoots.map((r) => r.rootId),
  unmatchedSceneRoots: unmatchedRoots.map((r) => ({ rootId: r.rootId, layer: r.layer, socpak: r.socpak, starMapRecord: r.starMapRecord, entityName: r.entityName, class: r.class, guid: r.guid, pos: r.pos, rot: r.rot, ownContainer: r.ownContainer, childCount: r.children.length })),
  unmatchedWorkspaceRecordRefs: unmatchedRecordRefs,
}, null, 1), 'utf8');

// ---------- 写 CSV ----------
const csvCell = (v) => {
  let s;
  if (v === null || v === undefined) s = '';
  else if (Array.isArray(v)) s = v.join(' | ');
  else if (typeof v === 'object') s = JSON.stringify(v);
  else s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (headers, rows) => '\uFEFF' + [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

const mainHeaders = ['审计ID', '对象类别', '星系', '类型', '名称', '中文名', 'UUID', '实例ID', 'DataForge记录', '记录标签', '记录名称', 'NavIcon', '星图几何路径(UI)', '根级场景引用数', 'PU根数', 'EA根数', '主要绑定层', '总体状态', '直接目标容器数', '完成容器数', '有几何容器数', '超时或未读容器数', '缺失容器数', '总放置数', '唯一模型路径数', '资产模型路径数', '嵌入式Brush路径数', 'Brush放置数', 'Entity放置数', '代表模型(前5)', '天体本体网格状态', '天体本体候选', '阻塞原因'];
const mainRows = items.map((it) => {
  const ev = it.modelEvidence;
  const rootsOfItem = it.sceneRootIds.map((id) => rootById.get(id)).filter(Boolean);
  const top = (ev?.topModels ?? []).slice(0, 5).map((m) => `${m.path} ×${m.placements}${m.embeddedBrush ? ' [嵌入Brush]' : m.assetFileExists === false ? ' [文件缺失]' : ''}`).join(' | ');
  return [
    it.auditId, it.kind, it.system, it.type, it.name, it.nameZh, it.uuid, it.instanceId ?? it.id ?? '',
    it.record?.recordPath ?? '', it.record?.recordTag ?? '', it.record?.recordName ?? '', it.record?.navIcon ?? '', it.record?.starMapGeomPath ?? '',
    it.sceneRootIds.length, rootsOfItem.filter((r) => r.layer === 'PU').length, rootsOfItem.filter((r) => r.layer === 'EA').length, it.primaryRootLayer ?? '',
    it.overallStatus, ev?.counts.total ?? 0, ev?.counts.complete ?? 0, ev?.counts.linked ?? 0,
    (ev?.counts.timeout ?? 0) + (ev?.counts.pending ?? 0) + (ev?.counts.not_indexed ?? 0),
    (ev?.counts.missing ?? 0) + (ev?.counts.error ?? 0),
    ev?.placementTotal ?? 0, ev?.distinctModelPaths ?? 0, ev?.assetModelPaths ?? 0, ev?.embeddedBrushPaths ?? 0, ev?.brushPlacements ?? 0, ev?.entityPlacements ?? 0,
    top, it.bodyMeshEvidence?.status ?? '', it.bodyMeshEvidence?.candidates?.[0]?.mainModelPath ?? '', it.blockingReasons.join('；'),
  ];
});
fs.writeFileSync(path.join(AUDIT_DIR, '星图资产审计清单.csv'), toCsv(mainHeaders, mainRows), 'utf8');

const containerHeaders = ['容器路径', '状态', '是否可读', '总放置数', 'Brush放置数', 'Entity放置数', '唯一模型路径数', '材质覆盖数', '告警数', '超时/错误', '被根引用次数', '关联UUID数', '错误信息'];
const containerRows = Object.entries(summaryEntries)
  .map(([key, e]) => {
    const rec = containerRecords.get(key);
    const s = rec?.summary;
    const usage = containerUsage.get(key);
    return [
      e.container, e.status, s?.Exists ?? e.exists ?? false, s?.PlacementCount ?? '', s?.BrushPlacements ?? '', s?.EntityPlacements ?? '', s?.DistinctModels ?? '', s?.MaterialOverrides?.length ?? '', s?.WarningCount ?? '',
      e.status === 'timeout' ? `${e.durationMs}ms 超时` : (e.error ?? ''), usage?.rootIds.size ?? 0, usage?.uuids.size ?? 0, e.error ?? '',
    ];
  })
  .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
fs.writeFileSync(path.join(AUDIT_DIR, '容器模型汇总.csv'), toCsv(containerHeaders, containerRows), 'utf8');

// ---------- 控制台摘要 ----------
console.log('AUDIT_ITEMS', items.length, 'ROOTS', roots.length, 'UNMATCHED_ROOTS', unmatchedRoots.length);
console.log('STATUS_ALL', JSON.stringify(statusCountsAll));
console.log('STATUS_UNIQUE', JSON.stringify(uniqueStatusCounts));
console.log('STATUS_BY_KIND', JSON.stringify(statusCountsByKind));
console.log('CONTAINERS', JSON.stringify({ total: containerStats.totalReferenced, complete: containerStats.complete, missing: containerStats.missing, timeout: containerStats.timeout, error: containerStats.error, zero: containerStats.completeZeroGeometry, placements: containerStats.placementTotal, allModels: containerStats.uniqueAllModels.size, assetModels: containerStats.uniqueAssetModels.size, embedded: containerStats.uniqueEmbeddedBrushModels.size, assetMissing: assetModelMissing.length, unattributed: containerStats.unattributedPlacements }));
console.log('PRIMARY_LAYER_BY_ROW', JSON.stringify(primaryLayerCountsItems), 'BY_UNIQUE', JSON.stringify(primaryLayerCountsUnique));
console.log('BODY', JSON.stringify({ candidate: bodySummary.candidateNames, notLocated: bodySummary.notLocated, region: bodySummary.regionNotSingleMesh, byType: bodySummary.notLocatedByType }));
console.log('ROOT_CLASSES', JSON.stringify(rootClassCounts));
console.log('WARNINGS', JSON.stringify(warnings));
console.log('OUTPUT', outPath);

export { items, roots, sceneRootsOut, summary, containerRecords, summaryEntries };
