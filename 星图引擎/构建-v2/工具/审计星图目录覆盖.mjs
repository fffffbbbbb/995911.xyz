import fs from 'node:fs';
import path from 'node:path';

const workspace = path.resolve(import.meta.dirname, '..', '..', '..');
const dataDir = path.join(workspace, '星图引擎', '构建-v2', '数据');
const finitePosition = p => p && ['x', 'y', 'z'].every(k => Number.isFinite(Number(p[k])));
const catalog = JSON.parse(fs.readFileSync(path.join(dataDir, 'starmap-catalog.json'), 'utf8'));
const rootAudit = JSON.parse(fs.readFileSync(path.join(dataDir, 'scene-root-coordinate-closure.json'), 'utf8'));
const directAudit = JSON.parse(fs.readFileSync(path.join(dataDir, 'system-direct-parent-coordinate-audit.json'), 'utf8'));
const recursiveAudit = JSON.parse(fs.readFileSync(path.join(dataDir, 'recursive-soc-coordinate-audit.json'), 'utf8'));
const modelLibrary = JSON.parse(fs.readFileSync(path.join(workspace, '星图引擎', '构建-v2', '运行时', '模型', 'starmap-model-library.json'), 'utf8'));
const modelObjectIds = new Set(modelLibrary.assets.flatMap(asset => asset.objectIds ?? []));
const unboundModelRows = catalog.objects.filter(row => !modelObjectIds.has(row.id)).map(row => {
  const name = String(row.name ?? row.nameZh ?? '').toLowerCase();
  const reason = row.id === 'celestial:NYX:derived:NYX:qv-extraction'
    ? '派生采集区域没有坐标，无法绑定空间模型'
    : /jumppoint(locationsecurity|turrets)/.test(name)
      ? '跃迁点安保或炮塔内部标记，没有独立星图模型组'
      : '模型库中没有匹配的星图模型组';
  return { id: row.id, system: row.system, kind: row.kind, type: row.type ?? null, nameZh: row.nameZh ?? null, name: row.name ?? null, uuid: row.uuid ?? null, coordinateQuality: row.coordinateQuality ?? null, hasPosition: Boolean(finitePosition(row.position)), reason };
});

const positionKey = p => finitePosition(p) ? ['x', 'y', 'z'].map(k => Math.round(Number(p[k]) / 5)).join(':') : 'no-coordinate';
const tally = (rows, keyOf) => {
  const result = new Map();
  for (const row of rows) {
    const key = keyOf(row) ?? '(未提供)';
    result.set(key, (result.get(key) ?? 0) + 1);
  }
  return Object.fromEntries([...result].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))));
};
const asciiOnly = value => typeof value === 'string' && value.length > 0 && [...value].every(char => char.charCodeAt(0) < 128);
const uuidGroups = new Map();
for (const row of catalog.objects) {
  if (!row.uuid) continue;
  const key = `${row.system}|${row.uuid}`;
  if (!uuidGroups.has(key)) uuidGroups.set(key, []);
  uuidGroups.get(key).push(row);
}

const duplicateUuidGroups = [...uuidGroups.entries()].filter(([, rows]) => rows.length > 1).map(([key, rows]) => {
  const positions = new Map();
  for (const row of rows) {
    const pkey = positionKey(row.position);
    if (!positions.has(pkey)) positions.set(pkey, []);
    positions.get(pkey).push(row);
  }
  return {
    key,
    system: rows[0].system,
    uuid: rows[0].uuid,
    records: rows.length,
    positionGroups: positions.size,
    nameZh: [...new Set(rows.map(row => row.nameZh).filter(Boolean))],
    types: [...new Set(rows.map(row => row.type).filter(Boolean))],
    kinds: [...new Set(rows.map(row => row.kind).filter(Boolean))],
    rows: rows.map(row => ({ id: row.id, kind: row.kind, type: row.type, nameZh: row.nameZh ?? null, position: row.position ?? null, coordinateQuality: row.coordinateQuality ?? null }))
  };
});

const missingCoordinates = catalog.objects.filter(row => !finitePosition(row.position)).map(row => ({ id: row.id, system: row.system, kind: row.kind, type: row.type ?? null, nameZh: row.nameZh ?? null, name: row.name ?? null, recordPath: row.recordPath ?? null, uuid: row.uuid ?? null }));
const inheritedCoordinates = catalog.objects.filter(row => row.coordinateInheritedFrom).map(row => ({ id: row.id, system: row.system, nameZh: row.nameZh ?? row.name ?? null, uuid: row.uuid, position: row.position, inheritedFrom: row.coordinateInheritedFrom, sourceRecordPath: row.recordPath ?? null }));
const missingUuidGroups = new Map();
for (const row of missingCoordinates) {
  const key = row.uuid ? `${row.system}|${row.uuid}` : `${row.system}|no-uuid|${row.id}`;
  if (!missingUuidGroups.has(key)) missingUuidGroups.set(key, []);
  missingUuidGroups.get(key).push(row);
}
const missingCoordinateAnalysis = {
  rows: missingCoordinates.length,
  uniqueIdentityGroups: missingUuidGroups.size,
  rowsWithPositionedSameUuidRecord: missingCoordinates.filter(row => row.uuid && (uuidGroups.get(`${row.system}|${row.uuid}`) ?? []).some(sibling => finitePosition(sibling.position))).length,
  rowsWithoutPositionedSameUuidRecord: missingCoordinates.filter(row => !row.uuid || !(uuidGroups.get(`${row.system}|${row.uuid}`) ?? []).some(sibling => finitePosition(sibling.position))).length,
  groupsWithPositionedSameUuidRecord: [...missingUuidGroups.entries()].filter(([key, rows]) => rows.some(row => row.uuid && (uuidGroups.get(`${row.system}|${row.uuid}`) ?? []).some(sibling => finitePosition(sibling.position)))).length,
  groupsWithoutPositionedSameUuidRecord: [...missingUuidGroups.entries()].filter(([key, rows]) => !rows.some(row => row.uuid && (uuidGroups.get(`${row.system}|${row.uuid}`) ?? []).some(sibling => finitePosition(sibling.position)))).length,
  noUuidRows: missingCoordinates.filter(row => !row.uuid).length
};
const asciiLabelRows = catalog.objects.filter(row => asciiOnly(row.nameZh)).map(row => ({ id: row.id, system: row.system, kind: row.kind, type: row.type ?? null, nameZh: row.nameZh, englishName: row.name ?? null, uuid: row.uuid ?? null }));
const unknownTypeRows = catalog.objects.filter(row => String(row.type ?? '').toLowerCase() === 'unknown').map(row => ({ id: row.id, system: row.system, kind: row.kind, nameZh: row.nameZh ?? null, position: row.position ?? null, recordPath: row.recordPath ?? null }));

const systems = catalog.systems.map(system => {
  const rows = catalog.objects.filter(row => row.system === system.code);
  const coordinateRows = rows.filter(row => finitePosition(row.position));
  const duplicateGroups = duplicateUuidGroups.filter(group => group.system === system.code);
  const root = rootAudit.bySystem?.[system.code] ?? {};
  const direct = directAudit.systems.find(row => row.system === system.code);
  const recursive = recursiveAudit.summary.bySystem?.[system.code] ?? null;
  return {
    code: system.code,
    nameZh: system.nameZh,
    records: rows.length,
    modelBoundRecords: rows.filter(row => modelObjectIds.has(row.id)).length,
    modelUnboundRecords: rows.filter(row => !modelObjectIds.has(row.id)).length,
    byKind: tally(rows, row => row.kind),
    byType: tally(rows, row => row.type),
    coordinateRecords: coordinateRows.length,
    missingCoordinateRecords: rows.length - coordinateRows.length,
    sceneRootRecords: rows.filter(row => row.rootRefs?.length).length,
    sceneStatus: tally(rows, row => row.overallStatus),
    duplicateUuidGroups: duplicateGroups.length,
    duplicateUuidGroupsWithMultiplePositions: duplicateGroups.filter(group => group.positionGroups > 1).length,
    rootClosureBaseline: root,
    directParentCoordinateAudit: direct ? {
      uniquePositionGroups: direct.scalarFirstWxyzSystemFrame.uniqueCoordinateGroups,
      uniquePlacementInstances: direct.scalarFirstWxyzSystemFrame.uniqueCoordinatePlacements,
      uniqueRecordGroups: direct.scalarFirstWxyzSystemFrame.uniqueRecordGroups,
      duplicateIdentityGroups: direct.scalarFirstWxyzSystemFrame.duplicateIdentityGroups,
      unresolvedGroups: direct.scalarFirstWxyzSystemFrame.unresolvedGroups
    } : null,
    recursiveContainerCoordinateAudit: recursive ? {
      maxDepth: recursive.maxDepth,
      traversedStarMapPlacements: recursive.traversedStarMapPlacements,
      uuidFoundInCatalog: recursive.uuidFoundInCatalog,
      coordinateClosedWithinOneMeter: recursive.coordinateClosedWithinOneMeter,
      uniqueCatalogIdsClosed: recursive.uniqueCatalogIdsClosed,
      uniqueCoordinatesClosed: recursive.uniqueCoordinatesClosed,
      coordinateMismatchWithCatalogUuid: recursive.coordinateMismatchWithCatalogUuid,
      uuidMissingFromSystemCatalog: recursive.uuidMissingFromSystemCatalog
    } : null
  };
});

const report = {
  schema: 'starmap-rebuild.catalog-coverage-audit/1',
  generatedAt: new Date().toISOString(),
  sourceVersion: catalog.sourceVersion,
  totalRecords: catalog.objects.length,
  modelCoverage: {
    assetGroups: modelLibrary.assets.length,
    uniqueObjectIds: modelObjectIds.size,
    boundRecords: catalog.objects.filter(row => modelObjectIds.has(row.id)).length,
    unboundRecords: unboundModelRows.length,
    caveat: '这里统计的是 DataForge 星图低模分组绑定，不代表行星地表实体或空间站完整实体模型绑定。',
    unboundRows: unboundModelRows
  },
  systems,
  coordinateRecords: catalog.objects.filter(row => finitePosition(row.position)).length,
  coordinateInheritance: { count: inheritedCoordinates.length, method: 'same-system UUID match to exact-position siblings, accepted only when sibling positions agree within 1 m', records: inheritedCoordinates },
  coordinateQualitySummary: tally(catalog.objects, row => row.coordinateQuality ?? 'missing'),
  missingCoordinates,
  missingCoordinateAnalysis,
  asciiLabelRows,
  unknownTypeRows,
  duplicateUuidSummary: {
    groups: duplicateUuidGroups.length,
    recordsInGroups: duplicateUuidGroups.reduce((sum, group) => sum + group.records, 0),
    singlePositionGroups: duplicateUuidGroups.filter(group => group.positionGroups === 1).length,
    multiPositionGroups: duplicateUuidGroups.filter(group => group.positionGroups > 1).length,
    multiPositionExamples: duplicateUuidGroups.filter(group => group.positionGroups > 1).sort((a, b) => b.records - a.records).slice(0, 30)
  },
  caveats: [
    '同 UUID 的多坐标记录可能是同一可复用任务地点在不同场景中的有效实例，不能仅凭 UUID 删除。',
    '本目录只为同系统、同 UUID 且所有精确坐标 sibling 相差不超过 1 m 的 jumpPoint 索引项补入坐标，并保留 coordinateInheritedFrom 来源字段；不同位置或无精确 sibling 的记录不继承坐标。',
    'ASCII 名称清单包含任务模板、地点代号、跃迁设施内部标记和未初始化占位名，不应统统机器直译。',
    '缺坐标记录数是目录记录口径，不等同于缺失地点数。同 UUID 的另一类记录可能已有精确坐标，可由运行时按 UUID 去重展示。',
    '没有同 UUID 坐标记录的对象继续保留在目录和搜索中，但不应绘制到猜测位置或参加精确航程估算。',
    '星图模型绑定指 DataForge 星图低模分组的对象 ID 关联，不等于完整实体模型、行星地表模型或可步行场景。',
    '场景根引用数、坐标目录记录数和可视地图对象数使用不同统计口径。'
  ]
};

const jsonPath = path.join(dataDir, 'catalog-coverage-audit.json');
const mdPath = path.join(dataDir, 'catalog-coverage-audit.md');
fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
const lines = [
  '# 星图目录覆盖与异常项审计',
  '',
  `- 数据版本：${report.sourceVersion}`,
  `- 目录记录：${report.totalRecords}`,
  `- 有坐标：${report.coordinateRecords}`,
  `- 同 UUID 精确坐标继承：${report.coordinateInheritance.count} 条；继承项保留来源 ID，且要求 sibling 坐标相差不超过 1 米。`,
  `- 坐标来源等级：${Object.entries(report.coordinateQualitySummary).map(([quality, count]) => `${quality} ${count}`).join('、')}。`,
  `- 无坐标记录：${report.missingCoordinateAnalysis.rows} 条，分属 ${report.missingCoordinateAnalysis.uniqueIdentityGroups} 个对象身份组。`,
  `- 其中 ${report.missingCoordinateAnalysis.rowsWithPositionedSameUuidRecord} 条记录有同 UUID 的带坐标记录，${report.missingCoordinateAnalysis.rowsWithoutPositionedSameUuidRecord} 条没有同 UUID 坐标记录；后者仍需保留为不可定位项。`,
  `- ASCII 名称/代码候选：${report.asciiLabelRows.length}`,
  `- 类型为 unknown：${report.unknownTypeRows.length}`,
  `- 同 UUID 多记录组：${report.duplicateUuidSummary.groups} 组，其中多位置 ${report.duplicateUuidSummary.multiPositionGroups} 组、单位置 ${report.duplicateUuidSummary.singlePositionGroups} 组。`,
  '',
  '## 星系概况',
  '',
  '| 星系 | 记录 | 星图模型已绑定 | 有坐标 | 缺坐标 | 有场景根 | UUID 重复组 | 多位置 UUID 组 | 直接父容器唯一位置实例 |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...systems.map(row => `| ${row.nameZh} · ${row.code} | ${row.records} | ${row.modelBoundRecords} | ${row.coordinateRecords} | ${row.missingCoordinateRecords} | ${row.sceneRootRecords} | ${row.duplicateUuidGroups} | ${row.duplicateUuidGroupsWithMultiplePositions} | ${row.directParentCoordinateAudit?.uniquePlacementInstances ?? '—'} |`),
  '',
  '## 递归容器位置闭环',
  '',
  '此表按 StarMapRecord UUID 追踪标准星系根下的命名 SOC 容器路径。容差为一米，统计包含容器摆放实例与去重目录身份两种口径。',
  '',
  '| 星系 | 审计深度 | 摆放实例 | UUID 命中 | 一米内闭环 | 去重目录 ID | 去重坐标 | UUID 与坐标冲突 | 目录无此 UUID |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...systems.map(row => {
    const audit = row.recursiveContainerCoordinateAudit;
    return `| ${row.nameZh} · ${row.code} | ${audit?.maxDepth ?? '—'} | ${audit?.traversedStarMapPlacements ?? '—'} | ${audit?.uuidFoundInCatalog ?? '—'} | ${audit?.coordinateClosedWithinOneMeter ?? '—'} | ${audit?.uniqueCatalogIdsClosed ?? '—'} | ${audit?.uniqueCoordinatesClosed ?? '—'} | ${audit?.coordinateMismatchWithCatalogUuid ?? '—'} | ${audit?.uuidMissingFromSystemCatalog ?? '—'} |`;
  }),
  '',
  `全量容器路径报告见 [递归 SOC 坐标审计](recursive-soc-coordinate-audit.md)。`,
  '',
  '## 星图低模绑定覆盖',
  '',
  `- 模型库：${report.modelCoverage.assetGroups} 组，覆盖 ${report.modelCoverage.boundRecords}/${report.totalRecords} 条目录记录。`,
  `- 未绑定：${report.modelCoverage.unboundRecords} 条。${report.modelCoverage.caveat}`,
  '',
  '| 星系 | 名称 | 类型 | 坐标 | 未绑定原因 | 目录 ID |',
  '| --- | --- | --- | --- | --- | --- |',
  ...unboundModelRows.map(row => `| ${row.system} | ${row.nameZh ?? row.name ?? '未命名'} | ${row.type ?? row.kind} | ${row.hasPosition ? row.coordinateQuality ?? '有坐标' : '无'} | ${row.reason} | \`${row.id}\` |`),
  '',
  '## 数据口径',
  '',
  ...report.caveats.map(text => `- ${text}`),
  '',
  '## 同 UUID 精确坐标继承',
  '',
  '| 星系 | 名称 | 记录 ID | 坐标来源记录 | UUID |',
  '| --- | --- | --- | --- | --- |',
  ...inheritedCoordinates.map(row => `| ${row.system} | ${row.nameZh ?? '未命名'} | \`${row.id}\` | \`${row.inheritedFrom}\` | \`${row.uuid}\` |`),
  '',
  '## 无坐标记录（按身份区分）',
  '',
  '| 星系 | 类型 | 名称 | 目录 ID | 源记录 |',
  '| --- | --- | --- | --- | --- |',
  ...missingCoordinates.map(row => `| ${row.system} | ${row.type ?? row.kind} | ${row.nameZh ?? row.name ?? '未命名'} | \`${row.id}\` | \`${row.recordPath ?? '无'}\` |`),
  '',
  '## 未汉化或代号形式的标签候选',
  '',
  '| 星系 | 类型 | 标签 | 名称 | 目录 ID |',
  '| --- | --- | --- | --- | --- |',
  ...asciiLabelRows.map(row => `| ${row.system} | ${row.type ?? row.kind} | \`${row.nameZh}\` | ${row.englishName ?? ''} | \`${row.id}\` |`),
  '',
  '## 未识别类型记录',
  '',
  '| 星系 | 名称 | 目录 ID | 源记录 |',
  '| --- | --- | --- | --- |',
  ...unknownTypeRows.map(row => `| ${row.system} | ${row.nameZh ?? '未命名'} | \`${row.id}\` | \`${row.recordPath ?? '无'}\` |`),
  '',
  '## 重复 UUID 多位置样本',
  '',
  '| 星系 | UUID | 记录数 | 不同位置数 | 名称 |',
  '| --- | --- | ---: | ---: | --- |',
  ...report.duplicateUuidSummary.multiPositionExamples.map(group => `| ${group.system} | \`${group.uuid}\` | ${group.records} | ${group.positionGroups} | ${group.nameZh.join(' / ')} |`),
  '',
  '机器可读详情见 `catalog-coverage-audit.json`。'
];
fs.writeFileSync(mdPath, `${lines.join('\n')}\n`);
console.log(JSON.stringify({ json: path.relative(workspace, jsonPath), markdown: path.relative(workspace, mdPath), totals: { records: report.totalRecords, coordinates: report.coordinateRecords, inheritedCoordinates: inheritedCoordinates.length, missingCoordinates: report.missingCoordinates.length, asciiLabels: report.asciiLabelRows.length, unknownTypes: report.unknownTypeRows.length, duplicateUuidGroups: report.duplicateUuidSummary.groups, multiPositionUuidGroups: report.duplicateUuidSummary.multiPositionGroups }, systems: systems.map(row => ({ code: row.code, records: row.records, coordinateRecords: row.coordinateRecords, missingCoordinates: row.missingCoordinateRecords, directParentInstances: row.directParentCoordinateAudit?.uniquePlacementInstances ?? null })) }, null, 2));
