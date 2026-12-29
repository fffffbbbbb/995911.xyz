import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const workspace=path.resolve(import.meta.dirname,'..','..','..');
const auditPath=path.join(workspace,'星图重建','审计','星图资产审计清单.json');
const audit=JSON.parse(fs.readFileSync(auditPath,'utf8'));
assert.equal(audit.summary.sourceVersion,'4.10.3-LIVE.13165946');
const recordIndexPath=path.join(workspace,'星图重建','审计','星图记录索引.json');
const recordIndex=JSON.parse(fs.readFileSync(recordIndexPath,'utf8'));
const recursiveAuditPath=path.join(import.meta.dirname,'..','数据','recursive-soc-coordinate-audit.json');
const recursiveAudit=JSON.parse(fs.readFileSync(recursiveAuditPath,'utf8'));
const recordsSourceDir=audit.summary.sources.recordsSourceDir;
const extractedRoot=audit.summary.sources.extractedRoot;
const xmlCache=new Map();
const xmlAttr=(xml,name)=>xml.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1]??null;
function readStarMapAssetRefs(item){
  const recordPath=item.record?.recordPath;
  if(!recordPath)return null;
  const relative=String(recordPath).replace(/^starmap[\\/]/i,'').replace(/^[/\\]+/,'');
  const absolute=path.resolve(recordsSourceDir,relative);
  let xml=xmlCache.get(absolute);
  if(xml===undefined){xml=fs.existsSync(absolute)?fs.readFileSync(absolute,'utf8'):null;xmlCache.set(absolute,xml);}
  if(!xml)return {sourceRecordPath:recordPath,recordFileExists:false};
  const uuid=xmlAttr(xml,'__ref');
  const values={
    sourceRecordPath:recordPath,recordFileExists:true,
    recordUuid:uuid,recordUuidMatchesObject:!!uuid&&String(uuid).toLowerCase()===String(item.uuid??'').toLowerCase(),
    geometry:xmlAttr(xml,'starMapGeomPath'),material:xmlAttr(xml,'starMapMaterialPath'),shape:xmlAttr(xml,'starMapShapePath'),
    sourceSize:xmlAttr(xml,'size'),hideInStarmap:xmlAttr(xml,'hideInStarmap'),minimumDisplaySize:xmlAttr(xml,'minimumDisplaySize'),
    onlyShowWhenParentSelected:xmlAttr(xml,'onlyShowWhenParentSelected'),showOrbitLine:xmlAttr(xml,'showOrbitLine'),useHoloMaterial:xmlAttr(xml,'useHoloMaterial'),
  };
  for(const key of ['geometry','material','shape']){
    const rel=values[key];
    if(rel){const asset=path.resolve(extractedRoot,'Data',rel.replace(/^[/\\]+/,''));values[`${key}FileExists`]=fs.existsSync(asset);}
  }
  return values;
}
const galaxy=JSON.parse(fs.readFileSync(path.join(workspace,'星图数据','galaxy.json'),'utf8'));
const systems=Object.fromEntries(['STANTON','PYRO','NYX'].map(code=>[code,JSON.parse(fs.readFileSync(path.join(workspace,'星图数据','系统',`${code}.json`),'utf8'))]));
const drives=JSON.parse(fs.readFileSync(path.join(workspace,'星图数据','量子驱动器.json'),'utf8'));
const localizationPath=path.join(import.meta.dirname,'..','数据','location-localization-overrides.json');
const localization=fs.existsSync(localizationPath)?JSON.parse(fs.readFileSync(localizationPath,'utf8')):null;
const localizedNames=new Map((localization?.overrides??[]).map(entry=>[String(entry.uuid).toLowerCase(),entry.nameZh]));
const roots=new Map(audit.sceneRoots.map(root=>[root.rootId,root]));
const rows=audit.items.map(item=>{
  const sceneRootIds=item.primarySceneRootIds?.length?item.primarySceneRootIds:item.sceneRootIds??[];
  const rootRefs=sceneRootIds.map(id=>roots.get(id)).filter(Boolean).map(root=>({
    rootId:root.rootId,layer:root.layer,socpak:root.socpak,entityName:root.entityName,entityClass:root.class,
    ownContainer:root.ownContainer,
    position:root.pos,rotation:root.rot,
  }));
  const search=[item.nameZh,item.name,item.uuid,item.code,item.instanceId,item.parentNameZh,item.parentName,item.bodyNameZh,item.system,item.type,item.subType,item.designation]
    .filter(Boolean).map(String);
  const modelEvidence=item.modelEvidence?{
    counts:item.modelEvidence.counts,
    directContainers:(item.modelEvidence.directContainers??[]).map(entry=>({container:entry.container,role:entry.role,status:entry.status,exists:entry.exists,placementCount:entry.placementCount,distinctModels:entry.distinctModels,warningCount:entry.warningCount})),
  }:null;
  const starMapAssets=readStarMapAssetRefs(item);
  return {
    id:item.auditId,kind:item.kind,system:item.system,type:item.type??null,subType:item.subType??null,
    name:item.name??null,nameZh:(item.uuid&&localizedNames.get(String(item.uuid).toLowerCase()))??item.nameZh??null,code:item.code??null,uuid:item.uuid??null,instanceId:item.instanceId??null,
    parentId:item.parentId??null,parentUuid:item.parentUuid??null,parentName:item.parentName??null,parentNameZh:item.parentNameZh??null,
    bodyUuid:item.bodyUuid??null,position:item.position??null,positionSource:item.positionSource??null,coordinateQuality:item.coordinateQuality??null,
    radiusMeters:item.radiusMeters??item.size??null,hidden:item.hidden??false,qtValid:item.qtValid??null,
    distance:item.distance??null,latitude:item.latitude??null,longitude:item.longitude??null,orbitPeriod:item.orbitPeriod??null,
    habitable:item.habitable??null,designation:item.designation??null,description:item.description??null,
    from:item.from??null,to:item.to??null,fromCode:item.fromCode??null,toCode:item.toCode??null,
    anchorUuid:item.anchorUuid??null,anchorPosition:item.positionSource==='celestialObjects.anchorPosition'?item.position:null,
    appearance:item.appearance??null,affiliation:item.affiliation??[],recordPath:item.record?.recordPath??null,
    recordNameKey:item.record?.recordName??null,starMapAssets,
    recordTag:item.record?.recordTag??null,sceneRootIds,primaryRootLayer:item.primaryRootLayer??null,
    rootRefs,modelEvidence,bodyMeshEvidence:item.bodyMeshEvidence??null,
    overallStatus:item.overallStatus,blockingReasons:item.blockingReasons??[],search,
  };
});
// Close visible StarMap records that the location snapshot omitted, using only exact recursive SOC transforms.
const existingUuidSet=new Set(rows.filter(row=>row.uuid).map(row=>`${row.system}|${String(row.uuid).toLowerCase()}`));
const recordsByRef=new Map(recordIndex.records.map(record=>[String(record.ref).toLowerCase(),record]));
const rootByRecord=new Map();
for(const root of audit.sceneRoots)if(root.starMapRecord){const key=String(root.starMapRecord).toLowerCase();if(!rootByRecord.has(key))rootByRecord.set(key,[]);rootByRecord.get(key).push(root);}
const positionByRecord=new Map();
for(const placement of recursiveAudit.placements){
  if(!placement.starMapRecord||!Array.isArray(placement.worldPosition)||placement.worldPosition.length!==3||!placement.worldPosition.every(Number.isFinite)||!placement.system)continue;
  const key=String(placement.starMapRecord).toLowerCase();
  if(!positionByRecord.has(key))positionByRecord.set(key,placement);
}
const celestialByUuid=new Map(rows.filter(row=>row.kind==='celestial'&&row.uuid).map(row=>[`${row.system}|${row.uuid.toLowerCase()}`,row]));
const supplementalRows=[];
for(const [ref,placement] of positionByRecord){
  const record=recordsByRef.get(ref);
  if(!record||record.hideInStarmap!=='0'||existingUuidSet.has(`${placement.system}|${ref}`))continue;
  const area=String(record.recordTag??'').match(/^StarMapObject\.Area(\d+)$/i);
  const iasi=String(record.recordTag??'').match(/^StarMapObject\.IasiPlatformStanton(\d+[a-z]?)_(\d+)$/i);
  if(!area&&!iasi)continue;
  const roots=rootByRecord.get(ref)??[];
  if(!roots.length)continue;
  const parent=celestialByUuid.get(`${placement.system}|${String(record.parentGuid??'').toLowerCase()}`);
  const p={x:placement.worldPosition[0],y:placement.worldPosition[1],z:placement.worldPosition[2]};
  const areaName=area?`${String(Number(area[1])).padStart(2,'0')}区`:null;
  const placeIndex=iasi?Number(iasi[2]):null;
  const parentName=parent?.nameZh||parent?.name||null;
  const name=area?`Area ${String(Number(area[1])).padStart(2,'0')}`:`RSI Event Platform · ${parent?.name||parent?.nameZh||placement.system} ${placeIndex}`;
  const nameZh=area?areaName:`${parentName?`${parentName} `:''}RSI 活动平台 ${placeIndex}`;
  const sceneRootIds=roots.map(root=>root.rootId);
  const rootRefs=roots.map(root=>({rootId:root.rootId,layer:root.layer,socpak:root.socpak,entityName:root.entityName,entityClass:root.class,ownContainer:root.ownContainer,position:root.pos,rotation:root.rot}));
  const item={uuid:ref,record:{recordPath:record.recordPath}};
  const starMapAssets=readStarMapAssetRefs(item);
  const search=[nameZh,name,ref,parentName,placement.system,area?'ArcCorp':'RSI 活动平台'].filter(Boolean).map(String);
  supplementalRows.push({
    id:`location:${ref}:recursive-soc`,kind:'location',system:placement.system,
    type:area?'Outpost':'Manmade',subType:area?'CityDistrict':'EventPlatform',name,nameZh,
    code:null,uuid:ref,instanceId:`${ref}:recursive-soc`,parentId:parent?.id??null,parentUuid:record.parentGuid||null,
    parentName:parent?.name??null,parentNameZh:parent?.nameZh??null,bodyUuid:parent?.uuid??record.parentGuid??null,
    position:p,positionSource:'recursive-soc-coordinate-audit.json · exact StarMap root transform',coordinateQuality:'exact',
    radiusMeters:Number(record.size)||null,hidden:false,qtValid:true,distance:null,latitude:null,longitude:null,
    orbitPeriod:null,habitable:null,designation:null,description:null,from:null,to:null,fromCode:null,toCode:null,
    anchorUuid:null,anchorPosition:null,appearance:null,affiliation:[],recordPath:record.recordPath,recordNameKey:record.recordName,
    starMapAssets,recordTag:record.recordTag,sceneRootIds,primaryRootLayer:roots[0]?.layer??null,rootRefs,
    modelEvidence:null,bodyMeshEvidence:null,overallStatus:'geometry_linked',blockingReasons:[],search,
    coordinateSupplement:{source:'recursive-soc-coordinate-audit.json',placementGuid:placement.placementGuid,rootIds:sceneRootIds}
  });
  existingUuidSet.add(`${placement.system}|${ref}`);
}
rows.push(...supplementalRows);
const positionDistance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const rowsBySystemUuid=new Map();
for(const row of rows){
  if(!row.uuid)continue;
  const key=`${row.system}|${String(row.uuid).toLowerCase()}`;
  if(!rowsBySystemUuid.has(key))rowsBySystemUuid.set(key,[]);
  rowsBySystemUuid.get(key).push(row);
}
let inheritedCoordinates=0;
for(const row of rows){
  if(row.kind!=='jumpPoint'||row.position||!row.uuid)continue;
  const exactSiblings=(rowsBySystemUuid.get(`${row.system}|${String(row.uuid).toLowerCase()}`)??[])
    .filter(candidate=>candidate!==row&&candidate.position&&candidate.coordinateQuality==='exact');
  if(!exactSiblings.length)continue;
  const source=exactSiblings[0];
  if(!exactSiblings.every(candidate=>positionDistance(candidate.position,source.position)<=1))continue;
  row.position={...source.position};
  row.coordinateQuality='exact';
  row.positionSource='same-system exact record with matching UUID';
  row.coordinateInheritedFrom=source.id;
  inheritedCoordinates++;
}
const systemKeyToCode={Stanton:'STANTON',Nyx:'NYX',Pyro:'PYRO'};
const keyCode=(value)=>systemKeyToCode[String(value??'').replace(/^@/,'').split('_')[0]]??null;
const reciprocalGateRecords=new Map();
for(const row of rows){
  if(row.kind!=='celestial'||String(row.type).toUpperCase()!=='MANMADE'||!row.recordNameKey||!row.uuid||!row.position||row.coordinateQuality!=='exact')continue;
  const match=String(row.recordNameKey).match(/^@(Stanton|Nyx|Pyro)_(Stanton|Nyx|Pyro)_JPStation$/i);
  if(!match)continue;
  const from=keyCode(match[1]),to=keyCode(match[2]);
  if(!from||!to||from===to||row.system!==from)continue;
  const key=[from,to].sort().join('|');
  if(!reciprocalGateRecords.has(key))reciprocalGateRecords.set(key,[]);
  reciprocalGateRecords.get(key).push({from,to,uuid:row.uuid,row});
}
const coordinateConnections=[...(galaxy.coordinateConnections??[])];
for(const [pair,records] of reciprocalGateRecords){
  const [a,b]=pair.split('|');
  const forward=records.find(record=>record.from===a&&record.to===b);
  const reverse=records.find(record=>record.from===b&&record.to===a);
  if(!forward||!reverse)continue;
  if(coordinateConnections.some(edge=>new Set([edge.from,edge.to]).size===2&&[edge.from,edge.to].every(code=>code===a||code===b)))continue;
  coordinateConnections.push({from:forward.from,to:forward.to,fromCode:forward.from,toCode:forward.to,entryUuid:forward.uuid,exitUuid:reverse.uuid,fuelCost:null,source:'reciprocal exact DataForge RR_JP records'});
}
const gateTargetNames={STANTON:'斯坦顿',TERRA:'泰拉',MAGNUS:'马格努斯',PYRO:'派罗',NYX:'尼克斯',CASTRA:'卡斯塔',BREMEN:'不莱梅',ODIN:'奥丁',TOHIL:'托希尔',VIRGIL:'维吉尔',CANO:'卡诺',OSO:'奥索',HADRIAN:'哈德良'};
function jumpTargetCode(row){
  if(row.toCode)return String(row.toCode).toUpperCase();
  if(row.to&&/^[A-Z][A-Z0-9]*$/i.test(String(row.to)))return String(row.to).toUpperCase();
  const tag=String(row.recordTag??'').match(/JumpPoint_(Stanton|Nyx|Pyro)_(.+)$/i);
  if(tag){const suffix=tag[2].replace(/[^A-Za-z0-9].*$/,'');if(!/^(Stanton|Nyx|Pyro)$/i.test(suffix))return suffix.toUpperCase();}
  const key=String(row.recordNameKey??'').match(/^@(Stanton|Nyx|Pyro)_JumpPoint_([A-Za-z0-9]+)(?:_Desc)?$/i);
  if(key)return key[2].toUpperCase();
  const english=String(row.name??'').match(/(?:→|->)\s*(?:Jump Point\s+)?([A-Za-z][A-Za-z0-9-]*)\s*$/i);
  return english?english[1].toUpperCase():null;
}
for(const row of rows){
  const station=String(row.recordNameKey??'').match(/^@(Stanton|Nyx|Pyro)_([A-Za-z0-9]+)_JPStation$/i);
  if(station){const target=String(station[2]).toUpperCase(),localized=gateTargetNames[target];if(localized){row.jumpTargetCode=target;row.nameZh=`${localized}星门`;row.search=[...(row.search??[]),row.nameZh,localized,`${target} Gateway`];}}
  if(row.kind!=='jumpPoint')continue;
  const target=jumpTargetCode(row),localized=gateTargetNames[target];
  if(localized){row.jumpTargetCode=target;row.nameZh=`${localized}星门`;row.search=[...(row.search??[]),row.nameZh,localized,`${target} Gateway`];}
}
// The DataForge snapshot contains future Castra jump-point stubs. They are not active gates
// in the current playable systems. Nyx's active Stanton gate has its own RR_JP UUID and stays.
const unavailableCastraGateUuids=new Set([
  'NYX:9328b87c-7722-4924-a7ab-ac314488dd5d',
  'PYRO:67062dae-186c-4594-906d-79cadca76481',
]);
const unavailableJumpPoint=row=>row.kind==='jumpPoint'&&(row.jumpTargetCode==='MAGNUS'||row.jumpTargetCode==='CASTRA');
const unavailableCastraAlias=row=>unavailableCastraGateUuids.has(`${row.system}:${String(row.uuid??'').toLowerCase()}`);
const catalogRows=rows.filter(row=>!unavailableJumpPoint(row)&&!unavailableCastraAlias(row));
const catalog={
  schema:'starmap-rebuild.catalog/1',sourceVersion:audit.summary.sourceVersion,
  generatedAt:new Date().toISOString(),sourceAudit:'星图重建/审计/星图资产审计清单.json',
  sourceSnapshot:'星图数据/{galaxy.json,系统/*.json,量子驱动器.json}',
  systems:galaxy.systems.map(system=>({
    ...system,celestialObjectCount:systems[system.code]?.celestialObjects.length??0,
    exactLocationCount:systems[system.code]?.locations.filter(x=>x.coordinateQuality==='exact').length??0,
  })),
  coordinateConnections,jumpPoints:coordinateConnections,
  objects:catalogRows,quantumDrives:drives.drives,
  auditCounts:{objects:catalogRows.length,systems:galaxy.systems.length,locations:catalogRows.filter(x=>x.kind==='location').length,
    celestials:catalogRows.filter(x=>x.kind==='celestial').length,jumpPoints:catalogRows.filter(x=>x.kind==='jumpPoint').length,
    excludedUnavailableJumpPoints:rows.filter(unavailableJumpPoint).length,
    exactVisibleGateObjects:catalogRows.filter(x=>(x.kind==='jumpPoint'||/^starmap\/pu\/rr_jp_/i.test(String(x.recordPath??'')))&&x.position&&x.coordinateQuality==='exact').length,
    exactSupplementedLocations:supplementalRows.length,
    exactCoordinates:catalogRows.filter(x=>x.coordinateQuality==='exact'&&x.position&&!x.coordinateInheritedFrom).length,
    inheritedCoordinates,positionedCoordinates:catalogRows.filter(x=>x.position&&['x','y','z'].every(k=>Number.isFinite(Number(x.position[k])))).length,
    withSceneRoot:catalogRows.filter(x=>x.rootRefs.length).length,
    noSceneRoot:catalogRows.filter(x=>!x.rootRefs.length).length,
    modelCandidates:catalogRows.filter(x=>x.bodyMeshEvidence?.candidates?.length).length,
    starmapGeometryRefs:catalogRows.filter(x=>x.starMapAssets?.geometry).length,
    starmapMaterialRefs:catalogRows.filter(x=>x.starMapAssets?.material).length,
    starmapGeometryFilesPresent:catalogRows.filter(x=>x.starMapAssets?.geometryFileExists).length,
    starmapMaterialFilesPresent:catalogRows.filter(x=>x.starMapAssets?.materialFileExists).length,
    starmapUuidMatched:catalogRows.filter(x=>x.starMapAssets?.recordUuidMatchesObject).length,
  },
  dataSha256:{audit:crypto.createHash('sha256').update(fs.readFileSync(auditPath)).digest('hex'),recordIndex:crypto.createHash('sha256').update(fs.readFileSync(recordIndexPath)).digest('hex'),recursiveAudit:crypto.createHash('sha256').update(fs.readFileSync(recursiveAuditPath)).digest('hex'),
    galaxy:crypto.createHash('sha256').update(fs.readFileSync(path.join(workspace,'星图数据','galaxy.json'))).digest('hex')},
  locationJumpAudit:{supplementedLocations:supplementalRows.map(row=>({system:row.system,nameZh:row.nameZh,uuid:row.uuid,position:row.position,positionSource:row.positionSource,recordPath:row.recordPath})),
    reciprocalGateConnections:coordinateConnections.filter(edge=>edge.source==='reciprocal exact DataForge RR_JP records').map(edge=>({from:edge.from,to:edge.to,entryUuid:edge.entryUuid,exitUuid:edge.exitUuid,source:edge.source})),
    positionedJumpRecords:catalogRows.filter(row=>row.kind==='jumpPoint').map(row=>({system:row.system,nameZh:row.nameZh??row.name,uuid:row.uuid,position:row.position,coordinateQuality:row.coordinateQuality,recordPath:row.recordPath}))},
};
const out=path.join(workspace,'星图重建','构建-v2','数据','starmap-catalog.json');
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(catalog)+'\n');
console.log(JSON.stringify({output:path.relative(workspace,out),bytes:fs.statSync(out).size,...catalog.auditCounts,quantumDrives:catalog.quantumDrives.length,coordinateConnections:catalog.coordinateConnections.length,supplemented:catalog.locationJumpAudit.supplementedLocations.length},null,2));
