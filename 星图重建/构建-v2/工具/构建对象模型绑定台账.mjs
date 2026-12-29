import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const workspace=path.resolve(import.meta.dirname,'..','..','..');
const catalogPath=path.join(workspace,'星图重建','构建-v2','数据','starmap-catalog.json');
const auditPath=path.join(workspace,'星图重建','审计','星图资产审计清单.json');
const catalog=JSON.parse(fs.readFileSync(catalogPath,'utf8'));
const audit=JSON.parse(fs.readFileSync(auditPath,'utf8'));
assert.equal(catalog.sourceVersion,audit.summary.sourceVersion,'catalog and audit source versions match');
const roots=new Map((audit.sceneRoots??[]).map(root=>[root.rootId,root]));
const auditById=new Map((audit.items??[]).map(item=>[item.auditId,item]));
const extractedRoot=audit.summary.sources.extractedRoot.replaceAll('/','\\');
const exists=(relativePath)=>!!relativePath&&fs.existsSync(path.join(extractedRoot,...String(relativePath).replaceAll('\\','/').split('/')));
const rows=catalog.objects.map(object=>{
  const source=auditById.get(object.id);
  assert.ok(source,`audit record exists for ${object.id}`);
  const rootIds=source.primarySceneRootIds?.length?source.primarySceneRootIds:source.sceneRootIds??[];
  const rootRefs=rootIds.map(rootId=>roots.get(rootId)).filter(Boolean).map(root=>({
    rootId:root.rootId,layer:root.layer,socpak:root.socpak,entityName:root.entityName,entityClass:root.class,
    ownContainer:root.ownContainer??null,position:root.pos??null,rotation:root.rot??null,
    directChildCount:root.directChildren?.length??root.children?.length??0,
  }));
  const evidence=source.modelEvidence??null;
  const modelCandidates=(object.bodyMeshEvidence?.candidates??[]).map(candidate=>{
    const modelPathExists=exists(candidate.mainModelPath);
    const baseDir=path.posix.dirname(candidate.mainModelPath??'');
    const lods=(candidate.lodFiles??[]).map(file=>({file,exists:exists(path.posix.join(baseDir,file)),usableGeometry:/\.cgfm$/i.test(file)}));
    return {mainModelPath:candidate.mainModelPath,modelPathExists,mainModelBytes:candidate.mainModelBytes,
      triangles:candidate.probe?.triangles??null,textureFileCount:candidate.textureFileCount??null,
      materialFiles:candidate.materialFiles??[],lods,
      bindingStatus:object.bodyMeshEvidence?.bindingStatus??'unconfirmed'};
  });
  let evidenceClass;
  if(modelCandidates.length)evidenceClass='命名目录候选，UUID 绑定未核实';
  else if(rootRefs.length&&evidence?.warningCount)evidenceClass='有场景根，含未解析模型或 Brush 告警';
  else if(rootRefs.length&&evidence?.counts?.complete===evidence?.counts?.total)evidenceClass='场景容器几何已审计，星图实例模型尚未接入';
  else if(rootRefs.length)evidenceClass='有场景根，容器几何审计不完整';
  else if(object.kind==='jumpPoint'||object.type==='JUMPPOINT')evidenceClass='跃迁数据可用，暂无场景模型绑定';
  else evidenceClass='没有匹配到场景根或天体模型候选';
  const topModels=(evidence?.topModels??[]).slice(0,8).map(model=>({
    path:model.path,placements:model.placements,containers:model.containers,
    embeddedBrush:!!model.embeddedBrush,assetExists:model.assetFileExists??exists(model.path),
  }));
  const directContainers=(evidence?.directContainers??[]).map(container=>({
    path:container.container,role:container.role,entityName:container.entityName??null,
    status:container.status,exists:container.exists??exists(container.container),
    placements:container.placementCount??null,distinctModels:container.distinctModels??null,
    warningCount:container.warningCount??0,error:container.error??null,
  }));
  return {
    id:object.id,system:object.system,kind:object.kind,type:object.type,subType:object.subType??null,
    nameZh:object.nameZh,name:object.name,uuid:object.uuid??null,code:object.code??null,
    coordinateQuality:object.coordinateQuality??null,position:object.position??null,
    positionSource:object.positionSource??null,radiusMeters:object.radiusMeters??null,
    parentNameZh:object.parentNameZh??null,recordPath:object.recordPath??null,recordTag:object.recordTag??null,
    overallStatus:object.overallStatus,blockingReasons:object.blockingReasons??[],
    rootRefs,containerGeometry:evidence?{
      counts:evidence.counts,placementTotal:evidence.placementTotal??null,
      brushPlacements:evidence.brushPlacements??null,entityPlacements:evidence.entityPlacements??null,
      distinctModelPaths:evidence.distinctModelPaths??null,assetModelPaths:evidence.assetModelPaths??null,
      embeddedBrushPaths:evidence.embeddedBrushPaths??null,warningCount:evidence.warningCount??0,
      warningsSample:(evidence.warningsSample??[]).slice(0,8),topModels,directContainers,
    }:null,
    bodyMeshEvidence:object.bodyMeshEvidence?{
      status:object.bodyMeshEvidence.status,bindingStatus:object.bodyMeshEvidence.bindingStatus,
      note:object.bodyMeshEvidence.note,candidates:modelCandidates,
    }:null,
    evidenceClass,runtimeIntegrated:false,
  };
});
assert.equal(rows.length,catalog.auditCounts.objects,'all catalog objects appear in the binding ledger');
assert.equal(new Set(rows.map(row=>row.id)).size,rows.length,'catalog object IDs are unique');
const summarize=(items)=>({
  total:items.length,
  exactCoordinates:items.filter(row=>row.coordinateQuality==='exact'&&row.position).length,
  withSceneRoot:items.filter(row=>row.rootRefs.length).length,
  completeContainerAudit:items.filter(row=>row.containerGeometry&&row.containerGeometry.counts?.complete===row.containerGeometry.counts?.total).length,
  withContainerWarnings:items.filter(row=>(row.containerGeometry?.warningCount??0)>0).length,
  celestialCandidates:items.filter(row=>row.bodyMeshEvidence?.candidates?.length).length,
  confirmedRuntimeModelBindings:items.filter(row=>row.runtimeIntegrated).length,
  byEvidenceClass:Object.fromEntries([...new Set(items.map(row=>row.evidenceClass))].sort().map(key=>[key,items.filter(row=>row.evidenceClass===key).length])),
});
const summary={schema:'starmap-rebuild.object-model-binding-ledger/1',generatedAt:new Date().toISOString(),
  sourceVersion:catalog.sourceVersion,sourceAudit:'星图重建/审计/星图资产审计清单.json',
  extractedRoot,overall:summarize(rows),bySystem:Object.fromEntries(catalog.systems.map(system=>[system.code,summarize(rows.filter(row=>row.system===system.code))])),
  byKind:Object.fromEntries([...new Set(rows.map(row=>row.kind))].sort().map(kind=>[kind,summarize(rows.filter(row=>row.kind===kind))])),
  importantCaveats:[
    '存在场景根和容器几何审计记录，不代表 V2 已把模型正确放到星图坐标中。',
    '恒星或行星的命名目录候选不代表 DataForge UUID 到网格的确认绑定。',
    '场景根位置可能处于父级局部坐标系，不能未经变换直接与星图系统坐标比较。',
    'embedded Brush 和缺失容器告警仍需逐项核对，不用同名或相似资产补位。',
  ],
};
const outputDir=path.join(workspace,'星图重建','构建-v2','数据');
fs.mkdirSync(outputDir,{recursive:true});
const jsonOut=path.join(outputDir,'object-model-binding-ledger.json');
const mdOut=path.join(outputDir,'object-model-binding-ledger.md');
fs.writeFileSync(jsonOut,JSON.stringify({summary,objects:rows},null,2)+'\n');
const lines=[
  '# 星图对象模型绑定台账',
  '',
  `- 数据版本：${summary.sourceVersion}`,
  `- 生成时间：${summary.generatedAt}`,
  `- 对象数：${summary.overall.total}`,
  `- 精确坐标：${summary.overall.exactCoordinates}`,
  `- 场景根引用：${summary.overall.withSceneRoot}`,
  `- 场景容器审计完整：${summary.overall.completeContainerAudit}`,
  `- 容器告警：${summary.overall.withContainerWarnings}`,
  `- 天体模型候选：${summary.overall.celestialCandidates}`,
  `- 已接入 V2 的核实模型：${summary.overall.confirmedRuntimeModelBindings}`,
  '',
  '## 按星系汇总',
  '',
  '| 星系 | 对象 | 精确坐标 | 场景根 | 几何审计完整 | 容器告警 | 天体候选 |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...Object.entries(summary.bySystem).map(([system,value])=>`| ${system} | ${value.total} | ${value.exactCoordinates} | ${value.withSceneRoot} | ${value.completeContainerAudit} | ${value.withContainerWarnings} | ${value.celestialCandidates} |`),
  '',
  '## 证据分类',
  '',
  ...Object.entries(summary.overall.byEvidenceClass).map(([key,value])=>`- ${key}：${value}`),
  '',
  '## 使用说明',
  '',
  ...summary.importantCaveats.map(value=>`- ${value}`),
  '- 完整对象、根变换、容器和候选网格记录见同目录 `object-model-binding-ledger.json`。',
  '- 该台账是审计索引，不会自动修改 V2 地图或模型绑定。',
  '',
];
fs.writeFileSync(mdOut,lines.join('\n'));
console.log(JSON.stringify({json:path.relative(workspace,jsonOut),markdown:path.relative(workspace,mdOut),...summary.overall,bySystem:summary.bySystem},null,2));
