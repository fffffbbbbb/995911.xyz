// 建立 DataForge StarMapObject 记录索引，并与工作区星图数据按 UUID 对照。
// 用法: node 审计-星图记录索引.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(here, '..', '..');
const recordsDir = 'D:\\StarCitizen_P4K_Extract_2026-12-27\\starmap-rebuild-work\\libs\\foundry\\records\\starmap';
const outPath = path.join(project, '星图引擎', '审计', '星图记录索引.json');

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.isFile() && e.name.toLowerCase().endsWith('.xml')) out.push(p);
  }
  return out;
}
function attr(text, name) {
  const m = text.match(new RegExp('(?:^|\\s)' + name + '="([^"]*)"'));
  return m ? m[1] : '';
}
function parseRoot(file) {
  const text = fs.readFileSync(file, 'utf8');
  const start = text.indexOf('<');
  if (start < 0) return null;
  let end = -1, quote = '';
  for (let i = start + 1; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === quote) quote = ''; }
    else if (c === '"' || c === "'") quote = c;
    else if (c === '>') { end = i; break; }
  }
  if (end < 0) return null;
  const head = text.slice(start + 1, end);
  const tag = head.match(/^([^\s/>]+)/)?.[1] || '';
  return { text, rootTag: tag, head };
}
const typeCounts = {};
const records = [];
const failures = [];
for (const file of walk(recordsDir)) {
  try {
    const p = parseRoot(file);
    if (!p) { failures.push({ file, error: 'no root' }); continue; }
    const a = (n) => attr(p.head, n);
    const rel = path.relative(recordsDir, file).replaceAll('\\', '/');
    const isObject = p.rootTag.startsWith('StarMapObject.');
    typeCounts[p.rootTag] = (typeCounts[p.rootTag] || 0) + 1;
    if (!isObject) continue;
    records.push({
      recordPath: 'starmap/' + rel,
      recordTag: p.rootTag,
      ref: a('__ref').toLowerCase(),
      recordName: a('name'),
      description: a('description'),
      typeGuid: a('type'),
      parentGuid: a('parent').toLowerCase(),
      navIcon: a('navIcon'),
      size: a('size'),
      onlyShowWhenParentSelected: a('onlyShowWhenParentSelected'),
      hideInStarmap: a('hideInStarmap'),
      hideInWorld: a('hideInWorld'),
      hideWhenInAdoptionRadius: a('hideWhenInAdoptionRadius'),
      blockTravel: a('blockTravel'),
      useHoloMaterial: a('useHoloMaterial'),
      starMapGeomPath: a('starMapGeomPath'),
      starMapMaterialPath: a('starMapMaterialPath'),
      starMapShapePath: a('starMapShapePath'),
    });
  } catch (e) {
    failures.push({ file, error: String(e) });
  }
}

const byRef = new Map();
for (const r of records) {
  if (!r.ref) continue;
  if (!byRef.has(r.ref)) byRef.set(r.ref, []);
  byRef.get(r.ref).push(r);
}
const dups = [...byRef.entries()].filter(([, v]) => v.length > 1).map(([ref, v]) => ({ ref, records: v.map((x) => x.recordPath) }));

const index = JSON.parse(fs.readFileSync(path.join(project, '星图数据', 'locations-index.json'), 'utf8'));
const locations = index.locations;
const systems = ['STANTON', 'PYRO', 'NYX'].map((s) => JSON.parse(fs.readFileSync(path.join(project, '星图数据', '系统', s + '.json'), 'utf8')));
const celestial = systems.flatMap((sys) => sys.celestialObjects.map((b) => ({ system: sys.system, ...b })));
const locationsWithRef = locations.filter((l) => byRef.has(String(l.uuid || '').toLowerCase())).length;
const celestialWithRef = celestial.filter((b) => byRef.has(String(b.sourceUuid || b.code || '').toLowerCase())).length;
const geomPaths = [...new Set(records.map((r) => r.starMapGeomPath).filter(Boolean))].sort();
const materialPaths = [...new Set(records.map((r) => r.starMapMaterialPath).filter(Boolean))].sort();
const collection = [...byRef.values()].flat();
const out = {
  sourceDir: recordsDir,
  generatedAt: new Date().toISOString(),
  xmlFiles: walk(recordsDir).length,
  typeCounts,
  starMapObjectCount: records.length,
  uniqueRefs: byRef.size,
  recordsWithoutRef: records.filter((r) => !r.ref).length,
  duplicateRefs: dups,
  recordsWithGeomPath: records.filter((r) => r.starMapGeomPath).length,
  distinctGeomPaths: geomPaths,
  recordsWithMaterialPath: records.filter((r) => r.starMapMaterialPath).length,
  distinctMaterialPaths: materialPaths,
  recordsWithShapePath: records.filter((r) => r.starMapShapePath).length,
  navIconCounts: [...records.reduce((m, r) => m.set(r.navIcon, (m.get(r.navIcon) || 0) + 1), new Map()).entries()].sort((a, b) => b[1] - a[1]),
  workspace: {
    locationRows: locations.length,
    locationUniqueUuid: new Set(locations.map((l) => l.uuid).filter(Boolean)).size,
    locationsWithStarMapRecord: locationsWithRef,
    celestialObjects: celestial.length,
    celestialWithStarMapRecord: celestialWithRef,
  },
  records,
  failures,
};
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(out), 'utf8');
console.log(JSON.stringify({ xmlFiles: out.xmlFiles, starMapObjects: out.starMapObjectCount, uniqueRefs: out.uniqueRefs, duplicates: dups.length, withGeomPath: out.recordsWithGeomPath, distinctGeomPaths: geomPaths.length, recordsWithMaterialPath: out.recordsWithMaterialPath, withShapePath: out.recordsWithShapePath, workspace: out.workspace, topTags: Object.entries(typeCounts).sort((a, b) => b[1] - a[1]).slice(0, 8), geomPaths: geomPaths.slice(0, 25), navIcons: out.navIconCounts.slice(0, 15), failures: failures.length }, null, 2));
