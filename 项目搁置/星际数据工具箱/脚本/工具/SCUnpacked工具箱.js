import { readLocalResource, writeLocalResource } from '../公共/本地资源缓存.js?v=cargo-cache-1';
import { createMissionLoader } from './任务查询.js?v=mission-query-47';

const BASE = '/脚本/数据/SCUnpacked工具箱/';
const PANELS = [
  ['mining', '采矿资源'], ['starmap', '星图地点'], ['hauling', '货运任务'], ['factions', '阵营声望'],
];
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (value, digits = 2) => value === null || value === undefined || value === '' ? '未知' : Number.isFinite(Number(value)) ? Number(value).toLocaleString('zh-CN', { maximumFractionDigits: digits }) : '未知';
const rangeText = (min, max, digits = 0) => `${fmt(min, digits)}–${fmt(max, digits)}`;
const styles = `
  .scu-tool-modal { width:min(96vw,1260px)!important;max-width:1260px!important;max-height:92vh!important;padding:20px!important; }
  .scu-tool-modal .modal-header { position:sticky;top:-20px;z-index:4;margin:-3px 0 14px;padding:4px 0 10px;background:linear-gradient(145deg,#0f1528,#0a0f1f); }
  .scu-tool { color:#d9e9ee; --scu-cyan:#59d3e8; --scu-muted:#91abb5; }
  .scu-head { display:flex;justify-content:space-between;align-items:flex-start;gap:14px;margin:0 0 15px; }
  .scu-head h3 { margin:0;color:#eaf6f9;font-size:24px; }
  .scu-head p { margin:5px 0 0;color:var(--scu-muted);font-size:14px;line-height:1.55; }
  .scu-meta { flex:none;color:#8ca8b2;font-size:12px;text-align:right; }
  .scu-tabs { display:flex;gap:7px;overflow-x:auto;padding:3px 1px 12px;margin-bottom:13px;border-bottom:1px solid rgba(90,175,198,.18); }
  .scu-tab,.scu-btn { border:1px solid rgba(94,163,185,.34);border-radius:8px;background:rgba(23,53,69,.72);color:#cfe7ed;padding:9px 13px;font:inherit;cursor:pointer;white-space:nowrap;transition:.18s; }
  .scu-tab:hover,.scu-btn:hover { border-color:var(--scu-cyan);background:rgba(42,114,133,.27); }
  .scu-tab[aria-selected="true"] { color:#061a22;border-color:#67d7e9;background:linear-gradient(135deg,#76e2ef,#36b5d1);font-weight:800;box-shadow:0 0 18px rgba(63,205,231,.18); }
  .scu-panel { min-height:320px; }
  .scu-controls { display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:14px;padding:13px;border:1px solid rgba(79,146,167,.22);border-radius:10px;background:rgba(5,20,31,.42); }
  .scu-field { display:grid;gap:5px;min-width:0;color:#9bb6c0;font-size:12px; }
  .scu-field input,.scu-field select { width:100%;min-width:0;box-sizing:border-box;padding:10px 11px;border:1px solid rgba(104,155,173,.31);border-radius:7px;background:#0d1c29;color:#e6f4f7;font:inherit;font-size:14px; }
  .scu-field input[type="checkbox"] { width:auto;accent-color:#59d3e8; }
  .scu-field select option { background:#0d1c29;color:#e6f4f7; }
  .scu-grid { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px; }
  .scu-card { min-width:0;padding:13px;border:1px solid rgba(86,147,167,.26);border-radius:10px;background:linear-gradient(145deg,rgba(17,42,57,.86),rgba(8,24,37,.86)); }
  .scu-card h4 { margin:0 0 7px;color:#e7f5f8;font-size:16px;line-height:1.4; }
  .scu-card p { margin:5px 0;color:#a4bbc4;font-size:13px;line-height:1.5;overflow-wrap:anywhere; }
  .scu-pill { display:inline-flex;align-items:center;margin:3px 4px 0 0;padding:3px 7px;border:1px solid rgba(87,174,194,.22);border-radius:99px;background:rgba(48,123,142,.13);color:#aeeaf3;font-size:11px; }
  .scu-result { margin:10px 0 0;padding:12px;border-left:3px solid #58d2e6;border-radius:5px;background:rgba(33,103,122,.16);color:#e6f7fa;font-size:15px;line-height:1.6; }
  .scu-positive { color:#77e0b6;font-weight:800; }.scu-negative { color:#ff9c91;font-weight:800; }
  .scu-muted { color:var(--scu-muted)!important;font-size:12px!important; }
  .scu-actions { display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:10px; }
  .scu-empty { padding:28px 14px;border:1px dashed rgba(97,164,183,.28);border-radius:9px;color:#9ab3bd;text-align:center;line-height:1.6; }
  .scu-tree { display:grid;grid-template-columns:minmax(210px,.72fr) minmax(0,1.4fr);gap:10px; }
  .scu-tree-list { max-height:460px;overflow:auto;padding:7px;border:1px solid rgba(83,143,163,.22);border-radius:9px;background:rgba(5,19,29,.38); }
  .scu-place { width:100%;display:block;text-align:left;border:0;border-radius:6px;background:transparent;color:#b9cdd3;padding:8px;cursor:pointer;font:inherit; }
  .scu-place:hover,.scu-place.active { color:#eaffff;background:rgba(62,171,194,.2); }
  .scu-source { margin-top:12px;padding-top:9px;border-top:1px solid rgba(82,147,168,.18);color:#7897a3;font-size:11px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap; }
  .scu-source a { color:#67cfe3; }
  @media(max-width:480px){.scu-controls{grid-template-columns:1fr}.scu-head{flex-direction:column}.scu-meta{text-align:left;max-width:none}}
  @media(max-width:700px){.scu-tool-modal{width:96vw!important;max-height:94vh!important;padding:13px!important}.scu-tool-modal .modal-header{top:-13px}.scu-controls{grid-template-columns:1fr 1fr}.scu-grid{grid-template-columns:1fr}.scu-tree{grid-template-columns:1fr}.scu-head h3{font-size:21px}.scu-meta{max-width:120px}}
`;

let styleAdded = false;
let activeCleanup = null;
function addStyles() { if (styleAdded) return; styleAdded = true; const style = document.createElement('style'); style.dataset.scunpackedTools = '1'; style.textContent = styles; document.head.append(style); }

async function loadShard(key, signal, manifest) {
  const cacheKey = `scunpacked-toolbox:${key}:${manifest.sourceSha}`;
  const cached = await readLocalResource(cacheKey);
  if (cached?.data) return cached;
  const url = manifest.files?.[key] || `${BASE}${key}.json`;
  const response = await fetch(url, { signal, cache: 'no-cache' });
  if (!response.ok) throw new Error(`静态预数据读取失败（HTTP ${response.status}）`);
  const payload = await response.json();
  if (payload?.schemaVersion !== 1 || !payload.data) throw new Error('静态预数据版本或格式不正确');
  await writeLocalResource(cacheKey, payload);
  return payload;
}

function openScUnpackedTool(body, tradeOnly) {
  addStyles();
  const modal = body.closest('.modal-content');
  modal?.classList.add('scu-tool-modal');
  const state = { key: tradeOnly ? 'trade' : 'mining', data: new Map(), controllers: new Set(), activeLocation: null, favorites: readFavorites(), manifest: null, disposed: false, observer: null, introLoader: null };
  const cleanup = () => { state.disposed = true; for (const controller of state.controllers) controller.abort(); state.controllers.clear(); state.introLoader?.cancel(); state.observer?.disconnect(); modal?.classList.remove('scu-tool-modal'); if (activeCleanup === cleanup) activeCleanup = null; };
  activeCleanup?.(); activeCleanup = cleanup;
  body.innerHTML = `<section class="scu-tool"><header class="scu-head"><div><h3>${tradeOnly ? '贸易计算器' : '星际数据工具'}</h3><p>${tradeOnly ? '选商品和路线，填写你实际看到的单价，估算这趟交易的利润。' : '采矿、星图、货运和阵营数据来自本地预数据，浏览时不访问 SCUnpacked 上游。'}</p></div><div class="scu-meta" data-scu-meta>预数据准备中</div></header>${tradeOnly ? '' : `<nav class="scu-tabs" role="tablist">${PANELS.map(([key,label])=>`<button class="scu-tab" type="button" role="tab" data-key="${key}" aria-selected="${key===state.key}">${label}</button>`).join('')}</nav>`}<div class="scu-panel" data-scu-panel><div class="scu-empty">正在读取本地预数据…</div></div><footer class="scu-source" data-scu-source><span>数据准备后显示来源提交和更新时间</span></footer></section>`;
  const panel = body.querySelector('[data-scu-panel]');
  const meta = body.querySelector('[data-scu-meta]');
  const source = body.querySelector('[data-scu-source]');
  const buttons = [...body.querySelectorAll('.scu-tab')];
  const overlay = document.getElementById('modal-overlay');
  if (overlay && globalThis.MutationObserver) { state.observer = new MutationObserver(() => { if (!overlay.classList.contains('show')) cleanup(); }); state.observer.observe(overlay, { attributes: true, attributeFilter: ['class'] }); }

  async function getData(key) {
    if (state.data.has(key)) return state.data.get(key);
    const controller = new AbortController(); state.controllers.add(controller);
    try {
      if (!state.manifest) {
        const cachedManifest = await readLocalResource('scunpacked-toolbox:manifest');
        try { const response = await fetch(`${BASE}manifest.json`, { signal: controller.signal, cache: 'no-cache' }); if (!response.ok) throw new Error(`预数据索引读取失败（HTTP ${response.status}）`); state.manifest = await response.json(); await writeLocalResource('scunpacked-toolbox:manifest', state.manifest); }
        catch (error) { if (cachedManifest?.sourceSha && cachedManifest?.files) state.manifest = cachedManifest; else throw error; }
      }
      const payload = await loadShard(key, controller.signal, state.manifest); state.data.set(key, payload); return payload;
    }
    finally { state.controllers.delete(controller); }
  }
  function setSource(payload) {
    const sha = payload.sourceSha || '';
    meta.textContent = `本地静态数据 · ${new Date(payload.updatedAt).toLocaleDateString('zh-CN')}`;
    source.innerHTML = `<span>数据源：SCUnpacked · ${esc(sha.slice(0,12))}</span><a href="${esc(payload.source || 'https://github.com/StarCitizenWiki/scunpacked-data')}" target="_blank" rel="noopener noreferrer">查看数据源 ↗</a>`;
  }
  function readFavorites() { try { const v = JSON.parse(localStorage.getItem('scunpacked-trade-favorites-v1') || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  function saveFavorites() { try { localStorage.setItem('scunpacked-trade-favorites-v1', JSON.stringify(state.favorites.slice(0, 30))); } catch {} }
  function empty(message) { panel.innerHTML = `<div class="scu-empty">${esc(message)}</div>`; }

  async function renderTrade() {
    let payload; try { payload = await getData('trade'); } catch (e) { if (!state.disposed && state.key === 'trade') empty(`${e.message}。请等待 GitHub 首次生成 SCUnpacked 工具箱预数据后重试。`); return; }
    if (state.disposed || state.key !== 'trade') return; setSource(payload);
    const data = payload.data, commodities = data.commodities || [], ships = data.ships || [], locationById = new Map((data.locations || []).map((x) => [String(x.uuid).toLowerCase(), x]));
    panel.innerHTML = `<div class="scu-result"><strong>怎么用</strong><br>① 搜索并选商品　② 选买入、卖出地点　③ 填每 SCU 的价格　④ 输入货量，或选飞船自动带入货舱容量<br><span class="scu-muted">地点只代表数据配置了交易关系，不代表现在有货或有库存。</span></div><div class="scu-controls"><label class="scu-field">商品搜索<input data-search type="search" placeholder="输入商品中文名或英文名"></label><label class="scu-field">飞船（自动带入货舱）<select data-ship><option value="">自己填写货量</option>${ships.map(s=>`<option value="${esc(s.id)}" data-scu="${esc(s.cargoSCU ?? '')}">${esc(s.nameZh||s.name)} · ${fmt(s.cargoSCU,0)} SCU</option>`).join('')}</select></label><label class="scu-field">本趟货量（SCU）<input data-scu type="number" min="0" step="1" value="1"></label></div><div class="scu-grid" data-commodities></div><div data-route></div><div class="scu-result" data-calc>选好商品后，填入买入和卖出单价即可估算。价格单位为 UEC / SCU。</div><div class="scu-actions"><button class="scu-btn" data-favorite>☆ 收藏当前路线</button><button class="scu-btn" data-open-cargo>打开货物网格</button></div><p class="scu-muted">此工具不提供实时价格、库存、税费或风险信息。计算只使用你填写的单价、货量和手续费。</p><div data-favorites></div>`;
    const search = panel.querySelector('[data-search]'), selectShip = panel.querySelector('[data-ship]'), amount = panel.querySelector('input[data-scu]'), cards = panel.querySelector('[data-commodities]'), route = panel.querySelector('[data-route]'), calc = panel.querySelector('[data-calc]');
    let chosen = null, origin = '', destination = '';
    const update = () => {
      const q=search.value.trim().toLocaleLowerCase(); const filtered=commodities.filter(x=>`${x.name} ${x.nameOriginal} ${x.refined}`.toLocaleLowerCase().includes(q)).slice(0,80);
      cards.innerHTML = filtered.map((x,i)=>`<button type="button" class="scu-card" data-commodity="${esc(x.uuid)}" style="text-align:left;cursor:pointer"><h4>${esc(x.name)}${x.nameOriginal&&x.nameOriginal!==x.name?` <span class="scu-muted">· ${esc(x.nameOriginal)}</span>`:''}</h4><p>可供采购 ${x.sellAt?.length||0} 处 · 可交付 ${x.buyAt?.length||0} 处</p>${x.refined?`<span class="scu-pill">精炼后：${esc(x.refined)}</span>`:''}</button>`).join('') || '<div class="scu-empty">没有匹配商品</div>';
      cards.querySelectorAll('[data-commodity]').forEach(b=>b.addEventListener('click',()=>{chosen=commodities.find(x=>x.uuid===b.dataset.commodity);origin='';destination='';renderRoute();}));
    };
    const renderRoute = () => {
      if(!chosen){route.innerHTML='<div class="scu-empty">选择商品后设置路线和价格。</div>';return;}
      const resolveLocations=(ids)=>ids.map(id=>locationById.get(String(id).toLowerCase())||{uuid:id,name:String(id),system:''});
      const from=resolveLocations(chosen.sellAt||[]),to=resolveLocations(chosen.buyAt||[]);
      route.innerHTML=`<div class="scu-controls"><label class="scu-field">买入地点<select data-origin>${from.map(x=>`<option value="${esc(x.uuid)}">${esc(x.name)}${x.system?` · ${esc(x.system)}`:''}</option>`).join('')||'<option>上游没有提供买入地点</option>'}</select></label><label class="scu-field">卖出地点<select data-dest>${to.map(x=>`<option value="${esc(x.uuid)}">${esc(x.name)}${x.system?` · ${esc(x.system)}`:''}</option>`).join('')||'<option>上游没有提供卖出地点</option>'}</select></label><label class="scu-field">买入单价（UEC / SCU）<input data-buy-price type="number" min="0" step="0.01" placeholder="输入实际买价"></label><label class="scu-field">卖出单价（UEC / SCU）<input data-sell-price type="number" min="0" step="0.01" placeholder="输入预计卖价"></label><label class="scu-field">预计卖出手续费（%）<input data-fee type="number" min="0" max="100" step="0.1" value="0"></label></div>`;
      origin=from[0]?.uuid||''; destination=to[0]?.uuid||'';
      const calculate=()=>{origin=route.querySelector('[data-origin]')?.value||'';destination=route.querySelector('[data-dest]')?.value||'';const buyRaw=route.querySelector('[data-buy-price]')?.value,sellRaw=route.querySelector('[data-sell-price]')?.value,buy=Number(buyRaw),sell=Number(sellRaw),qty=Number(amount.value)||0,fee=(Number(route.querySelector('[data-fee]')?.value)||0)/100;if(buyRaw===''||sellRaw===''||!Number.isFinite(buy)||!Number.isFinite(sell)){calc.textContent='填入实际买入、卖出单价后计算。';return;}const gross=(sell-buy)*qty,net=sell*qty*(1-fee)-buy*qty,feeValue=sell*qty*fee;calc.innerHTML=`<strong>估算利润</strong> · 未计手续费 ${fmt(gross)} UEC <span class="scu-muted">· 扣除预计卖出手续费 ${fmt(feeValue)} UEC 后，约 ${fmt(net)} UEC</span>`;};
      route.querySelectorAll('input,select').forEach(el=>el.addEventListener('input',calculate)); route.querySelectorAll('select').forEach(el=>el.addEventListener('change',calculate));
    };
    search.addEventListener('input',update); update();
    selectShip.addEventListener('change',()=>{if(selectShip.value){amount.value=selectShip.selectedOptions[0]?.dataset.scu||1;amount.dispatchEvent(new Event('input',{bubbles:true}));}});
    amount.addEventListener('input',()=>route.querySelector('[data-buy-price]')?.dispatchEvent(new Event('input',{bubbles:true})));
    panel.querySelector('[data-favorite]').addEventListener('click',()=>{if(!chosen){calc.textContent='先选择商品和路线再收藏。';return;}const entry={commodityId:chosen.uuid,commodity:chosen.name,originId:route.querySelector('[data-origin]')?.value||'',origin:route.querySelector('[data-origin]')?.selectedOptions[0]?.textContent||'',destinationId:route.querySelector('[data-dest]')?.value||'',destination:route.querySelector('[data-dest]')?.selectedOptions[0]?.textContent||'',buy:route.querySelector('[data-buy-price]')?.value||'',sell:route.querySelector('[data-sell-price]')?.value||'',scu:amount.value};state.favorites.unshift(entry);state.favorites=state.favorites.slice(0,30);saveFavorites();renderFavorites();});
    panel.querySelector('[data-open-cargo]').addEventListener('click',()=>{try{if(selectShip.value)sessionStorage.setItem('995911-cargo-preselect-ship',selectShip.value);}catch{}cleanup();document.querySelector('#right-sidebar [data-tool="cargo"]')?.click();});
    function renderFavorites(){const host=panel.querySelector('[data-favorites]');host.innerHTML=state.favorites.length?`<h4 style="margin:14px 0 7px">已收藏路线</h4><div class="scu-grid">${state.favorites.map((f,i)=>`<article class="scu-card"><b>${esc(f.commodity)}</b><p>${esc(f.origin)} → ${esc(f.destination)}</p><p>${esc(f.scu)} SCU · ${f.buy?`${esc(f.buy)} → ${esc(f.sell)} UEC/SCU`:'待填写价格'}</p><button class="scu-btn" type="button" data-favorite-index="${i}">载入路线</button></article>`).join('')}</div>`:'';host.querySelectorAll('[data-favorite-index]').forEach(button=>button.addEventListener('click',()=>{const fav=state.favorites[Number(button.dataset.favoriteIndex)],item=commodities.find(x=>x.uuid===fav?.commodityId);if(!item)return;chosen=item;renderRoute();const from=route.querySelector('[data-origin]'),to=route.querySelector('[data-dest]');if(from&&[...from.options].some(o=>o.value===fav.originId))from.value=fav.originId;if(to&&[...to.options].some(o=>o.value===fav.destinationId))to.value=fav.destinationId;const buy=route.querySelector('[data-buy-price]'),sell=route.querySelector('[data-sell-price]');if(buy)buy.value=fav.buy||'';if(sell)sell.value=fav.sell||'';amount.value=fav.scu||1;buy?.dispatchEvent(new Event('input',{bubbles:true}));}));}
    renderFavorites();
  }

  async function renderMining() {
    let payload; try { payload=await getData('mining'); } catch(e){if(!state.disposed)empty(`${e.message}。请等待 GitHub 首次生成预数据。`);return;} if(state.disposed||state.key!=='mining')return;setSource(payload);
    const data=payload.data, resources=data.resources||[], locations=data.locations||[];
    panel.innerHTML=`<div class="scu-controls"><label class="scu-field">矿物或材料<input data-q type="search" placeholder="例如矿物名"></label><label class="scu-field">星系过滤<input data-system type="search" placeholder="输入星系名，可留空"></label><label class="scu-field">结果范围<select data-limit><option value="60">最多 60 条</option><option value="180">最多 180 条</option></select></label></div><div data-results></div>`;
    const render=()=>{const q=panel.querySelector('[data-q]').value.trim().toLowerCase(),sys=panel.querySelector('[data-system]').value.trim().toLowerCase(),limit=Number(panel.querySelector('[data-limit]').value);let matches=[];for(const loc of locations){if(sys&&!`${loc.system||''} ${loc.systemOriginal||''} ${loc.location||''} ${loc.locationOriginal||''}`.toLowerCase().includes(sys))continue;for(const d of loc.deposits||[]){const r=resources.find(x=>x.uuid===d.uuid);if(!q||`${d.name} ${r?.nameOriginal||''} ${r?.kind||''} ${r?.parts?.map(p=>p.name).join(' ')||''}`.toLowerCase().includes(q))matches.push({loc,d,r});}}
      const out=panel.querySelector('[data-results]');out.innerHTML=matches.slice(0,limit).map(({loc,d,r})=>`<article class="scu-card"><h4>${esc(d.name)} <span class="scu-pill">${esc(loc.system||'星系未知')}</span></h4><p>地点：${esc(loc.location||'未知')}${loc.locationOriginal&&loc.locationOriginal!==loc.location?` <span class="scu-muted">· ${esc(loc.locationOriginal)}</span>`:''} · 生成组：${esc(loc.group||'未分类')}</p><p>配置相对权重：${fmt(d.weight)} · 生成组概率字段：${fmt(loc.probability)} · 含量范围：${d.min===null&&d.max===null?'未知':`${fmt(d.min)}%–${fmt(d.max)}%`}</p>${r?.parts?.length?`<p>组成：${r.parts.map(p=>`${esc(p.name)} ${fmt(p.min)}–${fmt(p.max)}%`).join(' · ')}</p>`:''}${r?.blueprints?.length?`<p>相关蓝图：${r.blueprints.slice(0,6).map(b=>`${esc(b.name)}${b.nameOriginal&&b.nameOriginal!==b.name?` (${esc(b.nameOriginal)})`:''}`).join('、')}</p>`:''}</article>`).join('')||'<div class="scu-empty">没有匹配地点。可以清空星系筛选或换用英文名搜索。</div>';if(matches.length>limit)out.insertAdjacentHTML('beforeend',`<p class="scu-muted">共匹配 ${matches.length} 条，当前显示前 ${limit} 条。</p>`);};
    panel.querySelectorAll('input,select').forEach(x=>x.addEventListener('input',render));panel.querySelector('[data-limit]').addEventListener('change',render);render();
    panel.insertAdjacentHTML('beforeend','<p class="scu-muted">显示的是数据文件配置的地点与相对概率，不是实时扫描结果，也不保证当前版本一定可采。</p>');
  }

  async function renderStarmap() {
    let payload;try{payload=await getData('starmap');}catch(e){if(!state.disposed)empty(`${e.message}。请等待 GitHub 首次生成预数据。`);return;}if(state.disposed||state.key!=='starmap')return;setSource(payload);const all=payload.data||[];
    const systems=new Map(all.filter(x=>x.system).map(x=>[x.system,x.systemOriginal||'']));
    panel.innerHTML=`<div class="scu-controls"><label class="scu-field">地点搜索<input data-q type="search" placeholder="地点中英文名"></label><label class="scu-field">星系筛选<select data-system><option value="">全部星系</option>${[...systems].sort(([a],[b])=>a.localeCompare(b)).map(([name,original])=>`<option value="${esc(name)}">${esc(name)}${original&&original.toLowerCase()!==name.toLowerCase()?` · ${esc(original)}`:''}</option>`).join('')}</select></label><label class="scu-field">显示隐藏地点<select data-hidden><option value="no">隐藏</option><option value="yes">包含</option></select></label></div><div class="scu-tree"><div class="scu-tree-list" data-list></div><article class="scu-card" data-detail><div class="scu-empty">选择地点查看层级、坐标与航线数据。</div></article></div>`;
    const render=()=>{const q=panel.querySelector('[data-q]').value.toLowerCase(),sys=panel.querySelector('[data-system]').value,hidden=panel.querySelector('[data-hidden]').value==='yes';const matches=all.filter(x=>(!q||`${x.name} ${x.nameOriginal||''}`.toLowerCase().includes(q))&&(!sys||x.system===sys)&&(hidden||!x.hidden)),items=matches.slice(0,240);const list=panel.querySelector('[data-list]');list.innerHTML=items.map(x=>`<button class="scu-place ${state.activeLocation===x.uuid?'active':''}" type="button" data-id="${esc(x.uuid)}">${esc(x.name)}${x.nameOriginal&&x.nameOriginal!==x.name?` <span class="scu-muted">· ${esc(x.nameOriginal)}</span>`:''} <span class="scu-muted">· ${esc(x.type||'地点')}</span></button>`).join('')||'<div class="scu-empty">无匹配地点</div>';if(matches.length>240)list.insertAdjacentHTML('beforeend','<p class="scu-muted">结果超过 240 条，请继续输入关键词缩小范围。</p>');list.querySelectorAll('[data-id]').forEach(b=>b.addEventListener('click',()=>{state.activeLocation=b.dataset.id;const x=all.find(y=>y.uuid===state.activeLocation);const parent=all.find(y=>y.uuid===x?.parent);const children=all.filter(y=>y.parent===x?.uuid).length;const edges=x.connections||[];const routes=[...new Set(edges.flatMap(c=>[c.entry,c.exit]).filter(id=>id&&id!==x.uuid))].map(id=>all.find(y=>y.uuid===id)).filter(Boolean);const targets=all.filter(y=>y.system===x.system&&y.uuid!==x.uuid&&[y.x,y.y,y.z,x.x,x.y,x.z].every(Number.isFinite)&&!y.coordinateAmbiguous).slice(0,350);panel.querySelector('[data-detail]').innerHTML=`<span class="scu-pill">${esc(x.type||'地点')}</span><h4>${esc(x.name)}${x.nameOriginal&&x.nameOriginal!==x.name?` · ${esc(x.nameOriginal)}`:''}</h4><p>所属星系：${esc(x.system||'未知')}</p><p>上级地点：${esc(parent?.name||'未知')}</p><p>下级地点数量：${children}</p><p>量子航行标记：${x.qtValid===true?'可用':x.qtValid===false?'不可用':'未知'}</p><p>配置航线：${routes.length?routes.map(r=>esc(r.name)).join('、'):'未知'}${edges.some(c=>c.fuelCost!==null)?` · 燃料字段 ${edges.filter(c=>c.fuelCost!==null).map(c=>fmt(c.fuelCost)).join('、')}`:''}</p><p>坐标：${[x.x,x.y,x.z].every(Number.isFinite)?`${fmt(x.x,0)}, ${fmt(x.y,0)}, ${fmt(x.z,0)}${x.coordinateAmbiguous?' · 多点重名，坐标不用于计算':''}`:x.coordinateAmbiguous?'坐标候选不唯一，已隐藏':'未知'}</p>${targets.length?`<label class="scu-field" style="margin-top:10px">估算到同星系地点的坐标直线距离<select data-distance-to><option value="">选择目标地点</option>${targets.map(y=>`<option value="${esc(y.uuid)}">${esc(y.name)}</option>`).join('')}</select></label><div class="scu-result" data-distance-result>选择目标后计算上游坐标差值。</div>`:'<p class="scu-muted">此地点缺少唯一坐标，无法进行同星系坐标差值估算。</p>'}<p class="scu-muted">距离按上游三维坐标计算，仅作直线距离参考；不含航线、障碍和游戏内导航校准。</p>`;const distanceSelect=panel.querySelector('[data-distance-to]');distanceSelect?.addEventListener('change',()=>{const target=all.find(y=>y.uuid===distanceSelect.value);const result=panel.querySelector('[data-distance-result]');if(!target||!result)return;const distance=Math.hypot(x.x-target.x,x.y-target.y,x.z-target.z);result.textContent=`坐标直线距离约 ${fmt(distance,0)} 个上游坐标单位`;});render();}));};
    panel.querySelectorAll('input,select').forEach(x=>x.addEventListener('input',render));render();
  }

  async function renderHauling() {
    let payload;
    try { payload = await getData('hauling'); }
    catch (error) { if (!state.disposed) empty(`${error.message}。请等待 GitHub 首次生成预数据。`); return; }
    if (state.disposed || state.key !== 'hauling') return;
    setSource(payload);
    const tasks = payload.data?.tasks || [];
    const ships = payload.data?.ships || [];
    const selectedTasks = new Set();
    panel.innerHTML = `<div class="scu-controls"><label class="scu-field">任务或发布者<input data-q type="search" placeholder="任务名 / 发布者，可中英文搜索"></label><label class="scu-field">星系<select data-system><option value="">全部星系</option>${[...new Set(tasks.flatMap(x => x.systems || []))].sort().map(system => `<option>${esc(system)}</option>`).join('')}</select></label><label class="scu-field">最低订单容量（SCU）<input data-scu type="number" min="0" placeholder="不限"></label></div><section class="scu-card"><h4>多任务货量规划</h4><p data-plan-summary>勾选任务后，汇总订单数量和已知 SCU 范围。</p><div data-plan-ships></div></section><div class="scu-grid" data-results></div><p class="scu-muted">任务、奖励和货量来自上游静态配置。SCU 缺失时会标为未知，不推测体积。船舶推荐只在选中任务的最大 SCU 都有数据时视为容量完整。</p>`;
    const resultHost = panel.querySelector('[data-results]');
    const planSummary = panel.querySelector('[data-plan-summary]');
    const planShips = panel.querySelector('[data-plan-ships]');
    const makePlan = () => {
      const selected = tasks.filter(task => selectedTasks.has(task.uuid));
      if (!selected.length) { planSummary.textContent = '勾选一项或多项货运任务，查看合并货量和可用货舱。'; planShips.innerHTML = ''; return; }
      const orders = selected.flatMap(task => task.orders || []);
      const allAmountsKnown = orders.length > 0 && orders.every(order => Number.isFinite(order.minAmount) && Number.isFinite(order.maxAmount));
      const amountMin = orders.reduce((sum, order) => sum + (Number(order.minAmount) || 0), 0);
      const amountMax = orders.reduce((sum, order) => sum + (Number(order.maxAmount) || 0), 0);
      const allScuKnown = orders.length > 0 && orders.every(order => Number.isFinite(order.maxScu));
      const minScuKnown = orders.reduce((sum, order) => sum + (Number(order.minScu) || 0), 0);
      const maxScuKnown = orders.reduce((sum, order) => sum + (Number(order.maxScu) || 0), 0);
      const maxBox = orders.reduce((max, order) => Math.max(max, Number(order.maxContainerSize) || 0), 0);
      planSummary.innerHTML = `${selected.length} 项任务 · ${orders.length} 个订单 · 货物数量 ${allAmountsKnown ? `${fmt(amountMin,0)}–${fmt(amountMax,0)} 件` : '部分未知'} · SCU ${allScuKnown ? `${fmt(minScuKnown)}–${fmt(maxScuKnown)}` : `${fmt(maxScuKnown)} 已知，完整货量未知`}${maxBox ? ` · 最大箱型 ${fmt(maxBox,0)} SCU` : ''}`;
      if (!allScuKnown) {
        planShips.innerHTML = '<p class="scu-muted">部分订单没有完整 SCU 上限，当前不能据此保证飞船容量足够。</p>';
        return;
      }
      const fits = ships.filter(ship => Number(ship.cargoSCU) >= maxScuKnown).sort((a,b) => a.cargoSCU-b.cargoSCU).slice(0,6);
      planShips.innerHTML = fits.length ? `<p>按最大货量匹配的可用飞船</p><div class="scu-actions">${fits.map(ship => `<button class="scu-btn" type="button" data-plan-ship="${esc(ship.id)}">${esc(ship.nameZh || ship.name)} · ${fmt(ship.cargoSCU,0)} SCU</button>`).join('')}</div>` : '<p class="scu-muted">当前已纳入货舱目录的飞船没有一艘能容纳该批次最大货量。</p>';
      planShips.querySelectorAll('[data-plan-ship]').forEach(button => button.addEventListener('click', () => {
        try { sessionStorage.setItem('995911-cargo-preselect-ship', button.dataset.planShip); } catch {}
        cleanup();
        document.querySelector('#right-sidebar [data-tool="cargo"]')?.click();
      }));
    };
    const render = () => {
      const query = panel.querySelector('[data-q]').value.trim().toLocaleLowerCase();
      const system = panel.querySelector('[data-system]').value;
      const capacity = Number(panel.querySelector('input[data-scu]').value) || 0;
      const matches = tasks.filter(task => (!query || `${task.title} ${task.titleOriginal || ''} ${task.giver || ''}`.toLocaleLowerCase().includes(query))
        && (!system || (task.systems || []).includes(system))
        && (!capacity || (task.orders || []).some(order => Number(order.maxScu) >= capacity)));
      const visible = matches.slice(0,120);
      resultHost.innerHTML = visible.map(task => `<article class="scu-card"><label class="scu-field" style="display:flex;grid-template-columns:auto 1fr;align-items:center;gap:8px;margin-bottom:8px"><input type="checkbox" data-plan-task="${esc(task.uuid)}" ${selectedTasks.has(task.uuid) ? 'checked' : ''}>加入货运规划</label><h4>${esc(task.title)}${task.titleOriginal && task.titleOriginal !== task.title ? ` <span class="scu-muted">· ${esc(task.titleOriginal)}</span>` : ''}</h4><p>发布者：${esc(task.giver || '未知')} · ${esc((task.systems || []).join('、') || '星系未知')}</p><p>任务地点：${esc((task.locations || []).join('、') || '未知')}</p><p>奖励：${task.reward == null ? '未知' : `${fmt(task.reward,0)} ${esc(task.currency || 'UEC')}`}</p>${(task.orders || []).map(order => `<p>订单：${esc(order.kind || '货运')} · 数量 ${rangeText(order.minAmount, order.maxAmount)} 件 · SCU ${Number.isFinite(order.minScu) || Number.isFinite(order.maxScu) ? rangeText(order.minScu, order.maxScu) : '未知'} · 箱型限制 ${fmt(order.maxContainerSize,0)} SCU${order.items?.length ? ` · 货物 ${order.items.map(esc).join('、')}` : ''}${order.tags?.length ? ` · 标签 ${order.tags.map(esc).join('、')}` : ''}</p>`).join('') || '<p>货量：未知</p>'}${task.description || task.descriptionOriginal ? `<details><summary>展开任务说明 · ${task.description ? '中文预译' : 'API 英文原文'}</summary><p>${esc(task.description || task.descriptionOriginal)}</p>${task.description ? `<details><summary>查看 API 英文原文</summary><p>${esc(task.descriptionOriginal || '未知')}</p></details>` : ''}</details>` : ''}<div class="scu-actions"><button class="scu-btn" type="button" data-task-cargo="${esc(task.uuid)}">打开货物网格</button></div></article>`).join('') || '<div class="scu-empty">没有符合条件的货运任务。</div>';
      resultHost.querySelectorAll('[data-plan-task]').forEach(input => input.addEventListener('change', () => {
        if (input.checked) selectedTasks.add(input.dataset.planTask); else selectedTasks.delete(input.dataset.planTask);
        makePlan();
      }));
      resultHost.querySelectorAll('[data-task-cargo]').forEach(button => button.addEventListener('click', () => {
        const task = tasks.find(item => item.uuid === button.dataset.taskCargo);
        const orders = task?.orders || [];
        const complete = orders.length && orders.every(order => Number.isFinite(order.maxScu));
        const required = complete ? orders.reduce((sum, order) => sum + order.maxScu, 0) : null;
        const ship = required === null ? null : ships.filter(item => item.cargoSCU >= required).sort((a,b) => a.cargoSCU-b.cargoSCU)[0];
        try { if (ship) sessionStorage.setItem('995911-cargo-preselect-ship', ship.id); } catch {}
        cleanup();
        document.querySelector('#right-sidebar [data-tool="cargo"]')?.click();
      }));
      if (matches.length > 120) resultHost.insertAdjacentHTML('beforeend', `<p class="scu-muted">匹配 ${matches.length} 项，当前显示前 120 项，请继续缩小筛选。</p>`);
    };
    panel.querySelectorAll('input,select').forEach(input => input.addEventListener('input', render));
    render();
    makePlan();
  }

  async function renderFactions() {
    let payload;try{payload=await getData('factions');}catch(e){if(!state.disposed)empty(`${e.message}。请等待 GitHub 首次生成预数据。`);return;}if(state.disposed||state.key!=='factions')return;setSource(payload);const factions=payload.data||[];
    panel.innerHTML=`<div class="scu-controls"><label class="scu-field">阵营搜索<input data-q type="search" placeholder="阵营名称"></label><label class="scu-field">当前声望<input data-score type="number" step="1" placeholder="输入当前声望"></label><label class="scu-field">数据说明<select disabled><option>仅显示上游提供的阈值</option></select></label></div><div class="scu-grid" data-results></div><p class="scu-muted">此处只展示静态配置的声望门槛和衰减字段，不接入玩家账号，也不代表实时个人声望。</p>`;
    const render=()=>{const q=panel.querySelector('[data-q]').value.toLowerCase(),score=panel.querySelector('[data-score]').value===''?null:Number(panel.querySelector('[data-score]').value);const list=factions.filter(f=>!q||`${f.name} ${f.nameOriginal||''} ${f.id}`.toLowerCase().includes(q)).slice(0,100);panel.querySelector('[data-results]').innerHTML=list.map(f=>{const groups=new Map();for(const tier of f.tiers||[]){const key=tier.scope||'未分类声望';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(tier);}const panels=[...groups].map(([scope,rows])=>{rows.sort((a,b)=>a.min-b.min);const current=score===null?null:rows.filter(t=>t.min<=score).slice(-1)[0];return `<div class="scu-card" style="margin-top:8px"><b>${esc(scope)}</b><p>当前等级：${current?esc(current.name):'输入声望后判断'}</p>${rows.map(t=>`<span class="scu-pill">${esc(t.name)} · ${fmt(t.min,0)}${t.gated?' · 门槛':''}</span>`).join('')}<p>声望变化：${rows.some(t=>t.drift!==null)?rows.filter(t=>t.drift!==null).map(t=>`${esc(t.name)} ${fmt(t.drift)} / ${fmt(t.driftHours)}小时`).join(' · '):'未知'}</p></div>`;}).join('');return `<article class="scu-card"><h4>${esc(f.name)}${f.nameOriginal&&f.nameOriginal!==f.name?` <span class="scu-muted">· ${esc(f.nameOriginal)}</span>`:''}</h4>${panels||'<p>没有可识别的等级阈值。</p>'}</article>`;}).join('')||'<div class="scu-empty">无匹配阵营。</div>';};
    panel.querySelectorAll('input').forEach(x=>x.addEventListener('input',render));render();
  }

  const renderers={trade:renderTrade,mining:renderMining,starmap:renderStarmap,hauling:renderHauling,factions:renderFactions};
  body.querySelector('.scu-tabs')?.addEventListener('click',(event)=>{const button=event.target.closest('[data-key]');if(!button)return;state.key=button.dataset.key;buttons.forEach(b=>b.setAttribute('aria-selected',String(b===button)));panel.innerHTML='<div class="scu-empty">正在读取本地预数据…</div>';void renderers[state.key]();});
  const introController = new AbortController();
  state.controllers.add(introController);
  state.introLoader = createMissionLoader('正在连接星际数据中枢', tradeOnly ? '正在载入商品、交易地点与飞船货舱索引…' : '正在载入采矿资源与地点索引…', false, { minimumDurationMs: 5000 });
  panel.replaceChildren(state.introLoader.element);
  buttons.forEach((button) => { button.disabled = true; });
  const introLoader = state.introLoader;
  void (async () => {
    try {
      await getData(state.key);
      if (state.disposed) return;
      introLoader.update('本地数据目录已就绪', tradeOnly ? '正在整理商品、地点和飞船索引…' : '正在整理采矿资源和地点索引…');
    } catch {
      if (state.disposed) return;
      introLoader.update('正在检查离线数据', '连接失败时会尝试使用浏览器中已缓存的预数据…');
    }
    await introLoader.finish(introController.signal);
    introLoader.cancel();
    state.controllers.delete(introController);
    if (state.introLoader === introLoader) state.introLoader = null;
    if (state.disposed) return;
    buttons.forEach((button) => { button.disabled = false; });
    void renderers[state.key]();
  })();
}

export function openScUnpackedToolbox(body) { openScUnpackedTool(body, false); }

export function openScUnpackedTradeCalculator(body) { openScUnpackedTool(body, true); }

export function cancelScUnpackedToolbox() {
  activeCleanup?.();
}
