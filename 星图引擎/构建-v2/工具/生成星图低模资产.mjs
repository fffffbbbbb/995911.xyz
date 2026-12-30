import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const workspace=path.resolve(import.meta.dirname,'..','..','..');
const root=path.join(workspace,'星图引擎','构建-v2');
const assets=JSON.parse(fs.readFileSync(path.join(root,'原始提取','star-map-geometry-asset-list.json'),'utf8')).assets;
const sourceDir=path.join(root,'原始提取','star-map-geometry-export-256');
const outputDir=path.join(root,'原始提取','star-map-geometry-export-256-optimized');
const simplifier=path.join(root,'工具','优化GLB保材质.mjs');
fs.mkdirSync(outputDir,{recursive:true});
const exported=[],failures=[];let cursor=0;
function profile(asset){
  const file=asset.sourcePath.toLowerCase();
  if(file.endsWith('ui_hs_planetary_sphere.cgf'))return{ratio:'0.02',error:'0.08',mode:'overview'};
  if(file.endsWith('ui_hs_planetary_sphere_large.cgf'))return{ratio:'0.08',error:'0.08',mode:'overview'};
  if(/outpost|asteroid|smap_/i.test(file))return{ratio:'0.55',error:'0.04',mode:'overview'};
  return{ratio:'0.4',error:'0.04',mode:'overview'};
}
async function optimize(asset){
  const input=path.join(sourceDir,asset.outputFile),output=path.join(outputDir,asset.outputFile),setting=profile(asset);
  return await new Promise(resolve=>{
    const child=spawn(process.execPath,[simplifier,input,output,setting.ratio,setting.error,setting.mode],{stdio:['ignore','pipe','pipe'],windowsHide:true});
    let stdout='',stderr='';child.stdout.setEncoding('utf8').on('data',x=>stdout+=x);child.stderr.setEncoding('utf8').on('data',x=>stderr+=x);
    child.on('error',error=>resolve({asset,ok:false,error:String(error)}));
    child.on('close',code=>{
      if(code!==0){resolve({asset,ok:false,error:(stderr||stdout||`optimizer exit ${code}`).slice(-3000)});return;}
      try{const report=JSON.parse(stdout);resolve({asset,ok:true,report});}catch(error){resolve({asset,ok:false,error:`Could not read optimizer report: ${error}; ${stdout.slice(-1000)}`});}
    });
  });
}
async function worker(){while(cursor<assets.length){const asset=assets[cursor++],result=await optimize(asset);if(result.ok){exported.push({outputFile:asset.outputFile,trianglesBefore:result.report.trianglesBefore,trianglesAfter:result.report.trianglesAfter,bytesBefore:result.report.bytesBefore,bytesAfter:result.report.bytesAfter,ratioRequested:result.report.ratioRequested,maxRelativeError:result.report.maxRelativeError,profile:result.report.profile});console.log(`optimized ${exported.length+failures.length}/${assets.length} ${path.basename(asset.sourcePath)} ${result.report.trianglesBefore} → ${result.report.trianglesAfter}`);}else{failures.push({sourcePath:asset.sourcePath,outputFile:asset.outputFile,error:result.error});console.error(`failed ${exported.length+failures.length}/${assets.length} ${path.basename(asset.sourcePath)} ${result.error}`);}}}
await Promise.all(Array.from({length:Math.min(4,assets.length)},worker));
const report={schema:'starmap-rebuild.geometry-lod/1',sourceVersion:JSON.parse(fs.readFileSync(path.join(root,'数据','starmap-catalog.json'),'utf8')).sourceVersion,generatedAt:new Date().toISOString(),strategy:'reduce UI StarMap meshes with meshoptimizer while preserving UVs and all original material/image data',assets:exported,failures,trianglesBefore:exported.reduce((n,x)=>n+x.trianglesBefore,0),trianglesAfter:exported.reduce((n,x)=>n+x.trianglesAfter,0),bytesBefore:exported.reduce((n,x)=>n+x.bytesBefore,0),bytesAfter:exported.reduce((n,x)=>n+x.bytesAfter,0)};
fs.writeFileSync(path.join(outputDir,'asset-export-manifest.json'),JSON.stringify({schema:'starmap-rebuild.optimized-asset-export/1',exported,failures},null,2)+'\n');
fs.writeFileSync(path.join(outputDir,'geometry-lod-report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({assets:exported.length,failures:failures.length,trianglesBefore:report.trianglesBefore,trianglesAfter:report.trianglesAfter,bytesBefore:report.bytesBefore,bytesAfter:report.bytesAfter,output:path.relative(workspace,outputDir)},null,2));
if(failures.length)process.exitCode=1;
