// 复核重建目录中来历不明的 GLB：只读取 GLB 自身，记录节点、材质、贴图、三角形与包围盒。
// 输出用于判断它们究竟是场景模型，还是星图 UI 标记网格。结果写入 星图重建/审计/既有GLB复核.json。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const outPath = path.join(root, '星图重建', '审计', '既有GLB复核.json');
const inputs = [
  path.join(root, '星图重建', '模型'),
  path.join(root, '星图模型', 'rebuild-preview'),
];

function readGlb(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'glTF') throw new Error('not glb');
  let o = 12, json, bin;
  while (o + 8 <= b.length) {
    const n = b.readUInt32LE(o), t = b.readUInt32LE(o + 4);
    o += 8;
    if (o + n > b.length) throw new Error('bad chunk');
    if (t === 0x4e4f534a) json = JSON.parse(b.subarray(o, o + n).toString());
    if (t === 0x004e4942) bin = b.subarray(o, o + n);
    o += n;
  }
  return { json, bin, bytes: b.length };
}

function summarize(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith('.glb')).sort().map(name => {
    const file = path.join(dir, name);
    const { json, bytes } = readGlb(file);
    const accessors = json.accessors || [];
    const prims = [];
    let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const mesh of json.meshes || []) for (const p of mesh.primitives || []) {
      const pa = accessors[p.attributes?.POSITION];
      if (pa?.min) for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], pa.min[c]); max[c] = Math.max(max[c], pa.max[c]); }
      const ia = accessors[p.indices];
      prims.push({
        material: json.materials?.[p.material]?.name ?? null,
        vertices: pa?.count ?? 0,
        triangles: ia ? Math.floor(ia.count / 3) : Math.floor((pa?.count ?? 0) / 3),
        mode: p.mode ?? 4,
        attributes: Object.keys(p.attributes || {}),
      });
    }
    const materialNames = [...new Set((json.materials || []).map(m => m.name))];
    return {
      file: path.relative(root, file).replaceAll('\\', '/'),
      bytes,
      sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),
      asset: json.asset?.generator ?? null,
      nodes: (json.nodes || []).map(n => ({ name: n.name ?? null, mesh: n.mesh ?? null, translation: n.translation ?? null, rotation: n.rotation ?? null, scale: n.scale ?? null, children: n.children ?? null })),
      meshCount: (json.meshes || []).length,
      materialNames,
      images: (json.images || []).length,
      textures: (json.textures || []).length,
      animations: (json.animations || []).length,
      skins: (json.skins || []).length,
      cameras: (json.cameras || []).length,
      boundsMin: min.map(v => Number(v.toFixed(3))),
      boundsMax: max.map(v => Number(v.toFixed(3))),
      extent: min.map((v, i) => Number((max[i] - v).toFixed(3))),
      triangles: prims.reduce((s, p) => s + p.triangles, 0),
      vertices: prims.reduce((s, p) => s + p.vertices, 0),
      primitives: prims,
      status: '来源未闭环的中介文件，不计入场景模型清单',
    };
  });
}

const report = {
  schema: 'starmap-rebuild.legacy-glb-review/1',
  generatedAt: new Date().toISOString(),
  note: '仅解析 GLB 文件本身。材质名与 Objects/UI/Starmap 图标一致、无贴图、单网格且节点以哈希命名的文件，只能视为地图标记网格，不能作为实际场景模型绑定证据。',
  directories: inputs.map(d => ({ path: path.relative(root, d).replaceAll('\\', '/'), files: summarize(d) })),
};
fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
for (const d of report.directories) {
  console.log(`# ${d.path}`);
  for (const f of d.files) console.log(`${path.basename(f.file)}\t${f.bytes}B\ttri=${f.triangles}\tverts=${f.vertices}\ttex=${f.textures}\tmat=${f.materialNames.join('|')}\tnode=${f.nodes.map(n => n.name).join('|')}`);
}
console.log('wrote ' + outPath);
