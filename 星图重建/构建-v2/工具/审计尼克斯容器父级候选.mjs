import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const workspace = path.resolve(import.meta.dirname, '..', '..', '..');
const dataDir = path.join(workspace, '星图重建', '构建-v2', '数据');
const audit = JSON.parse(fs.readFileSync(path.join(dataDir, 'scene-root-coordinate-closure.json'), 'utf8'));
const catalog = JSON.parse(fs.readFileSync(path.join(dataDir, 'starmap-catalog.json'), 'utf8'));
const manifests = JSON.parse(fs.readFileSync(path.join(workspace, '星图重建', '审计', '容器清单.json'), 'utf8'));
const normPath = value => String(value ?? '').replaceAll('\\', '/').toLowerCase();
const finitePosition = p => p && ['x', 'y', 'z'].every(k => Number.isFinite(Number(p[k])));
const vec = value => {
  const v = String(value ?? '').split(',').map(Number);
  return v.length === 3 && v.every(Number.isFinite) ? v : null;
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
const nyxSystem = manifests.Roots.find(row => normPath(row.Socpak).endsWith('/nyx/nyxsystem.socpak') && normPath(row.Name).endsWith('/nyx/nyxstar.socpak'));
assert.ok(nyxSystem, 'Nyx star root exists in the extracted container index');
assert.equal(nyxSystem.Children.length, 226, 'Nyx star root has the expected 226 direct placements');

const placementsByContainer = new Map();
for (const child of nyxSystem.Children) {
  const key = normPath(child.Name);
  if (!placementsByContainer.has(key)) placementsByContainer.set(key, new Map());
  placementsByContainer.get(key).set(child.Guid, child);
}
const recordsByUuid = new Map();
for (const row of catalog.objects) {
  if (row.system !== 'NYX' || !row.uuid || !finitePosition(row.position)) continue;
  if (!recordsByUuid.has(row.uuid)) recordsByUuid.set(row.uuid, new Map());
  recordsByUuid.get(row.uuid).set(row.id, row);
}

const nyxRows = audit.objects.filter(row => row.system === 'NYX');
const groupRows = new Map();
for (const row of nyxRows) {
  if (!finitePosition(row.rootPosition)) continue;
  const key = [row.rootId, normPath(row.socpak), row.objectId.split(':')[1], row.rootPosition.x, row.rootPosition.y, row.rootPosition.z, row.rootRotation].join('|');
  if (!groupRows.has(key)) groupRows.set(key, row);
}

const evaluateOrder = order => {
  const groups = [];
  let groupsWithoutParent = 0;
  let groupsWithoutCoordinates = 0;
  for (const row of groupRows.values()) {
    const placements = [...(placementsByContainer.get(normPath(row.socpak))?.values() ?? [])];
    const records = [...(recordsByUuid.get(row.objectId.split(':')[1])?.values() ?? [])];
    if (!placements.length) {
      groupsWithoutParent++;
      continue;
    }
    if (!records.length) {
      groupsWithoutCoordinates++;
      continue;
    }
    const local = [row.rootPosition.x, row.rootPosition.y, row.rootPosition.z];
    const edges = placements.map(placement => {
      const position = vec(placement.Pos);
      const rotation = quat(placement.Rot, order);
      if (!position || !rotation) return { placementGuid: placement.Guid, entityName: placement.EntityName, matches: [], coordinateMatches: [] };
      const world = add(position, rotate(local, rotation));
      const matches = records.map(record => ({ record, errorMeters: distance(world, [record.position.x, record.position.y, record.position.z]) }))
        .filter(candidate => candidate.errorMeters <= 1)
        .map(candidate => ({ id: candidate.record.id, name: candidate.record.nameZh ?? candidate.record.name ?? '', errorMeters: candidate.errorMeters }));
      const coordinateMap = new Map();
      for (const candidate of records.map(record => ({ record, errorMeters: distance(world, [record.position.x, record.position.y, record.position.z]) })).filter(candidate => candidate.errorMeters <= 1)) {
        const key = [candidate.record.position.x, candidate.record.position.y, candidate.record.position.z].join(',');
        const coordinate = coordinateMap.get(key) ?? { position: candidate.record.position, records: [], errorMeters: candidate.errorMeters };
        coordinate.records.push({ id: candidate.record.id, name: candidate.record.nameZh ?? candidate.record.name ?? '' });
        coordinate.errorMeters = Math.min(coordinate.errorMeters, candidate.errorMeters);
        coordinateMap.set(key, coordinate);
      }
      return { placementGuid: placement.Guid, entityName: placement.EntityName, matches, coordinateMatches: [...coordinateMap.values()] };
    });
    const matchedIds = edges.flatMap(edge => edge.matches.map(match => match.id));
    const coordinateKeys = edges.map(edge => edge.coordinateMatches.length === 1 ? [edge.coordinateMatches[0].position.x, edge.coordinateMatches[0].position.y, edge.coordinateMatches[0].position.z].join(',') : null);
    const isOneToOneCoordinate = edges.length > 0 && coordinateKeys.every(Boolean) && new Set(coordinateKeys).size === edges.length;
    const isOneToOneRecord = edges.length > 0 && edges.every(edge => edge.matches.length === 1) && new Set(matchedIds).size === edges.length;
    groups.push({
      rootId: row.rootId,
      uuid: row.objectId.split(':')[1],
      name: row.nameZh ?? row.name ?? row.objectId,
      type: row.type,
      container: row.socpak,
      placementCount: placements.length,
      coordinateCandidateCount: records.length,
      exactPairCount: edges.reduce((sum, edge) => sum + edge.matches.length, 0),
      oneToOneCoordinateClosure: isOneToOneCoordinate,
      oneToOneRecordIdentityClosure: isOneToOneRecord,
      duplicateRecordsAtMatchedCoordinates: edges.some(edge => edge.coordinateMatches.some(coordinate => coordinate.records.length > 1)),
      placements: edges
    });
  }
  return {
    order,
    directParentGroups: groups.length,
    groupsWithoutParent,
    groupsWithoutCoordinates,
    oneToOneCoordinateGroups: groups.filter(group => group.oneToOneCoordinateClosure).length,
    oneToOneRecordIdentityGroups: groups.filter(group => group.oneToOneRecordIdentityClosure).length,
    coordinateUniqueButDuplicateRecordGroups: groups.filter(group => group.oneToOneCoordinateClosure && !group.oneToOneRecordIdentityClosure).length,
    unmatchedOrSpatiallyAmbiguousGroups: groups.filter(group => !group.oneToOneCoordinateClosure).length,
    groups
  };
};

const scalarFirst = evaluateOrder('wxyz');
const scalarLast = evaluateOrder('xyzw');
const qvGroups = scalarFirst.groups.filter(group => group.name.includes('QV 物流站点') && group.placements.length > 1);
const qvOneToOneGroups = qvGroups.filter(group => group.oneToOneCoordinateClosure);
assert.ok(qvOneToOneGroups.length >= 1, 'At least one replicated QV site group closes one-to-one under scalar-first SOC rotations');
assert.ok(scalarFirst.oneToOneCoordinateGroups > scalarLast.oneToOneCoordinateGroups, 'Scalar-first rotation order must close more exact placement groups than scalar-last');

const summary = {
  snapshot: audit.summary.sourceVersion,
  nyxRootReferences: nyxRows.length,
  nyxUniqueRootTransformGroups: groupRows.size,
  nyxSystemDirectPlacements: nyxSystem.Children.length,
  toleranceMeters: 1,
  scalarFirstWxyz: {
    directParentGroups: scalarFirst.directParentGroups,
    groupsWithoutParent: scalarFirst.groupsWithoutParent,
    groupsWithoutCoordinates: scalarFirst.groupsWithoutCoordinates,
    oneToOneCoordinateGroups: scalarFirst.oneToOneCoordinateGroups,
    oneToOneRecordIdentityGroups: scalarFirst.oneToOneRecordIdentityGroups,
    coordinateUniqueButDuplicateRecordGroups: scalarFirst.coordinateUniqueButDuplicateRecordGroups,
    unmatchedOrSpatiallyAmbiguousGroups: scalarFirst.unmatchedOrSpatiallyAmbiguousGroups
  },
  scalarLastXyzw: {
    directParentGroups: scalarLast.directParentGroups,
    groupsWithoutParent: scalarLast.groupsWithoutParent,
    groupsWithoutCoordinates: scalarLast.groupsWithoutCoordinates,
    oneToOneCoordinateGroups: scalarLast.oneToOneCoordinateGroups,
    oneToOneRecordIdentityGroups: scalarLast.oneToOneRecordIdentityGroups,
    coordinateUniqueButDuplicateRecordGroups: scalarLast.coordinateUniqueButDuplicateRecordGroups,
    unmatchedOrSpatiallyAmbiguousGroups: scalarLast.unmatchedOrSpatiallyAmbiguousGroups
  },
  qvReplicatedGroupCount: qvGroups.length,
  qvOneToOnePlacementClosureGroups: qvOneToOneGroups.length,
  caveat: '空间位置闭环按唯一的一对一坐标统计；坐标重复但记录类型不同的项目单独标记。该审计验证位置变换，不代表模型外观、实体朝向或所有行星地点均已验证。'
};

const output = {
  schema: 'starmap-rebuild.nyx-parent-frame-candidates/2',
  generatedAt: new Date().toISOString(),
  transform: 'SOC manifest scalar-first quaternion w,x,y,z converted to x,y,z,w; root-local position rotated by direct parent placement and translated into system coordinates',
  summary,
  qvExamples: qvOneToOneGroups.slice(0, 3),
  scalarFirstUniqueGroups: scalarFirst.groups.filter(group => group.oneToOneCoordinateClosure),
  scalarFirstIdentityAmbiguousGroups: scalarFirst.groups.filter(group => group.oneToOneCoordinateClosure && !group.oneToOneRecordIdentityClosure),
  scalarFirstSpatiallyUnresolvedGroups: scalarFirst.groups.filter(group => !group.oneToOneCoordinateClosure),
  scalarLastUniqueGroups: scalarLast.groups.filter(group => group.oneToOneCoordinateClosure)
};
const jsonPath = path.join(dataDir, 'nyx-parent-frame-candidates.json');
fs.writeFileSync(jsonPath, `${JSON.stringify(output, null, 2)}\n`);
const md = [
  '# 尼克斯父容器坐标闭环审计',
  '',
  `- 快照版本：${summary.snapshot}`,
  `- 尼克斯根引用：${summary.nyxRootReferences}`,
  `- 去重后的根变换组：${summary.nyxUniqueRootTransformGroups}`,
  `- Nyx star 顶层放置：${summary.nyxSystemDirectPlacements}`,
  `- 位置容差：${summary.toleranceMeters} 米`,
  `- 按标量在前 w,x,y,z 解释：${summary.scalarFirstWxyz.oneToOneCoordinateGroups} 组位置一对一闭环，其中 ${summary.scalarFirstWxyz.oneToOneRecordIdentityGroups} 组记录身份也唯一`,
  `- 按标量在后 x,y,z,w 解释：${summary.scalarLastXyzw.oneToOneCoordinateGroups} 组位置一对一闭环，其中 ${summary.scalarLastXyzw.oneToOneRecordIdentityGroups} 组记录身份也唯一`,
  `- 标量在前结果中有 ${summary.scalarFirstWxyz.coordinateUniqueButDuplicateRecordGroups} 组坐标唯一但目录记录重复，另有 ${summary.scalarFirstWxyz.unmatchedOrSpatiallyAmbiguousGroups} 组空间位置未闭环`,
  `- QV 多实例组：${summary.qvReplicatedGroupCount} 组，其中 ${summary.qvOneToOnePlacementClosureGroups} 组唯一闭环`,
  '',
  '每组会保留子容器的多个放置实例，再将旋转后的根局部位置与同 UUID 的目录记录逐一匹配。空间位置闭环要求每个放置实例恰好命中一个不同坐标。若同一坐标同时出现在地点记录和天体记录中，坐标可以唯一，但记录类别仍标为歧义。',
  '',
  '这次审计说明 SOC manifest 的 Rot 顺序应使用标量在前的 `w,x,y,z`。V2 导出器原先直接把四个值传给 `System.Numerics.Quaternion(x,y,z,w)`，会造成错误旋转。生成代码现已显式转换。',
  '',
  '闭环只验证系统坐标位置变换，不验证模型外观、实体朝向或所有地点的归属。未闭环条目不应自动改写正式星图坐标。',
  '',
  '逐容器实例的映射见同目录 `nyx-parent-frame-candidates.json`。',
  ''
].join('\n');
const mdPath = path.join(dataDir, 'nyx-parent-frame-candidates.md');
fs.writeFileSync(mdPath, md);
console.log(JSON.stringify({ json: path.relative(workspace, jsonPath), markdown: path.relative(workspace, mdPath), ...summary }, null, 2));
