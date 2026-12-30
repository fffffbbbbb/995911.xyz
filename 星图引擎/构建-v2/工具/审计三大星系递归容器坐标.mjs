import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const workspace = path.resolve(import.meta.dirname, '..', '..', '..');
const project = path.join(workspace, '星图引擎', '构建-v2');
const catalog = JSON.parse(fs.readFileSync(path.join(project, '数据', 'starmap-catalog.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(workspace, '星图引擎', '审计', '容器清单.json'), 'utf8'));
const normalizePath = value => String(value ?? '').replaceAll('\\', '/').toLowerCase();
const parseVec = value => {
  const result = String(value ?? '').split(',').map(Number);
  return result.length === 3 && result.every(Number.isFinite) ? result : null;
};
// SOC manifests store scalar-first quaternion components (w,x,y,z).
const parseQuat = value => {
  const a = String(value ?? '').split(',').map(Number);
  if (a.length !== 4 || !a.every(Number.isFinite)) return null;
  const length = Math.hypot(...a);
  return length > 0 ? [a[1] / length, a[2] / length, a[3] / length, a[0] / length] : null;
};
const rotate = ([x, y, z], [qx, qy, qz, qw]) => {
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx];
};
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const multiplyQuat = (a, b) => {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
};
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const rootRowsByContainer = new Map();
for (const root of manifest.Roots) {
  const key = normalizePath(root.Socpak);
  if (!key) continue;
  const rows = rootRowsByContainer.get(key) ?? [];
  rows.push(root);
  rootRowsByContainer.set(key, rows);
}
const recordsBySystemAndUuid = new Map();
for (const object of catalog.objects) {
  if (!object.uuid || !object.position || !['x', 'y', 'z'].every(key => Number.isFinite(Number(object.position[key])))) continue;
  const key = `${object.system}|${object.uuid.toLowerCase()}`;
  const rows = recordsBySystemAndUuid.get(key) ?? [];
  rows.push(object);
  recordsBySystemAndUuid.set(key, rows);
}

const systems = [
  { code: 'STANTON', socpak: '/stantonsystem.socpak' },
  { code: 'NYX', socpak: '/nyxsystem.socpak' },
  { code: 'PYRO', socpak: '/pyrosystem.socpak' },
];
const toleranceMeters = 1;
const maxDepth = 5;
const maxVisitedNodes = 120_000;
const allPlacements = [];
const systemSummaries = {};

for (const system of systems) {
  const systemRoots = manifest.Roots.filter(row => normalizePath(row.Socpak).endsWith(system.socpak));
  const systemRoot = systemRoots.find(row => row.Name && /star\.socpak$/i.test(row.Name));
  assert.ok(systemRoot, `${system.code} canonical system root is present`);
  const rootPosition = parseVec(systemRoot.Pos) ?? [0, 0, 0];
  // The star asset's own orientation is visual. Existing direct-child closure
  // confirms it must not rotate the star-system coordinate frame (notably Pyro).
  const rootRotation = [0, 0, 0, 1];
  const visited = new Set();
  const rows = [];
  const walkContainer = (containerPath, parentPosition, parentRotation, depth, ancestry) => {
    if (depth > maxDepth || visited.size >= maxVisitedNodes) return;
    const containerKey = normalizePath(containerPath);
    if (!containerKey || ancestry.has(containerKey)) return;
    const candidates = rootRowsByContainer.get(containerKey) ?? [];
    const nextAncestry = new Set(ancestry).add(containerKey);
    for (const placement of candidates) {
      if (visited.size >= maxVisitedNodes) break;
      const localPosition = parseVec(placement.Pos), localRotation = parseQuat(placement.Rot);
      if (!localPosition || !localRotation) continue;
      const worldPosition = add(parentPosition, rotate(localPosition, parentRotation));
      const worldRotation = multiplyQuat(parentRotation, localRotation);
      const uuid = String(placement.StarMapRecord ?? '').toLowerCase();
      if (uuid) {
        const id = `${system.code}|${containerKey}|${placement.Guid}|${worldPosition.join(',')}`;
        if (!visited.has(id)) {
          visited.add(id);
          const targetRecords = recordsBySystemAndUuid.get(`${system.code}|${uuid}`) ?? [];
          const candidatesByError = targetRecords.map(record => ({
            id: record.id,
            kind: record.kind,
            nameZh: record.nameZh ?? null,
            name: record.name ?? null,
            position: [record.position.x, record.position.y, record.position.z],
            errorMeters: distance(worldPosition, [record.position.x, record.position.y, record.position.z]),
          })).sort((a, b) => a.errorMeters - b.errorMeters);
          rows.push({
            system: system.code,
            depth,
            parentContainer: placement.Socpak,
            childContainer: placement.Name || null,
            entityName: placement.EntityName ?? null,
            class: placement.Class ?? null,
            placementGuid: placement.Guid ?? null,
            starMapRecord: uuid,
            worldPosition,
            worldRotation,
            targetRecordCount: candidatesByError.length,
            nearestCandidates: candidatesByError.slice(0, 3),
            nearestErrorMeters: candidatesByError[0]?.errorMeters ?? null,
            closedCatalogIds: candidatesByError.filter(candidate => candidate.errorMeters <= toleranceMeters).map(candidate => candidate.id),
            closedCoordinateKeys: [...new Set(candidatesByError.filter(candidate => candidate.errorMeters <= toleranceMeters).map(candidate => candidate.position.join(',')))],
            coordinateClosed: candidatesByError[0]?.errorMeters <= toleranceMeters,
          });
        }
      }
      if (placement.Name && depth < maxDepth) {
        walkContainer(placement.Name, worldPosition, worldRotation, depth + 1, nextAncestry);
      }
      // Rastar container contents are carried inline by the manifest row. Only
      // descend named SOC containers here, avoiding a false transform through
      // decorative RastarPlacedElement child meshes.
    }
  };

  for (const child of systemRoot.Children ?? []) {
    const localPosition = parseVec(child.Pos), localRotation = parseQuat(child.Rot);
    if (!localPosition || !localRotation || !child.Name) continue;
    const worldPosition = add(rootPosition, rotate(localPosition, rootRotation));
    const worldRotation = multiplyQuat(rootRotation, localRotation);
    walkContainer(child.Name, worldPosition, worldRotation, 1, new Set([normalizePath(systemRoot.Socpak), normalizePath(systemRoot.Name)]));
  }

  const byDepth = {};
  for (let depth = 1; depth <= maxDepth; depth++) {
    const depthRows = rows.filter(row => row.depth === depth);
    byDepth[depth] = {
      starMapPlacements: depthRows.length,
      uuidFoundInCatalog: depthRows.filter(row => row.targetRecordCount > 0).length,
      coordinateClosedWithinOneMeter: depthRows.filter(row => row.coordinateClosed).length,
      uniqueCatalogIdsClosed: new Set(depthRows.flatMap(row => row.closedCatalogIds)).size,
      uniqueCoordinatesClosed: new Set(depthRows.flatMap(row => row.closedCoordinateKeys)).size,
    };
  }
  systemSummaries[system.code] = {
    canonicalSystemRoot: systemRoot.Socpak,
    directSystemPlacements: systemRoot.Children?.length ?? 0,
    maxDepth,
    traversedStarMapPlacements: rows.length,
    uuidFoundInCatalog: rows.filter(row => row.targetRecordCount > 0).length,
    coordinateClosedWithinOneMeter: rows.filter(row => row.coordinateClosed).length,
    coordinateMismatchWithCatalogUuid: rows.filter(row => row.targetRecordCount > 0 && !row.coordinateClosed).length,
    uuidMissingFromSystemCatalog: rows.filter(row => row.targetRecordCount === 0).length,
    uniqueCatalogIdsClosed: new Set(rows.flatMap(row => row.closedCatalogIds)).size,
    uniqueCoordinatesClosed: new Set(rows.flatMap(row => row.closedCoordinateKeys)).size,
    byDepth,
    traversalLimitReached: visited.size >= maxVisitedNodes,
  };
  allPlacements.push(...rows);
}

const summary = {
  schema: 'starmap-rebuild.recursive-soc-coordinate-audit/1',
  generatedAt: new Date().toISOString(),
  sourceVersion: catalog.sourceVersion,
  toleranceMeters,
  maxDepth,
  method: '起点为 DataForge 星系 SOC manifest 的标准星系根。沿星系根中的直接子 SOC 容器逐层递归，将子容器局部 Pos/Rot 以标量在前 w,x,y,z 的四元数变换到星系坐标，再按 StarMapRecord UUID 与同星系目录坐标比较。',
  caveats: [
    '本审计验证的是 manifest 可见的命名 SOC 容器路径。无名称的内联 Rastar 摆放点不作为可递归容器，以免把装饰网格局部坐标误当成星图地点坐标。',
    '坐标吻合证明该路径的平移/旋转变换与目录坐标一致，不等于模型几何、视觉朝向、比例或游戏内可达性已核实。恒星网格自身旋转按既有闭环结论排除在星系坐标框架之外。',
    '系统内没有可靠银河绝对坐标或实体轨道周期的记录不会由此审计推算。',
    `递归深度限制为 ${maxDepth} 层，每星系最多检查 ${maxVisitedNodes.toLocaleString('en-US')} 个唯一摆放点。`,
    '尼克斯人民服务空间站德尔塔的 UUID 同时挂在 L1 与基格小行星带两个 SOC 包中。L1 位置与星图目录不符，基格片段的全局父级尚未闭环，不能据此判定其中一处为过期挂载。详情见 nyx-keeger-delta-mount-audit.md。',
  ],
  bySystem: systemSummaries,
};
const output = { summary, placements: allPlacements };
const jsonPath = path.join(project, '数据', 'recursive-soc-coordinate-audit.json');
const mdPath = path.join(project, '数据', 'recursive-soc-coordinate-audit.md');
fs.writeFileSync(jsonPath, JSON.stringify(output, null, 2) + '\n');
const markdown = [
  '# 三大星系递归 SOC 容器坐标审计', '',
  `- 数据版本：${summary.sourceVersion}`,
  `- 坐标闭环容差：${toleranceMeters} 米`,
  `- 命名容器递归深度上限：${maxDepth}`, '',
  summary.method, '',
  '| 星系 | 星系根直接容器 | 递归星图摆放 | UUID 命中 | 一米内闭环 | 去重目录 ID | 去重位置 | UUID 命中但坐标不符 | UUID 未命中 |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...Object.entries(systemSummaries).map(([code, value]) => `| ${code} | ${value.directSystemPlacements} | ${value.traversedStarMapPlacements} | ${value.uuidFoundInCatalog} | ${value.coordinateClosedWithinOneMeter} | ${value.uniqueCatalogIdsClosed} | ${value.uniqueCoordinatesClosed} | ${value.coordinateMismatchWithCatalogUuid} | ${value.uuidMissingFromSystemCatalog} |`),
  '',
  '## 每层核验量', '',
  '| 星系 / 深度 | 摆放记录 | UUID 命中 | 一米内闭环 | 去重目录 ID | 去重位置 |',
  '| --- | ---: | ---: | ---: | ---: | ---: |',
  ...Object.entries(systemSummaries).flatMap(([code, value]) => Object.entries(value.byDepth).map(([depth, row]) => `| ${code} / ${depth} | ${row.starMapPlacements} | ${row.uuidFoundInCatalog} | ${row.coordinateClosedWithinOneMeter} | ${row.uniqueCatalogIdsClosed} | ${row.uniqueCoordinatesClosed} |`)),
  '',
  '## 审计边界', '',
  ...summary.caveats.map(note => `- ${note}`), '',
  '完整容器路径、组合坐标、目录候选与误差见 `recursive-soc-coordinate-audit.json`。', '',
];
fs.writeFileSync(mdPath, markdown.join('\n'));
console.log(JSON.stringify({ json: path.relative(workspace, jsonPath), markdown: path.relative(workspace, mdPath), ...summary }, null, 2));
