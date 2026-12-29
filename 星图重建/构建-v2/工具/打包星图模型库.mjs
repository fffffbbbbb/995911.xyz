import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const workspace=path.resolve(import.meta.dirname,'..','..','..');
const root=path.join(workspace,'星图重建','构建-v2');
const list=JSON.parse(fs.readFileSync(path.join(root,'原始提取','star-map-geometry-asset-list.json'),'utf8'));
const exported=JSON.parse(fs.readFileSync(path.join(root,'原始提取','star-map-geometry-export-256-optimized','asset-export-manifest.json'),'utf8'));
if(exported.failures.length||exported.exported.length!==list.assets.length)throw new Error('The star map geometry exports are incomplete');
const surfaceDir=path.join(root,'原始提取','star-map-surface-textures-512');
const surfaceManifest=JSON.parse(fs.readFileSync(path.join(surfaceDir,'surface-texture-manifest.json'),'utf8'));
if(surfaceManifest.failures.length)throw new Error('The star map surface texture exports are incomplete');
const library={asset:{version:'2.0',generator:'SCUnpacked DataForge UUID-verified star map model library'},scene:0,scenes:[{name:'Verified StarMap Geometry',nodes:[]}],nodes:[],meshes:[],materials:[],textures:[],images:[],samplers:[],accessors:[],bufferViews:[],buffers:[{byteLength:0}]};
const parts=[];let binarySize=0;
const align=n=>(n+3)&~3;
const copyBytes=bytes=>{const pad=align(binarySize)-binarySize;if(pad){parts.push(Buffer.alloc(pad));binarySize+=pad;}const offset=binarySize;parts.push(bytes);binarySize+=bytes.length;return offset;};
function readGlb(file){const bytes=fs.readFileSync(file);if(bytes.toString('ascii',0,4)!=='glTF')throw new Error(`Invalid GLB ${file}`);let cursor=12,json=null,bin=null;while(cursor+8<=bytes.length){const size=bytes.readUInt32LE(cursor),type=bytes.readUInt32LE(cursor+4);cursor+=8;if(type===0x4e4f534a)json=JSON.parse(bytes.toString('utf8',cursor,cursor+size));else if(type===0x004e4942)bin=bytes.subarray(cursor,cursor+size);cursor+=size;}if(!json||!bin)throw new Error(`Missing GLB chunks ${file}`);return{json,bin};}
function viewBytes(model,view){return model.bin.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);}
const assetIndex=[];
for(let i=0;i<list.assets.length;i++){
  const item=list.assets[i],file=path.join(root,'原始提取','star-map-geometry-export-256-optimized',item.outputFile);
  const model=readGlb(file),g=model.json;
  const bView=library.bufferViews.length,bAcc=library.accessors.length,bMesh=library.meshes.length,bNode=library.nodes.length,bMat=library.materials.length,bTexture=library.textures.length,bImage=library.images.length,bSampler=library.samplers.length;
  const viewMap=[];
  for(const view of g.bufferViews??[]){const offset=copyBytes(viewBytes(model,view));viewMap.push(library.bufferViews.length);library.bufferViews.push({...view,buffer:0,byteOffset:offset});}
  const imageMap=(g.images??[]).map(image=>{const next={...image};if(Number.isInteger(image.bufferView))next.bufferView=viewMap[image.bufferView];library.images.push(next);return library.images.length-1;});
  const samplerMap=(g.samplers??[]).map(sampler=>{library.samplers.push({...sampler});return library.samplers.length-1;});
  const textureMap=(g.textures??[]).map(texture=>{const next={...texture};if(Number.isInteger(texture.source))next.source=imageMap[texture.source];if(Number.isInteger(texture.sampler))next.sampler=samplerMap[texture.sampler];library.textures.push(next);return library.textures.length-1;});
  for(const accessor of g.accessors??[]){const next={...accessor};if(Number.isInteger(next.bufferView))next.bufferView=viewMap[next.bufferView];library.accessors.push(next);}
  const materialMap=(g.materials??[]).map(material=>{const next=structuredClone(material);const rewrite=value=>{if(!value||typeof value!=='object')return;if(Number.isInteger(value.index))value.index=textureMap[value.index];for(const child of Object.values(value))rewrite(child);};rewrite(next);library.materials.push(next);return library.materials.length-1;});
  for(const mesh of g.meshes??[]){const next=structuredClone(mesh);for(const primitive of next.primitives??[]){for(const key of Object.keys(primitive.attributes??{}))primitive.attributes[key]+=bAcc;if(Number.isInteger(primitive.indices))primitive.indices+=bAcc;if(Number.isInteger(primitive.material))primitive.material=materialMap[primitive.material];}library.meshes.push(next);}
  for(const node of g.nodes??[]){const next=structuredClone(node);if(Number.isInteger(next.mesh))next.mesh+=bMesh;if(Array.isArray(next.children))next.children=next.children.map(x=>x+bNode);if(Number.isInteger(next.skin))delete next.skin;library.nodes.push(next);}
  const roots=g.scenes?.[g.scene??0]?.nodes??g.nodes?.map((_,n)=>n).filter(n=>!(g.nodes??[]).some(x=>x.children?.includes(n)))??[];
  const rootNodes=roots.map(n=>n+bNode);library.scenes[0].nodes.push(...rootNodes);
  const triangles=(g.meshes??[]).reduce((sum,mesh)=>sum+(mesh.primitives??[]).reduce((n,primitive)=>n+(primitive.indices!=null?g.accessors[primitive.indices]?.count??0:g.accessors[primitive.attributes?.POSITION]?.count??0)/3,0),0);
  const materialTexture=surfaceManifest.materials.find(x=>x.materialPath.toLowerCase()===(item.materialOverride??'').toLowerCase()&&x.status==='exported');
  assetIndex.push({id:i,sourcePath:item.sourcePath,materialOverride:item.materialOverride??null,outputFile:item.outputFile,rootNodes,objectCount:item.objectCount,trianglesPerInstance:triangles,objectIds:item.objectIds,kinds:item.kinds,types:item.types,
    surfaceTexturePath:materialTexture?.texture??null});
}
const surfaceSampler=library.samplers.push({magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497})-1;
const surfaceTextureByPath=new Map();
for(const texture of surfaceManifest.textures){
  const bytes=fs.readFileSync(path.join(surfaceDir,texture.file));
  if(bytes.length!==texture.bytes)throw new Error(`Surface texture size changed: ${texture.file}`);
  const offset=copyBytes(bytes),bufferView=library.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length})-1;
  const image=library.images.push({name:path.basename(texture.sourceTexturePath),mimeType:'image/png',bufferView})-1;
  const textureIndex=library.textures.push({sampler:surfaceSampler,source:image})-1;
  surfaceTextureByPath.set(texture.sourceTexturePath.toLowerCase(),textureIndex);
}
for(const asset of assetIndex){
  const isCelestialSurface=asset.kinds.includes('celestial')&&asset.types.some(t=>['PLANET','SATELLITE'].includes(String(t).toUpperCase()));
  asset.surfaceTextureIndex=isCelestialSurface&&asset.surfaceTexturePath?surfaceTextureByPath.get(asset.surfaceTexturePath.toLowerCase())??null:null;
}
library.buffers[0].byteLength=binarySize;
const jsonBytes=Buffer.from(JSON.stringify(library));const jsonPad=Buffer.alloc(align(jsonBytes.length)-jsonBytes.length,0x20);const bin=Buffer.concat([...parts,Buffer.alloc(align(binarySize)-binarySize)]);const total=12+8+jsonBytes.length+jsonPad.length+8+bin.length;
const header=Buffer.alloc(12);header.write('glTF',0);header.writeUInt32LE(2,4);header.writeUInt32LE(total,8);
const jsonHeader=Buffer.alloc(8);jsonHeader.writeUInt32LE(jsonBytes.length+jsonPad.length,0);jsonHeader.writeUInt32LE(0x4e4f534a,4);
const binHeader=Buffer.alloc(8);binHeader.writeUInt32LE(bin.length,0);binHeader.writeUInt32LE(0x004e4942,4);
const outputDir=path.join(root,'运行时','模型');fs.mkdirSync(outputDir,{recursive:true});
const glbPath=path.join(outputDir,'starmap-model-library.glb');const gzPath=glbPath+'.gz';
const glb=Buffer.concat([header,jsonHeader,jsonBytes,jsonPad,binHeader,bin]),gzip=zlib.gzipSync(glb,{level:9});
fs.rmSync(glbPath,{force:true});fs.writeFileSync(gzPath,gzip);
const manifest={schema:'starmap-rebuild.model-library/1',sourceVersion:list.sourceVersion,generatedAt:new Date().toISOString(),library:'starmap-model-library.glb.gz',assets:assetIndex,surfaceTextureCount:surfaceTextureByPath.size,sha256:crypto.createHash('sha256').update(glb).digest('hex')};
fs.writeFileSync(path.join(outputDir,'starmap-model-library.json'),JSON.stringify(manifest)+'\n');
console.log(JSON.stringify({models:assetIndex.length,objectBindings:assetIndex.reduce((n,x)=>n+x.objectCount,0),instancedTriangles:assetIndex.reduce((n,x)=>n+x.objectCount*x.trianglesPerInstance,0),glbBytes:glb.length,gzipBytes:gzip.length,materials:library.materials.length,textures:library.textures.length,images:library.images.length,surfaceTextureCount:surfaceTextureByPath.size,surfaceTextureAssets:assetIndex.filter(x=>x.surfaceTextureIndex!=null).length,meshes:library.meshes.length},null,2));
