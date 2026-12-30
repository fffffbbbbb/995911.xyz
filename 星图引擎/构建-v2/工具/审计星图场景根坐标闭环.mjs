import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const workspace=path.resolve(import.meta.dirname,'..','..','..');
const dataDir=path.join(workspace,'星图引擎','构建-v2','数据');
const catalog=JSON.parse(fs.readFileSync(path.join(dataDir,'starmap-catalog.json'),'utf8'));
const ledger=JSON.parse(fs.readFileSync(path.join(dataDir,'object-model-binding-ledger.json'),'utf8'));
assert.equal(catalog.sourceVersion,ledger.summary.sourceVersion,'catalog and scene-root audit use the same snapshot');
const ledgerById=new Map(ledger.objects.map(row=>[row.id,row]));
const celestialByUuid=new Map(catalog.objects.filter(row=>row.kind==='celestial'&&row.uuid).map(row=>[row.uuid,row]));
const celestialById=new Map(catalog.objects.filter(row=>row.kind==='celestial').map(row=>[row.id,row]));
const objectsByUuid=new Map();
for(const row of catalog.objects.filter(item=>item.uuid&&item.position)){
  const candidates=objectsByUuid.get(row.uuid)??[];
  candidates.push(row);
  objectsByUuid.set(row.uuid,candidates);
}
const parseVector=value=>{
  if(typeof value==='string'){
    const parts=value.split(',').map(Number);
    return parts.length===3&&parts.every(Number.isFinite)?{x:parts[0],y:parts[1],z:parts[2]}:null;
  }
  if(value&&['x','y','z'].every(key=>Number.isFinite(Number(value[key]))))return{x:Number(value.x),y:Number(value.y),z:Number(value.z)};
  return null;
};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const resolveParent=object=>{
  const parentUuid=object.bodyUuid??object.parentUuid;
  if(parentUuid){
    const candidates=objectsByUuid.get(parentUuid)??[];
    if(candidates.length){
      const positions=candidates.map(row=>row.position);
      const samePosition=positions.every(position=>distance(positions[0],position)<=1);
      if(samePosition)return{row:candidates[0],method:candidates.length===1?'uuid':'uuid-shared-coordinate',candidateCount:candidates.length};
      return{row:null,method:'uuid-ambiguous',candidateCount:candidates.length};
    }
  }
  if(object.parentId!=null){
    const row=celestialById.get(`celestial:${object.system}:${object.parentId}`);
    if(row)return{row,method:'parent-id',candidateCount:1};
  }
  return{row:null,method:'no-parent-link',candidateCount:0};
};
const rows=[];
for(const object of catalog.objects){
  const record=ledgerById.get(object.id);
  if(!record?.rootRefs?.length||!object.position)continue;
  const parentResolution=resolveParent(object);
  const parent=parentResolution.row;
  for(const root of record.rootRefs){
    const rootPosition=parseVector(root.position);
    if(!rootPosition)continue;
    const directError=distance(object.position,rootPosition);
    const parentLocalError=parent?.position?distance(object.position,{x:parent.position.x+rootPosition.x,y:parent.position.y+rootPosition.y,z:parent.position.z+rootPosition.z}):null;
    let frame='unconfirmed',errorMeters=Math.min(directError,parentLocalError??Infinity);
    if(directError<=1)frame='system-coordinate';
    else if(parentLocalError!==null&&parentLocalError<=1)frame=parent.kind==='celestial'?'body-relative':'entity-relative';
    rows.push({
      objectId:object.id,system:object.system,kind:object.kind,type:object.type??null,
      nameZh:object.nameZh??null,name:object.name??null,coordinateQuality:object.coordinateQuality??null,
      objectPosition:object.position,positionSource:object.positionSource??null,
      parentId:object.parentId??null,parentUuid:object.bodyUuid??object.parentUuid??null,
      parentNameZh:object.parentNameZh??null,parentPosition:parent?.position??null,
      parentObjectId:parent?.id??null,parentObjectKind:parent?.kind??null,
      parentResolution:parentResolution.method,parentCandidateCount:parentResolution.candidateCount,
      rootId:root.rootId,layer:root.layer,socpak:root.socpak,ownContainer:root.ownContainer??null,
      rootPosition,rootRotation:root.rotation??null,frame,errorMeters,directErrorMeters:directError,
      parentRelativeErrorMeters:parentLocalError,
    });
  }
}
const summarize=items=>({
  rootReferences:items.length,
  exactToOneMeter:items.filter(row=>row.frame!=='unconfirmed').length,
  systemCoordinate:items.filter(row=>row.frame==='system-coordinate').length,
  bodyRelative:items.filter(row=>row.frame==='body-relative').length,
  entityRelative:items.filter(row=>row.frame==='entity-relative').length,
  unconfirmed:items.filter(row=>row.frame==='unconfirmed').length,
  uniqueObjects:new Set(items.filter(row=>row.frame!=='unconfirmed').map(row=>row.objectId)).size,
});
const matched=rows.filter(row=>row.frame!=='unconfirmed');
assert.ok(matched.length>0,'at least one scene root position matches the catalog coordinate frame');
const summary={schema:'starmap-rebuild.scene-root-coordinate-closure/1',generatedAt:new Date().toISOString(),sourceVersion:catalog.sourceVersion,toleranceMeters:1,...summarize(rows),bySystem:Object.fromEntries(catalog.systems.map(system=>[system.code,summarize(rows.filter(row=>row.system===system.code))])),byKind:Object.fromEntries([...new Set(rows.map(row=>row.kind))].sort().map(kind=>[kind,summarize(rows.filter(row=>row.kind===kind))])),caveats:[
  '位置吻合表示该场景根的位置可映射到星图记录的坐标框架，不代表根内所有几何已完整、朝向已核准或适合实时渲染。',
  'body-relative 使用唯一 UUID 或 parentId 指向的天体位置加场景根局部位置。entity-relative 使用对象 UUID 指向的父地点位置加场景根局部位置。UUID 若映射到不同位置的多个候选会标为歧义，不做自动选择。',
  '四元数、场景根层级变换、模型 LOD、材质和可视效果仍须逐样本核验后才能接入地图。',
  '同一对象可能有多个审计根引用，汇总对象数会去重，根引用数不会。',
]};
const output={summary,objects:rows};
const jsonPath=path.join(dataDir,'scene-root-coordinate-closure.json');
const mdPath=path.join(dataDir,'scene-root-coordinate-closure.md');
fs.writeFileSync(jsonPath,JSON.stringify(output,null,2)+'\n');
const markdown=[
  '# 星图场景根坐标闭环审计','',
  `- 数据版本：${summary.sourceVersion}`,
  `- 根引用记录：${summary.rootReferences}`,
  `- 一米内吻合：${summary.exactToOneMeter}`,
  `- 可核对的不同对象：${summary.uniqueObjects}`,
  `- 星系绝对坐标直接吻合：${summary.systemCoordinate}`,
  `- 母天体坐标加局部根位置吻合：${summary.bodyRelative}`,
  `- 坐标框架未确认：${summary.unconfirmed}`,'',
  '## 按星系汇总','',
  '| 星系 | 根引用 | 一米内吻合 | 绝对坐标 | 天体父级局部 | 地点父级局部 | 未确认 | 去重对象 |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...Object.entries(summary.bySystem).map(([code,value])=>`| ${code} | ${value.rootReferences} | ${value.exactToOneMeter} | ${value.systemCoordinate} | ${value.bodyRelative} | ${value.entityRelative} | ${value.unconfirmed} | ${value.uniqueObjects} |`),
  '',
  '## 可核对样本','',
  '| 对象 | 父对象 | 根 | 坐标框架 | 差值（米） | 源容器 |',
  '| --- | --- | --- | --- | ---: | --- |',
  ...matched.slice(0,100).map(row=>`| ${row.nameZh??row.name??row.objectId} | ${row.parentObjectId??'无'} | ${row.rootId} | ${row.frame} | ${row.errorMeters.toExponential(3)} | ${row.ownContainer??row.socpak??'未提供'} |`),
  '',
  '## 边界说明','',
  ...summary.caveats.map(note=>`- ${note}`),
  '',
  '机器可读的完整根引用结果见同目录 `scene-root-coordinate-closure.json`。','',
];
fs.writeFileSync(mdPath,markdown.join('\n'));
console.log(JSON.stringify({json:path.relative(workspace,jsonPath),markdown:path.relative(workspace,mdPath),...summary,bySystem:summary.bySystem},null,2));
