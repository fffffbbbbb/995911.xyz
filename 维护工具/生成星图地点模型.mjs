import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = path.join(root, '星图模型');
const threeSource = fs.readFileSync(path.join(root, '脚本', '第三方', 'three.min.js'), 'utf8');
const threeContext = { console: { warn() {}, log() {}, error() {} } };
vm.runInNewContext(threeSource, threeContext);
const THREE = threeContext.THREE;

const materialDefinitions = [
  { name: 'Hull', pbrMetallicRoughness: { baseColorFactor: [0.82, 0.91, 0.95, 1], metallicFactor: 0.72, roughnessFactor: 0.38 } },
  { name: 'Frame', pbrMetallicRoughness: { baseColorFactor: [0.12, 0.2, 0.25, 1], metallicFactor: 0.82, roughnessFactor: 0.48 } },
  { name: 'Trim', pbrMetallicRoughness: { baseColorFactor: [0.22, 0.67, 0.76, 1], metallicFactor: 0.55, roughnessFactor: 0.32 }, emissiveFactor: [0.02, 0.12, 0.16] },
  { name: 'WarmLight', pbrMetallicRoughness: { baseColorFactor: [1, 0.7, 0.31, 1], metallicFactor: 0.18, roughnessFactor: 0.3 }, emissiveFactor: [0.5, 0.17, 0.025] },
  { name: 'Rock', pbrMetallicRoughness: { baseColorFactor: [0.43, 0.51, 0.52, 1], metallicFactor: 0.16, roughnessFactor: 0.9 } },
];
const materialIndex = new Map(materialDefinitions.map((material, index) => [material.name, index]));

function createBucketMap() {
  return new Map(materialDefinitions.map((material) => [material.name, { positions: [], normals: [], indices: [] }]));
}

function addPart(buckets, materialName, geometry, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) {
  geometry.computeVertexNormals();
  const transform = new THREE.Matrix4().compose(
    new THREE.Vector3(...position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
    new THREE.Vector3(...scale),
  );
  geometry.applyMatrix4(transform);
  const positions = geometry.getAttribute('position').array;
  const normals = geometry.getAttribute('normal').array;
  const indices = geometry.index?.array || Array.from({ length: positions.length / 3 }, (_, index) => index);
  const bucket = buckets.get(materialName);
  const vertexOffset = bucket.positions.length / 3;
  for (const value of positions) bucket.positions.push(value);
  for (const value of normals) bucket.normals.push(value);
  for (const value of indices) bucket.indices.push(value + vertexOffset);
  geometry.dispose();
}

function box(b, material, p, s, r = [0, 0, 0]) {
  addPart(b, material, new THREE.BoxGeometry(...s), p, r);
}
function cylinder(b, material, p, radiusTop, radiusBottom, height, sides = 12, r = [0, 0, 0]) {
  addPart(b, material, new THREE.CylinderGeometry(radiusTop, radiusBottom, height, sides, 1), p, r);
}
function sphere(b, material, p, s, segments = 12) {
  addPart(b, material, new THREE.SphereGeometry(1, segments, Math.max(6, Math.floor(segments * 0.65))), p, [0, 0, 0], s);
}
function torus(b, material, p, radius, tube, r = [Math.PI / 2, 0, 0], segments = 28) {
  addPart(b, material, new THREE.TorusGeometry(radius, tube, 7, segments), p, r);
}
function dome(b, material, p, radius, height) {
  const geometry = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  addPart(b, material, geometry, p, [0, 0, 0], [radius, height, radius]);
}
function rock(b, p, s, seed = 0) {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const vertices = geometry.getAttribute('position');
  for (let i = 0; i < vertices.count; i += 1) {
    const noise = 0.88 + ((i * 17 + seed * 13) % 11) / 48;
    vertices.setXYZ(i, vertices.getX(i) * noise, vertices.getY(i) * noise, vertices.getZ(i) * noise);
  }
  vertices.needsUpdate = true;
  geometry.computeVertexNormals();
  addPart(b, 'Rock', geometry, p, [seed * 0.7, seed * 1.13, seed * 0.41], s);
}

function buildStation(b) {
  cylinder(b, 'Frame', [0, 0, 0], 0.55, 0.7, 4.2, 12, [0, 0, Math.PI / 2]);
  box(b, 'Hull', [0, 0, 0], [2.5, 1.15, 2.3]);
  box(b, 'Frame', [0, -0.77, 0], [3.5, 0.18, 3.2]);
  torus(b, 'Hull', [0, 0.03, 0], 2.2, 0.26, [Math.PI / 2, 0, 0], 40);
  torus(b, 'Trim', [0, 0.03, 0], 1.82, 0.075, [Math.PI / 2, 0, 0], 40);
  for (const side of [-1, 1]) {
    box(b, 'Frame', [side * 3.15, 0, 0], [3.8, 0.18, 0.5]);
    box(b, 'Hull', [side * 4.9, 0.02, 0], [2.35, 0.14, 1.52]);
    box(b, 'Trim', [side * 4.9, 0.105, 0], [2.05, 0.035, 1.29]);
    cylinder(b, 'Hull', [side * 2.7, 0.24, 0], 0.42, 0.58, 0.72, 10);
    cylinder(b, 'Frame', [side * 2.7, -0.25, 0], 0.58, 0.42, 0.72, 10);
    sphere(b, 'WarmLight', [side * 5.82, 0.16, 0], [0.18, 0.1, 0.18], 8);
  }
  for (const side of [-1, 1]) {
    box(b, 'Frame', [0, 0, side * 3.0], [0.58, 0.42, 3.2]);
    box(b, 'Hull', [0, 0, side * 4.7], [1.6, 0.14, 2.2]);
    box(b, 'Trim', [0, 0.09, side * 4.7], [1.34, 0.035, 1.93]);
  }
  for (const x of [-0.78, 0, 0.78]) for (const z of [-0.52, 0.52]) {
    box(b, 'WarmLight', [x, 0.6, z], [0.18, 0.08, 0.12]);
  }
  cylinder(b, 'Frame', [0, 1.27, 0], 0.12, 0.17, 1.25, 8);
  torus(b, 'Trim', [0, 1.93, 0], 0.32, 0.06, [Math.PI / 2, 0, 0], 20);
}

function buildSettlement(b) {
  box(b, 'Frame', [0, -0.52, 0], [7.8, 0.2, 6.3]);
  box(b, 'Trim', [0, -0.39, 0], [7.25, 0.05, 5.75]);
  box(b, 'Frame', [0, -0.23, 0], [1.0, 0.18, 5.3]);
  box(b, 'Frame', [-3.15, -0.23, 0], [0.18, 0.18, 5.3]);
  box(b, 'Frame', [3.15, -0.23, 0], [0.18, 0.18, 5.3]);
  const modules = [
    [-2.1, 0.12, -1.7, 1.45, 1.15], [0, 0.08, -1.7, 1.35, 1.0], [2.0, 0.15, -1.65, 1.6, 1.3],
    [-2.0, 0.08, 1.55, 1.55, 1.05], [0.1, 0.12, 1.55, 1.5, 1.2], [2.15, 0.05, 1.65, 1.35, 0.95],
  ];
  for (const [x, y, z, w, h] of modules) {
    box(b, 'Hull', [x, y, z], [w, h, 1.3]);
    box(b, 'Frame', [x, y - h * 0.48, z], [w + 0.16, 0.12, 1.45]);
    box(b, 'Trim', [x, y + 0.08, z + 0.67], [w * 0.55, 0.16, 0.035]);
    for (const windowX of [-0.3, 0.3]) box(b, 'WarmLight', [x + windowX, y + 0.27, z + 0.68], [0.1, 0.11, 0.04]);
  }
  dome(b, 'Hull', [-2.0, 0.5, 0], 0.88, 0.72);
  dome(b, 'Hull', [0.1, 0.48, 0], 0.78, 0.65);
  dome(b, 'Hull', [2.15, 0.43, 0], 0.8, 0.62);
  cylinder(b, 'Frame', [0, -0.02, 0], 0.72, 0.72, 0.12, 20);
  cylinder(b, 'Trim', [0, 0.055, 0], 0.58, 0.58, 0.035, 20);
}

function buildOutpost(b) {
  box(b, 'Frame', [0, -0.55, 0], [4.5, 0.22, 3.9]);
  box(b, 'Hull', [0, -0.25, 0], [2.7, 0.52, 2.2]);
  cylinder(b, 'Hull', [0.1, 1.05, 0.1], 0.67, 0.78, 2.15, 10);
  cylinder(b, 'Frame', [0.1, 2.25, 0.1], 0.86, 0.66, 0.32, 10);
  dome(b, 'Hull', [0.1, 2.42, 0.1], 0.63, 0.48);
  for (const side of [-1, 1]) {
    box(b, 'Frame', [side * 2.25, -0.24, 0], [1.15, 0.18, 2.15]);
    box(b, 'Trim', [side * 2.25, -0.12, 0], [0.98, 0.05, 1.92]);
    cylinder(b, 'Frame', [side * 2.1, 0.62, 0], 0.08, 0.14, 1.5, 7);
    sphere(b, 'WarmLight', [side * 2.1, 1.42, 0], [0.19, 0.12, 0.19], 8);
  }
  cylinder(b, 'Frame', [0.1, 3.75, 0.1], 0.045, 0.08, 2.45, 6);
  torus(b, 'Trim', [0.1, 4.56, 0.1], 0.26, 0.055, [Math.PI / 2, 0, 0], 18);
  box(b, 'Frame', [0, 2.5, -1.52], [1.3, 0.2, 0.16]);
  box(b, 'WarmLight', [0, 2.51, -1.62], [0.72, 0.13, 0.05]);
}

function buildCave(b) {
  rock(b, [-2.05, 0.1, 0], [1.4, 2.5, 1.35], 1);
  rock(b, [2.05, 0.12, 0], [1.35, 2.3, 1.35], 2);
  rock(b, [0, 2.05, 0], [2.1, 0.8, 1.3], 3);
  rock(b, [-2.4, -0.82, 0.1], [1.7, 0.65, 1.6], 4);
  rock(b, [2.5, -0.82, -0.15], [1.65, 0.6, 1.55], 5);
  box(b, 'Frame', [0, -0.67, 0.24], [3.45, 0.28, 0.26]);
  torus(b, 'Trim', [0, 0.03, 0.27], 1.23, 0.16, [0, 0, 0], 24);
  box(b, 'Frame', [0, 0.04, 0.12], [1.7, 2.05, 0.16]);
  box(b, 'Trim', [0, 0.04, 0.025], [1.35, 1.7, 0.06]);
  for (const x of [-1.25, 1.25]) sphere(b, 'WarmLight', [x, 1.45, 0.25], [0.12, 0.12, 0.12], 8);
}

function buildJumpPoint(b) {
  torus(b, 'Frame', [0, 0, 0], 3.25, 0.4, [Math.PI / 2, 0, 0], 48);
  torus(b, 'Trim', [0, 0, 0], 2.72, 0.11, [Math.PI / 2, 0, 0], 48);
  torus(b, 'WarmLight', [0, 0, 0], 2.18, 0.055, [Math.PI / 2, 0, 0], 40);
  for (let step = 0; step < 8; step += 1) {
    const angle = step / 8 * Math.PI * 2;
    const x = Math.cos(angle) * 3.22;
    const z = Math.sin(angle) * 3.22;
    box(b, 'Hull', [x, 0, z], [0.86, 0.64, 0.72], [0, -angle, 0]);
    sphere(b, 'WarmLight', [x, 0.42, z], [0.16, 0.16, 0.16], 8);
  }
  cylinder(b, 'Frame', [0, 0, -0.6], 0.46, 0.62, 2.1, 10);
  sphere(b, 'Trim', [0, 0, -1.75], [0.55, 0.55, 0.55], 10);
}

function buildAsteroid(b) {
  rock(b, [0, 0, 0], [1.65, 1.2, 1.45], 7);
  rock(b, [1.55, 0.48, -0.34], [0.78, 0.68, 0.82], 8);
  rock(b, [-1.2, -0.25, 0.8], [0.88, 0.72, 0.66], 9);
  rock(b, [-0.55, 0.9, -1.0], [0.66, 0.62, 0.74], 10);
  box(b, 'Frame', [0.1, 0.1, 1.45], [0.14, 0.14, 1.3], [0.1, 0.2, -0.2]);
  cylinder(b, 'Trim', [0.1, 0.1, 1.45], 0.24, 0.24, 0.08, 8, [Math.PI / 2, 0, 0]);
  sphere(b, 'WarmLight', [0.1, 0.1, 2.12], [0.17, 0.17, 0.17], 8);
}

function buildBeacon(b) {
  cylinder(b, 'Frame', [0, -1.55, 0], 1.0, 1.35, 0.5, 8);
  cylinder(b, 'Hull', [0, -0.15, 0], 0.5, 0.92, 2.35, 8);
  cylinder(b, 'Trim', [0, 0.22, 0], 0.55, 0.55, 0.23, 8);
  cylinder(b, 'Frame', [0, 1.72, 0], 0.18, 0.34, 1.45, 8);
  sphere(b, 'WarmLight', [0, 2.62, 0], [0.55, 0.55, 0.55], 12);
  torus(b, 'Trim', [0, 2.62, 0], 0.95, 0.075, [Math.PI / 2, 0, 0], 24);
  torus(b, 'Trim', [0, 2.62, 0], 1.28, 0.045, [Math.PI / 2, Math.PI / 2, 0], 24);
  for (let side = 0; side < 4; side += 1) {
    const angle = side * Math.PI / 2;
    const x = Math.cos(angle) * 0.83;
    const z = Math.sin(angle) * 0.83;
    box(b, 'WarmLight', [x, -0.1, z], [0.12, 0.23, 0.12]);
  }
}

function pad4(buffer) {
  const padding = (4 - buffer.length % 4) % 4;
  return padding ? Buffer.concat([buffer, Buffer.alloc(padding, 0x20)]) : buffer;
}

function exportGlb(name, build) {
  const buckets = createBucketMap();
  build(buckets);
  const binaryChunks = [];
  const bufferViews = [];
  const accessors = [];
  const primitives = [];
  let binaryLength = 0;

  const writeView = (arrayBuffer, target) => {
    const aligned = (binaryLength + 3) & ~3;
    if (aligned > binaryLength) binaryChunks.push(Buffer.alloc(aligned - binaryLength));
    const bytes = Buffer.from(arrayBuffer);
    const viewIndex = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: aligned, byteLength: bytes.length, ...(target ? { target } : {}) });
    binaryChunks.push(bytes);
    binaryLength = aligned + bytes.length;
    return viewIndex;
  };

  for (const [materialName, bucket] of buckets) {
    if (!bucket.indices.length) continue;
    const positionArray = new Float32Array(bucket.positions);
    const normalArray = new Float32Array(bucket.normals);
    const indexArray = new Uint32Array(bucket.indices);
    const positionView = writeView(positionArray.buffer, 34962);
    const normalView = writeView(normalArray.buffer, 34962);
    const indexView = writeView(indexArray.buffer, 34963);
    const positions = Array.from(positionArray);
    const min = [0, 1, 2].map((axis) => Math.min(...positions.filter((_, i) => i % 3 === axis)));
    const max = [0, 1, 2].map((axis) => Math.max(...positions.filter((_, i) => i % 3 === axis)));
    const positionAccessor = accessors.length;
    accessors.push({ bufferView: positionView, componentType: 5126, count: positionArray.length / 3, type: 'VEC3', min, max });
    const normalAccessor = accessors.length;
    accessors.push({ bufferView: normalView, componentType: 5126, count: normalArray.length / 3, type: 'VEC3' });
    const indexAccessor = accessors.length;
    accessors.push({ bufferView: indexView, componentType: 5125, count: indexArray.length, type: 'SCALAR', min: [0], max: [Math.max(...indexArray)] });
    primitives.push({ attributes: { POSITION: positionAccessor, NORMAL: normalAccessor }, indices: indexAccessor, material: materialIndex.get(materialName), mode: 4 });
  }

  const json = {
    asset: { version: '2.0', generator: '995911.xyz original location model builder' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives }],
    materials: materialDefinitions,
    buffers: [{ byteLength: binaryLength }],
    bufferViews,
    accessors,
  };
  const jsonChunk = pad4(Buffer.from(JSON.stringify(json), 'utf8'));
  const binaryChunk = Buffer.concat(binaryChunks);
  const totalLength = 12 + 8 + jsonChunk.length + 8 + binaryChunk.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binaryChunk.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  const file = Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binaryChunk]);
  fs.writeFileSync(path.join(outputDirectory, `${name}.glb`), file);
  const triangles = primitives.reduce((sum, primitive) => sum + accessors[primitive.indices].count / 3, 0);
  console.log(`${name.padEnd(18)} ${(file.length / 1024).toFixed(1).padStart(6)} KB · ${triangles.toLocaleString()} 面`);
}

fs.mkdirSync(outputDirectory, { recursive: true });
exportGlb('orbital-station', buildStation);
exportGlb('settlement', buildSettlement);
exportGlb('outpost', buildOutpost);
exportGlb('cave', buildCave);
exportGlb('jump-point', buildJumpPoint);
exportGlb('asteroid-cluster', buildAsteroid);
exportGlb('navigation-beacon', buildBeacon);
