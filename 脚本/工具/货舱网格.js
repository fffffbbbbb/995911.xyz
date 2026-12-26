import {sizes,dimensions,shapes,countBoxes,rackBox,repack,maxFill,addAndRepack} from './货舱配载算法.js?v=cargo-grid-4';
import {createMissionLoader} from './任务查询.js?v=mission-query-47';
import {readLocalResource,writeLocalResource} from '../公共/本地资源缓存.js?v=cargo-cache-1';

const colors={1:0x54d4e9,2:0x5db7f2,4:0x7bdcb4,8:0xaf9bff,16:0xf0c879,24:0xf49a76,32:0xf379a7};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let current,threePromise;
function loadThree(){
  if(window.THREE)return Promise.resolve(window.THREE);
  if(!threePromise)threePromise=new Promise((resolve,reject)=>{
    const s=document.createElement('script');s.src='/脚本/第三方/three.min.js';
    s.onload=()=>window.THREE?resolve(window.THREE):reject(Error('3D 引擎不可用'));
    s.onerror=()=>{threePromise=null;reject(Error('3D 引擎加载失败'));};document.head.append(s);
  });return threePromise;
}
export function cancelCargoTool(){if(current){current.dispose();current=null;}}
async function fetchCargoModel(ship,signal,onProgress){
  const url=new URL(ship.modelUrl,location.origin);
  if(url.origin!==location.origin||!/^\/货舱数据\/models\/[a-f0-9]{24}\.glb$/.test(decodeURIComponent(url.pathname)))throw Error('模型地址无效');
  if(ship.modelRevision)url.searchParams.set('v',ship.modelRevision);
  const cacheKey='model:'+url.pathname+url.search,cached=await readLocalResource(cacheKey);
  if(cached instanceof ArrayBuffer&&cached.byteLength>=28)return {buffer:cached,cacheKey,fromLocalCache:true};
  const r=await fetch(url,{signal});if(!r.ok)throw Error('HTTP '+r.status);
  if(!r.body?.getReader)return {buffer:await r.arrayBuffer(),cacheKey,fromLocalCache:false};
  const total=Number(r.headers.get('content-length'))||0,reader=r.body.getReader(),chunks=[];let received=0;
  while(true){const {done,value}=await reader.read();if(done)break;chunks.push(value);received+=value.byteLength;onProgress?.(received,total);}
  const bytes=new Uint8Array(received);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}return {buffer:bytes.buffer,cacheKey,fromLocalCache:false};
}
function readGlb(buffer,T){
  const v=new DataView(buffer);if(buffer.byteLength<28||v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==buffer.byteLength)throw Error('GLB 文件无效');
  let json,bin,off=12;
  while(off+8<=buffer.byteLength){const n=v.getUint32(off,true),t=v.getUint32(off+4,true);off+=8;if(off+n>buffer.byteLength)throw Error('GLB 数据不完整');
    if(t===0x4e4f534a)json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,off,n)));if(t===0x004e4942)bin=off;off+=n;}
  const p=json?.meshes?.[0]?.primitives?.[0],pa=json?.accessors?.[p?.attributes?.POSITION],ia=json?.accessors?.[p?.indices];
  if(bin===undefined||pa?.componentType!==5126||pa.type!=='VEC3'||ia?.componentType!==5125||ia.type!=='SCALAR')throw Error('网格格式不支持');
  function read(a,components,float){const b=json.bufferViews[a.bufferView],start=bin+(b.byteOffset||0)+(a.byteOffset||0),n=a.count*components;
    if(n>2000000||start+n*4>buffer.byteLength)throw Error('网格数据越界');const out=float?new Float32Array(n):new Uint32Array(n);
    for(let i=0;i<n;i++)out[i]=float?v.getFloat32(start+i*4,true):v.getUint32(start+i*4,true);return out;}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(read(pa,3,true),3));g.setIndex(new T.BufferAttribute(read(ia,1,false),1));g.computeBoundingBox();return g;
}
function sceneView(T,canvas){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.05,100000),world=new T.Group();world.rotation.x=-Math.PI/2;scene.add(world);
  const grids=new T.Group(),actual=new T.Group(),ghost=new T.Group(),directions=new T.Group(),hull=new T.Group();world.add(grids,actual,ghost,directions,hull);
  const textures=new Map(),target=new T.Vector3(),home=new T.Vector3();let yaw=-.24,pitch=.72,zoom=1,fitRadius=10,fitDistance=0,fitPoints=[],fitWidth=0,fitHeight=0,focus='ship',frame=0,lastRacks=null,drag=new Map(),pinch=0;
  function clear(g){while(g.children.length){const obj=g.children.pop();obj.traverse(o=>{o.geometry?.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose();});}}
  function schedule(){if(!frame)frame=requestAnimationFrame(render);}
  function render(){frame=0;const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
    const half=camera.fov*Math.PI/360;
    if(!fitDistance||fitWidth!==w||fitHeight!==h){
      const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),t=Math.tan(half);
      let d=0;
      for(const p of fitPoints){const x=p[0]-home.x,y=p[1]-home.y,z=p[2]-home.z;
        const right=x*cy-z*sy,up=-x*sy*sp+y*cp-z*cy*sp,depth=x*sy*cp+y*sp+z*cy*cp;
        d=Math.max(d,depth+Math.max(Math.abs(right)/(t*camera.aspect),Math.abs(up)/t));}
      fitDistance=d>0?d*1.12:fitRadius/Math.sin(half)*1.5;fitWidth=w;fitHeight=h;
    }
    const distance=fitDistance/zoom,horizontal=Math.cos(pitch)*distance;
    camera.position.set(target.x+Math.sin(yaw)*horizontal,target.y+Math.sin(pitch)*distance,target.z+Math.cos(yaw)*horizontal);camera.lookAt(target);camera.updateMatrixWorld();renderer.render(scene,camera);}
  function bounds(mode){world.updateMatrixWorld(true);const g=mode==='ship'&&hull.children.length?hull:grids;const b=new T.Box3().setFromObject(g,true);
    if(b.isEmpty())return;const center=b.getCenter(new T.Vector3()),rad=b.getSize(new T.Vector3()).length()/2;home.copy(center);fitRadius=Math.max(2,rad);
    fitPoints=[];const point=new T.Vector3(),useHull=mode==='ship'&&hull.children.length;
    g.traverse(o=>{if(useHull?!o.isMesh:!o.isLineSegments)return;const a=o.geometry?.getAttribute('position');if(!a)return;
      for(let i=0;i<a.count;i++){point.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);fitPoints.push([point.x,point.y,point.z]);}});fitDistance=0;}
  function view(mode,reset=true){focus=mode;bounds(mode);target.copy(home);if(reset){yaw=-.24;pitch=.72;zoom=1;}schedule();}
  function line(g,points,color,opacity,order=0){if(!points.length)return;const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    const segments=new T.LineSegments(geo,new T.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false}));segments.renderOrder=order;g.add(segments);}
  function dashedLine(g,points,color){if(!points.length)return;const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    const edges=new T.LineSegments(geo,new T.LineDashedMaterial({color,transparent:true,opacity:1,dashSize:.38,gapSize:.19,depthWrite:false}));
    edges.computeLineDistances();edges.renderOrder=5;g.add(edges);}
  function hatchBox(points,center,size){
    // 在建议箱的六个表面绘制斜纹，旋转视角后仍能识别。
    for(let normal=0;normal<3;normal++)for(const side of [-1,1]){
      const [u,v]=[0,1,2].filter(d=>d!==normal),w=size[u],h=size[v],spacing=Math.max(.42,Math.min(1.15,Math.max(w,h)/7));
      const face=center[normal]+side*(size[normal]/2+.012),left=center[u]-w/2,bottom=center[v]-h/2;
      for(let t=spacing;t<w+h;t+=spacing){const a=Math.max(0,t-h),b=Math.min(w,t);if(b-a<.08)continue;
        const p=[...center],q=[...center];p[normal]=q[normal]=face;p[u]=left+a;p[v]=bottom+t-a;q[u]=left+b;q[v]=bottom+t-b;points.push(...p,...q);}
    }
  }
  function rackGroup(parent,r){const b=rackBox(r),c=new T.Vector3(...b.min.map((v,i)=>v+b.size[i]/2)),g=new T.Group();g.position.copy(c);
    if(r.rotation){const [yaw,pitch,roll]=r.rotation.map(v=>v*Math.PI/180);g.rotation.set(roll,pitch,yaw,'ZYX');}parent.add(g);return {g,c,b};}
  function label(n){const key=n;if(textures.has(key))return textures.get(key);const el=document.createElement('canvas');el.width=128;el.height=64;const ctx=el.getContext('2d');
    const color='#'+colors[n].toString(16).padStart(6,'0');ctx.fillStyle='rgba(5,20,30,.92)';ctx.fillRect(2,2,124,60);ctx.strokeStyle=color;ctx.lineWidth=4;ctx.strokeRect(3,3,122,58);ctx.fillStyle=color;ctx.font='bold 38px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(n),64,32);
    const tex=new T.CanvasTexture(el);textures.set(key,tex);return tex;}
  function drawBoxes(group,racks,boxes,isGhost){
    const transforms=new Map(racks.map(r=>[r.id,rackGroup(group,r)])),grouped=new Map();
    for(const b of boxes){const tr=transforms.get(b.rack.id);if(!tr)continue;const key=b.rack.id+':'+b.capacity+':'+b.size.join(',');if(!grouped.has(key))grouped.set(key,{tr,boxes:[]});grouped.get(key).boxes.push(b);}
    for(const {tr,boxes:list} of grouped.values()){
      const first=list[0],geo=new T.BoxGeometry(1,1,1),mat=new T.MeshBasicMaterial({color:colors[first.capacity],transparent:true,opacity:isGhost?.13:.48,depthWrite:false});
      const mesh=new T.InstancedMesh(geo,mat,list.length),dummy=new T.Object3D(),edgePoints=[],hatchPoints=[];
      for(let i=0;i<list.length;i++){const b=list[i],p=b.min.map((v,d)=>v+b.size[d]/2-tr.c.getComponent(d)),s=b.size.map(v=>Math.max(.01,v-.025));
        dummy.position.set(...p);dummy.scale.set(...s);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
        const corners=Array.from({length:8},(_,k)=>p.map((v,d)=>v+((k>>d)&1?1:-1)*s[d]/2));
        for(let k=0;k<8;k++)for(let d=0;d<3;d++)if(!((k>>d)&1))edgePoints.push(...corners[k],...corners[k|(1<<d)]);
        if(isGhost)hatchBox(hatchPoints,p,s);
        if(boxes.length<=(isGhost?30:220)){const sprite=new T.Sprite(new T.SpriteMaterial({map:label(b.capacity),transparent:true,opacity:1,depthTest:false,depthWrite:false}));
          sprite.position.set(p[0],p[1],p[2]+s[2]/2+.04);const k=Math.min(s[0],s[1],s[2])*.65;
          sprite.scale.set(k,k/2,1);sprite.renderOrder=6;tr.g.add(sprite);}
      }
      tr.g.add(mesh);
      if(isGhost){dashedLine(tr.g,edgePoints,colors[first.capacity]);line(tr.g,hatchPoints,colors[first.capacity],.9,5);}
      else line(tr.g,edgePoints,colors[first.capacity],.95);
    }
  }
  function draw(racks,boxes,recommendations){clear(grids);clear(actual);clear(ghost);clear(directions);
    for(const r of racks){const tr=rackGroup(grids,r),{min,size}=tr.b,axis=(r.stackAxis||'+z'),a=axis.endsWith('x')?0:axis.endsWith('y')?1:2,others=[0,1,2].filter(d=>d!==a),base=min[a]+(axis.startsWith('-')?size[a]:0);
      const localPoint=p=>p.map((v,d)=>v-tr.c.getComponent(d)),points=[];
      for(const [u,v] of [[others[0],others[1]],[others[1],others[0]]])for(let i=0;i<=size[u];i++){
        const p=[...min],q=[...min];p[a]=q[a]=base;p[u]=q[u]=min[u]+i;q[v]+=size[v];points.push(...localPoint(p),...localPoint(q));}
      for(let k=0;k<8;k++)for(let d=0;d<3;d++)if(!((k>>d)&1)){
        const p=min.map((v,j)=>v+((k>>j)&1?size[j]:0)),q=[...p];q[d]+=size[d];points.push(...localPoint(p),...localPoint(q));}
      line(tr.g,points,0x52d4e6,.48);
      const dir=rackGroup(directions,r),p=[0,0,0],q=[0,0,0],sign=axis.startsWith('-')?-1:1;
      p[a]=-sign*size[a]/2;q[a]=sign*size[a]/2;const tip=Math.min(.6,Math.max(.15,size[a]*.24)),ar=[...q],br=[...q];ar[a]-=sign*tip;br[a]-=sign*tip;ar[others[0]]+=tip*.5;br[others[0]]-=tip*.5;
      line(dir.g,[...p,...q,...q,...ar,...q,...br],0xf0c879,.9);
    }
    drawBoxes(actual,racks,boxes,false);drawBoxes(ghost,racks,recommendations,true);lastRacks=racks;schedule();
  }
  const down=e=>{if(e.button!==0&&e.button!==1&&e.button!==2)return;e.preventDefault();canvas.setPointerCapture(e.pointerId);drag.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:e.shiftKey||e.button!==0});if(drag.size===2){const [a,b]=[...drag.values()];pinch=Math.hypot(a.x-b.x,a.y-b.y);}};
  function setZoom(z){zoom=Math.max(.5,Math.min(10,z));schedule();canvas.dispatchEvent(new CustomEvent('cargo-zoom',{detail:zoom}));}
  const move=e=>{const old=drag.get(e.pointerId);if(!old)return;e.preventDefault();const dx=e.clientX-old.x,dy=e.clientY-old.y;drag.set(e.pointerId,{...old,x:e.clientX,y:e.clientY});
    if(drag.size>=2){const [a,b]=[...drag.values()],next=Math.hypot(a.x-b.x,a.y-b.y);if(pinch)setZoom(zoom*next/pinch);pinch=next;}
    else if(old.pan){camera.updateMatrixWorld();const dist=camera.position.distanceTo(target),k=2*dist*Math.tan(camera.fov*Math.PI/360)/Math.max(1,canvas.clientHeight);
      target.addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0),-dx*k);target.addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld,1),dy*k);}
    else{yaw-=dx*.009;pitch=Math.max(-1.48,Math.min(1.48,pitch+dy*.006));}schedule();};
  const up=e=>{drag.delete(e.pointerId);if(drag.size<2)pinch=0;},wheel=e=>{e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.0015));},prevent=e=>e.preventDefault();
  canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);for(const n of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(n,up);
  canvas.addEventListener('wheel',wheel,{passive:false});for(const n of ['contextmenu','auxclick','dragstart','gesturestart','gesturechange','gestureend'])canvas.addEventListener(n,prevent,{passive:false});
  const resize=new ResizeObserver(schedule);resize.observe(canvas);schedule();
  return {draw,view,setZoom,getZoom:()=>zoom,focus:()=>focus,
    setToggles:(showGhost,showDirections)=>{ghost.visible=showGhost;directions.visible=showDirections;schedule();},
    async setHull(g,cal,isCurrent=()=>true,onProgress=()=>{}){clear(hull);const group=new T.Group();group.position.set(...cal.position);group.rotation.set(...cal.rotation.map(v=>v*Math.PI/180),'XYZ');group.scale.setScalar(cal.scale);
      group.add(new T.Mesh(g,new T.MeshBasicMaterial({color:0x5798af,transparent:true,opacity:.05,side:T.DoubleSide,depthWrite:false})));
      const edges=new T.EdgesGeometry(g,38),edgeCount=edges.getAttribute('position').count,step=Math.max(3000,Math.ceil(edgeCount/24));edges.setDrawRange(0,Math.min(step,edgeCount));
      group.add(new T.LineSegments(edges,new T.LineBasicMaterial({color:0x78b6c9,transparent:true,opacity:.36,depthWrite:false})));hull.add(group);hull.visible=true;if(focus==='ship')view('ship',false);schedule();
      for(let end=step;end<edgeCount;end+=step){await new Promise(resolve=>requestAnimationFrame(resolve));if(!isCurrent())return false;const drawn=Math.min(edgeCount,end+step);edges.setDrawRange(0,drawn);onProgress(Math.round(100*drawn/Math.max(1,edgeCount)));schedule();}return true;},
    showHull(on){hull.visible=on;schedule();},clearHull(){clear(hull);},
    dispose(){if(frame)cancelAnimationFrame(frame);resize.disconnect();for(const g of [grids,actual,ghost,directions,hull])clear(g);for(const t of textures.values())t.dispose();renderer.dispose();}};
}
function validCal(c){return c&&Number.isFinite(c.scale)&&c.scale>0&&['rotation','position'].every(k=>Array.isArray(c[k])&&c[k].length===3&&c[k].every(Number.isFinite));}

export async function openCargoTool(body){
  cancelCargoTool();const content=body.closest('.modal-content');content?.classList.add('cargo-modal');
  if(!document.querySelector('#cargo-grid-style')){const l=document.createElement('link');l.id='cargo-grid-style';l.rel='stylesheet';l.href='/样式/货舱网格.css?v=cargo-grid-11';document.head.append(l);}
  const state={disposed:false,ship:null,scope:'all',scene:null,geometry:null,token:0,controller:new AbortController(),modelController:null,loadingModelId:null,
    dispose(){this.disposed=true;this.token++;this.controller.abort();this.modelController?.abort();this.loader?.cancel();this.geometry?.dispose();this.scene?.dispose();this.observer?.disconnect();content?.classList.remove('cargo-modal');}};current=state;
  const overlay=document.querySelector('#modal-overlay');if(overlay){state.observer=new MutationObserver(()=>{if(!overlay.classList.contains('show')&&current===state)cancelCargoTool();});state.observer.observe(overlay,{attributes:true,attributeFilter:['class']});}
  state.loader=createMissionLoader('正在建立货舱扫描连接','正在读取货架目录并规划可用网格…',false,{minDurationMs:5000,minimumDurationMs:5000});
  body.replaceChildren(state.loader.element);
  async function finishIntro(){const loader=state.loader;if(loader){await loader.finish(state.controller.signal);loader.cancel();if(state.loader===loader)state.loader=null;}return !state.disposed&&current===state;}
  const catalogUrl='/脚本/数据/货舱目录.json?v=cargo-grid-5',catalogCacheKey='catalog:'+catalogUrl;
  let ships;const cachedCatalog=await readLocalResource(catalogCacheKey);
  if(state.disposed)return;
  if(Array.isArray(cachedCatalog?.ships)){
    const cachedShips=cachedCatalog.ships.filter(s=>s.racks?.length&&s.modelUrl);
    if(cachedShips.length)ships=cachedShips;
  }
  if(!ships){
    try{const r=await fetch(catalogUrl,{signal:state.controller.signal});if(!r.ok)throw Error('HTTP '+r.status);const catalog=await r.json();if(!Array.isArray(catalog?.ships))throw Error('货舱目录格式无效');ships=catalog.ships.filter(s=>s.racks?.length&&s.modelUrl);await writeLocalResource(catalogCacheKey,catalog);}
    catch(e){if(await finishIntro())body.innerHTML='<p class="cargo-muted">货舱目录载入失败 · '+esc(e.message)+'</p>';return;}
  }
  if(state.disposed)return;
  if(!ships.length){if(await finishIntro())body.innerHTML='<p class="cargo-muted">没有可用的货舱目录。</p>';return;}
  if(!await finishIntro())return;
  const maxScu=Math.max(...ships.map(s=>s.totalScu));
  const groundCount=ships.filter(s=>s.vehicleCategory==='ground').length,shipCount=ships.length-groundCount;
  body.innerHTML=`<div class="cargo-tool"><div class="cargo-heading"><div><h3>货物网格</h3><p>舰船与地面载具货舱三维预览和配载规划</p></div><span class="cargo-badge">${shipCount} 个舰船配置 · ${groundCount} 个地面载具</span></div>
    <div class="cargo-filters"><label>搜索舰船或地面载具<input data-search type="search" placeholder="输入中文名、英文名或型号"></label>
    <div class="cargo-range"><div><strong>SCU 筛选</strong><span data-range-label></span><button type="button" data-range-reset>重置</button></div>
    <div class="cargo-range-track" data-track><div class="cargo-range-rail"><i></i></div>
      <input data-low type="range" aria-label="最低 SCU" min="0" max="${maxScu}" value="0" step="1">
      <input data-high type="range" aria-label="最高 SCU" min="0" max="${maxScu}" value="${maxScu}" step="1"></div>
    <div class="cargo-range-inputs"><label>最低 SCU<input data-low-number type="number" min="0" max="${maxScu}" step="1" value="0"></label>
    <label>最高 SCU<input data-high-number type="number" min="0" max="${maxScu}" step="1" value="${maxScu}"></label></div></div>
    <div class="cargo-selects"><label>类别<select data-kind><option value="all">全部载具</option><option value="ship">飞船</option><option value="ground">地面载具</option></select></label><label>飞船 / 载具 <small data-match-count></small><select data-select></select></label><label>货架范围<select data-scope></select></label></div></div>
    <p class="cargo-muted" data-empty hidden>没有匹配的舰船或地面载具，请调整搜索、类别或 SCU 范围。</p>
    <div class="cargo-metrics"><div>当前装载<strong data-loaded></strong></div><div>规划箱数<strong data-count></strong></div><div>建议添加<strong data-rec-count></strong></div><div>格位占用<strong data-occupancy></strong></div></div>
    <div class="cargo-layout"><section class="cargo-panel"><div class="cargo-panel-head"><div><h4>舰船 / 载具与货舱 3D 预览</h4><p>左键旋转 · Shift + 左键平移 · 滚轮缩放</p></div>
    <div class="cargo-actions"><button data-bay>聚焦货舱</button><button data-reset>重置视角</button></div></div>
    <div class="cargo-toggles"><button data-hull aria-pressed="true">外形</button><button data-max class="cargo-primary">最大最优占用建议</button><button data-direction aria-pressed="true">货架堆叠方向</button></div>
    <div class="cargo-scene"><canvas aria-label="舰船或地面载具货舱三维预览" draggable="false"></canvas><div class="cargo-scene-status" role="status" aria-live="polite">正在准备货舱网格…</div>
    <div class="cargo-zoom"><button data-zoom-out aria-label="缩小">−</button><span data-zoom>100%</span><button data-zoom-in aria-label="放大">+</button></div></div>
    <div class="cargo-legend"><span>◌ 外形轮廓</span><span>■ 实际货箱</span><span class="cargo-suggestion-key"><i></i>待放位置</span>${[1,2,4,8,16,24,32].map(n=>`<span style="color:#${colors[n].toString(16)}">${n}</span>`).join('')}<span>SCU</span></div><p class="cargo-muted" data-review hidden></p>
    </section>
    <aside class="cargo-panel cargo-side"><section><h4>货箱清单</h4><p class="cargo-muted">满载时自动换箱并重排</p><div class="cargo-boxes"></div><p class="cargo-muted" data-message role="status"></p></section>
    <section><h4>当前货舱</h4><div class="cargo-specs" data-specs></div><div class="cargo-meter"><i data-meter></i></div></section></aside></div>
    <p class="cargo-muted">货架容量和位置来自资料目录；舰船模型为参考配准，地面载具货网位置为初步对齐，均需游戏内核对。</p></div>`;
  const q=s=>body.querySelector(s),select=q('[data-select]'),search=q('[data-search]'),low=q('[data-low]'),high=q('[data-high]'),
    lowNumber=q('[data-low-number]'),highNumber=q('[data-high-number]'),track=q('[data-track]'),status=q('.cargo-scene-status');
  let requestedShip='';try{requestedShip=sessionStorage.getItem('995911-cargo-preselect-ship')||'';sessionStorage.removeItem('995911-cargo-preselect-ship');}catch{}
  let shown=true,showDirection=true,selected=(ships.find(s=>s.id===requestedShip||[s.name,s.nameZh,s.id].some(v=>v&&requestedShip&&(v.toLowerCase()===requestedShip.toLowerCase()||v.toLowerCase().endsWith(requestedShip.toLowerCase()))))||ships.find(s=>s.id==='a2_hercules')||ships[0]).id,filterTimer,trackDrag=null,noMatches=false;
  function syncRange(skip){const a=+low.value,b=+high.value;
    if(skip!==lowNumber)lowNumber.value=a;if(skip!==highNumber)highNumber.value=b;
    const rail=q('.cargo-range-rail');rail.style.setProperty('--start',(maxScu?a/maxScu*100:0)+'%');rail.style.setProperty('--end',(maxScu?b/maxScu*100:100)+'%');
    track.classList.toggle('cargo-range-overlap',a===b&&a>maxScu/2);
  }
  function setRange(input,value,skip){const n=Math.round(value);if(!Number.isFinite(n))return;
    input.value=String(input===low?Math.max(0,Math.min(+high.value,n)):Math.min(maxScu,Math.max(+low.value,n)));syncRange(skip);filter();
  }
  function filter(){const a=+low.value,b=+high.value;
    const term=search.value.trim().toLowerCase(),kind=q('[data-kind]').value;const hits=ships.filter(s=>s.totalScu>=a&&s.totalScu<=b&&(kind==='all'||(s.vehicleCategory==='ground'?'ground':'ship')===kind)&&[s.nameZh,s.name,s.id].some(v=>String(v||'').toLowerCase().includes(term)));
    q('[data-range-label]').textContent=a.toLocaleString()+' – '+b.toLocaleString()+' SCU';q('[data-match-count]').textContent='· '+hits.length+' 个结果';
    select.innerHTML=hits.map(s=>`<option value="${esc(s.id)}">${s.vehicleCategory==='ground'?'地面载具':'飞船'} · ${esc(s.nameZh||s.name)} · ${s.totalScu} SCU</option>`).join('');
    q('[data-empty]').hidden=!!hits.length;q('.cargo-metrics').hidden=!hits.length;q('.cargo-layout').hidden=!hits.length;
    if(hits.length){if(!hits.some(s=>s.id===selected))selected=hits[0].id;select.value=selected;select.disabled=false;
      if(state.ship?.id!==selected)choose(selected);else if(noMatches&&shown)hull();noMatches=false;}
    else {select.disabled=true;noMatches=true;}}
  function activeRacks(){return state.ship.racks.filter(r=>state.scope==='all'||r.id===state.scope);}
  function replaceActive(boxes){state.boxes=[...state.boxes.filter(b=>state.scope!=='all'&&b.rack.id!==state.scope),...boxes];}
  function refresh(){if(!state.ship)return;const racks=activeRacks(),actual=state.boxes.filter(b=>racks.some(r=>r.id===b.rack.id)),rec=maxFill(racks,actual),counts=countBoxes(actual),rc=countBoxes(rec);
    state.recs=rec;state.counts=counts;const loaded=actual.reduce((s,b)=>s+b.capacity,0),total=racks.reduce((s,r)=>s+r.capacityScu,0),pct=Math.min(100,100*loaded/Math.max(1,total));
    q('[data-loaded]').textContent=loaded.toLocaleString()+' SCU';q('[data-count]').textContent=(actual.length+rec.length)+' 箱';q('[data-rec-count]').textContent=rec.length+' 箱';q('[data-occupancy]').textContent=Math.round(pct)+'%';q('[data-meter]').style.width=pct+'%';
    q('.cargo-boxes').innerHTML=[...sizes].reverse().map(n=>`<div class="cargo-box-row"><div class="cargo-box-name"><i style="--box-color:#${colors[n].toString(16)}"></i><div><strong>${n} SCU 箱</strong><small>${dimensions[n].join(' × ')} m · 占 ${shapes[n].join(' × ')} 格</small></div></div><div class="cargo-count"><strong>${counts[n]+rc[n]}</strong><small>实装 ${counts[n]} · 建议 ${rc[n]}</small></div><div class="cargo-step"><button data-minus="${n}" ${counts[n]?'':'disabled'}>−</button><button data-plus="${n}">+</button></div></div>`).join('');
    q('[data-specs]').innerHTML=`<div><small>货架数量</small><strong>${racks.length} 个</strong></div><div><small>总容量</small><strong>${total.toLocaleString()} SCU</strong></div><div><small>当前装载</small><strong>${loaded.toLocaleString()} SCU</strong></div><div><small>放置方式</small><strong>网格吸附</strong></div>`;
    state.scene?.draw(racks,actual,rec);state.scene?.setToggles(true,showDirection);
  }
  async function hull(){const ship=state.ship;if(!ship||!state.scene||!shown||state.loadingModelId===ship.id)return;const token=++state.token;
    state.modelController?.abort();const request=new AbortController();state.modelController=request;state.loadingModelId=ship.id;
    const isCurrent=()=>!state.disposed&&!request.signal.aborted&&token===state.token&&ship===state.ship&&shown;
    const abortWithTool=()=>request.abort();if(state.controller.signal.aborted)request.abort();else state.controller.signal.addEventListener('abort',abortWithTool,{once:true});
    status.textContent=`${ship.nameZh||ship.name} · 外形模型载入中`;
    try{let g=state.geometry;if(!g){const model=await fetchCargoModel(ship,request.signal,(received,total)=>{if(!isCurrent())return;status.textContent=total?`${ship.nameZh||ship.name} · 模型数据载入 ${Math.min(99,Math.round(received/total*100))}%`:`${ship.nameZh||ship.name} · 模型数据载入 ${(received/1048576).toFixed(1)} MB`;});
      if(!isCurrent())return;status.textContent=model.fromLocalCache?`${ship.nameZh||ship.name} · 正在读取本机缓存模型…`:`${ship.nameZh||ship.name} · 正在解析船体网格…`;g=readGlb(model.buffer,window.THREE);if(!model.fromLocalCache)await writeLocalResource(model.cacheKey,model.buffer);if(!isCurrent()){g.dispose();return;}state.geometry=g;}
      if(!isCurrent())return;const cal=ship.calibration;if(!validCal(cal))throw Error('缺少有效的模型坐标');
      const complete=await state.scene.setHull(g.clone(),cal,isCurrent,pct=>{if(isCurrent())status.textContent=`${ship.nameZh||ship.name} · 船体网格绘制 ${pct}%`;});
      if(complete&&isCurrent())status.textContent=`${ship.nameZh||ship.name} · ${ship.modelTriangles?.toLocaleString()||''} 面 · ${cal.verified?'已校准':'坐标待核对'}`;
    }catch(e){if(isCurrent())status.textContent='船体加载失败 · '+e.message;}
    finally{state.controller.signal.removeEventListener('abort',abortWithTool);if(state.modelController===request)state.modelController=null;if(state.loadingModelId===ship.id)state.loadingModelId=null;}}
  function scheduleHull(){const ship=state.ship,token=state.token;if(!ship)return;requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!state.disposed&&token===state.token&&ship===state.ship)void hull();}));}
  function choose(id){const s=ships.find(x=>x.id===id);if(!s)return;state.token++;state.modelController?.abort();state.modelController=null;state.loadingModelId=null;state.geometry?.dispose();state.geometry=null;state.scene?.clearHull();state.ship=s;state.scope='all';state.boxes=maxFill(s.racks);
    q('[data-scope]').innerHTML='<option value="all">全部货架</option>'+s.racks.map((r,i)=>`<option value="${esc(r.id)}">货架 ${i+1} · ${r.capacityScu} SCU</option>`).join('');q('[data-scope]').value='all';
    q('[data-hull]').textContent=s.vehicleCategory==='ground'?'载具外形':'船体';
    const review=q('[data-review]'),outside=s.coordinateReview?.outsideRacks||0,err=s.calibration?.assessment?.relativeError||0;
    const reasons=[];if(s.vehicleCategory==='ground'&&s.coordinateStatus!=='verified')reasons.push('地面载具货网位置为初步对齐，尚未逐车核对游戏内坐标');if(outside)reasons.push(`${outside} 个货架超出参考模型包围盒，可能为外置货架，需核对`);if(err>.02)reasons.push('模型表面配准误差较大，需重点核对');
    review.hidden=!reasons.length;review.textContent=reasons.join(' · ');
    shown=true;q('[data-hull]').setAttribute('aria-pressed','true');q('[data-message]').textContent='';refresh();state.scene?.view('ship');scheduleHull();}
  search.addEventListener('input',()=>{clearTimeout(filterTimer);filterTimer=setTimeout(filter,180);});
  for(const [slider,number] of [[low,lowNumber],[high,highNumber]]){
    slider.addEventListener('input',()=>setRange(slider,+slider.value));
    number.addEventListener('input',()=>{if(number.value!=='')setRange(slider,number.valueAsNumber,number);});
    number.addEventListener('change',()=>{if(number.value!=='')setRange(slider,number.valueAsNumber);else syncRange();});
    number.addEventListener('blur',()=>syncRange());
  }
  function trackValue(e){const r=track.getBoundingClientRect();return Math.round(maxScu*Math.max(0,Math.min(1,(e.clientX-r.left-9)/Math.max(1,r.width-18))));}
  track.addEventListener('pointerdown',e=>{if(e.target===low||e.target===high||e.button!==0)return;
    const v=trackValue(e);trackDrag=Math.abs(v-+low.value)<Math.abs(v-+high.value)?low:high;
    if(+low.value===+high.value)trackDrag=v<+low.value?low:high;
    e.preventDefault();track.setPointerCapture(e.pointerId);trackDrag.focus();setRange(trackDrag,v);
  });
  track.addEventListener('pointermove',e=>{if(trackDrag)setRange(trackDrag,trackValue(e));});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])track.addEventListener(event,()=>{trackDrag=null;});
  syncRange();q('[data-kind]').addEventListener('change',filter);select.addEventListener('change',()=>{selected=select.value;choose(selected);});
  q('[data-scope]').addEventListener('change',e=>{state.scope=e.target.value;q('[data-message]').textContent='';refresh();state.scene?.view(state.scope==='all'?'ship':'bay');});
  const zoomEvent=e=>q('[data-zoom]').textContent=Math.round(e.detail*100)+'%';q('canvas').addEventListener('cargo-zoom',zoomEvent);
  function click(e){const b=e.target.closest('button');if(!b||!body.contains(b))return;
    if(b.hasAttribute('data-range-reset')){low.value=0;high.value=maxScu;syncRange();filter();return;}if(!state.ship)return;
    const plus=+b.dataset.plus,minus=+b.dataset.minus;if(plus){const result=addAndRepack(activeRacks(),state.counts,plus);if(!result){q('[data-message]').textContent='当前货架无法容纳该箱型';return;}
      replaceActive(result.boxes);q('[data-message]').textContent=result.replaced?`已替换 ${result.replaced} 个货箱并重新规划`:'';refresh();}
    else if(minus){const counts={...state.counts,[minus]:Math.max(0,state.counts[minus]-1)},plan=repack(activeRacks(),counts);
      if(Object.values(plan.missing).some(Boolean)){const i=state.boxes.findIndex(b=>b.capacity===minus&&(state.scope==='all'||b.rack.id===state.scope));state.boxes=state.boxes.filter((_,j)=>i!==j);}else replaceActive(plan.boxes);
      q('[data-message]').textContent='';refresh();}
    else if(b.hasAttribute('data-max')){replaceActive(maxFill(activeRacks()));q('[data-message]').textContent='已应用最大最优占用方案';refresh();}
    else if(b.hasAttribute('data-hull')){shown=!shown;b.setAttribute('aria-pressed',String(shown));const shapeLabel=state.ship.vehicleCategory==='ground'?'载具外形':'船体';if(!shown){state.token++;state.modelController?.abort();state.modelController=null;const wasLoading=!!state.loadingModelId;state.loadingModelId=null;if(wasLoading){state.geometry?.dispose();state.geometry=null;state.scene?.clearHull();}else state.scene?.showHull(false);status.textContent=shapeLabel+'已隐藏';}else if(state.geometry&&state.scene){state.scene.showHull(true);status.textContent=shapeLabel+'已显示';}else scheduleHull();}
    else if(b.hasAttribute('data-direction')){showDirection=!showDirection;b.setAttribute('aria-pressed',String(showDirection));state.scene?.setToggles(true,showDirection);}
    else if(b.hasAttribute('data-bay'))state.scene?.view('bay');else if(b.hasAttribute('data-reset'))state.scene?.view('ship');
    else if(b.hasAttribute('data-zoom-in'))state.scene?.setZoom(state.scene.getZoom()*1.15);else if(b.hasAttribute('data-zoom-out'))state.scene?.setZoom(state.scene.getZoom()/1.15);
  }
  body.addEventListener('click',click);const dispose=state.dispose.bind(state);state.dispose=()=>{clearTimeout(filterTimer);body.removeEventListener('click',click);dispose();};
  filter();
  try{const T=await loadThree();if(state.disposed)return;state.scene=sceneView(T,q('canvas'));refresh();state.scene.view('ship');scheduleHull();}
  catch(e){status.textContent='货舱网格引擎不可用 · '+e.message;}
}
