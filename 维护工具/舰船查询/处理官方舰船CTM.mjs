import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

const toolDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(toolDir, '../..');
const manifestPath = path.join(toolDir, '官方舰船CTM清单.json');
const reportPath = path.join(toolDir, '舰船CTM处理报告.json');
const dataPath = path.join(repoRoot, '脚本', '数据', '舰船查询.json');
const modelsDir = path.join(repoRoot, '货舱数据', 'models');
const tempDir = path.join(os.tmpdir(), 'sc-official-ship-ctm');
const concurrency = Math.max(1, Math.min(3, Number(process.env.CTM_CONCURRENCY) || 2));
const force = process.argv.includes('--force');
const execFileAsync = promisify(execFile);

const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
const data = JSON.parse(await fs.readFile(dataPath, 'utf8'));
let previousReport = null;
try { previousReport = JSON.parse(await fs.readFile(reportPath, 'utf8')); } catch {}
const previousResultsByUrl = new Map((previousReport?.result || []).map((item) => [item.url, item]));
await fs.mkdir(modelsDir, { recursive: true });
await fs.mkdir(tempDir, { recursive: true });
await MeshoptSimplifier.ready;

globalThis.LZMA = {};
vm.runInThisContext(await fs.readFile(path.join(toolDir, 'third-party', 'js-openctm', 'lzma.js'), 'utf8') + '\n;globalThis.__SHIP_LZMA=LZMA;');
vm.runInThisContext(await fs.readFile(path.join(toolDir, 'third-party', 'js-openctm', 'ctm.js'), 'utf8') + '\n;globalThis.__SHIP_CTM=CTM;');

const normalize = (value) => String(value || '').toLocaleLowerCase('en').replace(/[^a-z0-9]/g, '');
const nameToModels = new Map();
for (const model of manifest.models) {
  model.key = crypto.createHash('sha256').update(model.url).digest('hex').slice(0, 24);
  for (const name of model.shipNames) {
    const key = normalize(name);
    const urls = nameToModels.get(key) || new Set();
    urls.add(model.url);
    nameToModels.set(key, urls);
  }
}

const aliases = new Map([
  ['a2herculesstarlifter', 'a2hercules'], ['c2herculesstarlifter', 'c2hercules'], ['m2herculesstarlifter', 'm2hercules'],
  ['mercurystarrunner', 'mercury'], ['m50interceptor', 'm50'], ['f7cmhornetheartseekermki', 'f7cmsuperhornetmki'],
  ['f7cmhornetheartseekermkii', 'f7cmsuperhornetmkii'],
  ['gladiuspirate', 'gladiuspirateedition'], ['sabreravenex', 'sabreraven'],
  ['aresstarfighterinferno', 'aresinferno'], ['aresstarfighterion', 'aresion'],
  ['constellationmkivtaurus', 'constellationtaurus'], ['hornetf7amkii', 'f7ahornetmkii'],
  ['comustangcitizencon2948edition', 'mustangalpha'],
]);
const variantSuffixes = [
  /\s+wikelo\b.*$/i, /\s+teach'?s\s+special\b.*$/i, /\s+pyam\s+exec\b.*$/i,
  /\s+alliance\b.*$/i, /\s+limited\b.*$/i, /\s+executive\s+edition\b.*$/i,
  /\s+\d{4}\s+bis\b.*$/i, /\s+\d{4}\s+best\s+in\s+show\s+edition\b.*$/i,
  /\s+best\s+in\s+show\s+edition\b.*$/i, /\s+dunlevy\b.*$/i,
  /\s+starlifter\b.*$/i, /\s+interceptor\b.*$/i, /\s+rescue\b.*$/i,
  /\s+emerald\b.*$/i, /\s+pirate\b.*$/i,
];

function resolveShipModel(ship) {
  let candidate = String(ship.displayName || ship.name || '').trim();
  let key = normalize(candidate);
  const direct = nameToModels.get(key);
  if (direct?.size === 1) return [...direct][0];
  if (aliases.has(key)) key = aliases.get(key);
  if (key.startsWith('comustang') || key.startsWith('conomad')) key = key.slice(2);
  if (key.startsWith('vanduul')) key = key.slice('vanduul'.length);
  const aliased = nameToModels.get(key);
  if (aliased?.size === 1) return [...aliased][0];
  for (const suffix of variantSuffixes) {
    const simplified = candidate.replace(suffix, '').trim();
    if (simplified === candidate) continue;
    let simplifiedKey = normalize(simplified);
    if (aliases.has(simplifiedKey)) simplifiedKey = aliases.get(simplifiedKey);
    if (simplifiedKey.startsWith('comustang') || simplifiedKey.startsWith('conomad')) simplifiedKey = simplifiedKey.slice(2);
    if (simplifiedKey.startsWith('vanduul')) simplifiedKey = simplifiedKey.slice('vanduul'.length);
    const matches = nameToModels.get(simplifiedKey);
    if (matches?.size === 1) return [...matches][0];
  }
  return null;
}

function targetForShip(ship) {
  const dimensions = Object.values(ship.dimensions || {}).map(Number).filter((value) => Number.isFinite(value) && value > 0);
  const maxDimension = dimensions.length ? Math.max(...dimensions) : 0;
  if (maxDimension >= 180) return 35000;
  if (maxDimension >= 80) return 22000;
  if (maxDimension >= 30) return 12000;
  const size = Number(ship.size);
  if (!Number.isFinite(size)) return 15000;
  if (size <= 1) return 5000;
  if (size <= 3) return 12000;
  if (size <= 5) return 22000;
  return 35000;
}
function targetForModelName(names) {
  const text = names.join(' ').toLowerCase();
  if (/\b(javelin|kraken|orion|endeavor|odyssey|hull e|hull c|ironclad|reclaimer|890 jump|bengal|retribution|idris)\b/.test(text)) return 40000;
  if (/\b(nautilus|pioneer|hull d|carrack|caterpillar|starfarer|hercules|liberator|perseus|polaris|genesis|600i)\b/.test(text)) return 22000;
  return 0;
}
const rowsByUrl = new Map();
for (const ship of data.ships || []) {
  const url = resolveShipModel(ship);
  if (!url) continue;
  const rows = rowsByUrl.get(url) || [];
  rows.push(ship);
  rowsByUrl.set(url, rows);
}
const targetByUrl = new Map(manifest.models.map((model) => {
  const rows = rowsByUrl.get(model.url) || [];
  const targets = rows.map(targetForShip);
  const nameTarget = targetForModelName(model.shipNames);
  return [model.url, Math.max(nameTarget, ...(targets.length ? targets : [15000]))];
}));

function encodeGlb(positions, indices) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    minX = Math.min(minX, positions[i]); minY = Math.min(minY, positions[i + 1]); minZ = Math.min(minZ, positions[i + 2]);
    maxX = Math.max(maxX, positions[i]); maxY = Math.max(maxY, positions[i + 1]); maxZ = Math.max(maxZ, positions[i + 2]);
  }
  const positionBytes = Buffer.from(positions.buffer, positions.byteOffset, positions.byteLength);
  const indexBytes = Buffer.from(indices.buffer, indices.byteOffset, indices.byteLength);
  const binary = Buffer.concat([positionBytes, indexBytes]);
  const json = {
    asset: { version: '2.0', generator: 'RSI CTM · OpenCTM decoder · meshoptimizer' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, mode: 4 }] }],
    buffers: [{ byteLength: binary.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positionBytes.length, target: 34962 },
      { buffer: 0, byteOffset: positionBytes.length, byteLength: indexBytes.length, target: 34963 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: positions.length / 3, type: 'VEC3', min: [minX, minY, minZ], max: [maxX, maxY, maxZ] },
      { bufferView: 1, componentType: 5125, count: indices.length, type: 'SCALAR', min: [0], max: [positions.length / 3 - 1] },
    ],
  };
  const jsonBytes = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonLength = (jsonBytes.length + 3) & ~3;
  const binaryLength = (binary.length + 3) & ~3;
  const total = 12 + 8 + jsonLength + 8 + binaryLength;
  const output = Buffer.alloc(total);
  let offset = 0;
  output.writeUInt32LE(0x46546c67, offset); offset += 4;
  output.writeUInt32LE(2, offset); offset += 4;
  output.writeUInt32LE(total, offset); offset += 4;
  output.writeUInt32LE(jsonLength, offset); offset += 4;
  output.writeUInt32LE(0x4e4f534a, offset); offset += 4;
  jsonBytes.copy(output, offset); offset += jsonBytes.length;
  output.fill(0x20, offset, 12 + 8 + jsonLength); offset = 12 + 8 + jsonLength;
  output.writeUInt32LE(binaryLength, offset); offset += 4;
  output.writeUInt32LE(0x004e4942, offset); offset += 4;
  binary.copy(output, offset);
  return output;
}

function decodeAndReduce(buffer, targetTriangles) {
  if (buffer.length < 16 || buffer.toString('ascii', 0, 4) !== 'OCTM') throw new Error('CTM 文件头不正确');
  const file = new globalThis.__SHIP_CTM.File(new globalThis.__SHIP_CTM.Stream(buffer.toString('latin1')));
  const { vertices, indices } = file.body;
  if (!vertices?.length || !indices?.length || vertices.length % 3 || indices.length % 3) throw new Error('CTM 网格为空或格式异常');
  if (vertices.some((value) => !Number.isFinite(value))) throw new Error('CTM 顶点包含非有限数值');
  for (const index of indices) if (index >= vertices.length / 3) throw new Error('CTM 索引越界');

  const remap = MeshoptSimplifier.generatePositionRemap(vertices, 3);
  let uniqueCount = 0;
  for (const index of remap) uniqueCount = Math.max(uniqueCount, index + 1);
  const weldedPositions = new Float32Array(uniqueCount * 3);
  for (let i = 0; i < remap.length; i++) weldedPositions.set(vertices.subarray(i * 3, i * 3 + 3), remap[i] * 3);
  const weldedIndices = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i++) weldedIndices[i] = remap[indices[i]];

  const sourceTriangles = indices.length / 3;
  let simplified = weldedIndices;
  let error = 0;
  let method = 'source';
  let aboveTarget = false;
  if (sourceTriangles > targetTriangles) {
    const candidates = [];
    const errors = [0.02, 0.04, 0.07, 0.1, 0.15, 0.22, 0.32, 0.45];
    const strategies = [
      ['topology', (targetError) => MeshoptSimplifier.simplify(weldedIndices, weldedPositions, 3, targetTriangles * 3, targetError)],
      ['prune', (targetError) => MeshoptSimplifier.simplify(weldedIndices, weldedPositions, 3, targetTriangles * 3, targetError, ['Prune'])],
      ['sloppy', (targetError) => MeshoptSimplifier.simplifySloppy(weldedIndices, weldedPositions, 3, null, targetTriangles * 3, targetError)],
    ];
    for (const [name, simplify] of strategies) {
      for (const targetError of errors) {
        const [candidate, candidateError] = simplify(targetError);
        if (!candidate?.length) continue;
        const result = { indices: candidate, error: candidateError, method: name };
        candidates.push(result);
        if (candidate.length <= targetTriangles * 3) break;
      }
    }
    if (!candidates.length) throw new Error('减面器没有生成有效网格');
    const withinTarget = candidates.filter((candidate) => candidate.indices.length <= targetTriangles * 3)
      .sort((a, b) => a.error - b.error || b.indices.length - a.indices.length);
    const best = withinTarget[0] || candidates.sort((a, b) => a.error - b.error || a.indices.length - b.indices.length)[0];
    simplified = best.indices;
    error = best.error;
    method = best.method;
    aboveTarget = !withinTarget.length;
  }

  const oldToNew = new Map();
  const compactPositions = [];
  const compactIndices = new Uint32Array(simplified.length);
  for (let i = 0; i < simplified.length; i++) {
    const oldIndex = simplified[i];
    let newIndex = oldToNew.get(oldIndex);
    if (newIndex === undefined) {
      newIndex = oldToNew.size;
      oldToNew.set(oldIndex, newIndex);
      compactPositions.push(weldedPositions[oldIndex * 3], weldedPositions[oldIndex * 3 + 1], weldedPositions[oldIndex * 3 + 2]);
    }
    compactIndices[i] = newIndex;
  }
  const compactPositionArray = Float32Array.from(compactPositions);
  return {
    glb: encodeGlb(compactPositionArray, compactIndices),
    sourceTriangles,
    sourceVertices: vertices.length / 3,
    triangles: compactIndices.length / 3,
    vertices: compactPositionArray.length / 3,
    error,
    method,
    aboveTarget,
    compression: Math.max(0, 1 - compactIndices.length / indices.length),
  };
}

async function fetchWithRetry(model) {
  if (!['robertsspaceindustries.com', 'media.robertsspaceindustries.com'].includes(new URL(model.url).hostname)) {
    throw new Error(`非官方模型域名：${model.url}`);
  }
  const ctmPath = path.join(tempDir, `${model.key}.ctm`);
  try {
    const existing = await fs.readFile(ctmPath);
    if (existing.toString('ascii', 0, 4) === 'OCTM') return existing;
  } catch {}
  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await execFileAsync('curl.exe', [
        '--location', '--fail', '--silent', '--show-error', '--continue-at', '-', '--max-time', '90',
        '--output', ctmPath, model.url,
      ], { windowsHide: true, timeout: 95000, maxBuffer: 1024 * 1024 });
      const bytes = await fs.readFile(ctmPath);
      if (bytes.toString('ascii', 0, 4) !== 'OCTM') {
        await fs.unlink(ctmPath).catch(() => {});
        throw new Error('上游返回内容不是 CTM');
      }
      return bytes;
    } catch (error) {
      lastError = error;
      const partial = await fs.readFile(ctmPath).catch(() => Buffer.alloc(0));
      if (partial.length < 16 || partial.toString('ascii', 0, 4) !== 'OCTM') await fs.unlink(ctmPath).catch(() => {});
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
    }
  }
  throw lastError;
}

const results = new Array(manifest.models.length);
function readGlbTriangles(buffer) {
  if (buffer.length < 28 || buffer.toString('ascii', 0, 4) !== 'glTF') return null;
  const jsonLength = buffer.readUInt32LE(12);
  const json = JSON.parse(buffer.toString('utf8', 20, 20 + jsonLength).trim());
  const primitive = json.meshes?.[0]?.primitives?.[0];
  const indexAccessor = primitive?.indices;
  const accessor = indexAccessor === undefined ? json.accessors?.[primitive?.attributes?.POSITION] : json.accessors?.[indexAccessor];
  return accessor?.count ? Math.floor(accessor.count / 3) : null;
}
let cursor = 0;
async function worker() {
  while (cursor < manifest.models.length) {
    const index = cursor++;
    const model = manifest.models[index];
    const targetTriangles = targetByUrl.get(model.url) || 15000;
    const outputPath = path.join(modelsDir, `${model.key}.glb`);
    if (!force) {
      try {
        const existing = await fs.stat(outputPath);
        if (existing.size > 32) {
          const existingBuffer = await fs.readFile(outputPath);
          const existingTriangles = readGlbTriangles(existingBuffer);
          const previousTarget = previousResultsByUrl.get(model.url)?.targetTriangles;
          const targetChanged = Number.isFinite(previousTarget) && previousTarget !== targetTriangles;
          const retryAboveTarget = process.argv.includes('--retry-above-target') && previousResultsByUrl.get(model.url)?.aboveTarget;
          const retargetOverTarget = process.argv.includes('--retarget-over-target') && existingTriangles > targetTriangles * 1.05;
          const retarget = retryAboveTarget || retargetOverTarget || (process.argv.includes('--retarget') && targetChanged && existingTriangles
            && Math.abs(existingTriangles - targetTriangles) > Math.max(800, targetTriangles * 0.2));
          if (!retarget) {
            results[index] = { ...model, targetTriangles, triangles: existingTriangles, existingTriangles, status: 'exists', outputBytes: existing.size };
            continue;
          }
        }
      } catch {}
    }
    try {
      const source = await fetchWithRetry(model);
      const converted = decodeAndReduce(source, targetTriangles);
      const tempPath = `${outputPath}.tmp`;
      await fs.writeFile(tempPath, converted.glb);
      await fs.rename(tempPath, outputPath);
      results[index] = { ...model, targetTriangles, sourceBytes: source.length, outputBytes: converted.glb.length, ...converted, glb: undefined, status: 'converted' };
      console.log(`[${index + 1}/${manifest.models.length}] ${model.shipNames[0] || model.key}: ${converted.sourceTriangles.toLocaleString()} → ${converted.triangles.toLocaleString()} 面，目标 ${targetTriangles.toLocaleString()}${converted.aboveTarget ? '（保留最佳轮廓）' : ''}`);
    } catch (error) {
      results[index] = { ...model, targetTriangles, status: 'failed', error: String(error?.message || error) };
      console.error(`[${index + 1}/${manifest.models.length}] ${model.shipNames[0] || model.key} 失败：${error?.message || error}`);
    }
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));

const modelByUrl = new Map();
const modelByKey = new Map();
for (const model of manifest.models) {
  const key = model.key;
  const outputPath = path.join(modelsDir, `${key}.glb`);
  try {
    await fs.access(outputPath);
    const result = results.find((item) => item.url === model.url);
    const triangles = result?.triangles || readGlbTriangles(await fs.readFile(outputPath));
    const entry = { url: `/货舱数据/models/${key}.glb`, key, revision: crypto.createHash('sha256').update(model.url).digest('hex').slice(0, 16), triangles };
    modelByUrl.set(model.url, entry);
    modelByKey.set(key, entry);
  } catch {}
}

let newlyMapped = 0;
for (const ship of data.ships || []) {
  if (ship.model) {
    const updated = ship.model.key && modelByKey.get(ship.model.key);
    if (updated?.triangles) ship.model = { ...ship.model, triangles: updated.triangles };
    continue;
  }
  const sourceUrl = resolveShipModel(ship);
  const model = sourceUrl && modelByUrl.get(sourceUrl);
  if (!model) continue;
  ship.model = model;
  newlyMapped++;
}

const previousSpacecraft = Number(data.stats?.spacecraftRecords) || (data.ships || []).length;
data.stats = {
  ...(data.stats || {}),
  spacecraftRecords: previousSpacecraft,
  modeledRecords: (data.ships || []).filter((ship) => ship.model).length,
  uniqueModels: new Set((data.ships || []).filter((ship) => ship.model).map((ship) => ship.model.key || ship.model.url)).size,
};
await fs.writeFile(dataPath, `${JSON.stringify(data)}\n`, 'utf8');

const report = {
  sourceModels: manifest.models.length,
  converted: results.filter((item) => item?.status === 'converted').length,
  alreadyPresent: results.filter((item) => item?.status === 'exists').length,
  failed: results.filter((item) => item?.status === 'failed'),
  newlyMapped,
  modeledRecords: data.stats.modeledRecords,
  uniqueModelsInShipData: data.stats.uniqueModels,
  result: results,
};
await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`完成：新增映射 ${newlyMapped} 艘；舰船数据现有 ${data.stats.modeledRecords}/${previousSpacecraft} 艘具备本地模型；处理报告：${reportPath}`);
