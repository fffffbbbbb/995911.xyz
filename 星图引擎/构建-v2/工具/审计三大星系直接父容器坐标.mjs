import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const workspace = path.resolve(import.meta.dirname, '..', '..', '..');
const dataDir = path.join(workspace, '星图引擎', '构建-v2', '数据');
const audit = JSON.parse(fs.readFileSync(path.join(dataDir, 'scene-root-coordinate-closure.json'), 'utf8'));
const catalog = JSON.parse(fs.readFileSync(path.join(dataDir, 'starmap-catalog.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(workspace, '星图引擎', '审计', '容器清单.json'), 'utf8'));
const systems = [
  { id: 'STANTON', container: 'stantonsystem.socpak', star: 'stantonstar.socpak' },
  { id: 'NYX', container: 'nyxsystem.socpak', star: 'nyxstar.socpak' },
  { id: 'PYRO', container: 'pyrosystem.socpak', star: 'pyrostar.socpak' }
];
const normPath = value => String(value ?? '').replaceAll('\\', '/').toLowerCase();
const finitePosition = p => p && ['x', 'y', 'z'].every(k => Number.isFinite(Number(p[k])));
const vec = value => {
  const values = String(value ?? '').split(',').map(Number);
  return values.length === 3 && values.every(Number.isFinite) ? values : null;
};
const quat = (value, order) => {
  const values = String(value ?? '').split(',').map(Number);
  if (values.length !== 4 || !values.every(Number.isFinite)) return null;
  const [w, x, y, z] = order === 'wxyz' ? values : [values[3], values[0], values[1], values[2]];
  const length = Math.hypot(w, x, y, z);
  if (!(length > 0)) return null;
  return [x / length, y / length, z / length, w / length];
};
const rotate = ([x, y, z], [qx, qy, qz, qw]) => {
  const tx = 2 * (qy * z - qz * y);
  const ty = 2 * (qz * x - qx * z);
  const tz = 2 * (qx * y - qy * x);
  return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx];
};
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const positionKey = p => [p.x, p.y, p.z].join(',');
const rowsBySystemAndUuid = new Map();
for (const row of catalog.objects) {
  if (!row.uuid || !finitePosition(row.position)) continue;
  const key = `${row.system}|${row.uuid}`;
  if (!rowsBySystemAndUuid.has(key)) rowsBySystemAndUuid.set(key, new Map());
  rowsBySystemAndUuid.get(key).set(row.id, row);
}
const closureRowsByObjectId = new Map();
for (const row of audit.objects) {
  if (!closureRowsByObjectId.has(row.objectId)) closureRowsByObjectId.set(row.objectId, []);
  closureRowsByObjectId.get(row.objectId).push(row);
}

const systemResults = [];
for (const system of systems) {
  const systemRoot = manifest.Roots.find(row => normPath(row.Socpak).endsWith(`/${system.container}`) && normPath(row.Name).endsWith(`/${system.star}`));
  assert.ok(systemRoot, `${system.id} system root exists`);
  const rootPosition = vec(systemRoot.Pos);
  const rootRotationWxyz = quat(systemRoot.Rot, 'wxyz');
  assert.ok(rootPosition && rootRotationWxyz, `${system.id} root transform parses`);
  const placementsByContainer = new Map();
  for (const child of systemRoot.Children) {
    const key = normPath(child.Name);
    if (!placementsByContainer.has(key)) placementsByContainer.set(key, new Map());
    placementsByContainer.get(key).set(child.Guid, child);
  }
  const rows = audit.objects.filter(row => row.system === system.id);
  const groups = new Map();
  for (const row of rows) {
    if (!finitePosition(row.rootPosition)) continue;
    const uuid = row.objectId.split(':')[1];
    const key = [row.rootId, normPath(row.socpak), uuid, row.rootPosition.x, row.rootPosition.y, row.rootPosition.z, row.rootRotation].join('|');
    if (!groups.has(key)) groups.set(key, row);
  }

  const evaluate = (order, applySystemRootRotation) => {
    const resolved = [];
    let groupsWithoutParent = 0;
    let groupsWithoutCoordinates = 0;
    for (const row of groups.values()) {
      const placements = [...(placementsByContainer.get(normPath(row.socpak))?.values() ?? [])];
      const records = [...(rowsBySystemAndUuid.get(`${system.id}|${row.objectId.split(':')[1]}`)?.values() ?? [])];
      if (!placements.length) { groupsWithoutParent++; continue; }
      if (!records.length) { groupsWithoutCoordinates++; continue; }
      const localPosition = [row.rootPosition.x, row.rootPosition.y, row.rootPosition.z];
      const matchedPlacements = placements.map(placement => {
        const childPosition = vec(placement.Pos);
        const childRotation = quat(placement.Rot, order);
        if (!childPosition || !childRotation) return { guid: placement.Guid, entityName: placement.EntityName, matches: [], coordinateMatches: [] };
        const childLocal = add(childPosition, rotate(localPosition, childRotation));
        const world = add(rootPosition, applySystemRootRotation ? rotate(childLocal, rootRotationWxyz) : childLocal);
        const matches = records.map(record => ({ record, errorMeters: distance(world, [record.position.x, record.position.y, record.position.z]) }))
          .filter(candidate => candidate.errorMeters <= 1)
          .map(candidate => ({ id: candidate.record.id, kind: candidate.record.id.split(':')[0], name: candidate.record.nameZh ?? candidate.record.name ?? '', position: candidate.record.position, errorMeters: candidate.errorMeters }));
        const coordinateMatches = new Map();
        for (const match of matches) {
          const key = positionKey(match.position);
          const value = coordinateMatches.get(key) ?? { position: match.position, records: [], errorMeters: match.errorMeters };
          value.records.push({ id: match.id, kind: match.kind, name: match.name });
          value.errorMeters = Math.min(value.errorMeters, match.errorMeters);
          coordinateMatches.set(key, value);
        }
        return { guid: placement.Guid, entityName: placement.EntityName, matches, coordinateMatches: [...coordinateMatches.values()] };
      });
      const targetKeys = matchedPlacements.map(placement => placement.coordinateMatches.length === 1 ? positionKey(placement.coordinateMatches[0].position) : null);
      const oneToOneCoordinate = targetKeys.length > 0 && targetKeys.every(Boolean) && new Set(targetKeys).size === targetKeys.length;
      const exactIds = matchedPlacements.flatMap(placement => placement.matches.map(match => match.id));
      const oneToOneRecordIdentity = matchedPlacements.length > 0 && matchedPlacements.every(placement => placement.matches.length === 1) && new Set(exactIds).size === matchedPlacements.length;
      resolved.push({
        rootId: row.rootId,
        uuid: row.objectId.split(':')[1],
        name: row.nameZh ?? row.name ?? row.objectId,
        type: row.type,
        container: row.socpak,
        placementCount: placements.length,
        coordinateCandidateCount: records.length,
        oneToOneCoordinate,
        oneToOneRecordIdentity,
        placements: matchedPlacements
      });
    }
    return {
      directParentGroups: resolved.length,
      groupsWithoutParent,
      groupsWithoutCoordinates,
      uniqueCoordinateGroups: resolved.filter(group => group.oneToOneCoordinate).length,
      uniqueCoordinatePlacements: resolved.filter(group => group.oneToOneCoordinate).reduce((sum, group) => sum + group.placementCount, 0),
      uniqueRecordGroups: resolved.filter(group => group.oneToOneRecordIdentity).length,
      uniqueRecordPlacements: resolved.filter(group => group.oneToOneRecordIdentity).reduce((sum, group) => sum + group.placementCount, 0),
      duplicateIdentityGroups: resolved.filter(group => group.oneToOneCoordinate && !group.oneToOneRecordIdentity).length,
      unresolvedGroups: resolved.filter(group => !group.oneToOneCoordinate).length,
      resolved
    };
  };

  const scalarFirst = evaluate('wxyz', false);
  const scalarLast = evaluate('xyzw', false);
  const withSystemRootRotation = evaluate('wxyz', true);
  if (system.id === 'NYX') assert.ok(scalarFirst.uniqueCoordinateGroups > scalarLast.uniqueCoordinateGroups, 'Nyx confirms scalar-first manifest quaternion order');
  if (system.id === 'PYRO') {
    assert.ok(scalarFirst.uniqueCoordinateGroups > 0, 'Pyro direct child positions close in system coordinates');
    assert.equal(withSystemRootRotation.uniqueCoordinateGroups, 0, 'Pyro star asset rotation must not be treated as system coordinate-axis rotation');
  }
  const spatialPoints = new Set();
  const matchedRecordIds = new Set();
  for (const group of scalarFirst.resolved.filter(candidate => candidate.oneToOneCoordinate)) {
    for (const placement of group.placements) {
      const coordinate = placement.coordinateMatches[0];
      spatialPoints.add(positionKey(coordinate.position));
      for (const record of coordinate.records) matchedRecordIds.add(record.id);
    }
  }
  const priorStatusCounts = { previouslyUnconfirmed: 0, alreadyBaselineClosed: 0, mixed: 0, missingBaselineRow: 0 };
  for (const id of matchedRecordIds) {
    const previousRows = closureRowsByObjectId.get(id) ?? [];
    if (!previousRows.length) priorStatusCounts.missingBaselineRow++;
    else if (previousRows.every(row => row.frame === 'unconfirmed')) priorStatusCounts.previouslyUnconfirmed++;
    else if (previousRows.some(row => row.frame === 'unconfirmed')) priorStatusCounts.mixed++;
    else priorStatusCounts.alreadyBaselineClosed++;
  }
  systemResults.push({
    system: system.id,
    rootReferences: rows.length,
    uniqueRootTransforms: groups.size,
    systemRootChildren: systemRoot.Children.length,
    rootRotationWxyz: systemRoot.Rot,
    matchedCoordinatePoints: spatialPoints.size,
    matchedCatalogRecordIds: matchedRecordIds.size,
    priorStatusCounts,
    scalarFirstWxyzSystemFrame: Object.fromEntries(Object.entries(scalarFirst).filter(([key]) => key !== 'resolved')),
    scalarLastXyzw: Object.fromEntries(Object.entries(scalarLast).filter(([key]) => key !== 'resolved')),
    scalarFirstWxyzApplyingStarAssetRotation: Object.fromEntries(Object.entries(withSystemRootRotation).filter(([key]) => key !== 'resolved')),
    uniqueCoordinateGroups: scalarFirst.resolved.filter(group => group.oneToOneCoordinate),
    coordinateUniqueIdentityAmbiguousGroups: scalarFirst.resolved.filter(group => group.oneToOneCoordinate && !group.oneToOneRecordIdentity),
    spatiallyUnresolvedGroups: scalarFirst.resolved.filter(group => !group.oneToOneCoordinate),
    applyingStarAssetRotationGroups: withSystemRootRotation.resolved.filter(group => group.oneToOneCoordinate)
  });
}

const output = {
  schema: 'starmap-rebuild.system-direct-parent-coordinate-audit/1',
  generatedAt: new Date().toISOString(),
  snapshot: audit.summary.sourceVersion,
  toleranceMeters: 1,
  transform: 'SOC scalar-first w,x,y,z quaternions; scene-root local position → direct child placement → system-root transform',
  caveat: 'Only direct children of each system-root container are covered here. This does not close nested parent chains or validate model identity, visual orientation, scale, texture, or all locations.',
  systems: systemResults
};
const jsonPath = path.join(dataDir, 'system-direct-parent-coordinate-audit.json');
fs.writeFileSync(jsonPath, `${JSON.stringify(output, null, 2)}\n`);
const md = [
  '# 三大星系直接父容器坐标核验',
  '',
  `- 数据版本：${output.snapshot}`,
  '- 误差容差：1 米',
  '- 说明：只审计星系根的直接子容器实例，不涵盖更深的父级链，也不代表模型绑定和朝向通过核验。',
  '',
  '| 星系 | 根引用 | 去重根变换 | 顶层子放置 | 直接父组 | 唯一位置组 | 唯一位置实例 | 记录身份唯一组 | 身份重复组 | 空间未闭环组 |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...systemResults.map(row => `| ${row.system} | ${row.rootReferences} | ${row.uniqueRootTransforms} | ${row.systemRootChildren} | ${row.scalarFirstWxyzSystemFrame.directParentGroups} | ${row.scalarFirstWxyzSystemFrame.uniqueCoordinateGroups} | ${row.scalarFirstWxyzSystemFrame.uniqueCoordinatePlacements} | ${row.scalarFirstWxyzSystemFrame.uniqueRecordGroups} | ${row.scalarFirstWxyzSystemFrame.duplicateIdentityGroups} | ${row.scalarFirstWxyzSystemFrame.unresolvedGroups} |`),
  '',
  ...systemResults.map(row => `## ${row.system}\n\n- 标量在前 w,x,y,z，不把星体资源自身朝向套用到系统坐标：${row.scalarFirstWxyzSystemFrame.uniqueCoordinateGroups} 组、${row.scalarFirstWxyzSystemFrame.uniqueCoordinatePlacements} 个容器实例得到唯一位置；${row.scalarFirstWxyzSystemFrame.uniqueRecordGroups} 组记录身份也唯一。\n- 本次唯一坐标点：${row.matchedCoordinatePoints}；关联目录记录 ID：${row.matchedCatalogRecordIds}。\n- 其中此前根坐标基线标为未确认的目录记录 ID：${row.priorStatusCounts.previouslyUnconfirmed}；此前已闭环：${row.priorStatusCounts.alreadyBaselineClosed}；跨记录状态不一致：${row.priorStatusCounts.mixed}；基线无对应行：${row.priorStatusCounts.missingBaselineRow}。\n- 标量在后 x,y,z,w：${row.scalarLastXyzw.uniqueCoordinateGroups} 组、${row.scalarLastXyzw.uniqueCoordinatePlacements} 个实例得到唯一位置。\n- 标量在前并将星体资源自身朝向套入系统坐标：${row.scalarFirstWxyzApplyingStarAssetRotation.uniqueCoordinateGroups} 组。\n- 根四元数：\`${row.rootRotationWxyz}\`。\n`),
  '逐实例位置、坐标记录候选和歧义状态见 `system-direct-parent-coordinate-audit.json`。',
  ''
].join('\n');
const mdPath = path.join(dataDir, 'system-direct-parent-coordinate-audit.md');
fs.writeFileSync(mdPath, md);
console.log(JSON.stringify({ json: path.relative(workspace, jsonPath), markdown: path.relative(workspace, mdPath), systems: systemResults.map(row => ({ system: row.system, rootReferences: row.rootReferences, uniqueRootTransforms: row.uniqueRootTransforms, matchedCoordinatePoints: row.matchedCoordinatePoints, matchedCatalogRecordIds: row.matchedCatalogRecordIds, priorStatusCounts: row.priorStatusCounts, systemFrame: row.scalarFirstWxyzSystemFrame, applyingStarAssetRotation: row.scalarFirstWxyzApplyingStarAssetRotation, scalarLastUniqueCoordinateGroups: row.scalarLastXyzw.uniqueCoordinateGroups })) }, null, 2));
