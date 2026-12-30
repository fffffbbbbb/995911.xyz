import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = path.resolve(import.meta.dirname, '..', '..', '..');
const modulePath = path.join(workspace, '维护工具', '舰船查询', 'node_modules', 'meshoptimizer', 'meshopt_simplifier.js');
const { MeshoptSimplifier } = await import(pathToFileURL(modulePath).href);
await MeshoptSimplifier.ready;

function decodeGlb(file) {
  const source = fs.readFileSync(file);
  assert.equal(source.toString('ascii', 0, 4), 'glTF', 'input is GLB');
  assert.equal(source.readUInt32LE(4), 2, 'GLB v2');
  let cursor = 12, json, bin;
  while (cursor + 8 <= source.length) {
    const length = source.readUInt32LE(cursor), type = source.readUInt32LE(cursor + 4);
    cursor += 8;
    assert.ok(cursor + length <= source.length, 'chunk fits the GLB');
    if (type === 0x4e4f534a) json = JSON.parse(source.subarray(cursor, cursor + length).toString('utf8'));
    else if (type === 0x004e4942) bin = Buffer.from(source.subarray(cursor, cursor + length));
    cursor += length;
  }
  assert.ok(json && bin, 'GLB has JSON and BIN chunks');
  return { json, bin, bytes: source.length };
}

function componentBytes(type) {
  return ({ 5121: 1, 5123: 2, 5125: 4, 5126: 4 })[type] ?? 0;
}
function componentCount(type) {
  return ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 })[type] ?? 0;
}
function readFloatAccessor(json, bin, index) {
  const accessor = json.accessors[index];
  assert.equal(accessor.componentType, 5126, 'position/attribute uses float components');
  const view = json.bufferViews[accessor.bufferView];
  const n = componentCount(accessor.type), step = view.byteStride ?? n * 4;
  const offset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const values = new Float32Array(accessor.count * n);
  for (let v = 0; v < accessor.count; v++) for (let c = 0; c < n; c++)
    values[v * n + c] = bin.readFloatLE(offset + v * step + c * 4);
  return { accessor, values, components: n };
}
function readIndices(json, bin, index) {
  const accessor = json.accessors[index], view = json.bufferViews[accessor.bufferView];
  const width = componentBytes(accessor.componentType);
  assert.ok(width === 1 || width === 2 || width === 4, 'supported index component type');
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const values = new Uint32Array(accessor.count);
  for (let i = 0; i < accessor.count; i++) {
    const p = start + i * width;
    values[i] = width === 1 ? bin.readUInt8(p) : width === 2 ? bin.readUInt16LE(p) : bin.readUInt32LE(p);
  }
  return { accessor, viewIndex: accessor.bufferView, values };
}
function writeIndices(values) {
  const max = values.reduce((m, x) => Math.max(m, x), 0);
  const width = max <= 65535 ? 2 : 4;
  const out = Buffer.alloc(values.length * width);
  for (let i = 0; i < values.length; i++) width === 2 ? out.writeUInt16LE(values[i], i * 2) : out.writeUInt32LE(values[i], i * 4);
  return { data: out, componentType: width === 2 ? 5123 : 5125, min: 0, max };
}
function compactAccessor(json, bin, accessorIndex, remap, newVertexCount, replacementByView) {
  const accessor = json.accessors[accessorIndex];
  const viewIndex = accessor.bufferView, view = json.bufferViews[viewIndex];
  assert.equal(view.byteStride, undefined, `vertex bufferView ${viewIndex} is not interleaved`);
  const width = componentBytes(accessor.componentType), components = componentCount(accessor.type);
  assert.ok(width && components, `supported vertex accessor ${accessorIndex}`);
  const sourceStart = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const elementBytes = width * components;
  const packed = Buffer.alloc(newVertexCount * elementBytes);
  for (let oldVertex = 0; oldVertex < remap.length; oldVertex++) {
    const newVertex = remap[oldVertex];
    if (newVertex === 0xffffffff) continue;
    bin.copy(packed, newVertex * elementBytes, sourceStart + oldVertex * elementBytes, sourceStart + (oldVertex + 1) * elementBytes);
  }
  const prior = replacementByView.get(viewIndex);
  assert.ok(!prior, `vertex bufferView ${viewIndex} is unique to this attribute accessor`);
  replacementByView.set(viewIndex, packed);
  accessor.count = newVertexCount;
  accessor.byteOffset = 0;
  if (accessor.type === 'VEC3' && accessor.componentType === 5126 && accessorIndex >= 0) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let v = 0; v < newVertexCount; v++) for (let c = 0; c < 3; c++) {
      const value = packed.readFloatLE((v * 3 + c) * 4);
      min[c] = Math.min(min[c], value); max[c] = Math.max(max[c], value);
    }
    accessor.min = min; accessor.max = max;
  }
}
function countTriangles(json) {
  let count = 0;
  for (const mesh of json.meshes ?? []) for (const p of mesh.primitives ?? []) {
    if ((p.mode ?? 4) === 4 && Number.isInteger(p.indices)) count += Math.floor(json.accessors[p.indices].count / 3);
  }
  return count;
}
function packGlb(json, bin) {
  const jsonBytes = Buffer.from(JSON.stringify(json));
  const jsonPad = (4 - jsonBytes.length % 4) % 4;
  const binPad = (4 - bin.length % 4) % 4;
  const out = Buffer.alloc(12 + 8 + jsonBytes.length + jsonPad + 8 + bin.length + binPad);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(jsonBytes.length + jsonPad, 12); out.writeUInt32LE(0x4e4f534a, 16);
  jsonBytes.copy(out, 20); out.fill(0x20, 20 + jsonBytes.length, 20 + jsonBytes.length + jsonPad);
  const binHeader = 20 + jsonBytes.length + jsonPad;
  out.writeUInt32LE(bin.length + binPad, binHeader); out.writeUInt32LE(0x004e4942, binHeader + 4);
  bin.copy(out, binHeader + 8);
  return out;
}

const [inputArg, outputArg, ratioArg = '0.45', errorArg = '0.02', profileArg = 'preserve'] = process.argv.slice(2);
if (!inputArg || !outputArg) throw new Error('usage: node 优化GLB保材质.mjs <input.glb> <output.glb> [triangle-ratio] [max-relative-error] [preserve|overview]');
const input = path.resolve(inputArg), output = path.resolve(outputArg);
const ratio = Number(ratioArg), targetError = Number(errorArg);
if (!(ratio > 0 && ratio <= 1) || !(targetError > 0 && targetError <= 0.1)) throw new RangeError('ratio must be 0..1 and error must be 0..0.1');
if (!['preserve', 'overview', 'overview-sloppy'].includes(profileArg)) throw new RangeError('profile must be preserve, overview or overview-sloppy');
const simplifyFlags = profileArg === 'preserve' ? ['LockBorder', 'PreserveFolds'] : [];
const { json, bin, bytes: oldBytes } = decodeGlb(input);
const originalMaterials = JSON.stringify(json.materials ?? []);
const originalImageHashes = (json.images ?? []).map(image => {
  const view = json.bufferViews[image.bufferView];
  return bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength).toString('base64');
});
const originalTriangles = countTriangles(json);
const replacementByView = new Map(), results = [];
const indexAccessors = new Map();
for (const mesh of json.meshes ?? []) for (const primitive of mesh.primitives ?? []) {
  if ((primitive.mode ?? 4) !== 4 || !Number.isInteger(primitive.indices)) continue;
  const index = readIndices(json, bin, primitive.indices);
  const users = indexAccessors.get(index.viewIndex) ?? [];
  users.push(primitive.indices); indexAccessors.set(index.viewIndex, users);
  const position = readFloatAccessor(json, bin, primitive.attributes.POSITION);
  if (index.values.length < 12 || position.components !== 3 || index.values.length % 3 !== 0) continue;
  const attributes = [], weights = [];
  for (const name of ['NORMAL', 'TEXCOORD_0', 'COLOR_0']) {
    const accessorIndex = primitive.attributes[name];
    if (!Number.isInteger(accessorIndex)) continue;
    const data = readFloatAccessor(json, bin, accessorIndex);
    if (data.accessor.count !== position.accessor.count) continue;
    for (const v of data.values) attributes.push(v);
    for (let c = 0; c < data.components; c++) weights.push(name === 'TEXCOORD_0' ? 0.5 : 1);
  }
  const attributeBuffer = new Float32Array(attributes);
  const attributeStride = weights.length;
  const targetCount = Math.max(3, Math.floor(index.values.length * ratio / 3) * 3);
  const [simplified, appearanceError] = profileArg === 'overview-sloppy'
    ? MeshoptSimplifier.simplifySloppy(index.values, position.values, 3, null, targetCount, targetError)
    : attributeStride
      ? MeshoptSimplifier.simplifyWithAttributes(index.values, position.values, 3, attributeBuffer, attributeStride, weights, null, targetCount, targetError, simplifyFlags)
      : MeshoptSimplifier.simplify(index.values, position.values, 3, targetCount, targetError, simplifyFlags);
  if (simplified.length >= index.values.length) continue;
  const sourceVertexCount = position.accessor.count;
  const [remap, compactedVertexCount] = MeshoptSimplifier.compactMesh(simplified);
  for (const accessorIndex of Object.values(primitive.attributes))
    compactAccessor(json, bin, accessorIndex, remap, compactedVertexCount, replacementByView);
  const encoded = writeIndices(simplified);
  replacementByView.set(index.viewIndex, encoded.data);
  const accessor = json.accessors[primitive.indices];
  accessor.count = simplified.length;
  accessor.byteOffset = 0;
  accessor.componentType = encoded.componentType;
  accessor.min = [simplified.reduce((m, x) => Math.min(m, x), Infinity)];
  accessor.max = [encoded.max];
  results.push({ trianglesBefore: index.values.length / 3, trianglesAfter: simplified.length / 3,
    verticesBefore: sourceVertexCount, verticesAfter: compactedVertexCount, appearanceError });
}

for (const [viewIndex, users] of indexAccessors) {
  assert.equal(users.length, 1, `index bufferView ${viewIndex} is private to one primitive`);
  if (replacementByView.has(viewIndex)) {
    const view = json.bufferViews[viewIndex];
    assert.equal(view.byteStride, undefined, `index bufferView ${viewIndex} is not interleaved`);
    view.byteOffset = 0;
    view.byteLength = replacementByView.get(viewIndex).length;
  }
}

const chunks = [], newViews = [];
let cursor = 0;
for (let i = 0; i < json.bufferViews.length; i++) {
  const view = json.bufferViews[i];
  const pad = (4 - cursor % 4) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); cursor += pad; }
  const data = replacementByView.get(i) ?? bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
  newViews[i] = { ...view, byteOffset: cursor, byteLength: data.length };
  chunks.push(data); cursor += data.length;
}
json.bufferViews = newViews;
const newBin = Buffer.concat(chunks);
json.buffers[0].byteLength = newBin.length;
const outputBytes = packGlb(json, newBin);
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, outputBytes);

const verified = decodeGlb(output);
assert.equal(countTriangles(verified.json), countTriangles(json), 'triangle counts survive round trip');
assert.equal(JSON.stringify(verified.json.materials ?? []), originalMaterials, 'materials are unchanged');
const imageHashes = (verified.json.images ?? []).map(image => {
  const view = verified.json.bufferViews[image.bufferView];
  return verified.bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength).toString('base64');
});
assert.deepEqual(imageHashes, originalImageHashes, 'embedded source textures are byte-identical');

const report = {
  schema: 'starmap-rebuild.glb-simplify/1',
  input: path.relative(workspace, input).replaceAll('\\', '/'),
  output: path.relative(workspace, output).replaceAll('\\', '/'),
  bytesBefore: oldBytes,
  bytesAfter: outputBytes.length,
  trianglesBefore: originalTriangles,
  trianglesAfter: countTriangles(verified.json),
  vertexCountBefore: results.reduce((sum, x) => sum + x.verticesBefore, 0),
  vertexCountAfter: results.reduce((sum, x) => sum + x.verticesAfter, 0),
  ratioRequested: ratio,
  maxRelativeError: targetError,
  profile: profileArg,
  simplifyFlags,
  maxObservedAppearanceError: Math.max(0, ...results.map(x => x.appearanceError)),
  primitivesSimplified: results.length,
  materialsPreserved: (json.materials ?? []).length,
  imagesPreserved: (json.images ?? []).length,
  texturesByteIdentical: true,
  primitiveResults: results,
};
fs.writeFileSync(path.join(path.dirname(output), path.basename(output, '.glb') + '.optimization.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
