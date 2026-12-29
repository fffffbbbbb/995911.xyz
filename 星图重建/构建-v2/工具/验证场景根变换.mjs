import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const workspace = path.resolve(import.meta.dirname, '..', '..', '..');
const auditPath = path.join(workspace, '星图重建', '审计', '星图资产审计清单.json');
const localPath = path.join(workspace, '星图重建', '构建-v2', '原始提取', 'everus-harbor-placement-evidence.json');
const rootedPath = path.join(workspace, '星图重建', '构建-v2', '原始提取', 'everus-harbor-scene-root-placement.json');
const extractedData = 'D:/StarCitizen_P4K_Extract_2026-12-27/extracted/Data';
const audit = JSON.parse(fs.readFileSync(auditPath, 'utf8'));
const local = JSON.parse(fs.readFileSync(localPath, 'utf8'));
const rooted = JSON.parse(fs.readFileSync(rootedPath, 'utf8'));

const root = audit.sceneRoots.find(x => x.rootId === rooted.rootId);
assert.ok(root, 'root id exists in the existing audit');
assert.equal(root.matchedWorkspace, true, 'root is an exact UUID-matched workspace entry');
assert.equal(root.starMapRecord, rooted.starMapRecord, 'UUID provenance is unchanged');
assert.equal(local.placementCount, rooted.placementCount, 'placement totals agree across identity and root transforms');
assert.deepEqual(rooted.warnings, [], 'the representative container has no parse warnings');
assert.equal(local.placements.length, rooted.placements.length);

const [x, y, z, w] = rooted.sourceRootTransform.quaternion;
const [tx, ty, tz] = rooted.sourceRootTransform.position;
const rootMatrix = [
  1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
  2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
  2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
  tx, ty, tz, 1,
];
function multiply(a, b) {
  const out = Array(16).fill(0);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++)
    for (let k = 0; k < 4; k++) out[r * 4 + c] += a[r * 4 + k] * b[k * 4 + c];
  return out;
}

let maxMatrixDelta = 0;
let maxTranslationDelta = 0;
const uniqueAssets = new Map();
for (let i = 0; i < local.placements.length; i++) {
  const a = local.placements[i], b = rooted.placements[i];
  assert.equal(a.path, b.path, `placement ${i} source model path`);
  assert.equal(a.container, b.container, `placement ${i} source container`);
  assert.ok([...a.transform, ...b.transform].every(Number.isFinite), `placement ${i} finite transforms`);
  const expected = multiply(a.transform, rootMatrix);
  for (let j = 0; j < 16; j++) maxMatrixDelta = Math.max(maxMatrixDelta, Math.abs(expected[j] - b.transform[j]));
  for (const j of [12, 13, 14]) maxTranslationDelta = Math.max(maxTranslationDelta, Math.abs(expected[j] - b.transform[j]));
  if (!uniqueAssets.has(a.path)) uniqueAssets.set(a.path, { placements: 0, materialOverrides: new Set(), sources: new Set() });
  const asset = uniqueAssets.get(a.path);
  asset.placements++;
  if (a.material) asset.materialOverrides.add(a.material);
  asset.sources.add(a.source);
}

assert.ok(maxMatrixDelta <= 0.125, `root matrix composition stays within float precision, observed ${maxMatrixDelta}`);
assert.ok(maxTranslationDelta <= 0.125, `translation composition stays within float precision, observed ${maxTranslationDelta}`);

const missing = [...uniqueAssets.keys()].filter(asset => !fs.existsSync(path.join(extractedData, asset)));
const directLocation = rooted.starMapRecords.find(x => x.kind === 'location' && x.position);
const rootPosition = rooted.sourceRootTransform.position;
const coordinateSeparation = directLocation
  ? [directLocation.position.x - rootPosition[0], directLocation.position.y - rootPosition[1], directLocation.position.z - rootPosition[2]]
  : null;

console.log(JSON.stringify({
  rootId: rooted.rootId,
  sourceUuid: rooted.starMapRecord,
  placementCount: rooted.placementCount,
  uniqueModelPaths: uniqueAssets.size,
  missingModelPaths: missing.length,
  missingModelSamples: missing.slice(0, 12),
  maxMatrixDelta,
  maxTranslationDelta,
  coordinateFramesKeptSeparate: rooted.coordinateFrame.includes('not composed'),
  starMapVsManifestRootPositionDelta: coordinateSeparation,
  largestPlacementAssets: [...uniqueAssets].sort((a, b) => b[1].placements - a[1].placements).slice(0, 15).map(([sourcePath, info]) => ({ sourcePath, placements: info.placements })),
}, null, 2));
