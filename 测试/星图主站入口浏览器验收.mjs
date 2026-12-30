import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const edge = process.env.EDGE_PATH ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
assert.ok(fs.existsSync(edge), `Edge executable missing: ${edge}`);
const port = Number(process.argv[2] ?? 8765);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'starmap-site-cdp-'));
const browser = spawn(edge, ['--headless=new', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--no-first-run', '--disable-extensions', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore', windowsHide: true });
let socket;

try {
  const activePortFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(activePortFile); i++) await delay(100);
  assert.ok(fs.existsSync(activePortFile), 'Edge DevTools did not start');
  const debugPort = Number(fs.readFileSync(activePortFile, 'utf8').split(/\r?\n/)[0]);
  let targets;
  for (let i = 0; i < 50; i++) {
    try { targets = await fetch(`http://127.0.0.1:${debugPort}/json`).then((response) => response.json()); if (targets.length) break; } catch {}
    await delay(100);
  }
  const target = targets.find((row) => row.type === 'page');
  assert.ok(target?.webSocketDebuggerUrl, 'Edge page target is unavailable');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });

  let commandId = 0;
  const pending = new Map();
  const exceptions = [];
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text);
    if (!message.id || !pending.has(message.id)) return;
    const task = pending.get(message.id);
    pending.delete(message.id);
    message.error ? task.reject(new Error(message.error.message)) : task.resolve(message.result);
  });
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++commandId;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };
  const clickAt = async ({ x, y }) => {
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  };
  const labelPoint = (id) => evaluate(`(()=>{const frame=document.querySelector('.starmap-v2-frame'),label=frame.contentDocument.querySelector('.map-label[data-object-id="${id}"]');if(!label)throw new Error('label missing '+${JSON.stringify(id)});const a=frame.getBoundingClientRect(),b=label.getBoundingClientRect();return{x:a.left+b.left+b.width/2,y:a.top+b.top+b.height/2}})()`);
  const doubleClickLabel = async (id) => {
    const encoded = JSON.stringify(id);
    await evaluate(`(()=>{const frame=document.querySelector('.starmap-v2-frame'),label=frame.contentDocument.querySelector('.map-label[data-object-id="'+${encoded}+'"]'),r=label.getBoundingClientRect();frame.contentWindow.__labelTestSnapshot={node:label,left:r.left,top:r.top}})()`);
    await clickAt(await labelPoint(id));
    await delay(80);
    const stability = await evaluate(`(()=>{const frame=document.querySelector('.starmap-v2-frame'),label=frame.contentDocument.querySelector('.map-label[data-object-id="'+${encoded}+'"]'),before=frame.contentWindow.__labelTestSnapshot,r=label?.getBoundingClientRect();return{sameNode:before?.node===label,shiftX:r?Math.abs(r.left-before.left):Infinity,shiftY:r?Math.abs(r.top-before.top):Infinity}})()`);
    await clickAt(await labelPoint(id));
    return stability;
  };
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` });
  let pageReady = false;
  for (let i = 0; i < 100; i++) {
    await delay(150);
    pageReady = await evaluate("!!document.querySelector('.tool-item[data-tool=\\\"starmap\\\"]') && !!document.querySelector('#modal-overlay')");
    if (pageReady) break;
  }
  assert.ok(pageReady, 'main site did not finish loading');
  await delay(900);

  await evaluate("document.querySelector('.tool-item[data-tool=\\\"starmap\\\"]').click()");
  let loadedStatus = '';
  let missionLoaderObserved = false;
  let missionLoaderShownAt = 0;
  for (let i = 0; i < 600; i++) {
    await delay(25);
    const mapLoadState = await evaluate("(()=>{const doc=document.querySelector('.starmap-v2-frame')?.contentDocument,loader=doc?.querySelector('#loading-host .mission-loader');return{status:doc?.querySelector('#dataset-status')?.textContent||'',visible:doc?.querySelector('#loading-overlay')?.getAttribute('aria-hidden')==='false',loader:!!loader}})()");
    const sampledAt = Date.now();
    if (mapLoadState.loader && !missionLoaderShownAt) missionLoaderShownAt = sampledAt;
    loadedStatus = mapLoadState.status;
    missionLoaderObserved ||= mapLoadState.loader;
    if (loadedStatus.includes('目录已加载')) break;
  }
  if (!loadedStatus.includes('目录已加载')) {
    const debug = await evaluate("(()=>({modal:document.querySelector('#modal-overlay')?.className,modalContent:document.querySelector('#modal-overlay .modal-content')?.className,body:document.querySelector('#modal-body')?.innerHTML.slice(0,500),frameSrc:document.querySelector('.starmap-v2-frame')?.src,exceptions:performance.getEntriesByType('resource').filter(x=>x.name.includes('星图新版入口')||x.name.includes('构建-v2')).map(x=>({name:x.name,responseStatus:x.responseStatus}))}))()");
    assert.fail(`new map failed to load from the main site (${loadedStatus}): ${JSON.stringify(debug)}`);
  }
  assert.equal(missionLoaderObserved, true, 'the map uses the same shared cinematic loader as the other tools');
  let loaderHidden = false;
  let mapLoaderDurationMs = 0;
  for (let i = 0; i < 600; i++) {
    const mapLoadState = await evaluate("(()=>{const doc=document.querySelector('.starmap-v2-frame')?.contentDocument;return{hidden:doc?.querySelector('#loading-overlay')?.getAttribute('aria-hidden')==='true'}})()");
    const sampledAt = Date.now();
    loaderHidden = mapLoadState.hidden;
    if (loaderHidden) { mapLoaderDurationMs = sampledAt - missionLoaderShownAt; break; }
    await delay(25);
  }
  assert.ok(mapLoaderDurationMs >= 4900, `the shared opening animation completes its five-second entrance duration before the loading layer closes: ${mapLoaderDurationMs}ms`);
  const loaderAndCache = await evaluate("(async()=>{const frame=document.querySelector('.starmap-v2-frame'),doc=frame.contentDocument,cache=await caches.open('starmap-v2-4.10.3-LIVE.13165946-r30'),entry=await cache.match(new URL('../数据/starmap-catalog.json',doc.location.href).href),loaderModule=await cache.match(new URL('../../../脚本/工具/任务查询.js?v=mission-query-52',doc.location.href).href);return{runtimeUrl:frame.src,loaderHidden:doc.querySelector('#loading-overlay')?.getAttribute('aria-hidden')==='true',catalogCached:!!entry,cachedAt:entry?.headers.get('X-Starmap-Cached-At')??null,sharedLoaderCached:!!loaderModule,loaderCachedAt:loaderModule?.headers.get('X-Starmap-Cached-At')??null}})()");
  assert.equal(loaderAndCache.loaderHidden, true, 'the loading animation clears after the catalog and map initialize');
  assert.match(loaderAndCache.runtimeUrl, /v=starmap-v2-site-10/, 'the host opens the current preview build, not a cached prior iframe URL');
  assert.equal(loaderAndCache.catalogCached, true, 'the static map catalog is stored in the local 24-hour cache');
  assert.ok(Number(loaderAndCache.cachedAt) > 0, 'the local cache records its freshness timestamp');
  assert.equal(loaderAndCache.sharedLoaderCached, true, 'the shared animation module is also included in the local cache');
  assert.ok(Number(loaderAndCache.loaderCachedAt) > 0, 'the shared animation module has a local cache timestamp');
  await evaluate("(()=>{const frame=document.querySelector('.starmap-v2-frame'),select=frame.contentDocument.querySelector('#system-select');select.value='STANTON';select.dispatchEvent(new Event('change',{bubbles:true}))})()");
  for (let i = 0; i < 40; i++) {
    if (await evaluate("document.querySelector('.starmap-v2-frame').contentWindow.__starmapV2Debug()?.mode === 'system'")) break;
    await delay(150);
  }
  await delay(250);
  const systemEntryLoading = await evaluate("(()=>{const frame=document.querySelector('.starmap-v2-frame'),doc=frame.contentDocument;return{mode:frame.contentWindow.__starmapV2Debug()?.mode,overlayHidden:doc.querySelector('#loading-overlay')?.getAttribute('aria-hidden')==='true'}})()");
  assert.equal(systemEntryLoading.mode, 'system', 'the selected system opens normally');
  assert.equal(systemEntryLoading.overlayHidden, true, 'entering a system does not show the feature-opening animation again');
  await delay(1650);
  const initialPlanetLabels = await evaluate("(()=>{const doc=document.querySelector('.starmap-v2-frame').contentDocument,read=id=>{const label=doc.querySelector('.map-label[data-object-id=\"'+id+'\"]');return{visible:!!label,pointerEvents:label?getComputedStyle(label).pointerEvents:null}};return{star:read('celestial:STANTON:1691'),hurston:read('celestial:STANTON:1693')}})()");
  assert.equal(initialPlanetLabels.star.visible, true, `Stanton's primary star label is present in the initial system view: ${JSON.stringify(initialPlanetLabels)}`);
  assert.equal(initialPlanetLabels.hurston.visible, true, `Hurston's label is present in the initial system view: ${JSON.stringify(initialPlanetLabels)}`);
  assert.equal(initialPlanetLabels.star.pointerEvents, 'auto', 'the initial star label receives pointer input');
  assert.equal(initialPlanetLabels.hurston.pointerEvents, 'auto', 'the initial Hurston label receives pointer input');
  const stantonLabelPair = await evaluate("(()=>{const d=document.querySelector('.starmap-v2-frame').contentDocument,get=id=>d.querySelector('.map-label[data-object-id=\"'+id+'\"]').getBoundingClientRect();const a=get('celestial:STANTON:1691'),b=get('celestial:STANTON:1693');return{star:{left:a.left,top:a.top,right:a.right,bottom:a.bottom},planet:{left:b.left,top:b.top,right:b.right,bottom:b.bottom}}})()");
  assert.equal(stantonLabelPair.star.left < stantonLabelPair.planet.right && stantonLabelPair.star.right > stantonLabelPair.planet.left && stantonLabelPair.star.top < stantonLabelPair.planet.bottom && stantonLabelPair.star.bottom > stantonLabelPair.planet.top, false, `Stanton and Hurston labels stay separate: ${JSON.stringify(stantonLabelPair)}`);
  const starPointerStability = await doubleClickLabel('celestial:STANTON:1691');
  assert.equal(starPointerStability.sameNode, true, `Stanton label keeps the same hit target across frames: ${JSON.stringify(starPointerStability)}`);
  assert.ok(starPointerStability.shiftX < 1 && starPointerStability.shiftY < 1, `Stanton label does not jump after the first click: ${JSON.stringify(starPointerStability)}`);
  const starLabelFocus = await evaluate("document.querySelector('.starmap-v2-frame').contentWindow.__starmapV2Debug()?.cameraTween?.objectId");
  assert.equal(starLabelFocus, 'celestial:STANTON:1691', 'double-click still focuses the star after its label node is re-rendered');
  await evaluate("document.querySelector('.starmap-v2-frame').contentDocument.querySelector('#reset-view').click()");
  await delay(100);
  const hurstonPointerStability = await doubleClickLabel('celestial:STANTON:1693');
  assert.equal(hurstonPointerStability.sameNode, true, `Hurston label keeps the same hit target across frames: ${JSON.stringify(hurstonPointerStability)}`);
  assert.ok(hurstonPointerStability.shiftX < 1 && hurstonPointerStability.shiftY < 1, `Hurston label does not jump after the first click: ${JSON.stringify(hurstonPointerStability)}`);
  const hurstonLabelFocus = await evaluate("document.querySelector('.starmap-v2-frame').contentWindow.__starmapV2Debug()?.cameraTween?.objectId");
  assert.equal(hurstonLabelFocus, 'celestial:STANTON:1693', 'double-click still focuses Hurston after its label node is re-rendered');
  const crossSystemLabelAudit = [];
  for (const entry of [
    { code: 'NYX', star: 'celestial:NYX:1703', planet: 'celestial:NYX:1706' },
    { code: 'PYRO', star: 'celestial:PYRO:1744', planet: 'celestial:PYRO:1746' },
  ]) {
    await evaluate("(()=>{const doc=document.querySelector('.starmap-v2-frame').contentDocument,select=doc.querySelector('#system-select');select.value=" + JSON.stringify(entry.code) + ";select.dispatchEvent(new Event('change',{bubbles:true}))})()");
    let systemReady = false;
    for (let i = 0; i < 60; i++) {
      systemReady = await evaluate("(()=>{const d=document.querySelector('.starmap-v2-frame').contentWindow.__starmapV2Debug();return d?.mode==='system'&&d?.system===" + JSON.stringify(entry.code) + "})()");
      if (systemReady) break;
      await delay(50);
    }
    assert.equal(systemReady, true, entry.code + ' opens for its label audit');
    await delay(200);
    const pair = await evaluate("(()=>{const doc=document.querySelector('.starmap-v2-frame').contentDocument,box=doc.querySelector('#map').getBoundingClientRect(),get=id=>{const el=doc.querySelector('.map-label[data-object-id=\"'+id+'\"]'),r=el?.getBoundingClientRect();return{visible:!!el&&!el.hidden,left:r?.left??null,top:r?.top??null,right:r?.right??null,bottom:r?.bottom??null}};return{star:get(" + JSON.stringify(entry.star) + "),planet:get(" + JSON.stringify(entry.planet) + "),bounds:{left:box.left,top:box.top,right:box.right,bottom:box.bottom}}})()");
    for (const [name, label] of Object.entries({ star: pair.star, planet: pair.planet })) {
      assert.equal(label.visible, true, entry.code + ' ' + name + ' visible in initial view: ' + JSON.stringify(pair));
      assert.ok(label.left >= pair.bounds.left && label.right <= pair.bounds.right && label.top >= pair.bounds.top && label.bottom <= pair.bounds.bottom, entry.code + ' ' + name + ' stays inside map: ' + JSON.stringify(pair));
    }
    const primaryLabelsOverlap = pair.star.left < pair.planet.right && pair.star.right > pair.planet.left && pair.star.top < pair.planet.bottom && pair.star.bottom > pair.planet.top;
    assert.equal(primaryLabelsOverlap, false, entry.code + ' primary star and planet labels stay distinct: ' + JSON.stringify(pair));
    const starPointer = await doubleClickLabel(entry.star);
    assert.equal(starPointer.sameNode, true, entry.code + ' star label preserves its real mouse target');
    assert.equal(await evaluate("document.querySelector('.starmap-v2-frame').contentWindow.__starmapV2Debug()?.cameraTween?.objectId"), entry.star, entry.code + ' star double-click focuses the star');
    await evaluate("document.querySelector('.starmap-v2-frame').contentDocument.querySelector('#reset-view').click()");
    await delay(150);
    const planetPointer = await doubleClickLabel(entry.planet);
    assert.equal(planetPointer.sameNode, true, entry.code + ' planet label preserves its real mouse target');
    assert.equal(await evaluate("document.querySelector('.starmap-v2-frame').contentWindow.__starmapV2Debug()?.cameraTween?.objectId"), entry.planet, entry.code + ' planet double-click focuses the planet');
    crossSystemLabelAudit.push({ code: entry.code, pair, starPointer, planetPointer });
  }
  await evaluate("(()=>{const doc=document.querySelector('.starmap-v2-frame').contentDocument,select=doc.querySelector('#system-select');select.value='STANTON';select.dispatchEvent(new Event('change',{bubbles:true}))})()");
  await delay(300);
  const desktop = await evaluate("(()=>{const modal=document.querySelector('#modal-overlay .starmap-v2-modal'),frame=document.querySelector('.starmap-v2-frame'),doc=frame.contentDocument,panel=doc.querySelector('.object-panel'),list=doc.querySelector('#object-list'),map=doc.querySelector('.map-panel');return{modal:!!modal,title:doc.querySelector('h1')?.textContent,closeVisible:getComputedStyle(doc.querySelector('#embedded-close')).display!=='none',width:frame.clientWidth,height:frame.clientHeight,layoutBottom:doc.querySelector('.layout').getBoundingClientRect().bottom,modalWidth:getComputedStyle(modal).width,modalHeight:getComputedStyle(modal).height,entryCss:[...document.styleSheets].map(x=>x.href).filter(x=>x?.includes('星图新版入口')),scrollWidth:doc.documentElement.scrollWidth,clientWidth:doc.documentElement.clientWidth,sidebarBottomGap:Math.abs(panel.getBoundingClientRect().bottom-list.getBoundingClientRect().bottom),mapAndSidebarBottomGap:Math.abs(map.getBoundingClientRect().bottom-panel.getBoundingClientRect().bottom),listOverflow:getComputedStyle(list).overflowY,listHeight:list.clientHeight,listContentHeight:list.scrollHeight,listRows:list.children.length}})()");
  assert.equal(desktop.modal, true, 'the new map opens inside the existing site modal');
  assert.equal(desktop.title, '星际星图', 'the embedded title uses the site feature name');
  assert.equal(desktop.closeVisible, true, 'embedded close control is shown');
  assert.ok(desktop.width > 900 && desktop.height > 600, `desktop map receives a full-size viewport: ${JSON.stringify(desktop)}`);
  assert.ok(desktop.layoutBottom <= desktop.height + 2, `desktop map controls and panels fit inside the viewport: ${JSON.stringify(desktop)}`);
  assert.ok(desktop.scrollWidth <= desktop.clientWidth + 1, 'desktop embedded map has no horizontal overflow');
  assert.ok(desktop.sidebarBottomGap <= 3 && desktop.mapAndSidebarBottomGap <= 2, `desktop sidebar list reaches the same bottom edge as the map: ${JSON.stringify(desktop)}`);
  assert.equal(desktop.listOverflow, 'auto', 'sidebar results keep their own scroll area');
  assert.ok(desktop.listContentHeight > desktop.listHeight, 'long result lists remain scrollable inside the sidebar');

  await evaluate("(()=>{const doc=document.querySelector('.starmap-v2-frame').contentDocument,row=[...doc.querySelectorAll('#object-list .object-row[data-id]')].find(item=>item.querySelector('small')?.textContent.includes('地点'));if(!row)throw new Error('no location row is available for the selected-place layout check');row.click()})()");
  await delay(350);
  const selectedLocation = await evaluate("(()=>{const frame=document.querySelector('.starmap-v2-frame'),doc=frame.contentDocument,panel=doc.querySelector('.object-panel'),list=doc.querySelector('#object-list'),map=doc.querySelector('.map-panel'),details=doc.querySelector('.detail-panel');return{selected:doc.querySelector('#object-list .object-row.selected strong')?.textContent??null,sidebarBottomGap:Math.abs(panel.getBoundingClientRect().bottom-list.getBoundingClientRect().bottom),mapAndSidebarBottomGap:Math.abs(map.getBoundingClientRect().bottom-panel.getBoundingClientRect().bottom),detailBottom:details.getBoundingClientRect().bottom,layoutBottom:doc.querySelector('.layout').getBoundingClientRect().bottom,listHeight:list.clientHeight,listContentHeight:list.scrollHeight,listOverflow:getComputedStyle(list).overflowY}})()");
  assert.ok(selectedLocation.selected, 'a location can be selected for the sidebar alignment check');
  assert.ok(selectedLocation.sidebarBottomGap <= 3 && selectedLocation.mapAndSidebarBottomGap <= 2, `selecting a location does not change the aligned desktop panel heights: ${JSON.stringify(selectedLocation)}`);
  assert.equal(selectedLocation.listOverflow, 'auto', 'the location list remains independently scrollable after selection');
  assert.ok(selectedLocation.listContentHeight > selectedLocation.listHeight, 'selecting a place keeps long results inside the same bounded viewport');

  await evaluate("(()=>{const doc=document.querySelector('.starmap-v2-frame').contentDocument,input=doc.querySelector('#search');input.value='弧光星';input.dispatchEvent(new Event('input',{bubbles:true}))})()");
  await delay(100);
  await evaluate("(()=>{const doc=document.querySelector('.starmap-v2-frame').contentDocument,row=[...doc.querySelectorAll('#search-results [data-result-id]')].find(item=>item.textContent.startsWith('弧光星'));if(!row)throw new Error('ArcCorp planet is missing from map search');row.click()})()");
  await evaluate("(async()=>{const frame=document.querySelector('.starmap-v2-frame');for(let i=0;i<40;i++){if(!frame.contentWindow.__starmapV2Debug().cameraTween)return;await new Promise(resolve=>setTimeout(resolve,100))}throw new Error('ArcCorp focus animation did not settle before checking its birthpoint layer')})()");
  const spawnListBefore = await evaluate("(()=>{const doc=document.querySelector('.starmap-v2-frame').contentDocument,browser=doc.querySelector('.planet-place-browser');return{selected:doc.querySelector('.detail-title')?.textContent??null,toggle:!!browser?.querySelector('[data-spawn-only]'),spawnId:browser?.querySelector('.planet-place-row[data-spawn-point=\"true\"]')?.dataset.relatedId??null,spawnRows:browser?.querySelectorAll('.planet-place-row[data-spawn-point=\"true\"]').length??0,otherRows:browser?.querySelectorAll('.planet-place-row[data-spawn-point=\"false\"]').length??0}})()");
  assert.equal(spawnListBefore.selected, '弧光星', `a planet can be selected to inspect its local points: ${JSON.stringify(spawnListBefore)}`);
  assert.equal(spawnListBefore.toggle, true, 'the planet place list exposes its birthpoint-only switch');
  assert.ok(spawnListBefore.spawnRows > 0 && spawnListBefore.otherRows > 0, `the selected planet list distinguishes birthpoints from other places: ${JSON.stringify(spawnListBefore)}`);
  await evaluate("document.querySelector('.starmap-v2-frame').contentDocument.querySelector('[data-spawn-only]').click()");
  await delay(150);
  const spawnListFiltered = await evaluate("(()=>{const frame=document.querySelector('.starmap-v2-frame'),doc=frame.contentDocument,browser=doc.querySelector('.planet-place-browser'),rows=[...browser.querySelectorAll('.planet-place-row:not([hidden])')];return{toggle:browser.querySelector('[data-spawn-only]').checked,visibleRows:rows.length,allBirthpoints:rows.every(row=>row.dataset.spawnPoint==='true'),debug:frame.contentWindow.__starmapV2Debug()}})()");
  assert.equal(spawnListFiltered.toggle, true, 'the birthpoint-only switch stays on after refreshing the map layers');
  assert.ok(spawnListFiltered.visibleRows > 0 && spawnListFiltered.allBirthpoints, `the place list keeps only birthpoints when enabled: ${JSON.stringify(spawnListFiltered)}`);
  assert.equal(spawnListFiltered.debug.spawnFilterActive, true, 'the map applies the same birthpoint filter');
  assert.equal(spawnListFiltered.debug.spawnFilterViolations, 0, 'non-birthpoint objects on the selected planet are hidden from map labels and render objects');
  const spawnLabelVisual = await evaluate(`(async()=>{const doc=document.querySelector('.starmap-v2-frame').contentDocument,id=${JSON.stringify(spawnListBefore.spawnId)};for(let i=0;i<8&&!doc.querySelector('.map-label.spawn-label[data-object-id="'+id+'"]');i++){doc.querySelector('#zoom-in').click();await new Promise(resolve=>setTimeout(resolve,100));}const label=doc.querySelector('.map-label.spawn-label[data-object-id="'+id+'"]');return{visible:!!label,borderColor:label?getComputedStyle(label).borderTopColor:null,text:label?.textContent??null,debug:doc.defaultView.__starmapV2Debug(),labels:[...doc.querySelectorAll('.map-label')].map(item=>({id:item.dataset.objectId,text:item.textContent,className:item.className}))}})()`);
  assert.equal(spawnLabelVisual.visible, true, `the birthpoint map label renders with its dedicated highlight style: ${JSON.stringify(spawnLabelVisual)}`);
  assert.equal(spawnLabelVisual.borderColor, 'rgb(228, 187, 98)', `the birthpoint label has the gold distinction color: ${JSON.stringify(spawnLabelVisual)}`);
  await evaluate("document.querySelector('.starmap-v2-frame').contentDocument.querySelector('[data-spawn-only]').click()");

  await evaluate("document.querySelector('.starmap-v2-frame').contentDocument.querySelector('#embedded-close').click()");
  await delay(250);
  assert.equal(await evaluate("document.querySelector('#modal-overlay').classList.contains('show')"), false, 'embedded close button closes the host modal');
  assert.equal(await evaluate("!!document.querySelector('.starmap-v2-frame')"), false, 'closing releases the iframe and its WebGL runtime');

  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await evaluate("document.querySelector('.tool-item[data-tool=\\\"starmap\\\"]').click()");
  loadedStatus = '';
  let mobileLoaderObserved = false;
  for (let i = 0; i < 180; i++) {
    await delay(200);
    loadedStatus = await evaluate("document.querySelector('.starmap-v2-frame')?.contentDocument?.querySelector('#dataset-status')?.textContent || ''");
    mobileLoaderObserved ||= await evaluate("!!document.querySelector('.starmap-v2-frame')?.contentDocument?.querySelector('#loading-host .mission-loader')");
    if (loadedStatus.includes('目录已加载')) break;
  }
  assert.ok(loadedStatus.includes('目录已加载'), 'map reloads from the host on a mobile viewport');
  assert.equal(mobileLoaderObserved, true, 'the shared cinematic loader also appears on mobile');
  let mobileLoaderHidden = false;
  for (let i = 0; i < 45; i++) { mobileLoaderHidden = await evaluate("document.querySelector('.starmap-v2-frame')?.contentDocument?.querySelector('#loading-overlay')?.getAttribute('aria-hidden') === 'true'"); if (mobileLoaderHidden) break; await delay(200); }
  assert.equal(mobileLoaderHidden, true, 'the mobile loading animation exits after initialization');
  const mobile = await evaluate("(()=>{const frame=document.querySelector('.starmap-v2-frame'),doc=frame.contentDocument;return{width:frame.clientWidth,height:frame.clientHeight,scrollWidth:doc.documentElement.scrollWidth,clientWidth:doc.documentElement.clientWidth,closeVisible:getComputedStyle(doc.querySelector('#embedded-close')).display!=='none'}})()");
  assert.ok(mobile.width >= 388 && mobile.height >= 800, `mobile map fills the available screen: ${JSON.stringify(mobile)}`);
  assert.ok(mobile.scrollWidth <= mobile.clientWidth + 1, `mobile map has no horizontal overflow: ${JSON.stringify(mobile)}`);
  assert.equal(mobile.closeVisible, true, 'mobile embedded close control remains available');
  assert.deepEqual(exceptions, [], `browser runtime exceptions: ${exceptions.join('; ')}`);
  console.log(JSON.stringify({ passed: true, mapLoaderDurationMs, loaderAndCache, systemEntryLoading, initialPlanetLabels, starLabelFocus, hurstonLabelFocus, browserExceptions: exceptions }, null, 2));

} finally {
  try { socket?.close(); } catch {}
  browser.kill();
}
