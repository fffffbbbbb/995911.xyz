import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const workspace=path.resolve(import.meta.dirname,'..','..','..');
const root=path.join(workspace,'星图重建','构建-v2');
const catalog=JSON.parse(fs.readFileSync(path.join(root,'数据','starmap-catalog.json'),'utf8'));
const extractedRoot='D:/StarCitizen_P4K_Extract_2026-12-27/extracted';
const pairs=new Map();
for(const object of catalog.objects){
  const refs=object.starMapAssets;
  if(!refs?.geometry||!refs.geometryFileExists)continue;
  const material=refs.materialFileExists?refs.material:null;
  const key=`${refs.geometry.toLowerCase()}|${(material??'').toLowerCase()}`;
  const row=pairs.get(key)??{sourcePath:refs.geometry,materialOverride:material,objects:[],kinds:new Set(),types:new Set()};
  row.objects.push(object.id);row.kinds.add(object.kind);if(object.type)row.types.add(object.type);pairs.set(key,row);
}
const assets=[...pairs.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,row])=>({
  sourcePath:row.sourcePath,
  ...(row.materialOverride?{materialOverride:row.materialOverride}:{}),
  outputFile:`${crypto.createHash('sha256').update(key).digest('hex').slice(0,16)}-${path.basename(row.sourcePath).replace(/\.(?:cgf|cga)$/i,'')}.glb`,
  objectCount:row.objects.length,objectIds:row.objects.sort(),kinds:[...row.kinds].sort(),types:[...row.types].sort(),
  sourceExists:fs.existsSync(path.join(extractedRoot,'Data',row.sourcePath.replace(/^Data\//i,''))),
  binding:'DataForge StarMap XML __ref UUID matched the catalog object UUID; geometry and material paths came from that same record',
}))
const missing=assets.filter(x=>!x.sourceExists);
if(missing.length)throw new Error(`Star map model path missing for ${missing.length} grouped assets`);
const list={schema:'starmap-rebuild.star-map-geometry-assets/1',sourceVersion:catalog.sourceVersion,sourceCatalog:'数据/starmap-catalog.json',materialOverrideNote:'materialOverride applies the exact starMapMaterialPath from the same UUID-verified DataForge StarMap record',assets};
const out=path.join(root,'原始提取','star-map-geometry-asset-list.json');
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(list,null,2)+'\n');
const byKind={};for(const item of assets)for(const kind of item.kinds)byKind[kind]=(byKind[kind]??0)+1;
console.log(JSON.stringify({output:path.relative(workspace,out),uniqueGeometryMaterialPairs:assets.length,sourceObjects:assets.reduce((n,x)=>n+x.objectCount,0),byKind,missingSourceModels:missing.length},null,2));
