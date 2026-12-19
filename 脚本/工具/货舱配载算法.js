// 货架坐标以 1.25 米为一格。X 朝船头，Y 朝左舷，Z 朝上。
export const sizes=[32,24,16,8,4,2,1];
export const shapes={1:[1,1,1],2:[2,1,1],4:[2,2,1],8:[2,2,2],16:[4,2,2],24:[6,2,2],32:[8,2,2]};
export const dimensions={1:[1.25,1.25,1.25],2:[2.5,1.25,1.25],4:[2.5,2.5,1.25],8:[2.5,2.5,2.5],16:[5,2.5,2.5],24:[7.5,2.5,2.5],32:[10,2.5,2.5]};
export const emptyCounts=()=>Object.fromEntries(sizes.map(n=>[n,0]));
export function countBoxes(boxes) {const c=emptyCounts();for(const b of boxes)c[b.capacity]++;return c;}
export function rackBox(r,at=[0,0,0],shape=[r.grid.length,r.grid.width,r.grid.stack]) {
  const axis=r.stackAxis||'+z',axes=axis.endsWith('x')?[2,1,0]:axis.endsWith('y')?[0,2,1]:[0,1,2];
  const extent=[r.grid.length,r.grid.width,r.grid.stack],min=[...r.origin],size=[0,0,0];
  for(let i=0;i<3;i++){const a=axes[i];min[a]+=i===2&&axis.startsWith('-')?extent[i]-at[i]-shape[i]:at[i];size[a]=shape[i];}
  return {min,size};
}
function workingRack(r) {
  const d=[r.grid.length,r.grid.width,r.grid.stack];
  if(!Array.isArray(r.origin)||r.origin.length!==3||!d.every(n=>Number.isInteger(n)&&n>0)||d[0]*d[1]*d[2]>100000) throw Error('货架网格无效');
  return {r,d,cells:new Uint8Array(d[0]*d[1]*d[2])};
}
function index(d,x,y,z){return z*d[0]*d[1]+y*d[0]+x;}
function mark(w,at,shape,value,check=false) {
  const [x,y,z]=at,[a,b,c]=shape,[L,W,H]=w.d;
  if(x<0||y<0||z<0||x+a>L||y+b>W||z+c>H)return false;
  for(let k=0;k<c;k++)for(let j=0;j<b;j++)for(let i=0;i<a;i++)if(w.cells[index(w.d,x+i,y+j,z+k)]!==0)return false;
  if(check)return true;
  for(let k=0;k<c;k++)for(let j=0;j<b;j++)for(let i=0;i<a;i++)w.cells[index(w.d,x+i,y+j,z+k)]=value;
  return true;
}
function makeBox(w,n,at,shape){return {capacity:n,rack:w.r,at,shape,...rackBox(w.r,at,shape)};}
function place(w,n,limit,mode,out) {
  if(n<(w.r.minCrateSize||1)||n>(w.r.maxCrateSize||Infinity)||limit<=0)return 0;
  const sh=shapes[n],swap=[sh[1],sh[0],sh[2]];
  const options=sh[0]===sh[1]?[sh]:mode&1?[swap,sh]:[sh,swap];
  const [L,W,H]=w.d;let count=0;
  for(let z=0;z<H;z++)for(let v=0;v<(mode&2?L:W);v++)for(let u=0;u<(mode&2?W:L);u++) {
    const x=mode&2?v:u,y=mode&2?u:v;
    for(const shape of options) {
      if(!mark(w,[x,y,z],shape,1,true))continue;
      mark(w,[x,y,z],shape,1);out.push(makeBox(w,n,[x,y,z],[...shape]));count++;
      if(count>=limit)return count;
      break;
    }
  }
  return count;
}
// 已摆放的货箱保持原位，新增箱体在剩余格位上规划。
export function pack(racks,quantities,existing=[],mode=0,order=sizes) {
  const work=racks.map(workingRack),byId=new Map(work.map(w=>[w.r.id,w]));
  for(const b of existing){const w=byId.get(b.rack.id);if(!w||!mark(w,b.at,b.shape,1))throw Error('已有货箱位置冲突');}
  const boxes=[],missing={};
  for(const n of order){const requested=Math.max(0,Math.min(5000,Math.floor(quantities[n]||0)));let left=requested;
    for(const w of work){if(!left)break;left-=place(w,n,left,mode,boxes);}missing[n]=left;
  }
  return {boxes,missing};
}
// 换箱时尝试不同摆放方向，保留能够放入最多请求货箱的方案。
export function repack(racks,quantities) {
  let best=null,bestScore=Infinity;
  for(const order of [sizes,[24,32,16,8,4,2,1],[16,32,24,8,4,2,1]])for(let mode=0;mode<4;mode++){
    const plan=pack(racks,quantities,[],mode,order);
    const score=sizes.reduce((s,n)=>s+(plan.missing[n]||0)*n,0);
    if(score<bestScore){best=plan;bestScore=score;}if(!score)return plan;
  }
  return best;
}
// 各货架独立尝试不同方向与箱型顺序，优先占用率，再减少箱数。
export function maxFill(racks,existing=[]) {
  const result=[],orders=[sizes,[24,32,16,8,4,2,1],[16,32,24,8,4,2,1]];
  for(const r of racks){const seed=existing.filter(b=>b.rack.id===r.id);let best=[],bestVolume=-1;
    const free=r.capacityScu-seed.reduce((s,b)=>s+b.capacity,0);
    for(const order of orders)for(let mode=0;mode<4;mode++){
      const boxes=pack([r],Object.fromEntries(sizes.map(n=>[n,5000])),seed,mode,order).boxes;
      const volume=boxes.reduce((s,b)=>s+b.capacity,0);
      if(volume>bestVolume || (volume===bestVolume&&boxes.length<best.length)){best=boxes;bestVolume=volume;}
      if(bestVolume===free && best.length===Math.ceil(free/32))break;
    }
    result.push(...best);
  }
  return result;
}
// 满载时从其他较小箱型开始替换，二分寻找需要移除的最少箱数。
export function addAndRepack(racks,counts,n) {
  if(!sizes.includes(n))return null;
  const wanted={...counts,[n]:(counts[n]||0)+1};
  const direct=repack(racks,wanted);if(!Object.values(direct.missing).some(Boolean))return {counts:wanted,boxes:direct.boxes,replaced:0};
  const removable=[];for(const s of [...sizes].reverse())if(s!==n)for(let i=0;i<(counts[s]||0);i++)removable.push(s);
  function attempt(k){const c={...wanted};for(let i=0;i<k;i++)c[removable[i]]--;const p=repack(racks,c);return Object.values(p.missing).some(Boolean)?null:{counts:c,boxes:p.boxes,replaced:k};}
  if(!attempt(removable.length))return null;
  let lo=0,hi=removable.length;while(lo+1<hi){const mid=(lo+hi)>>>1;if(attempt(mid))hi=mid;else lo=mid;}
  return attempt(hi);
}
