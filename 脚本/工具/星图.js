import { readLocalResource, writeLocalResource } from '../公共/本地资源缓存.js?v=cargo-cache-2';

const BASE = '/星图数据';
const SYSTEM_LABELS = { STANTON: '斯坦顿星系', PYRO: '派罗星系', NYX: '尼克斯星系' };
const TYPE_COLORS = {
  station: 0x65d9f2,
  spaceport: 0x76b9ff,
  outpost: 0x62ddb8,
  settlement: 0xf1c66d,
  city: 0xf1c66d,
  cave: 0xb99aff,
  jumppoint: 0xff8d77,
  asteroid: 0xa8b2b8,
  pointofinterest: 0x91a7b5,
  anomaly: 0xc298ff,
  navpoint: 0x86dce8,
  landingzone: 0xf1c66d,
};
const LOCATION_MODEL_VERSION = 'v1';
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));
const normalizeText = (value) => String(value ?? '').normalize('NFKC').toLocaleLowerCase('zh-CN').replace(/[\s\-_'.’]/g, '');
let active;
let threePromise;
const locationModelTemplateCache = new Map();

function loadThree() {
  if (window.THREE) return Promise.resolve(window.THREE);
  if (!threePromise) threePromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/脚本/第三方/three.min.js';
    script.onload = () => window.THREE ? resolve(window.THREE) : reject(Error('3D 引擎不可用'));
    script.onerror = () => { threePromise = null; reject(Error('3D 引擎加载失败')); };
    document.head.append(script);
  });
  return threePromise;
}

function ensureStyles() {
  if (document.getElementById('starmap-style')) return;
  const link = document.createElement('link');
  link.id = 'starmap-style';
  link.rel = 'stylesheet';
  link.href = '/样式/星图.css?v=starmap-10';
  document.head.append(link);
}

function titleForSystem(system) {
  return system?.nameZh || SYSTEM_LABELS[system?.code] || system?.name || system?.code || '未知星系';
}

function formatVector(position) {
  if (!position || ![position.x, position.y, position.z].every(Number.isFinite)) return '未知';
  return [position.x, position.y, position.z].map((number) => Number(number.toPrecision(5)).toLocaleString('zh-CN')).join(' · ');
}

function distanceMetersBetweenPositions(first, second) {
  if (![first, second].every((position) => position && ['x', 'y', 'z'].every((axis) => Number.isFinite(Number(position[axis]))))) return null;
  const dx = Number(first.x) - Number(second.x);
  const dy = Number(first.y) - Number(second.y);
  const dz = Number(first.z) - Number(second.z);
  return Math.hypot(dx, dy, dz);
}

function estimateQuantumFuelScu(distanceMeters, rateScuPerGm) {
  if (!Number.isFinite(distanceMeters) || distanceMeters < 0 || !Number.isFinite(rateScuPerGm) || rateScuPerGm <= 0) return null;
  return distanceMeters / 1_000_000_000 * rateScuPerGm;
}

function findJumpPath(jumpPoints, fromSystem, toSystem) {
  if (!fromSystem || !toSystem) return null;
  if (fromSystem === toSystem) return [];
  const queue = [{ system: fromSystem, path: [] }];
  const visited = new Set([fromSystem]);
  while (queue.length) {
    const current = queue.shift();
    for (const edge of jumpPoints || []) {
      let nextSystem;
      let fromJumpUuid;
      let toJumpUuid;
      if (edge.from === current.system) {
        nextSystem = edge.to;
        fromJumpUuid = edge.entryUuid;
        toJumpUuid = edge.exitUuid;
      } else if (edge.to === current.system) {
        nextSystem = edge.from;
        fromJumpUuid = edge.exitUuid;
        toJumpUuid = edge.entryUuid;
      } else continue;
      if (!nextSystem || visited.has(nextSystem)) continue;
      const step = { edge, fromSystem: current.system, toSystem: nextSystem, fromJumpUuid, toJumpUuid };
      const path = [...current.path, step];
      if (nextSystem === toSystem) return path;
      visited.add(nextSystem);
      queue.push({ system: nextSystem, path });
    }
  }
  return null;
}

function calculateRouteMetrics(from, to, { jumpPoints, systemDataByCode, rateScuPerGm }) {
  if (!from || !to || !from.system || !to.system) return { error: '起点或终点缺少所属星系' };
  const path = findJumpPath(jumpPoints, from.system, to.system);
  if (!path) return { error: '这两个星系之间暂时没有已知的跃迁连接' };
  let distanceMeters = 0;
  let jumpFuelScu = 0;
  let jumpFuelComplete = true;
  let currentPosition = from.position;
  let currentSystem = from.system;
  for (const step of path) {
    const sourceObjects = systemDataByCode.get(step.fromSystem)?.celestialObjects || [];
    const targetObjects = systemDataByCode.get(step.toSystem)?.celestialObjects || [];
    const sourceJumpPoint = sourceObjects.find((item) => String(item.code) === String(step.fromJumpUuid));
    const targetJumpPoint = targetObjects.find((item) => String(item.code) === String(step.toJumpUuid));
    const sourcePosition = sourceJumpPoint?.anchorPosition;
    const targetPosition = targetJumpPoint?.anchorPosition;
    const segment = distanceMetersBetweenPositions(currentPosition, sourcePosition);
    if (segment === null || !hasRoutePosition(targetPosition)) return { error: `缺少${SYSTEM_LABELS[step.fromSystem] || step.fromSystem}或${SYSTEM_LABELS[step.toSystem] || step.toSystem}跃迁点的坐标` };
    distanceMeters += segment;
    currentPosition = targetPosition;
    currentSystem = step.toSystem;
    if (Number.isFinite(Number(step.edge.fuelCost)) && Number(step.edge.fuelCost) >= 0) jumpFuelScu += Number(step.edge.fuelCost);
    else jumpFuelComplete = false;
  }
  if (currentSystem !== to.system) return { error: '路线未能抵达目标星系' };
  const finalSegment = distanceMetersBetweenPositions(currentPosition, to.position);
  if (finalSegment === null) return { error: '所选地点缺少有效坐标，无法计算距离' };
  distanceMeters += finalSegment;
  const driveFuelScu = estimateQuantumFuelScu(distanceMeters, rateScuPerGm);
  if (driveFuelScu === null) return { error: '请输入有效的量子驱动器耗油率' };
  return {
    path,
    distanceMeters,
    driveFuelScu,
    jumpFuelScu,
    jumpFuelComplete,
    fuelScu: driveFuelScu + jumpFuelScu,
    systems: [from.system, ...path.map((step) => step.toSystem)],
  };
}

function typeColor(type) {
  const key = String(type || '').toLowerCase();
  const match = Object.keys(TYPE_COLORS).find((candidate) => key.includes(candidate));
  return TYPE_COLORS[match] || 0x83a9bd;
}

function encodeColor(THREE, color) {
  return new THREE.Color(color);
}

function makeShell() {
  return `<section class="starmap-tool" aria-label="星际星图">
    <header class="starmap-topbar">
      <div class="starmap-brand"><span class="starmap-brand-mark">✦</span><div><h3>星际星图</h3><p data-system-count>斯坦顿、派罗、尼克斯开放星系</p></div></div>
      <div class="starmap-view-switch" role="group" aria-label="地图层级">
        <button type="button" data-view="galaxy" class="is-active">星系总览</button>
        <button type="button" data-view="system" disabled>星系结构</button>
      </div>
      <label class="starmap-search"><span aria-hidden="true">⌕</span><input type="search" data-search placeholder="搜索星系、行星、空间站或地点" autocomplete="off"><button type="button" data-clear-search aria-label="清除搜索">×</button></label>
    </header>
    <div class="starmap-routebar">
      <strong>航程与油量估算</strong>
      <div class="starmap-route-picker" data-route-picker="from">
        <div class="starmap-route-point"><label for="starmap-route-from">起点</label><span class="starmap-route-input-wrap"><input id="starmap-route-from" type="text" data-route-from data-route-picker-input="from" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="starmap-route-options-from" placeholder="输入或选择星系、天体、地点" autocomplete="off" aria-label="路线起点"><button type="button" class="starmap-route-field-clear" data-route-clear-field="from" aria-label="清除起点" title="清除起点" disabled>×</button></span></div>
        <div class="starmap-route-options" data-route-options="from" id="starmap-route-options-from" role="listbox" hidden></div>
      </div>
      <span class="starmap-route-arrow" aria-hidden="true">→</span>
      <div class="starmap-route-picker" data-route-picker="to">
        <div class="starmap-route-point"><label for="starmap-route-to">终点</label><span class="starmap-route-input-wrap"><input id="starmap-route-to" type="text" data-route-to data-route-picker-input="to" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="starmap-route-options-to" placeholder="输入或选择星系、天体、地点" autocomplete="off" aria-label="路线终点"><button type="button" class="starmap-route-field-clear" data-route-clear-field="to" aria-label="清除终点" title="清除终点" disabled>×</button></span></div>
        <div class="starmap-route-options" data-route-options="to" id="starmap-route-options-to" role="listbox" hidden></div>
      </div>
      <div class="starmap-route-picker starmap-route-picker-drive" data-route-picker="drive">
        <div class="starmap-route-drive"><label for="starmap-route-drive">量子驱动器</label><span class="starmap-route-input-wrap"><input id="starmap-route-drive" type="text" data-route-picker-input="drive" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="starmap-route-options-drive" placeholder="搜索或选择驱动器" autocomplete="off" aria-label="搜索量子驱动器" data-drive-index=""><button type="button" class="starmap-route-field-clear" data-route-clear-field="drive" aria-label="清除量子驱动器" title="清除量子驱动器" disabled>×</button></span></div>
        <div class="starmap-route-options" data-route-options="drive" id="starmap-route-options-drive" role="listbox" hidden></div>
      </div>
      <div class="starmap-route-fuel"><label for="starmap-route-fuel">手动油耗</label><span class="starmap-route-input-wrap"><input id="starmap-route-fuel" type="number" data-route-fuel min="0.0001" max="100" step="0.00001" placeholder="输入数值" aria-label="手动输入量子燃料耗油率"><button type="button" class="starmap-route-field-clear" data-route-clear-field="fuel" aria-label="清除手动油耗" title="清除手动油耗" disabled>×</button></span><span>SCU/Gm</span></div>
      <button type="button" data-route-calc>计算</button>
      <button type="button" class="starmap-route-clear-all" data-route-clear-all title="一键清空起点、终点、驱动器和油耗">清除</button>
      <div class="starmap-route-result" data-route-result role="status" aria-live="polite">输入或选择起点、终点，再选择量子驱动器或手动填写耗油率</div>
    </div>
    <div class="starmap-main">
      <aside class="starmap-list-panel">
        <div class="starmap-list-head"><div><span data-list-kicker>已知星系</span><strong data-list-count>—</strong></div><button type="button" data-list-reset title="清除筛选">重置</button></div>
        <div class="starmap-filter-row"><label><span>类型</span><select data-type-filter><option value="">全部对象</option><option value="STAR">恒星</option><option value="PLANET">行星</option><option value="MOON">卫星</option><option value="STATION">空间站</option><option value="OUTPOST">前哨站</option><option value="JUMPPOINT">跳跃点</option></select></label></div>
        <div class="starmap-result-list" data-results role="listbox" aria-label="星图搜索结果"></div>
        <div class="starmap-list-foot" data-list-foot>单击定位，滚轮按层级缩放；恒星和末级对象只放大</div>
      </aside>
      <main class="starmap-scene-wrap">
        <div class="starmap-scene-head"><div><span data-scene-eyebrow>STELLAR CARTOGRAPHY</span><strong data-scene-title>星系总览</strong></div><div class="starmap-scene-actions"><button type="button" data-back-level hidden>‹ 返回上一级</button><button type="button" data-focus>聚焦选中</button><button type="button" data-reset-view>重置视角</button></div></div>
        <div class="starmap-scene" data-scene>
          <canvas data-canvas aria-label="可交互的三维星图" tabindex="0"></canvas>
          <div class="starmap-scene-status" data-scene-status role="status">正在准备星图…</div>
          <div class="starmap-name-layer" data-name-layer></div>
          <div class="starmap-no-data" data-no-data role="status" hidden>
            <strong data-no-data-title>暂无可定位地点</strong>
            <span data-no-data-copy>当前星图数据没有提供这个范围的地点坐标。</span>
          </div>
          <div class="starmap-legend" data-legend></div>
          <div class="starmap-controls-hint">单击定位　·　空白处取消选中　·　滚轮切换层级　·　恒星和末级双击只放大　·　Shift + 左键平移</div>
          <div class="starmap-zoom-controls"><button type="button" data-zoom="out" aria-label="缩小">−</button><button type="button" data-zoom="in" aria-label="放大">＋</button></div>
        </div>
        <div class="starmap-subview" data-subview hidden><button type="button" data-mode="orbits" class="is-active">天体结构</button><button type="button" data-mode="locations">天体地点图</button><label data-body-select-wrap hidden><span>地点范围</span><select data-body-select aria-label="选择天体、星区或星系太空"></select></label><button type="button" data-back-system hidden>返回天体结构</button><span data-precision-note></span></div>
      </main>
      <aside class="starmap-detail-panel" data-detail-panel>
        <div class="starmap-detail-empty"><span>✦</span><strong>选择星系、天体、区域或地点</strong><p>查看行星表面、卫星、星际空间和小行星带中的地点。</p></div>
      </aside>
    </div>
    <footer class="starmap-footer"><span>Star Citizen Wiki 社区数据 · 非官方星图</span><a href="https://api.star-citizen.wiki" target="_blank" rel="noopener">数据来源 ↗</a></footer>
  </section>`;
}

function createState(body, options) {
  const content = body.closest('.modal-content');
  const overlay = document.querySelector('#modal-overlay');
  const abort = new AbortController();
  const state = {
    body, content, overlay, options, abort, disposed: false, manifest: null, galaxy: null,
    systemCache: new Map(), locationsIndex: null, routePoints: new Map(), routePointList: [], routeDrives: [], routePickerCursor: {}, selectedSystem: null, selectedItem: null, selectedBody: null,
    view: 'galaxy', subview: 'orbits', renderer: null, scene: null, camera: null,
    mapGroup: null, hitTargets: [], marker: null, nameLabels: [], frame: 0, resizeObserver: null,
    pointerMap: new Map(), drag: null, touchGesture: null,
    hasInteracted: false,
    lastDoubleClickKey: '', lastDoubleClickAt: 0,
    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      this.abort.abort();
      clearTimeout(this.nameLayoutTimer);
      this.nameLayoutTimer = null;
      if (this.frame) cancelAnimationFrame(this.frame);
      this.resizeObserver?.disconnect();
      this.renderer?.dispose();
      this.renderer?.forceContextLoss?.();
      this.scene?.traverse((object) => {
        object.geometry?.dispose?.();
        if (Array.isArray(object.material)) object.material.forEach((material) => { material.map?.dispose?.(); material.dispose?.(); });
        else { object.material?.map?.dispose?.(); object.material?.dispose?.(); }
      });
      this.content?.classList.remove('starmap-modal');
      this.observer?.disconnect();
    },
  };
  state.observer = new MutationObserver(() => {
    if (!overlay?.classList.contains('show') && active === state) cancelStarMapTool();
  });
  if (overlay) state.observer.observe(overlay, { attributes: true, attributeFilter: ['class'] });
  return state;
}

async function loadJson(path, { noCache = false } = {}) {
  const key = `starmap:${path}`;
  if (!noCache) {
    const cached = await readLocalResource(key);
    if (cached) return cached;
  }
  const response = await fetch(path, { signal: active?.abort.signal, cache: noCache ? 'no-store' : 'default' });
  if (!response.ok) throw new Error(`读取星图静态数据失败（HTTP ${response.status}）`);
  const value = await response.json();
  if (!noCache) void writeLocalResource(key, value);
  return value;
}

async function loadRouteDrives(state) {
  if (state.routeDrivesReady) return state.routeDrives;
  if (state.routeDrivePromise) return state.routeDrivePromise;
  state.routeDrivePromise = loadJson(`${BASE}/量子驱动器.json?v=4.10.3-zh1`)
    .then((data) => {
      state.routeDrives = Array.isArray(data.drives) ? data.drives : [];
      state.routeDrivesReady = true;
      return state.routeDrives;
    })
    .finally(() => { state.routeDrivePromise = null; });
  return state.routeDrivePromise;
}

function makeElements(state) {
  state.body.innerHTML = makeShell();
  state.body.closest('.modal-content')?.classList.add('starmap-modal');
  state.root = state.body.querySelector('.starmap-tool');
  state.canvas = state.root.querySelector('[data-canvas]');
  state.resultList = state.root.querySelector('[data-results]');
  state.sceneStatus = state.root.querySelector('[data-scene-status]');
  state.detailPanel = state.root.querySelector('[data-detail-panel]');
  state.nameLayer = state.root.querySelector('[data-name-layer]');
  const signal = state.abort.signal;
  state.root.addEventListener('click', (event) => {
    const clearField = event.target.closest('[data-route-clear-field]');
    if (clearField) {
      event.preventDefault();
      clearRouteField(state, clearField.dataset.routeClearField);
      return;
    }
    if (event.target.closest('[data-route-clear-all]')) {
      event.preventDefault();
      clearAllRouteFields(state);
      return;
    }
    const routeOption = event.target.closest('[data-route-picker-option]');
    if (routeOption) {
      selectRoutePickerOption(state, routeOption.dataset.pickerType, Number(routeOption.dataset.optionIndex));
      return;
    }
    const itemButton = event.target.closest('[data-item-type]');
    if (itemButton && state.resultList.contains(itemButton) && event.detail > 1) {
      runDoubleClickOnce(state, `list:${itemButton.dataset.itemType}:${itemButton.dataset.itemId}`, () => handleResultItemDoubleClick(state, itemButton));
      return;
    }
    handleClick(state, event);
  }, { signal });
  state.root.addEventListener('pointerdown', (event) => {
    if (event.target.closest('[data-route-picker-option], [data-route-clear-field]')) event.preventDefault();
  }, { signal });
  state.root.addEventListener('input', (event) => {
    const input = event.target.closest('[data-route-picker-input]');
    if (input) handleRoutePickerInput(state, input);
    else if (event.target.matches('[data-route-fuel]')) handleRouteFuelInput(state, event.target);
  }, { signal });
  state.root.addEventListener('keydown', (event) => handleRoutePickerKeydown(state, event), { signal });
  state.root.addEventListener('focusout', (event) => {
    const input = event.target.closest('[data-route-picker-input]');
    if (!input) return;
    const type = input.dataset.routePickerInput;
    setTimeout(() => {
      if (!state.root.querySelector(`[data-route-picker-input="${type}"]`)?.matches(':focus')) closeRoutePicker(state, type);
    }, 100);
  }, { signal });
  state.root.addEventListener('change', (event) => handleChange(state, event), { signal });
  state.root.querySelector('[data-search]').addEventListener('input', (event) => handleSearch(state, event.target.value), { signal });
  state.root.querySelector('[data-search]').addEventListener('focus', () => { void ensureLocationIndex(state); }, { once: true, signal });
  state.root.querySelectorAll('[data-route-picker-input]').forEach((input) => {
    input.addEventListener('focus', () => {
      const type = input.dataset.routePickerInput;
      void loadRoutePointOptions(state).then((loaded) => {
        if (loaded && document.activeElement === input) renderRoutePicker(state, type, input.value);
      });
    }, { signal });
  });
  state.canvas.addEventListener('pointerdown', (event) => pointerDown(state, event), { signal });
  state.canvas.addEventListener('pointermove', (event) => pointerMove(state, event), { signal });
  state.canvas.addEventListener('pointerup', (event) => pointerUp(state, event), { signal });
  state.canvas.addEventListener('pointercancel', (event) => pointerUp(state, event), { signal });
  state.canvas.addEventListener('wheel', (event) => wheelZoom(state, event), { passive: false, signal });
  state.canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
  state.canvas.addEventListener('click', (event) => {
    if (event.detail > 1) {
      runDoubleClickOnce(state, canvasDoubleClickKey(event), () => pickCanvasItem(state, event, true));
    } else pickCanvasItem(state, event);
  }, { signal });
  state.canvas.addEventListener('dblclick', (event) => {
    runDoubleClickOnce(state, canvasDoubleClickKey(event), () => pickCanvasItem(state, event, true));
  }, { signal });
  state.nameLayer.addEventListener('click', (event) => handleNameLabelEvent(state, event), { signal });
  state.nameLayer.addEventListener('dblclick', (event) => handleNameLabelEvent(state, event, true), { signal });
  state.nameLayer.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    handleNameLabelEvent(state, event, event.key === 'Enter' && event.detail > 1);
  }, { signal });
  state.resultList.addEventListener('dblclick', (event) => {
    const itemButton = event.target.closest('[data-item-type]');
    if (itemButton) runDoubleClickOnce(state, `list:${itemButton.dataset.itemType}:${itemButton.dataset.itemId}`, () => handleResultItemDoubleClick(state, itemButton));
  }, { signal });
}

function addAction(signal, element, name, callback) {
  element.addEventListener(name, callback, { signal });
}

async function loadInitial(state) {
  const systemCountLine = state.root.querySelector('[data-system-count]');
  try {
    state.manifest = await loadJson(`${BASE}/manifest.json`, { noCache: true });
    const galaxyPath = `${BASE}/galaxy.json?v=${encodeURIComponent(state.manifest.files?.galaxy || state.manifest.source?.gameVersion || '1')}`;
    state.galaxy = await loadJson(galaxyPath);
    if (!Array.isArray(state.galaxy.systems) || !state.galaxy.systems.length) throw new Error('星系索引为空');
    const drivePromise = loadRouteDrives(state).catch((error) => {
      console.warn('量子驱动器目录暂不可用，路线页面仍可打开。', error);
      return [];
    });
    systemCountLine.textContent = `${state.galaxy.systems.length} 个开放星系`;
    await Promise.all([initRenderer(state), drivePromise]);
    renderSystemList(state);
    updateSceneHead(state);
    drawGalaxy(state);
    fitGalaxyView(state);
    setStatus(state, '地图已就绪 · 单击聚焦，缩放进入下一级');
  } catch (error) {
    systemCountLine.textContent = '星图数据暂不可用';
    setStatus(state, error.message, true);
  }
}

async function initRenderer(state) {
  const THREE = await loadThree();
  if (state.disposed) return;
  try {
    state.THREE = THREE;
    state.scene = new THREE.Scene();
    state.scene.background = new THREE.Color(0x071321);
    state.scene.add(new THREE.AmbientLight(0xa9d9ef, 0.72));
    state.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2000);
    state.target = new THREE.Vector3(0, 0, 0);
    state.cameraRadius = 265;
    state.theta = 0.24;
    state.phi = 1.12;
    state.renderer = new THREE.WebGLRenderer({ canvas: state.canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
    state.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    state.renderer.setClearColor(0x071321, 1);
    state.raycaster = new THREE.Raycaster();
    state.raycaster.params.Points.threshold = 5;
    state.raycaster.params.Line.threshold = 2.5;
    state.pointer = new THREE.Vector2();
    state.mapGroup = new THREE.Group();
    state.scene.add(state.mapGroup);
    addBackgroundStars(state);
    const resize = () => {
      if (!state.renderer || state.disposed) return;
      const rect = state.canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      state.renderer.setSize(width, height, false);
      state.camera.aspect = width / height;
      state.camera.updateProjectionMatrix();
      if (state.view === 'galaxy' && state.galaxy && !state.hasInteracted) fitGalaxyView(state);
      scheduleNameLayout(state, 0);
    };
    state.resizeObserver = new ResizeObserver(resize);
    state.resizeObserver.observe(state.canvas);
    resize();
    updateCamera(state);
    const render = () => {
      if (state.disposed) return;
      state.frame = requestAnimationFrame(render);
      if (state.bodyRotation) state.bodyRotation.rotation.y += 0.0007;
      state.renderer.render(state.scene, state.camera);
    };
    render();
  } catch (error) {
    state.renderer?.dispose();
    state.renderer = null;
    throw new Error(`3D 星图无法启动 · ${error.message}`);
  }
}

function addBackgroundStars(state) {
  const THREE = state.THREE;
  const positions = new Float32Array(900 * 3);
  const colors = new Float32Array(900 * 3);
  let seed = 7717;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let index = 0; index < 900; index += 1) {
    positions[index * 3] = (random() - 0.5) * 950;
    positions[index * 3 + 1] = (random() - 0.5) * 650;
    positions[index * 3 + 2] = (random() - 0.5) * 950;
    const brightness = 0.24 + random() * 0.52;
    colors[index * 3] = 0.34 * brightness;
    colors[index * 3 + 1] = 0.75 * brightness;
    colors[index * 3 + 2] = 1.0 * brightness;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const stars = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 1.3, vertexColors: true, transparent: true, opacity: 0.72, sizeAttenuation: false }));
  stars.userData.background = true;
  state.scene.add(stars);
}

function clearMap(state) {
  if (!state.mapGroup) return;
  state.locationModelGeneration = (state.locationModelGeneration || 0) + 1;
  while (state.mapGroup.children.length) {
    const child = state.mapGroup.children[0];
    state.mapGroup.remove(child);
    child.traverse((object) => {
      object.geometry?.dispose?.();
        if (Array.isArray(object.material)) object.material.forEach((material) => { material.map?.dispose?.(); material.dispose?.(); });
        else { object.material?.map?.dispose?.(); object.material?.dispose?.(); }
    });
  }
  state.hitTargets = [];
  state.marker = null;
  state.bodyRotation = null;
  state.nameLabels = [];
  state.visibleNameLabels = new Set();
  state.nameLayer?.replaceChildren();
  state.nameElements = new Map();
  state.nameLayoutReady = false;
  state.locationLayerPoints = [];
  state.locationPointIndex = new Map();
  clearTimeout(state.nameLayoutTimer);
  state.nameLayoutTimer = null;
}

function addNameLabel(state, name, point, kind, value = null) {
  if (!name || !point) return;
  const type = String(value?.type || '').toUpperCase();
  const priority = kind === 'system' ? 100
    : type === 'STAR' ? 100
      : type === 'PLANET' ? 90
        : ['SATELLITE', 'MOON'].includes(type) ? 80
          : ['ASTEROID_BELT', 'ASTEROID_FIELD'].includes(type) ? 70
            : kind === 'celestial' ? 65 : 40;
  state.nameLabels.push({ id: state.nameLabels.length, name: String(name), point, kind, value, priority });
}

function handleNameLabelEvent(state, event, forceDoubleClick = false) {
  const element = event.target.closest?.('.starmap-name-tag[data-interactive="true"]');
  if (!element || !state.nameLayer.contains(element)) return;
  event.preventDefault();
  event.stopPropagation();
  const item = state.nameLabels[Number(element.dataset.labelId)];
  if (!item?.value) return;
  const activate = () => {
    state.hasInteracted = true;
    if (item.kind === 'system') {
      if (forceDoubleClick || event.detail > 1) void enterSystem(state, item.value);
      else void selectSystem(state, item.value);
    } else if (item.kind === 'celestial') {
      if (forceDoubleClick || event.detail > 1) handleCelestialDoubleClick(state, item.value);
      else selectCelestial(state, item.value);
    } else if (item.kind === 'location') {
      focusLocation(state, item.value);
    }
  };
  if (forceDoubleClick || event.detail > 1) {
    runDoubleClickOnce(state, `label:${item.id}`, activate);
  } else {
    activate();
  }
}

function scheduleNameLayout(state, delay = 110) {
  if (!state.nameLabels?.length || state.disposed) return;
  clearTimeout(state.nameLayoutTimer);
  state.nameLayoutTimer = window.setTimeout(() => {
    state.nameLayoutTimer = null;
    drawNameLabels(state, { reflow: true });
  }, delay);
}

function drawNameLabels(state, { reflow = true } = {}) {
  const layer = state.nameLayer;
  if (!layer || !state.renderer || !state.camera) return;
  const rect = layer.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return;
  if (!state.nameLabels?.length) return;

  const vector = new state.THREE.Vector3();
  if (!reflow && state.nameLayoutReady) {
    for (const labelId of state.visibleNameLabels || []) {
      const item = state.nameLabels[labelId];
      const element = state.nameElements?.get(labelId);
      if (!item || !element) continue;
      vector.set(item.point.x, item.point.y, item.point.z).project(state.camera);
      const x = Math.round((vector.x * 0.5 + 0.5) * rect.width);
      const y = Math.round((-vector.y * 0.5 + 0.5) * rect.height);
      const halfWidth = element.offsetWidth / 2;
      const height = element.offsetHeight;
      const labelX = Math.min(rect.width - halfWidth - 2, Math.max(halfWidth + 2, x));
      let placement = 'above';
      let labelTop = y - 5;
      if (labelTop - height < 2) {
        placement = 'below';
        labelTop = y + 5;
      }
      if (placement === 'below' && labelTop + height > rect.height - 2) {
        placement = 'above';
        labelTop = Math.min(rect.height - 2, Math.max(height + 2, y - 5));
      }
      element.style.left = `${labelX}px`;
      element.style.top = `${labelTop}px`;
      element.dataset.placement = placement;
    }
    scheduleNameLayout(state);
    return;
  }

  const locationLimit = state.subview === 'locations' ? Math.max(600, state.nameLabels.length) : state.cameraRadius < 52 ? 300 : state.cameraRadius < 100 ? 180 : 90;
  const candidates = [];
  const previouslyVisible = state.visibleNameLabels || new Set();
  const context = state.nameMeasureContext || (state.nameMeasureContext = document.createElement('canvas').getContext('2d'));
  for (const label of state.nameLabels) {
    const selected = label.kind === 'location' && label.value?.instanceId
      && label.value.instanceId === state.selectedItem?.instanceId;
    const targetDistance = Math.hypot(label.point.x - state.target.x, label.point.y - state.target.y, label.point.z - state.target.z);
    if (label.kind === 'location' && !isLocationLabelInDetailRange(targetDistance, state.cameraRadius, selected)) continue;
    vector.set(label.point.x, label.point.y, label.point.z).project(state.camera);
    if (vector.z < -1 || vector.z > 1) continue;
    const x = Math.round((vector.x * 0.5 + 0.5) * rect.width);
    const y = Math.round((-vector.y * 0.5 + 0.5) * rect.height);
    const primary = label.priority >= 80 || selected;
    if (!primary && (x < -10 || y < -10 || x > rect.width + 10 || y > rect.height + 10)) continue;
    const boundedX = primary ? Math.min(rect.width - 8, Math.max(8, x)) : x;
    const boundedY = primary ? Math.min(rect.height - 8, Math.max(8, y)) : y;
    candidates.push({ ...label, x: boundedX, y: boundedY, primary, selected, wasVisible: previouslyVisible.has(label.id) });
  }
  const nextVisible = new Set();
  candidates.sort((a, b) => Number(b.selected) - Number(a.selected)
    || b.priority - a.priority
    || Number(b.wasVisible) - Number(a.wasVisible)
    || a.id - b.id);
  let locationsDrawn = 0;
  const occupied = [];
  const visibleItems = [];
  for (const item of candidates) {
    if (item.kind === 'location' && locationsDrawn >= locationLimit) continue;
    const fontSize = item.priority >= 95 ? 14 : item.priority >= 85 ? 13 : item.priority >= 80 ? 12 : item.kind === 'system' ? 13 : 11;
    context.font = `600 ${fontSize}px Segoe UI, Microsoft YaHei, sans-serif`;
    const textWidth = item.textWidth ?? (item.textWidth = context.measureText(item.name).width);
    const maxLabelWidth = Math.max(1, rect.width - 16);
    const boxWidth = Math.min(maxLabelWidth, textWidth + 16);
    const lineCount = Math.max(1, Math.ceil((textWidth + 16) / maxLabelWidth));
    const boxHeight = Math.max(18, Math.ceil(lineCount * fontSize * 1.35 + 6));
    const labelX = Math.min(rect.width - boxWidth / 2 - 2, Math.max(boxWidth / 2 + 2, item.x));
    const labelY = Math.min(rect.height - boxHeight / 2 - 2, Math.max(boxHeight / 2 + 2, item.y));
    const placements = [
      { placement: 'above', left: labelX, top: labelY - 7, box: { left: labelX - boxWidth / 2, right: labelX + boxWidth / 2, top: labelY - 7 - boxHeight, bottom: labelY - 7 } },
      { placement: 'below', left: labelX, top: labelY + 7, box: { left: labelX - boxWidth / 2, right: labelX + boxWidth / 2, top: labelY + 7, bottom: labelY + 7 + boxHeight } },
      { placement: 'right', left: labelX + 8, top: labelY, box: { left: labelX + 8, right: labelX + 8 + boxWidth, top: labelY - boxHeight / 2, bottom: labelY + boxHeight / 2 } },
      { placement: 'left', left: labelX - 8, top: labelY, box: { left: labelX - 8 - boxWidth, right: labelX - 8, top: labelY - boxHeight / 2, bottom: labelY + boxHeight / 2 } },
    ];
    for (const candidate of placements) {
      candidate.overlaps = occupied.filter((prior) => candidate.box.left < prior.right + 3 && candidate.box.right + 3 > prior.left && candidate.box.top < prior.bottom + 2 && candidate.box.bottom + 2 > prior.top).length;
      candidate.overflow = Math.max(0, 2 - candidate.box.left) + Math.max(0, candidate.box.right - (rect.width - 2))
        + Math.max(0, 2 - candidate.box.top) + Math.max(0, candidate.box.bottom - (rect.height - 2));
    }
    placements.sort((a, b) => a.overlaps - b.overlaps || a.overflow - b.overflow);
    const chosen = placements[0];
    if (!item.primary && chosen.overlaps) continue;
    occupied.push(chosen.box);
    nextVisible.add(item.id);
    visibleItems.push({ ...item, labelX: chosen.left, labelTop: chosen.top, placement: chosen.placement, boxWidth, fontSize });
    if (item.kind === 'location') locationsDrawn += 1;
  }
  for (const previousId of previouslyVisible) {
    if (!nextVisible.has(previousId)) {
      const element = state.nameElements?.get(previousId);
      if (element) element.hidden = true;
    }
  }
  state.nameElements ||= new Map();
  for (const item of visibleItems) {
    let element = state.nameElements.get(item.id);
    if (!element) {
      element = document.createElement('span');
      element.className = 'starmap-name-tag';
      layer.append(element);
      state.nameElements.set(item.id, element);
    }
    if (element.textContent !== item.name) element.textContent = item.name;
    element.dataset.kind = item.kind;
    element.dataset.labelId = String(item.id);
    const sourceLocationName = String(item.value?.name || '');
    const isCodedLocation = /\b(?:RMB-[A-Z0-9]+|[A-Z]{2,}-\d+)\b/i.test(sourceLocationName);
    element.dataset.codeLabel = isCodedLocation ? 'true' : 'false';
    element.title = /^RMB-[A-Z0-9]+$/i.test(sourceLocationName)
      ? `RMB = Remote Mining Base（焰火联合远程采矿基地），地点编号 ${sourceLocationName}`
      : '';
    element.dataset.primary = item.primary ? 'true' : 'false';
    element.dataset.interactive = item.value && item.kind !== 'location' ? 'true' : 'false';
    element.setAttribute('aria-label', `定位${item.name}`);
    element.setAttribute('role', item.value && item.kind !== 'location' ? 'button' : 'note');
    element.tabIndex = item.value && item.kind !== 'location' ? 0 : -1;
    element.style.left = `${item.labelX}px`;
    element.style.top = `${item.labelTop}px`;
    element.style.maxWidth = `${item.boxWidth}px`;
    element.style.fontSize = `${item.fontSize}px`;
    element.dataset.placement = item.placement;
    element.style.zIndex = item.primary ? String(10 + item.priority) : '1';
    element.style.visibility = 'visible';
    element.hidden = false;
  }
  state.visibleNameLabels = nextVisible;
  state.nameLayoutReady = true;
}

function normalizePoints(items, getPosition, spread = 180) {
  const vectors = items.map((item) => getPosition(item));
  const valid = vectors.filter((value) => value && [value.x, value.y, value.z].every(Number.isFinite));
  if (!valid.length) return items.map(() => null);
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const vector of valid) for (const key of ['x', 'y', 'z']) { min[key] = Math.min(min[key], vector[key]); max[key] = Math.max(max[key], vector[key]); }
  const center = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 };
  const extent = Math.max(max.x - min.x, max.y - min.y, max.z - min.z, 1);
  return vectors.map((vector) => vector && [vector.x, vector.y, vector.z].every(Number.isFinite)
    ? { x: ((vector.x - center.x) / extent) * spread, y: ((vector.y - center.y) / extent) * spread, z: ((vector.z - center.z) / extent) * spread }
    : null);
}

function fitGalaxyView(state) {
  if (!state.camera || !state.target || state.view !== 'galaxy' || !state.exactPointIndex?.size) return;
  state.camera.updateMatrixWorld();
  const direction = state.camera.position.clone().sub(state.target).normalize();
  const right = new state.THREE.Vector3().setFromMatrixColumn(state.camera.matrixWorld, 0).normalize();
  const up = new state.THREE.Vector3().setFromMatrixColumn(state.camera.matrixWorld, 1).normalize();
  const verticalTangent = Math.tan(state.camera.fov * Math.PI / 360) * 0.68;
  const horizontalTangent = verticalTangent * Math.max(0.1, state.camera.aspect);
  let requiredRadius = 150;
  for (const point of state.exactPointIndex.values()) {
    if (!point) continue;
    const offset = new state.THREE.Vector3(point.x, point.y, point.z).sub(state.target);
    const depthOffset = offset.dot(direction);
    const verticalOffset = Math.abs(offset.dot(up)) + 7;
    const horizontalOffset = Math.abs(offset.dot(right)) + 7;
    requiredRadius = Math.max(requiredRadius,
      depthOffset + verticalOffset / verticalTangent,
      depthOffset + horizontalOffset / horizontalTangent);
  }
  state.cameraRadius = Math.min(1000, requiredRadius * 1.08);
  updateCamera(state);
}

function requiredCameraRadius(state, points, target = state.target, frameFraction = 0.68) {
  if (!state.camera || !state.target || !points?.length) return 325;
  state.camera.updateMatrixWorld();
  const center = target?.isVector3
    ? target
    : new state.THREE.Vector3(Number(target?.x) || 0, Number(target?.y) || 0, Number(target?.z) || 0);
  const direction = state.camera.position.clone().sub(state.target).normalize();
  const right = new state.THREE.Vector3().setFromMatrixColumn(state.camera.matrixWorld, 0).normalize();
  const up = new state.THREE.Vector3().setFromMatrixColumn(state.camera.matrixWorld, 1).normalize();
  const verticalTangent = Math.tan(state.camera.fov * Math.PI / 360) * frameFraction;
  const horizontalTangent = verticalTangent * Math.max(0.1, state.camera.aspect);
  let requiredRadius = 0;
  for (const point of points) {
    if (!point || ![point.x, point.y, point.z].every(Number.isFinite)) continue;
    const offset = new state.THREE.Vector3(point.x, point.y, point.z).sub(center);
    const depthOffset = offset.dot(direction);
    // 给地点标牌留出视口边缘空间，避免刚好进入画面时仍被标签裁切。
    const verticalOffset = Math.abs(offset.dot(up)) + 12;
    const horizontalOffset = Math.abs(offset.dot(right)) + 12;
    requiredRadius = Math.max(requiredRadius,
      depthOffset + verticalOffset / verticalTangent,
      depthOffset + horizontalOffset / horizontalTangent);
  }
  return Math.max(24, requiredRadius);
}

function locationLayerExitRadius(state) {
  const needed = requiredCameraRadius(state, state.locationLayerPoints, state.target, 0.68);
  // 在完整地点图已进入视野后再切回星系结构，避免远端设施被提前截断。
  return Math.min(1700, Math.max(325, Math.ceil(needed * 1.12 + 24)));
}

function systemViewFitRadius(state) {
  const points = [
    ...(state.systemOrbitPositions?.values() || []),
    ...((state.orbitSpaceLocations || []).map((location) => state.systemProjection?.(location.position)).filter(Boolean)),
  ];
  return Math.max(230, Math.ceil(requiredCameraRadius(state, points, { x: 0, y: 0, z: 0 }, 0.68) * 1.05));
}

function systemViewExitRadius(state) {
  const fitRadius = state.systemFitRadius || systemViewFitRadius(state);
  return Math.max(425, Math.ceil(fitRadius * 1.35));
}

function maxCameraRadius(state) {
  if (state.view === 'system' && state.subview === 'locations') return 1800;
  if (state.view === 'system' && state.subview === 'orbits') {
    return Math.max(1000, Math.ceil(systemViewExitRadius(state) * 1.2));
  }
  return 1000;
}

function makeMarker(state, position, color = 0xffd477) {
  const THREE = state.THREE;
  const root = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(1.6, 14, 10), new THREE.MeshBasicMaterial({ color }));
  root.add(core);
  root.position.set(position.x, position.y, position.z);
  root.userData.background = false;
  state.mapGroup.add(root);
  state.marker = root;
}

function drawGalaxy(state) {
  if (!state.renderer || !state.galaxy) return;
  clearMap(state);
  const THREE = state.THREE;
  const systems = state.galaxy.systems;
  const positions = normalizePoints(systems, (item) => item.position, 185);
  const buffer = [];
  const colors = [];
  systems.forEach((system, index) => {
    const point = positions[index];
    if (!point) return;
    buffer.push(point.x, point.y, point.z);
    const color = encodeColor(THREE, system.exactLocationCount ? 0x5fdcf2 : 0x7793a8);
    colors.push(color.r, color.g, color.b);
    const root = new THREE.Group();
    root.position.set(point.x, point.y, point.z);
    const star = new THREE.Mesh(new THREE.SphereGeometry(5.2, 28, 20), new THREE.MeshBasicMaterial({ color: system.code === 'PYRO' ? 0xffa36f : system.code === 'NYX' ? 0xaaa2ff : 0x65def2 }));
    star.userData.kind = 'system';
    star.userData.value = system;
    root.add(star);
    state.mapGroup.add(root);
    state.hitTargets.push(star);
    addNameLabel(state, titleForSystem(system), point, 'system', system);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffer, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 9, vertexColors: true, sizeAttenuation: false, transparent: true, opacity: 0.95 }));
  points.userData.kind = 'systems';
  points.userData.values = systems.filter((system) => system.position);
  points.userData.positions = positions.filter(Boolean);
  state.mapGroup.add(points);
  state.hitTargets.push(points);

  const nodeByCode = new Map(systems.map((system, index) => [system.code, positions[index]]));
  const seen = new Set();
  const lineCoordinates = [];
  for (const link of state.galaxy.jumpPoints || []) {
    if (!link.from || !link.to || link.from === link.to) continue;
    const from = nodeByCode.get(link.from);
    const to = nodeByCode.get(link.to);
    if (!from || !to) continue;
    const key = [link.from, link.to].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    lineCoordinates.push(from.x, from.y, from.z, to.x, to.y, to.z);
  }
  const lineGeometry = new THREE.BufferGeometry();
  lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(lineCoordinates, 3));
  state.mapGroup.add(new THREE.LineSegments(lineGeometry, new THREE.LineBasicMaterial({ color: 0x3a7085, transparent: true, opacity: 0.24, depthWrite: false })));
  if (state.selectedSystem?.position) {
    const selectedIndex = systems.findIndex((system) => system.code === state.selectedSystem.code);
    const point = positions[selectedIndex];
    if (point) {
      makeMarker(state, point, 0xffd477);
      focusCamera(state, point, 205, false);
    }
  }
  state.exactPointIndex = new Map(systems.map((system, index) => [system.code, positions[index]]));
  state.root.querySelector('[data-legend]').innerHTML = `<span><i class="exact"></i>有地点坐标</span><span><i class="system"></i>星系记录</span><span><i class="link"></i>跳跃点关系</span>`;
  drawNameLabels(state);
}

async function getSystemData(state, code) {
  if (state.systemCache.has(code)) return state.systemCache.get(code);
  const hash = state.manifest?.files?.systems?.[code];
  const safeCode = String(code).replace(/[^A-Z0-9_-]/gi, '_');
  const url = `${BASE}/系统/${safeCode}.json?v=${encodeURIComponent(hash || state.manifest?.source?.gameVersion || '1')}`;
  const data = await loadJson(url);
  state.systemCache.set(code, data);
  return data;
}

const BODY_TRANSLATIONS = {
  STAR: '恒星', PLANET: '行星', SATELLITE: '卫星', MOON: '卫星', ASTEROID: '小行星',
  ASTEROID_BELT: '小行星带', ASTEROID_FIELD: '小行星区域', MANMADE: '空间设施', JUMPPOINT: '跳跃点',
};
const LOCATION_TRANSLATIONS = {
  STAR: '恒星', PLANET: '行星', MOON: '卫星', LANDINGZONE: '城市与港口', CITY: '城市', STATION: '空间站',
  SPACESTATION: '空间站', MANMADE: '空间设施', MANMADEVISIBLEONINTERACTION: '空间设施', OUTPOST: '前哨站', RESTSTOP: '服务站', JUMPPOINT: '跳跃点', ASTEROID: '小行星区域',
  CAVE: '洞穴', SETTLEMENT: '聚居地', CLUSTER: '星区', ASTEROIDBELT: '小行星带', ASTEROIDFIELD: '小行星区域', UNKNOWN: '未知地点',
  ANOMALY: '异常点', POINTOFINTEREST: '兴趣点', NAVPOINT: '导航点', ASTEROIDVALIDQT: '小行星', ASTEROIDINVALIDQT: '小行星',
};
const APPEARANCE_PALETTES = {
  PLANET_GAS: ['#d3a66d', '#895d46', '#e1c18d'],
  PLANET_GREEN: ['#527d70', '#243c43', '#9aa875'],
  PLANET_BROWN: ['#a16d51', '#463637', '#c5a17b'],
  PLANET_BLUE: ['#4c91af', '#1a344f', '#b5d4dc'],
  DEFAULT: ['#6a8790', '#273843', '#a4bec0'],
};

function bodyObjects(data) {
  return (data.celestialObjects || []).filter((object) => [
    'STAR', 'PLANET', 'SATELLITE', 'MOON', 'ASTEROID', 'ASTEROID_BELT', 'ASTEROID_FIELD',
  ].includes(String(object.type).toUpperCase()));
}

function locationTypeName(type) {
  const key = String(type || '').replace(/[^A-Z]/gi, '').toUpperCase();
  return LOCATION_TRANSLATIONS[key] || String(type || '未知地点');
}

function locationColor(type) {
  const key = String(type || '').toLowerCase();
  const match = Object.keys(TYPE_COLORS).find((candidate) => key.includes(candidate));
  return TYPE_COLORS[match] || 0x83a9bd;
}

function locationModelStyle(location) {
  const type = String(location?.type || '').toLowerCase();
  const name = `${location?.name || ''} ${location?.nameZh || ''}`.toLowerCase();
  if (type.includes('asteroid')) return { asset: 'asteroid-cluster', surfaceDiameter: 3.2, worldMinDiameter: 0.16, worldMaxDiameter: 0.42 };
  if (type.includes('jump')) return { asset: 'jump-point', surfaceDiameter: 4.4, worldMinDiameter: 0.18, worldMaxDiameter: 0.62 };
  if (type.includes('cave') || /cave|洞穴|洞窟/.test(name)) return { asset: 'cave', surfaceDiameter: 3.8, worldMinDiameter: 0.16, worldMaxDiameter: 0.4 };
  if (type.includes('landingzone') || type.includes('settlement') || type.includes('city')) return { asset: 'settlement', surfaceDiameter: 4.8, worldMinDiameter: 0.18, worldMaxDiameter: 0.52 };
  if (type.includes('outpost')) return { asset: 'outpost', surfaceDiameter: 3.5, worldMinDiameter: 0.16, worldMaxDiameter: 0.42 };
  if (type.includes('manmade') || type.includes('station') || type.includes('spaceport') || type.includes('reststop')) return { asset: 'orbital-station', surfaceDiameter: 4.4, worldMinDiameter: 0.18, worldMaxDiameter: 0.62 };
  return { asset: 'navigation-beacon', surfaceDiameter: 2.8, worldMinDiameter: 0.14, worldMaxDiameter: 0.34 };
}

function locationModelTargetDiameter(state, location, point, surface, style = locationModelStyle(location)) {
  if (surface) return style.surfaceDiameter;

  const objects = state.systemData?.celestialObjects || [];
  const associatedBody = locationParentMap(objects).get(location.bodyUuid)
    || objects.find((object) => String(object.id) === String(location.bodyId)
      || String(object.id) === String(location.regionId));
  let referenceBody = associatedBody;
  if (!referenceBody && point) {
    let nearestDistance = Infinity;
    for (const object of objects) {
      if (String(object.type).toUpperCase() === 'STAR') continue;
      const bodyPoint = state.celestialPointIndex?.get(object.id);
      if (!bodyPoint) continue;
      const distance = Math.hypot(point.x - bodyPoint.x, point.y - bodyPoint.y, point.z - bodyPoint.z);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        referenceBody = object;
      }
    }
  }
  if (!referenceBody) referenceBody = objects.find((object) => String(object.type).toUpperCase() === 'STAR');

  const relativeDiameter = (referenceBody ? bodyRadius(referenceBody) : 1.5) * 0.18;
  return Math.max(style.worldMinDiameter, Math.min(style.worldMaxDiameter, relativeDiameter));
}

function readLocationModelGlb(buffer, THREE) {
  const view = new DataView(buffer);
  if (buffer.byteLength < 28 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== buffer.byteLength) {
    throw new Error('地点模型 GLB 文件头无效');
  }
  let document;
  let binaryStart = -1;
  let binaryLength = 0;
  for (let offset = 12; offset + 8 <= buffer.byteLength;) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    offset += 8;
    if (offset + length > buffer.byteLength) throw new Error('地点模型 GLB 数据不完整');
    if (type === 0x4e4f534a) document = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, offset, length)));
    if (type === 0x004e4942) { binaryStart = offset; binaryLength = length; }
    offset += length;
  }
  if (!document || binaryStart < 0 || document.buffers?.length !== 1) throw new Error('地点模型 GLB 缺少网格数据');

  const componentBytes = new Map([[5121, 1], [5123, 2], [5125, 4], [5126, 4]]);
  const componentReader = new Map([
    [5121, (start) => view.getUint8(start)], [5123, (start) => view.getUint16(start, true)],
    [5125, (start) => view.getUint32(start, true)], [5126, (start) => view.getFloat32(start, true)],
  ]);
  const componentCount = new Map([['SCALAR', 1], ['VEC2', 2], ['VEC3', 3], ['VEC4', 4]]);
  const readAccessor = (index) => {
    const accessor = document.accessors?.[index];
    const bufferView = document.bufferViews?.[accessor?.bufferView];
    const bytesPerComponent = componentBytes.get(accessor?.componentType);
    const components = componentCount.get(accessor?.type);
    if (!accessor || !bufferView || !bytesPerComponent || !components || accessor.count > 100_000) throw new Error('地点模型 GLB 网格格式不受支持');
    const elementBytes = bytesPerComponent * components;
    const stride = bufferView.byteStride || elementBytes;
    const start = binaryStart + (bufferView.byteOffset || 0) + (accessor.byteOffset || 0);
    const end = start + (accessor.count ? (accessor.count - 1) * stride + elementBytes : 0);
    if (end > binaryStart + binaryLength || end > buffer.byteLength || stride < elementBytes) throw new Error('地点模型 GLB 网格访问越界');
    const output = accessor.componentType === 5126 ? new Float32Array(accessor.count * components) : new Uint32Array(accessor.count * components);
    const read = componentReader.get(accessor.componentType);
    for (let row = 0; row < accessor.count; row += 1) {
      for (let component = 0; component < components; component += 1) {
        output[row * components + component] = read(start + row * stride + component * bytesPerComponent);
      }
    }
    return { accessor, output };
  };

  const materials = (document.materials || []).map((material) => ({
    name: material.name || 'Hull',
    color: material.pbrMetallicRoughness?.baseColorFactor || [0.8, 0.9, 0.95, 1],
    metallic: material.pbrMetallicRoughness?.metallicFactor ?? 0.35,
    roughness: material.pbrMetallicRoughness?.roughnessFactor ?? 0.55,
    emissive: material.emissiveFactor || [0, 0, 0],
  }));
  const parts = [];
  const bounds = new THREE.Box3();
  for (const mesh of document.meshes || []) for (const primitive of mesh.primitives || []) {
    if (primitive.mode != null && primitive.mode !== 4) continue;
    const positionData = readAccessor(primitive.attributes?.POSITION);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positionData.output, 3));
    if (primitive.attributes?.NORMAL != null) geometry.setAttribute('normal', new THREE.BufferAttribute(readAccessor(primitive.attributes.NORMAL).output, 3));
    if (primitive.indices != null) geometry.setIndex(new THREE.BufferAttribute(readAccessor(primitive.indices).output, 1));
    else geometry.setIndex(Array.from({ length: positionData.accessor.count }, (_, index) => index));
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    bounds.union(geometry.boundingBox);
    const material = materials[primitive.material] || materials[0];
    if (!material) throw new Error('地点模型 GLB 缺少材质');
    parts.push({ geometry, material });
  }
  if (!parts.length) throw new Error('地点模型 GLB 中没有三角面');
  const dimensions = new THREE.Vector3();
  bounds.getSize(dimensions);
  return { parts, minY: bounds.min.y, maxDimension: Math.max(dimensions.x, dimensions.y, dimensions.z) };
}

function loadLocationModelTemplate(asset, THREE) {
  if (!locationModelTemplateCache.has(asset)) {
    const request = fetch(`/星图模型/${asset}.glb?${LOCATION_MODEL_VERSION}`, { cache: 'force-cache' })
      .then((response) => {
        if (!response.ok) throw new Error(`模型加载失败（HTTP ${response.status}）`);
        return response.arrayBuffer();
      })
      .then((buffer) => readLocationModelGlb(buffer, THREE))
      .catch((error) => { locationModelTemplateCache.delete(asset); throw error; });
    locationModelTemplateCache.set(asset, request);
  }
  return locationModelTemplateCache.get(asset);
}

function createLocationModelMaterial(THREE, definition) {
  const baseColor = definition.color;
  const tintable = definition.name === 'Hull' || definition.name === 'Rock';
  const color = tintable ? new THREE.Color(0xffffff) : new THREE.Color().setRGB(baseColor[0], baseColor[1], baseColor[2]);
  const emissive = definition.emissive;
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: definition.roughness,
    metalness: definition.metallic,
    emissive: new THREE.Color().setRGB(emissive[0], emissive[1], emissive[2]),
    emissiveIntensity: definition.name === 'WarmLight' ? 1.8 : definition.name === 'Trim' ? 0.62 : 0.14,
  });
  material.userData.isLocationModelMaterial = true;
  material.userData.tintable = tintable;
  material.userData.baseOpacity = 1;
  return material;
}

function stableLocationSpin(location, index) {
  const source = String(location.instanceId || location.uuid || location.name || index);
  let hash = 2166136261;
  for (let i = 0; i < source.length; i += 1) hash = Math.imul(hash ^ source.charCodeAt(i), 16777619);
  return (hash >>> 0) / 0xffffffff * Math.PI * 2;
}

function locationModelDetailFactor(distance, cameraRadius, selected = false) {
  if (selected) return 1.25;
  const near = Math.max(12, cameraRadius * 0.55);
  const far = Math.max(near + 18, cameraRadius * 1.45);
  const amount = Math.max(0, Math.min(1, (far - distance) / (far - near)));
  return amount * amount * (3 - 2 * amount);
}

function isLocationLabelInDetailRange(distance, cameraRadius, selected = false) {
  return selected || cameraRadius >= 110 || distance <= Math.max(34, cameraRadius * 1.3);
}

function buildLocationModelGroup(state, locations, points, surface, templates) {
  const THREE = state.THREE;
  const grouped = new Map();
  locations.forEach((location, index) => {
    const style = locationModelStyle(location);
    if (!grouped.has(style.asset)) grouped.set(style.asset, []);
    grouped.get(style.asset).push({ location, point: points[index], style, index,
      diameter: locationModelTargetDiameter(state, location, points[index], surface, style) });
  });
  const group = new THREE.Group();
  group.userData.isLocationModelGroup = true;
  group.userData.surface = surface;
  group.userData.lodStart = 110;
  group.userData.lodEnd = 300;
  const up = new THREE.Vector3(0, 1, 0);
  const position = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const yaw = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  for (const [asset, instances] of grouped) {
    const template = templates.get(asset);
    if (!template) continue;
    for (const part of template.parts) {
      const geometry = part.geometry.clone();
      const material = createLocationModelMaterial(THREE, part.material);
      const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      const baseMatrices = [];
      instances.forEach((item, instanceIndex) => {
        position.set(item.point.x, item.point.y, item.point.z);
        normal.copy(position).normalize();
        if (normal.lengthSq() < 0.01) normal.set(0, 1, 0);
        if (surface) {
          quaternion.setFromUnitVectors(up, normal);
          position.addScaledVector(normal, -template.minY * item.diameter / template.maxDimension + 0.04);
        } else quaternion.identity();
        yaw.setFromAxisAngle(up, stableLocationSpin(item.location, item.index));
        quaternion.multiply(yaw);
        scale.setScalar(item.diameter / template.maxDimension);
        matrix.compose(position, quaternion, scale);
        mesh.setMatrixAt(instanceIndex, matrix);
        baseMatrices.push(matrix.clone());
        if (material.userData.tintable) mesh.setColorAt(instanceIndex, new THREE.Color(locationColor(item.location.type)));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.userData.baseMaterial = material;
      mesh.userData.locationInstanceIds = instances.map((item) => item.location.instanceId || item.location.uuid || item.index);
      mesh.userData.locationInstancePoints = instances.map((item) => new THREE.Vector3(item.point.x, item.point.y, item.point.z));
      mesh.userData.locationInstanceBaseMatrices = baseMatrices;
      mesh.userData.locationInstanceLodFactors = new Float32Array(instances.length).fill(1);
      group.add(mesh);
    }
  }
  state.mapGroup.add(group);
  return group;
}

function disposeLocationObject(object) {
  object.traverse((child) => {
    child.geometry?.dispose?.();
    if (Array.isArray(child.material)) child.material.forEach((material) => material.dispose?.());
    else child.material?.dispose?.();
  });
}

async function upgradeLocationModelGroup(state, fallbackGroup, locations, points, surface) {
  const mapGroup = state.mapGroup;
  const generation = state.locationModelGeneration;
  try {
    const assets = [...new Set(locations.map((location) => locationModelStyle(location).asset))];
    const loaded = await Promise.all(assets.map((asset) => loadLocationModelTemplate(asset, state.THREE)));
    if (state.disposed || state.mapGroup !== mapGroup || generation !== state.locationModelGeneration || !fallbackGroup.parent) return;
    const templates = new Map(assets.map((asset, index) => [asset, loaded[index]]));
    const modelGroup = buildLocationModelGroup(state, locations, points, surface, templates);
    fallbackGroup.removeFromParent();
    disposeLocationObject(fallbackGroup);
    updateLocationModelLod(state);
  } catch (error) {
    console.warn('星图原创地点模型未能载入，保留简化模型。', error);
  }
}

function addFallbackLocationModelInstances(state, locations, points, surface) {
  if (!locations.length || locations.length !== points.length) return null;
  const THREE = state.THREE;
  const typeGeometry = (asset) => {
    if (asset === 'jump-point') return new THREE.TorusGeometry(0.85, 0.12, 6, 18);
    if (asset === 'asteroid-cluster') return new THREE.IcosahedronGeometry(0.9, 1);
    if (asset === 'settlement') return new THREE.CylinderGeometry(0.65, 0.9, 0.65, 8);
    if (asset === 'orbital-station') return new THREE.BoxGeometry(1.5, 0.8, 1.1);
    if (asset === 'outpost') return new THREE.ConeGeometry(0.5, 1.8, 7);
    if (asset === 'cave') return new THREE.TorusGeometry(0.75, 0.18, 6, 14);
    return new THREE.OctahedronGeometry(0.85, 1);
  };
  const grouped = new Map();
  locations.forEach((location, index) => {
    const style = locationModelStyle(location);
    const key = `${style.asset}:${locationColor(location.type)}`;
    if (!grouped.has(key)) grouped.set(key, { style, color: locationColor(location.type), items: [] });
    grouped.get(key).items.push({ location, point: points[index], diameter: locationModelTargetDiameter(state, location, points[index], surface, style) });
  });
  const group = new THREE.Group();
  group.userData.isLocationModelGroup = true;
  group.userData.surface = surface;
  group.userData.lodStart = 110;
  group.userData.lodEnd = 300;
  const up = new THREE.Vector3(0, 1, 0);
  const position = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const yaw = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  for (const { style, color, items } of grouped.values()) {
    const materialColor = new THREE.Color(color);
    const material = new THREE.MeshStandardMaterial({ color: materialColor, roughness: 0.58, metalness: 0.38, emissive: materialColor, emissiveIntensity: 0.2 });
    material.userData.isLocationModelMaterial = true;
    const geometry = typeGeometry(style.asset);
    if (style.asset === 'jump-point' || style.asset === 'cave') geometry.rotateX(Math.PI / 2);
    geometry.computeBoundingBox();
    const dimensions = new THREE.Vector3();
    geometry.boundingBox.getSize(dimensions);
    const maxDimension = Math.max(dimensions.x, dimensions.y, dimensions.z) || 1;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    const baseMatrices = [];
    items.forEach((item, index) => {
      position.set(item.point.x, item.point.y, item.point.z);
      normal.copy(position).normalize();
      if (normal.lengthSq() < 0.01) normal.set(0, 1, 0);
      const instanceScale = item.diameter / maxDimension;
      if (surface) {
        quaternion.setFromUnitVectors(up, normal);
        position.addScaledVector(normal, -geometry.boundingBox.min.y * instanceScale + 0.04);
      } else quaternion.identity();
      yaw.setFromAxisAngle(up, stableLocationSpin(item.location, index));
      quaternion.multiply(yaw);
      scale.setScalar(instanceScale);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(index, matrix);
      baseMatrices.push(matrix.clone());
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.userData.baseMaterial = material;
    mesh.userData.locationInstanceIds = items.map((item, index) => item.location.instanceId || item.location.uuid || index);
    mesh.userData.locationInstancePoints = items.map((item) => new THREE.Vector3(item.point.x, item.point.y, item.point.z));
    mesh.userData.locationInstanceBaseMatrices = baseMatrices;
    mesh.userData.locationInstanceLodFactors = new Float32Array(items.length).fill(1);
    group.add(mesh);
  }
  state.mapGroup.add(group);
  return group;
}

function addLocationModelInstances(state, locations, points, surface = false) {
  if (!locations.length || locations.length !== points.length) return null;
  const group = addFallbackLocationModelInstances(state, locations, points, surface);
  void upgradeLocationModelGroup(state, group, locations, points, surface);
  return group;
}

function updateLocationModelLod(state) {
  const radius = state.cameraRadius || 0;
  const selectedInstanceId = state.selectedItem?.instanceId;
  const matrix = new state.THREE.Matrix4();
  const position = new state.THREE.Vector3();
  const quaternion = new state.THREE.Quaternion();
  const scale = new state.THREE.Vector3();
  for (const object of state.mapGroup?.children || []) {
    if (object.userData.isLocationModelGroup) {
      const start = object.userData.lodStart || 110;
      const end = object.userData.lodEnd || 300;
      const progress = Math.max(0, Math.min(1, (radius - start) / Math.max(1, end - start)));
      const eased = progress * progress * (3 - 2 * progress);
      const opacity = 1 - eased;
      object.visible = opacity > 0.015;
      object.traverse((child) => {
        if (child.isInstancedMesh && child.userData.locationInstanceBaseMatrices) {
          let changed = false;
          const points = child.userData.locationInstancePoints;
          const ids = child.userData.locationInstanceIds;
          const baseMatrices = child.userData.locationInstanceBaseMatrices;
          const factors = child.userData.locationInstanceLodFactors;
          for (let index = 0; index < baseMatrices.length; index += 1) {
            const selected = selectedInstanceId != null && String(ids[index]) === String(selectedInstanceId);
            const factor = locationModelDetailFactor(points[index].distanceTo(state.target), radius, selected);
            if (Math.abs(factor - factors[index]) < 0.025) continue;
            baseMatrices[index].decompose(position, quaternion, scale);
            scale.multiplyScalar(factor < 0.025 ? 0 : factor);
            matrix.compose(position, quaternion, scale);
            child.setMatrixAt(index, matrix);
            factors[index] = factor;
            changed = true;
          }
          if (changed) child.instanceMatrix.needsUpdate = true;
        }
        const materials = Array.isArray(child.material) ? child.material : child.material ? [child.material] : [];
        for (const material of materials) {
          if (!material.userData?.isLocationModelMaterial) continue;
          material.transparent = opacity < 0.995;
          material.opacity = opacity;
          material.depthWrite = opacity > 0.85;
        }
      });
    }
    if (object.userData.kind === 'locations' && object.material) {
      const progress = Math.max(0, Math.min(1, (radius - 110) / 190));
      object.material.size = 4 + progress * 3;
      object.material.opacity = 0.38 + progress * 0.62;
    }
  }
}

const SPACE_LOCATION_NAME = /station|comm array|covalex|grim hex|gateway|jump point|asteroid mining|orbituary|ghost arena|ruin station|维克洛百货|通讯阵列|通信阵列|通讯矩阵|通信矩阵|空间站|星门|跳跃点|轨道讣闻|小行星采矿|竞技场/i;

function isInternalJumpPointHelper(location) {
  if (location?.uuid || String(location?.type || '').toLowerCase() !== 'unknown') return false;
  return /^jumppoint(?:locationsecurity-\d+|turrets)$/i.test(String(location?.name || '').trim());
}

function locationParentMap(objects) {
  return new Map(objects.filter((object) => object.anchorUuid).map((object) => [object.anchorUuid, object]));
}

function locationRadiusRatio(location, parentByUuid) {
  const parent = parentByUuid.get(location.bodyUuid);
  if (!parent) return null;
  if (String(parent.type).toUpperCase() === 'STAR') return Infinity;
  if (!parent.anchorPosition || !(Number(parent.radiusMeters) > 0) || !location.position) return null;
  const distance = Math.hypot(
    location.position.x - parent.anchorPosition.x,
    location.position.y - parent.anchorPosition.y,
    location.position.z - parent.anchorPosition.z,
  );
  return distance / Number(parent.radiusMeters);
}

function isOrbitalLocation(location, parentByUuid) {
  if (location.regionId != null) return true;
  const ratio = locationRadiusRatio(location, parentByUuid);
  return ratio === Infinity || (Number.isFinite(ratio) && ratio > 1.12) || SPACE_LOCATION_NAME.test(`${location.name || ''} ${location.nameZh || ''}`);
}

function locationsForBody(data, body) {
  const locations = (data.locations || []).filter((location) => !isInternalJumpPointHelper(location));
  const objects = bodyObjects(data);
  const kind = String(body?.type || '').toUpperCase();
  if (['ASTEROID_BELT', 'ASTEROID_FIELD'].includes(kind)) {
    return locations.filter((location) => String(location.regionId) === String(body.id));
  }
  const parentByUuid = locationParentMap(objects);
  if (kind === 'STAR') return locations.filter((location) => !parentByUuid.has(location.bodyUuid) || isOrbitalLocation(location, parentByUuid));
  if (!body?.anchorUuid) return [];
  return locations.filter((location) => (location.bodyUuid === body.anchorUuid || String(location.bodyId) === String(body.id))
    && !(locationRadiusRatio(location, parentByUuid) > 8));
}

function createSystemRadiusMapper(maxRadiusMeters, coreRadiusMeters) {
  const maximum = Math.max(1, Number(maxRadiusMeters) || 1);
  const core = Math.max(1, Math.min(maximum, Number(coreRadiusMeters) || maximum));
  const ratio = maximum / core;
  if (ratio <= 2) {
    const scale = 132 / maximum;
    return {
      compressed: false,
      scale,
      mapRadius: (value) => Math.max(0, Number(value) || 0) * scale,
    };
  }

  // 保留行星系统内部的相对间距，将远端跳跃点和区域按对数压缩到外圈。
  const coreDisplayRadius = 84;
  const logRange = Math.log(ratio);
  const scale = coreDisplayRadius / core;
  return {
    compressed: true,
    scale,
    mapRadius(value) {
      const radius = Math.max(0, Number(value) || 0);
      if (radius <= core) return radius * scale;
      const progress = Math.min(1, Math.log(radius / core) / logRange);
      return coreDisplayRadius + (132 - coreDisplayRadius) * progress;
    },
  };
}

function orbitPositions(data) {
  const objects = bodyObjects(data);
  const star = objects.find((object) => String(object.type).toUpperCase() === 'STAR') || objects[0];
  const starAnchor = star?.anchorPosition || { x: 0, y: 0, z: 0 };
  const rawPositions = new Map();
  const physicalTypes = new Set(['STAR', 'PLANET', 'SATELLITE', 'MOON']);
  const physical = objects.filter((object) => physicalTypes.has(String(object.type).toUpperCase()));
  const physicalAnchorUuids = new Set(physical.map((object) => object.anchorUuid).filter(Boolean));
  const parentByUuid = locationParentMap(objects);
  const spaceObjectUuids = new Set((data.celestialObjects || [])
    .filter((object) => ['MANMADE', 'JUMPPOINT'].includes(String(object.type).toUpperCase()))
    .map((object) => object.anchorUuid).filter(Boolean));
  const candidateSpaceLocations = (data.locations || []).filter((location) => {
    if (isInternalJumpPointHelper(location)) return false;
    if (!location.position || !['x', 'y', 'z'].every((axis) => Number.isFinite(Number(location.position[axis])))) return false;
    if (location.uuid && physicalAnchorUuids.has(location.uuid)) return false;
    return (location.uuid && spaceObjectUuids.has(location.uuid))
      || !parentByUuid.has(location.bodyUuid)
      || isOrbitalLocation(location, parentByUuid);
  });
  const seenSpacePositions = new Set();
  const spaceLocations = candidateSpaceLocations.filter((location) => {
    const position = location.position;
    const key = `${location.uuid || location.name}|${position.x},${position.y},${position.z}`;
    if (seenSpacePositions.has(key)) return false;
    seenSpacePositions.add(key);
    return true;
  });
  spaceLocations.sort((a, b) => Number(spaceObjectUuids.has(b.uuid)) - Number(spaceObjectUuids.has(a.uuid))
    || String(a.nameZh || a.name).localeCompare(String(b.nameZh || b.name), 'zh-CN'));
  const hasExactAnchor = (object) => object.anchorPosition
    && ['x', 'y', 'z'].every((axis) => Number.isFinite(Number(object.anchorPosition[axis])))
    && object.coordinateQuality !== 'location-proxy';
  const vectorLength = (point) => Math.hypot(point.x, point.y, point.z);
  const exactRadius = (object) => hasExactAnchor(object) ? vectorLength({
    x: object.anchorPosition.x - starAnchor.x,
    y: object.anchorPosition.y - starAnchor.y,
    z: object.anchorPosition.z - starAnchor.z,
  }) : null;
  const orbitScaleSamples = physical
    .filter((object) => object.id !== star?.id && String(object.type).toUpperCase() === 'PLANET'
      && String(object.parentId) === String(star?.id) && hasExactAnchor(object)
      && Number(object.distance) > 0)
    .map((object) => exactRadius(object) / Number(object.distance))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const middle = Math.floor(orbitScaleSamples.length / 2);
  const orbitDistanceScale = orbitScaleSamples.length
    ? (orbitScaleSamples.length % 2 ? orbitScaleSamples[middle] : (orbitScaleSamples[middle - 1] + orbitScaleSamples[middle]) / 2)
    : 15_000_000_000;
  const fallbackDistance = (object) => Number(object.distance) > 0 ? Number(object.distance) * orbitDistanceScale : 0;
  if (star) rawPositions.set(star.id, starAnchor);
  for (const object of physical) {
    if (object.id === star?.id) continue;
    if (hasExactAnchor(object)) rawPositions.set(object.id, object.anchorPosition);
  }
  const children = new Map();
  for (const object of objects) {
    const key = String(object.parentId ?? 'root');
    const list = children.get(key) || [];
    list.push(object);
    children.set(key, list);
  }
  const seededAngle = (object, index) => {
    if (Number.isFinite(Number(object.longitude))) return Number(object.longitude) * Math.PI / 180;
    return ([...String(object.id)].reduce((sum, character) => sum + character.charCodeAt(0), index * 97) % 360) * Math.PI / 180;
  };
  const fallbackPoint = (object, parentPoint, index) => {
    const kind = String(object.type).toUpperCase();
    const isRegion = ['ASTEROID_BELT', 'ASTEROID_FIELD'].includes(kind);
    const angle = seededAngle(object, index);
    const latitude = Number.isFinite(Number(object.latitude)) ? Number(object.latitude) * Math.PI / 180 : 0;
    const regionRadius = Number(object.regionRadiusMeters);
    const radiusMeters = isRegion && regionRadius > 0 ? regionRadius : fallbackDistance(object);
    const radius = radiusMeters > 0 ? radiusMeters : (kind === 'JUMPPOINT' ? 0 : 3 + (index % 4) * 1.2);
    const direction = {
      x: Math.cos(latitude) * Math.cos(angle),
      y: Math.sin(latitude),
      z: Math.cos(latitude) * Math.sin(angle),
    };
    const regionCenter = object.regionCenterPosition
      && ['x', 'y', 'z'].every((axis) => Number.isFinite(Number(object.regionCenterPosition[axis])))
      ? object.regionCenterPosition
      : parentPoint;
    const base = isRegion ? regionCenter : parentPoint;
    return {
      x: base.x + direction.x * radius,
      y: base.y + direction.y * radius,
      z: base.z + direction.z * radius,
    };
  };
  const visited = new Set(star ? [String(star.id)] : []);
  const placeChildren = (parentId, depth = 0) => {
    if (depth > objects.length) return;
    const parentPoint = rawPositions.get(parentId) || starAnchor;
    for (const [index, object] of (children.get(String(parentId ?? 'root')) || []).entries()) {
      if (visited.has(String(object.id))) continue;
      visited.add(String(object.id));
      if (!rawPositions.has(object.id)) rawPositions.set(object.id, fallbackPoint(object, parentPoint, index));
      placeChildren(object.id, depth + 1);
    }
  };
  if (star) placeChildren(star.id);
  for (const object of objects) {
    if (rawPositions.has(object.id)) continue;
    const parentPoint = rawPositions.get(object.parentId) || starAnchor;
    rawPositions.set(object.id, fallbackPoint(object, parentPoint, rawPositions.size));
  }
  const radialDistance = (point) => vectorLength({
    x: point.x - starAnchor.x,
    y: point.y - starAnchor.y,
    z: point.z - starAnchor.z,
  });
  const regionExtents = objects
    .filter((object) => ['ASTEROID_BELT', 'ASTEROID_FIELD'].includes(String(object.type).toUpperCase()))
    .map((object) => {
      const center = object.regionCenterPosition
        && ['x', 'y', 'z'].every((axis) => Number.isFinite(Number(object.regionCenterPosition[axis])))
        ? object.regionCenterPosition
        : rawPositions.get(object.parentId) || starAnchor;
      const radius = Number(object.regionRadiusMeters);
      return radialDistance(center) + (Number.isFinite(radius) && radius > 0 ? radius : 0);
    });
  const maxRadiusMeters = Math.max(1,
    ...[...rawPositions.values()].map(radialDistance),
    ...spaceLocations.map((location) => radialDistance(location.position)),
    ...regionExtents);
  const coreRadiusMeters = Math.max(1, ...objects
    .filter((object) => String(object.type).toUpperCase() === 'PLANET' && String(object.parentId) === String(star?.id))
    .map((object) => exactRadius(object) || 0));
  const radiusMapper = createSystemRadiusMapper(maxRadiusMeters, coreRadiusMeters);
  const worldScale = radiusMapper.scale;
  const project = (point) => {
    const dx = point.x - starAnchor.x;
    const dy = point.y - starAnchor.y;
    const dz = point.z - starAnchor.z;
    const radius = Math.hypot(dx, dy, dz);
    const displayRadius = radiusMapper.mapRadius(radius);
    const factor = radius > 0 ? displayRadius / radius : 0;
    return { x: dx * factor, y: dy * factor, z: dz * factor };
  };
  const positions = new Map([...rawPositions].map(([id, point]) => [id, project(point)]));
  separateSatellitePositions(objects, positions);
  return { objects, positions, star, project, worldScale, compressed: radiusMapper.compressed, spaceLocations };
}

function separateSatellitePositions(objects, positions) {
  // 系统级统一缩放会把卫星轨道压到母体内部。Pyro IV 在源数据中归类为 PLANET，但父级是 Pyro V，仍按子天体展开显示。
  const objectsById = new Map(objects.map((object) => [String(object.id), object]));
  const childrenByParent = new Map();
  for (const object of objects) {
    const parent = objectsById.get(String(object.parentId));
    if (!parent || String(parent.type).toUpperCase() === 'STAR') continue;
    const type = String(object.type).toUpperCase();
    const parentType = String(parent.type).toUpperCase();
    const isNaturalSatellite = ['SATELLITE', 'MOON'].includes(type);
    const isPlanetOrbitingPlanet = type === 'PLANET' && ['PLANET', 'SATELLITE', 'MOON'].includes(parentType);
    if (!isNaturalSatellite && !isPlanetOrbitingPlanet) continue;
    const group = childrenByParent.get(String(parent.id)) || [];
    group.push(object);
    childrenByParent.set(String(parent.id), group);
  }

  for (const [parentId, children] of childrenByParent) {
    const parent = objectsById.get(parentId);
    const parentPoint = positions.get(parent.id);
    if (!parentPoint) continue;
    const placed = [];
    for (const child of children.sort((a, b) => String(a.id).localeCompare(String(b.id)))) {
      const original = positions.get(child.id);
      if (!original) continue;
      const dx = original.x - parentPoint.x;
      const dy = original.y - parentPoint.y;
      const dz = original.z - parentPoint.z;
      const originalDistance = Math.hypot(dx, dy, dz);
      const verticalRatio = originalDistance > 0 ? Math.max(-0.95, Math.min(0.95, dz / originalDistance)) : 0;
      const horizontalRatio = Math.sqrt(1 - verticalRatio * verticalRatio);
      const startAngle = originalDistance > 0 ? Math.atan2(dy, dx) : 0;
      const minParentDistance = bodyRadius(parent) + bodyRadius(child) + 1.1;
      let distance = Math.max(originalDistance, minParentDistance);
      let chosen = null;

      for (let radiusAttempt = 0; radiusAttempt < 8 && !chosen; radiusAttempt += 1) {
        for (let step = 0; step <= 30 && !chosen; step += 1) {
          const offsets = step === 0 ? [0] : [step * Math.PI / 30, -step * Math.PI / 30];
          for (const offset of offsets) {
            const angle = startAngle + offset;
            const candidate = {
              x: parentPoint.x + Math.cos(angle) * distance * horizontalRatio,
              y: parentPoint.y + Math.sin(angle) * distance * horizontalRatio,
              z: parentPoint.z + distance * verticalRatio,
            };
            const clearsSiblings = placed.every((entry) => Math.hypot(
              candidate.x - entry.point.x,
              candidate.y - entry.point.y,
              candidate.z - entry.point.z,
            ) >= bodyRadius(child) + bodyRadius(entry.object) + 0.8);
            if (clearsSiblings) { chosen = candidate; break; }
          }
        }
        if (!chosen) distance += bodyRadius(child) * 0.6 + 0.8;
      }

      const point = chosen || {
        x: parentPoint.x + Math.cos(startAngle) * distance * horizontalRatio,
        y: parentPoint.y + Math.sin(startAngle) * distance * horizontalRatio,
        z: parentPoint.z + distance * verticalRatio,
      };
      positions.set(child.id, point);
      placed.push({ object: child, point });
    }
  }
}

function createPlanetTexture(state, object) {
  const THREE = state.THREE;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const palette = APPEARANCE_PALETTES[object.appearance] || APPEARANCE_PALETTES.DEFAULT;
  let seed = Number(object.id) || 1729;
  const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const colors = palette.map((value) => [1, 3, 5].map((offset) => parseInt(value.slice(offset, offset + 2), 16)));
  const noiseGrid = (columns, rows) => Array.from({ length: rows }, () => Array.from({ length: columns }, random));
  const fields = [noiseGrid(18, 10), noiseGrid(43, 23), noiseGrid(97, 49)];
  const sampleField = (field, x, y) => {
    const rows = field.length;
    const columns = field[0].length;
    const px = x * columns;
    const py = y * (rows - 1);
    const x0 = Math.floor(px) % columns;
    const x1 = (x0 + 1) % columns;
    const y0 = Math.min(rows - 1, Math.floor(py));
    const y1 = Math.min(rows - 1, y0 + 1);
    const fx = px - Math.floor(px);
    const fy = py - y0;
    const top = field[y0][x0] * (1 - fx) + field[y0][x1] * fx;
    const bottom = field[y1][x0] * (1 - fx) + field[y1][x1] * fx;
    return top * (1 - fy) + bottom * fy;
  };
  const image = context.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y += 1) {
    const v = y / canvas.height;
    for (let x = 0; x < canvas.width; x += 1) {
      const u = x / canvas.width;
      const broad = sampleField(fields[0], u, v);
      const detail = sampleField(fields[1], u, v);
      const fine = sampleField(fields[2], u, v);
      let terrain = broad * 0.67 + detail * 0.24 + fine * 0.09;
      if (object.appearance === 'PLANET_GAS') terrain = broad * 0.5 + detail * 0.38 + fine * 0.12 + Math.sin(v * Math.PI * 38 + broad * 5) * 0.12;
      const blend = Math.max(0, Math.min(1, (terrain - 0.34) / 0.38));
      const low = blend < 0.5 ? colors[0] : colors[1];
      const high = blend < 0.5 ? colors[1] : colors[2];
      const amount = blend < 0.5 ? blend * 2 : (blend - 0.5) * 2;
      const shade = 0.72 + broad * 0.32 + (detail - 0.5) * 0.11;
      const offset = (y * canvas.width + x) * 4;
      image.data[offset] = Math.max(0, Math.min(255, (low[0] * (1 - amount) + high[0] * amount) * shade));
      image.data[offset + 1] = Math.max(0, Math.min(255, (low[1] * (1 - amount) + high[1] * amount) * shade));
      image.data[offset + 2] = Math.max(0, Math.min(255, (low[2] * (1 - amount) + high[2] * amount) * shade));
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  if (object.appearance === 'PLANET_GAS') {
    for (let band = 0; band < 27; band += 1) {
      const y = band * 10 + random() * 6;
      context.fillStyle = `${palette[Math.floor(random() * palette.length)]}${Math.floor(15 + random() * 31).toString(16).padStart(2, '0')}`;
      context.beginPath();
      context.moveTo(0, y);
      context.bezierCurveTo(120, y - 12 + random() * 24, 340, y + 12 - random() * 22, 512, y + random() * 7);
      context.lineTo(512, y + 4 + random() * 7);
      context.bezierCurveTo(330, y + 8 + random() * 14, 160, y - 8 + random() * 16, 0, y + 8);
      context.closePath(); context.fill();
    }
    context.fillStyle = 'rgba(225,191,145,.55)';
    context.beginPath(); context.ellipse(340, 138, 36, 13, -0.1, 0, Math.PI * 2); context.fill();
  } else {
    for (let patch = 0; patch < 38; patch += 1) {
      const color = palette[Math.floor(random() * palette.length)];
      context.fillStyle = `${color}${Math.floor(10 + random() * 18).toString(16).padStart(2, '0')}`;
      context.beginPath();
      context.ellipse(random() * 512, random() * 256, 9 + random() * 58, 5 + random() * 24, random() * Math.PI, 0, Math.PI * 2);
      context.fill();
    }
    const pole = context.createLinearGradient(0, 0, 0, 256);
    pole.addColorStop(0, 'rgba(225,244,247,.30)');
    pole.addColorStop(.15, 'rgba(225,244,247,0)');
    pole.addColorStop(.85, 'rgba(225,244,247,0)');
    pole.addColorStop(1, 'rgba(225,244,247,.28)');
    context.fillStyle = pole;
    context.fillRect(0, 0, 512, 256);
  }
  for (let streak = 0; streak < 1500; streak += 1) {
    const alpha = (0.025 + random() * 0.09).toFixed(3);
    context.fillStyle = `rgba(240,250,255,${alpha})`;
    context.fillRect(random() * canvas.width, random() * canvas.height, 1 + random() * 3, 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace || texture.colorSpace;
  return texture;
}

function bodyRadius(object) {
  const type = String(object.type).toUpperCase();
  const radiusMeters = Number(object.radiusMeters);
  if (type === 'STAR') {
    return Number.isFinite(radiusMeters) && radiusMeters > 0
      ? Math.max(6.4, Math.min(8.2, 5.6 + Math.sqrt(radiusMeters / 696_000_000) * 1.8))
      : 7.2;
  }
  if (Number.isFinite(radiusMeters) && radiusMeters > 0) {
    return Math.max(0.85, Math.min(5.8, 0.55 + Math.sqrt(radiusMeters / 1_000_000) * 0.8));
  }
  return type === 'SATELLITE' || type === 'MOON' ? 0.95 : 1.5;
}

function addRegionOrbit(state, object, center, position) {
  const THREE = state.THREE;
  const radius = Math.max(8, Math.hypot(position.x - center.x, position.y - center.y, position.z - center.z));
  const color = String(object.type).toUpperCase() === 'ASTEROID_BELT' ? 0x8de5ce : 0xf0c56d;
  const points = [];
  for (let step = 0; step < 180; step += 1) {
    const angle = step / 180 * Math.PI * 2;
    points.push(new THREE.Vector3(center.x + Math.cos(angle) * radius, center.y + Math.sin(angle) * radius, center.z));
  }
  const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.24, depthWrite: false }));
  ring.userData.kind = 'celestial';
  ring.userData.value = object;
  state.mapGroup.add(ring);
  state.hitTargets.push(ring);
}

function addCelestialSphere(state, object, position, radius) {
  const THREE = state.THREE;
  const group = new THREE.Group();
  group.position.set(position.x, position.y, position.z);
  const isStar = String(object.type).toUpperCase() === 'STAR';
  const material = new THREE.MeshStandardMaterial({
    map: isStar ? null : createPlanetTexture(state, object),
    color: isStar ? 0xffd98b : 0xffffff,
    emissive: isStar ? 0xff8c38 : 0x08121a,
    emissiveIntensity: isStar ? 1.2 : 0.11,
    roughness: isStar ? 0.48 : 0.91,
    metalness: 0.015,
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 40, 28), material);
  sphere.userData.kind = 'celestial';
  sphere.userData.value = object;
  group.add(sphere);
  if (!isStar) {
    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.035, 36, 24),
      new THREE.MeshBasicMaterial({ color: object.appearance === 'PLANET_BLUE' ? 0x5fcef4 : 0x74c4d7, transparent: true, opacity: 0.075, side: THREE.BackSide, depthWrite: false }),
    );
    atmosphere.userData.background = true;
    group.add(atmosphere);
  }
  if (isStar) {
    material.emissiveIntensity = 0.72;
  }
  group.userData.background = false;
  state.mapGroup.add(group);
  state.hitTargets.push(sphere);
  if (isStar) state.bodyRotation = sphere;
  return group;
}

function drawHierarchyLines(state, objects, positions) {
  const THREE = state.THREE;
  const vertices = [];
  for (const object of objects) {
    if (['ASTEROID_BELT', 'ASTEROID_FIELD'].includes(String(object.type).toUpperCase())) continue;
    const child = positions.get(object.id);
    const parent = positions.get(object.parentId);
    if (!child || !parent) continue;
    vertices.push(parent.x, parent.y, parent.z, child.x, child.y, child.z);
  }
  if (!vertices.length) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  state.mapGroup.add(new THREE.LineSegments(geometry, new THREE.LineDashedMaterial({ color: 0x70c4d7, transparent: true, opacity: 0.31, dashSize: 1.8, gapSize: 2.5, depthWrite: false })));
  state.mapGroup.children.at(-1).computeLineDistances?.();
}

function drawBodyLocations(state) {
  if (!state.selectedBody) {
    state.selectedBody = bodyObjects(state.systemData).find((object) => object.type === 'PLANET' && object.anchorUuid)
      || bodyObjects(state.systemData).find((object) => object.anchorUuid) || null;
  }
  const body = state.selectedBody;
  const pickerWrap = state.root.querySelector('[data-body-select-wrap]');
  const picker = state.root.querySelector('[data-body-select]');
  pickerWrap.hidden = false;
  const objects = bodyObjects(state.systemData);
  picker.innerHTML = objects.filter((object) => object.anchorUuid || Number.isFinite(object.regionRadiusMeters))
    .map((object) => `<option value="${escapeHtml(object.id)}">${escapeHtml(String(object.type).toUpperCase() === 'STAR' ? `${titleForSystem(state.systemData.system)} · 星系太空地点` : `${object.nameZh || object.name} · ${BODY_TRANSLATIONS[String(object.type).toUpperCase()] || '天体'}`)}</option>`).join('');
  if (body) picker.value = String(body.id);
  if (!body) {
    state.root.querySelector('[data-precision-note]').textContent = '该星系暂时没有可定位的行星坐标';
    state.root.querySelector('[data-no-data]').hidden = false;
    return;
  }
  const THREE = state.THREE;
  const kind = String(body.type).toUpperCase();
  const isRegion = ['ASTEROID_BELT', 'ASTEROID_FIELD'].includes(kind);
  const isStar = kind === 'STAR';
  const centerObject = isStar || isRegion
    ? objects.find((object) => String(object.type).toUpperCase() === 'STAR')
    : body;
  const center = centerObject?.anchorPosition || { x: 0, y: 0, z: 0 };
  const worldLocations = state.systemData.locations || [];
  const parentByUuid = locationParentMap(objects);
  const locations = locationsForBody(state.systemData, body);
  const surfaceBody = !isStar && !isRegion;
  const relevantObjects = isStar ? objects.filter((object) => object.anchorPosition) : [];
  const maxWorldRadius = Math.max(1,
    Number(body.radiusMeters) || 0,
    Number(body.regionRadiusMeters) || 0,
    ...locations.map((location) => Math.hypot((location.position?.x || 0) - center.x, (location.position?.y || 0) - center.y, (location.position?.z || 0) - center.z)),
    ...relevantObjects.map((object) => Math.hypot(object.anchorPosition.x - center.x, object.anchorPosition.y - center.y, object.anchorPosition.z - center.z)));
  const worldScale = 126 / maxWorldRadius;
  const projectWorldPosition = (position) => ({
    x: ((position?.x || 0) - center.x) * worldScale,
    y: ((position?.y || 0) - center.y) * worldScale,
    z: ((position?.z || 0) - center.z) * worldScale,
  });
  const bodyPosition = { x: 0, y: 0, z: 0 };
  const mappedCelestialPoints = new Map([[body.id, bodyPosition]]);
  if (surfaceBody) {
    addCelestialSphere(state, { ...body, appearance: body.appearance || 'DEFAULT' }, bodyPosition, 55);
  } else {
    const star = objects.find((object) => String(object.type).toUpperCase() === 'STAR');
    if (star) {
      addCelestialSphere(state, { ...star, appearance: 'DEFAULT' }, bodyPosition, 10);
      if (!isStar) addNameLabel(state, star.nameZh || star.name, bodyPosition, 'celestial', star);
    }
    if (isStar) {
      for (const object of objects) {
        const objectKind = String(object.type).toUpperCase();
        if (objectKind === 'STAR' || !object.anchorPosition) continue;
        const point = projectWorldPosition(object.anchorPosition);
        mappedCelestialPoints.set(object.id, point);
        addCelestialSphere(state, { ...object, appearance: object.appearance || 'DEFAULT' }, point, bodyRadius(object) * 0.5);
        addNameLabel(state, object.nameZh || object.name, point, 'celestial', object);
        const line = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(bodyPosition.x, bodyPosition.y, bodyPosition.z),
          new THREE.Vector3(point.x, point.y, point.z),
        ]);
        state.mapGroup.add(new THREE.Line(line, new THREE.LineBasicMaterial({ color: 0x46788a, transparent: true, opacity: 0.22, depthWrite: false })));
      }
    } else {
      const radius = Math.max(5, Number(body.regionRadiusMeters) * worldScale);
      const color = kind === 'ASTEROID_BELT' ? 0x8de5ce : 0xf0c56d;
      const ringPoints = [];
      for (let step = 0; step < 200; step += 1) {
        const angle = step / 200 * Math.PI * 2;
        ringPoints.push(new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, 0));
      }
      state.mapGroup.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ringPoints),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false })));
    }
  }
  const positions = [];
  const colors = [];
  const mapped = [];
  const visibleLocations = [];
  for (let index = 0; index < locations.length; index += 1) {
    const location = locations[index];
    let point;
    if (surfaceBody && !isOrbitalLocation(location, parentByUuid)) {
      const anchor = body.anchorPosition;
      const dx = (location.position?.x || 0) - (anchor?.x || 0);
      const dy = (location.position?.y || 0) - (anchor?.y || 0);
      const dz = (location.position?.z || 0) - (anchor?.z || 0);
      const length = Math.hypot(dx, dy, dz);
      if (length < 1) {
        if (body.coordinateQuality !== 'location-proxy' || location.uuid !== body.anchorUuid) continue;
        point = { x: 0, y: 0, z: 55.12 };
      } else point = { x: dx / length * 55.12, y: dy / length * 55.12, z: dz / length * 55.12 };
    } else {
      point = projectWorldPosition(location.position);
    }
    visibleLocations.push(location);
    mapped.push(point);
    addNameLabel(state, location.nameZh || location.name, point, 'location', location);
    positions.push(point.x, point.y, point.z);
    const color = encodeColor(THREE, location.hidden ? 0x8c9ba3 : locationColor(location.type));
    colors.push(color.r, color.g, color.b);
  }
  addLocationModelInstances(state, visibleLocations, mapped, surfaceBody);
  const noData = state.root.querySelector('[data-no-data]');
  noData.hidden = visibleLocations.length > 0;
  if (!visibleLocations.length) {
    const bodyName = body.nameZh || body.name;
    state.root.querySelector('[data-no-data-title]').textContent = surfaceBody ? `${bodyName} 暂无可定位地点` : '暂无可定位地点';
    state.root.querySelector('[data-no-data-copy]').textContent = surfaceBody
      ? `当前星图快照没有提供「${bodyName}」的地表地点坐标。这里留空表示缺少可用地点数据，不代表加载失败，页面也不会虚构地点。`
      : '当前星图快照没有提供这个范围的可定位地点坐标。';
  }
  addNameLabel(state, body.nameZh || body.name, bodyPosition, 'celestial', body);
  if (visibleLocations.length) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const markers = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.98 }));
    markers.userData.kind = 'locations';
    markers.userData.values = visibleLocations;
    markers.userData.positions = mapped;
    state.mapGroup.add(markers);
    state.hitTargets.push(markers);
  }
  state.locationPointIndex = new Map(visibleLocations.map((location, index) => [location.instanceId, mapped[index]]));
  state.locationLayerPoints = mapped;
  state.celestialPointIndex = mappedCelestialPoints;
  const childBodies = objects.filter((entry) => String(entry.parentId) === String(body.id));
  const viewLabel = surfaceBody ? '表面与近轨道地点' : isRegion ? '区域内地点' : '星系太空地点';
  const precision = surfaceBody ? '地表地点贴合天体表面，轨道设施使用 API 世界坐标' : isRegion ? '按 API 世界坐标映射到小行星带' : '汇总星系内太空地点并按 API 世界坐标定位';
  state.root.querySelector('[data-precision-note]').textContent = `${visibleLocations.length.toLocaleString('zh-CN')} 条地点 · ${childBodies.length} 个下级天体 · ${precision}`;
  state.root.querySelector('[data-legend]').innerHTML = surfaceBody
    ? `<span><i class="location"></i>表面地点</span><span><i class="station"></i>空间站与城市</span><span><i class="moon"></i>特殊记录</span><span><i class="model"></i>设施立体示意</span>`
    : `<span><i class="star"></i>恒星系中心</span><span><i class="planet"></i>天体锚点</span><span><i class="location"></i>${isRegion ? '区域地点' : '空间地点'}</span><span><i class="model"></i>设施立体示意</span>`;
  state.root.querySelector('[data-list-kicker]').textContent = `${body.nameZh || body.name} · ${viewLabel}`;
  state.root.querySelector('[data-list-count]').textContent = visibleLocations.length.toLocaleString('zh-CN');
  state.root.querySelector('[data-list-foot]').textContent = visibleLocations.length
    ? '点击地点可放大定位，并查看所属天体、区域与坐标'
    : surfaceBody
      ? '当前星图快照未提供该天体的地表地点坐标。空白不是加载失败，也不代表没有地表内容。'
      : '当前星图快照未提供此范围的可定位地点坐标。';
  if (state.selectedItem?.instanceId) {
    const point = state.locationPointIndex.get(state.selectedItem.instanceId);
    if (point) makeMarker(state, point, 0xffd477);
  }
  focusCamera(state, bodyPosition, surfaceBody ? 150 : isRegion ? Math.min(175, Math.max(90, Number(body.regionRadiusMeters) * worldScale * 1.45)) : 240, false);
  renderSystemList(state);
}

function drawSystem(state) {
  if (!state.renderer || !state.systemData) return;
  clearMap(state);
  const THREE = state.THREE;
  const data = state.systemData;
  const note = state.root.querySelector('[data-precision-note]');
  state.root.querySelector('[data-subview]').hidden = false;
  state.root.querySelectorAll('[data-mode]').forEach((button) => button.classList.toggle('is-active', button.dataset.mode === state.subview));
  if (state.subview === 'locations') {
    state.root.querySelector('[data-back-system]').hidden = false;
    drawBodyLocations(state);
    note.textContent ||= '按天体筛选地表地点';
  } else {
    state.root.querySelector('[data-no-data]').hidden = true;
    state.root.querySelector('[data-body-select-wrap]').hidden = true;
    state.root.querySelector('[data-back-system]').hidden = true;
    const { objects, positions, star, project, compressed, spaceLocations } = orbitPositions(data);
    state.bodyPointIndex = positions;
    state.systemOrbitPositions = positions;
    state.celestialPointIndex = positions;
    state.orbitSpaceLocations = spaceLocations;
    state.systemProjection = project;
    const orbitGroups = new Map();
    for (const object of objects) {
      if (['ASTEROID_BELT', 'ASTEROID_FIELD'].includes(String(object.type).toUpperCase())) continue;
      if (object.id === star?.id) continue;
      const parent = objects.find((entry) => entry.id === object.parentId);
      const point = positions.get(object.id);
      const parentPoint = positions.get(object.parentId);
      if (!point || !parentPoint || !parent) continue;
      const distance = Math.hypot(point.x - parentPoint.x, point.y - parentPoint.y, point.z - parentPoint.z);
      const key = `${parent.id}:${distance.toFixed(1)}`;
      if (!orbitGroups.has(key)) orbitGroups.set(key, { center: parentPoint, distance, parent });
    }
    for (const { center, distance } of orbitGroups.values()) {
      if (distance < 12 || distance > 180) continue;
      const ring = [];
      for (let step = 0; step <= 160; step += 1) {
        const angle = step / 160 * Math.PI * 2;
        ring.push(center.x + Math.cos(angle) * distance, center.y + Math.sin(angle) * distance, center.z);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(ring, 3));
      state.mapGroup.add(new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0x426c80, transparent: true, opacity: 0.12, depthWrite: false })));
    }
    drawHierarchyLines(state, objects, positions);
    for (const object of objects) {
      const kind = String(object.type).toUpperCase();
      if (['ASTEROID_BELT', 'ASTEROID_FIELD'].includes(kind)) {
         addRegionOrbit(state, object, object.regionCenterPosition
           ? project(object.regionCenterPosition)
           : positions.get(object.parentId) || { x: 0, y: 0, z: 0 }, positions.get(object.id));
      } else addCelestialSphere(state, object, positions.get(object.id), bodyRadius(object));
      addNameLabel(state, object.nameZh || object.name, positions.get(object.id), 'celestial', object);
    }
    const mappedSpaceLocations = spaceLocations.map((location) => ({ location, point: project(location.position) }));
    addLocationModelInstances(state,
      mappedSpaceLocations.map(({ location }) => location),
      mappedSpaceLocations.map(({ point }) => point),
      false);
    const markerPositions = [];
    const markerColors = [];
    for (const { location, point } of mappedSpaceLocations) {
      addNameLabel(state, location.nameZh || location.name, point, 'location', location);
      markerPositions.push(point.x, point.y, point.z);
      const color = new THREE.Color(location.hidden ? 0x8c9ba3 : locationColor(location.type));
      markerColors.push(color.r, color.g, color.b);
    }
    if (mappedSpaceLocations.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(markerPositions, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(markerColors, 3));
      const markers = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.96 }));
      markers.userData.kind = 'locations';
      markers.userData.values = mappedSpaceLocations.map(({ location }) => location);
      markers.userData.positions = mappedSpaceLocations.map(({ point }) => point);
      state.mapGroup.add(markers);
      state.hitTargets.push(markers);
    }
    state.locationPointIndex = new Map(mappedSpaceLocations.map(({ location, point }) => [location.instanceId, point]));
    if (state.selectedItem?.id != null) {
      const point = positions.get(state.selectedItem.id);
      if (point) makeMarker(state, point, 0xffd477);
    }
    note.textContent = `${compressed ? '远端空域按比例压缩显示；保留天体方位与远近顺序' : '天体和地点按统一比例显示'}，航程估算始终使用原始坐标。卫星间距为便于辨认作展示展开。`;
    state.root.querySelector('[data-legend]').innerHTML = `<span><i class="star"></i>恒星</span><span><i class="planet"></i>行星</span><span><i class="moon"></i>卫星</span><span><i class="location"></i>空间站、跳跃点与其他太空地点</span><span><i class="orbit"></i>天体轨道</span><span><i class="model"></i>设施立体示意</span>`;
    state.root.querySelector('[data-list-kicker]').textContent = `${titleForSystem(data.system)} · 天体结构`;
    state.root.querySelector('[data-list-count]').textContent = objects.length.toLocaleString('zh-CN');
    state.root.querySelector('[data-list-foot]').textContent = data.system.code === 'PYRO'
      ? 'RMB 是 Remote Mining Base（远程采矿基地）的缩写，数据说明其隶属焰火联合且已停运。KYUS 等是地点编号，HJS/KKE-数字为小行星群编号。'
      : '已标出有坐标的太空地点；点击定位，未提供坐标的设施会列在列表末尾';
    renderSystemList(state);
    state.systemFitRadius = systemViewFitRadius(state);
    if (state.selectedItem?.id != null) focusCamera(state, positions.get(state.selectedItem.id) || { x: 0, y: 0, z: 0 }, 105, false);
    else focusCamera(state, { x: 0, y: 0, z: 0 }, state.systemFitRadius, false);
  }
  updateSceneHead(state);
  drawNameLabels(state);
}

function updateSceneHead(state) {
  const title = state.view === 'galaxy' ? '开放星系总览'
    : state.subview === 'locations' && state.selectedBody
      ? `${state.selectedBody.nameZh || state.selectedBody.name} · ${['ASTEROID_BELT', 'ASTEROID_FIELD'].includes(String(state.selectedBody.type).toUpperCase()) ? '区域地点' : String(state.selectedBody.type).toUpperCase() === 'STAR' ? '星系空间地点' : '天体表面地点'}`
      : `${titleForSystem(state.selectedSystem)} · 恒星与行星`;
  state.root.querySelector('[data-scene-title]').textContent = title;
  state.root.querySelector('[data-scene-eyebrow]').textContent = state.view === 'galaxy' ? 'OPEN STAR SYSTEMS' : state.subview === 'locations' ? 'CELESTIAL & REGION LOCATIONS' : 'CELESTIAL HIERARCHY';
  state.root.querySelectorAll('[data-view]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.view === state.view);
    button.disabled = button.dataset.view === 'system' && !state.selectedSystem;
  });
  const backLevelButton = state.root.querySelector('[data-back-level]');
  if (backLevelButton) backLevelButton.hidden = state.view !== 'system';
  state.root.querySelector('[data-subview]').hidden = state.view !== 'system';
}

function setStatus(state, text, error = false) {
  if (!state.sceneStatus) return;
  state.sceneStatus.textContent = text;
  state.sceneStatus.classList.toggle('is-error', error);
  state.sceneStatus.classList.toggle('is-hidden', !error && Boolean(state.renderer && state.galaxy));
}

function systemsByCode(state) {
  return new Map((state.galaxy?.systems || []).map((system) => [system.code, system]));
}

function hasRoutePosition(position) {
  return Boolean(position && ['x', 'y', 'z'].every((axis) => Number.isFinite(Number(position[axis]))));
}

function routePointSignature(point) {
  const position = point.position;
  return `${point.system}|${normalizeText(point.name)}|${[position.x, position.y, position.z].map((value) => Math.round(Number(value) / 1000)).join(':')}`;
}

function createRoutePointOptions(systemData, locations, systemCode, systemMeta = {}) {
  const objects = systemData.celestialObjects || [];
  const objectsById = new Map(objects.map((item) => [String(item.id), item]));
  const systemTitle = titleForSystem({ code: systemCode, ...systemMeta });
  const points = [];
  for (const item of objects) {
    if (!hasRoutePosition(item.anchorPosition)) continue;
    const name = item.nameZh || item.name || item.code;
    const parent = objectsById.get(String(item.parentId));
    const isStar = String(item.type).toUpperCase() === 'STAR';
    points.push({
      id: `celestial:${item.id}`,
      system: systemCode,
      name,
      englishName: item.name || item.code,
      type: BODY_TRANSLATIONS[String(item.type).toUpperCase()] || '天体',
      context: parent ? (parent.nameZh || parent.name) : SYSTEM_LABELS[systemCode] || systemCode,
      position: item.anchorPosition,
      aliases: [name, item.name, item.code, ...(isStar ? [systemTitle, systemMeta.name, systemCode] : [])].filter(Boolean),
    });
  }
  for (const item of locations) {
    if (isInternalJumpPointHelper(item) || item.system !== systemCode || item.hidden || item.qtValid === false || !hasRoutePosition(item.position)) continue;
    const name = item.nameZh || item.name;
    points.push({
      id: `location:${item.instanceId}`,
      system: systemCode,
      name,
      englishName: item.name,
      type: locationTypeName(item.type),
      context: item.regionNameZh || item.bodyNameZh || item.parentNameZh || SYSTEM_LABELS[systemCode] || systemCode,
      position: item.position,
      aliases: [name, item.name, item.instanceId].filter(Boolean),
    });
  }
  const deduplicated = [...new Map(points.map((point) => [routePointSignature(point), point])).values()]
    .sort((first, second) => first.name.localeCompare(second.name, 'zh-CN') || first.type.localeCompare(second.type, 'zh-CN'));
  const counts = new Map();
  for (const point of deduplicated) {
    const key = `${point.system}|${normalizeText(point.name)}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return deduplicated.map((point, index) => ({
    ...point,
    label: `${point.name} · ${systemTitle} · ${point.type} · ${point.context}${counts.get(`${point.system}|${normalizeText(point.name)}`) > 1 ? ` · ${index + 1}` : ''}`,
  }));
}

async function loadRoutePointOptions(state) {
  const output = state.root.querySelector('[data-route-result]');
  if (state.routeCatalogReady) return true;
  if (state.routeCatalogPromise) return state.routeCatalogPromise;
  output.textContent = '正在载入各星系坐标与量子驱动器…';
  const promise = Promise.all([
    Promise.all(state.galaxy.systems.map((system) => getSystemData(state, system.code))),
    ensureLocationIndex(state, { quiet: true }),
    loadRouteDrives(state),
  ])
    .then(([systemDataList, locations]) => {
      const bySystem = new Map(state.galaxy.systems.map((system, index) => [system.code, systemDataList[index]]));
      const systemOrder = new Map(state.galaxy.systems.map((system, index) => [system.code, index]));
      const typeOrder = { 恒星: 0, 行星: 1, 卫星: 2, 小行星: 3, 跳跃点: 4 };
      const points = state.galaxy.systems.flatMap((system) => createRoutePointOptions(
        bySystem.get(system.code), locations, system.code, system,
      )).sort((first, second) => (typeOrder[first.type] ?? 5) - (typeOrder[second.type] ?? 5)
        || (systemOrder.get(first.system) ?? 99) - (systemOrder.get(second.system) ?? 99)
        || first.name.localeCompare(second.name, 'zh-CN'));
      state.routeSystemData = bySystem;
      state.routePoints = new Map(points.map((point) => [point.label, point]));
      state.routePointList = points;
      state.routeCatalogReady = true;
      output.textContent = `已载入 ${points.length.toLocaleString('zh-CN')} 个地点和 ${state.routeDrives.length} 款驱动器，支持跨星系路线`;
      return true;
    })
    .catch((error) => {
      output.textContent = `路线数据载入失败：${error.message}`;
      return false;
    })
    .finally(() => { if (state.routeCatalogPromise === promise) state.routeCatalogPromise = null; });
  state.routeCatalogPromise = promise;
  return state.routeCatalogPromise;
}

function resolveRoutePoint(input, points) {
  const query = normalizeText(input);
  if (!query) return { point: null, matches: [] };
  const exactLabels = points.filter((point) => normalizeText(point.label) === query);
  if (exactLabels.length === 1) return { point: exactLabels[0], matches: exactLabels };
  const exactAliases = points.filter((point) => (point.aliases || []).some((alias) => normalizeText(alias) === query));
  if (exactAliases.length === 1) return { point: exactAliases[0], matches: exactAliases };
  if (exactAliases.length > 1) return { point: null, matches: exactAliases };
  if (query.length < 2) return { point: null, matches: [] };
  const partial = points.filter((point) => normalizeText(point.label).includes(query)
    || (point.aliases || []).some((alias) => normalizeText(alias).includes(query)));
  return partial.length === 1 ? { point: partial[0], matches: partial } : { point: null, matches: partial.slice(0, 8) };
}

function routeDriveDisplay(drive) {
  return `${drive.nameZh || drive.name}（${drive.name}） · S${drive.size}`;
}

function resolveRouteDrive(input, drives) {
  const query = normalizeText(input);
  if (!query) return { drive: null, index: -1, matches: [] };
  const matches = drives.map((drive, index) => ({ drive, index, aliases: [drive.nameZh, drive.name, routeDriveDisplay(drive)] }))
    .filter(({ aliases }) => aliases.some((alias) => normalizeText(alias).includes(query)));
  const exact = matches.filter(({ aliases }) => aliases.some((alias) => normalizeText(alias) === query));
  if (exact.length === 1) return { ...exact[0], matches: exact };
  if (exact.length > 1) return { drive: null, index: -1, matches: exact };
  return matches.length === 1 ? { ...matches[0], matches } : { drive: null, index: -1, matches: matches.slice(0, 8) };
}

function getRoutePickerMatches(state, type, query) {
  const normalized = normalizeText(query);
  const source = type === 'drive'
    ? state.routeDrives.map((drive, index) => ({ index, drive }))
    : state.routePointList.map((point, index) => ({ index, point }));
  const matches = source.map((entry) => {
    const fields = type === 'drive'
      ? [entry.drive.nameZh, entry.drive.name, entry.drive.manufacturer, `S${entry.drive.size}`, `G${entry.drive.grade}`, String(entry.drive.fuelScuPerGm)]
      : [entry.point.name, entry.point.englishName, entry.point.label, entry.point.context, SYSTEM_LABELS[entry.point.system], entry.point.system, ...(entry.point.aliases || [])];
    const normalizedFields = fields.filter(Boolean).map(normalizeText);
    if (normalized && !normalizedFields.some((field) => field.includes(normalized))) return null;
    const rank = !normalized ? 0
      : normalizedFields.some((field) => field === normalized) ? 0
        : normalizedFields.some((field) => field.startsWith(normalized)) ? 1 : 2;
    return { ...entry, rank };
  }).filter(Boolean);
  matches.sort((first, second) => first.rank - second.rank || first.index - second.index);
  return matches;
}

function renderRoutePicker(state, type, query = '') {
  const input = state.root.querySelector(`[data-route-picker-input="${type}"]`);
  const list = state.root.querySelector(`[data-route-options="${type}"]`);
  if (!input || !list || !state.routeCatalogReady) return;
  const matches = getRoutePickerMatches(state, type, query);
  const visible = matches;
  const cursor = Number.isInteger(state.routePickerCursor[type]) ? state.routePickerCursor[type] : -1;
  const rows = visible.map((entry, visibleIndex) => {
    if (type === 'drive') {
      const drive = entry.drive;
      return `<button type="button" class="starmap-route-option" id="starmap-route-option-${type}-${visibleIndex}" role="option" aria-selected="${visibleIndex === cursor}" data-route-picker-option data-picker-type="drive" data-option-index="${entry.index}"><span><strong>${escapeHtml(drive.nameZh || drive.name)} <small>（${escapeHtml(drive.name)}）</small></strong><small>S${escapeHtml(drive.size)} · G${escapeHtml(drive.grade)} · ${Number(drive.fuelScuPerGm).toFixed(5)} SCU/Gm${drive.manufacturer ? ` · ${escapeHtml(drive.manufacturer)}` : ''}</small></span></button>`;
    }
    const point = entry.point;
    return `<button type="button" class="starmap-route-option" id="starmap-route-option-${type}-${visibleIndex}" role="option" aria-selected="${visibleIndex === cursor}" data-route-picker-option data-picker-type="${type}" data-option-index="${entry.index}"><span><strong>${escapeHtml(point.name)}</strong><small>${escapeHtml(SYSTEM_LABELS[point.system] || point.system)} · ${escapeHtml(point.type)} · ${escapeHtml(point.context)}${point.englishName ? ` · ${escapeHtml(point.englishName)}` : ''}</small></span></button>`;
  }).join('');
  const summary = matches.length ? `<div class="starmap-route-options-count">共 ${matches.length.toLocaleString('zh-CN')} 个结果</div>` : '';
  list.innerHTML = matches.length ? `${summary}${rows}` : '<div class="starmap-route-options-empty">没有匹配结果，试试中文名或英文名</div>';
  list.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  if (cursor >= 0) input.setAttribute('aria-activedescendant', `starmap-route-option-${type}-${cursor}`);
  else input.removeAttribute('aria-activedescendant');
}

function closeRoutePicker(state, type) {
  const input = state.root.querySelector(`[data-route-picker-input="${type}"]`);
  const list = state.root.querySelector(`[data-route-options="${type}"]`);
  if (list) list.hidden = true;
  input?.setAttribute('aria-expanded', 'false');
  input?.removeAttribute('aria-activedescendant');
  state.routePickerCursor[type] = -1;
}

function updateRouteClearButton(state, type) {
  const input = type === 'fuel'
    ? state.root.querySelector('[data-route-fuel]')
    : state.root.querySelector(`[data-route-picker-input="${type}"]`);
  const button = state.root.querySelector(`[data-route-clear-field="${type}"]`);
  if (button) button.disabled = !String(input?.value || '').trim();
}

function setRoutePrompt(state) {
  state.root.querySelector('[data-route-result]').textContent = '输入或选择起点、终点，再选择量子驱动器或手动填写耗油率';
}

function clearRouteField(state, type) {
  if (type === 'fuel') {
    const fuelInput = state.root.querySelector('[data-route-fuel]');
    const driveInput = state.root.querySelector('[data-route-picker-input="drive"]');
    fuelInput.value = '';
    driveInput.value = '';
    driveInput.dataset.driveIndex = '';
    closeRoutePicker(state, 'drive');
    updateRouteClearButton(state, 'drive');
    updateRouteClearButton(state, 'fuel');
    fuelInput.focus();
  } else {
    const input = state.root.querySelector(`[data-route-picker-input="${type}"]`);
    if (!input) return;
    input.value = '';
    if (type === 'drive') {
      input.dataset.driveIndex = '';
      state.root.querySelector('[data-route-fuel]').value = '';
      updateRouteClearButton(state, 'fuel');
    }
    input.focus();
    handleRoutePickerInput(state, input);
  }
  setRoutePrompt(state);
}

function clearAllRouteFields(state) {
  for (const type of ['from', 'to', 'drive']) {
    const input = state.root.querySelector(`[data-route-picker-input="${type}"]`);
    input.value = '';
    if (type === 'drive') input.dataset.driveIndex = '';
    closeRoutePicker(state, type);
    updateRouteClearButton(state, type);
  }
  state.root.querySelector('[data-route-fuel]').value = '';
  updateRouteClearButton(state, 'fuel');
  setRoutePrompt(state);
}

function handleRouteFuelInput(state, input) {
  const driveInput = state.root.querySelector('[data-route-picker-input="drive"]');
  driveInput.value = '';
  driveInput.dataset.driveIndex = '';
  updateRouteClearButton(state, 'drive');
  updateRouteClearButton(state, 'fuel');
  setRoutePrompt(state);
}

function updateRouteAfterPickerSelection(state, message) {
  const from = state.root.querySelector('[data-route-from]').value.trim();
  const to = state.root.querySelector('[data-route-to]').value.trim();
  const rate = Number(state.root.querySelector('[data-route-fuel]').value);
  if (from && to && Number.isFinite(rate) && rate > 0) void calculateRoute(state);
  else state.root.querySelector('[data-route-result]').textContent = message;
}

function selectRoutePickerOption(state, type, index) {
  if (type === 'drive') {
    const drive = state.routeDrives[index];
    const input = state.root.querySelector('[data-route-picker-input="drive"]');
    if (!drive || !input) return;
    input.value = routeDriveDisplay(drive);
    input.dataset.driveIndex = String(index);
    state.root.querySelector('[data-route-fuel]').value = String(drive.fuelScuPerGm);
    updateRouteClearButton(state, 'drive');
    updateRouteClearButton(state, 'fuel');
    closeRoutePicker(state, type);
    updateRouteAfterPickerSelection(state, `已选择${drive.nameZh || drive.name}（${drive.name}），耗油率已填入`);
    return;
  }
  const point = state.routePointList[index];
  const input = state.root.querySelector(`[data-route-picker-input="${type}"]`);
  if (!point || !input) return;
  input.value = point.label;
  updateRouteClearButton(state, type);
  closeRoutePicker(state, type);
  updateRouteAfterPickerSelection(state, `${type === 'from' ? '起点' : '终点'}已选择${point.name} · ${SYSTEM_LABELS[point.system] || point.system}`);
}

function handleRoutePickerInput(state, input) {
  const type = input.dataset.routePickerInput;
  state.routePickerCursor[type] = -1;
  updateRouteClearButton(state, type);
  if (type === 'drive') {
    input.dataset.driveIndex = '';
    state.root.querySelector('[data-route-fuel]').value = '';
    updateRouteClearButton(state, 'fuel');
  }
  setRoutePrompt(state);
  if (state.routeCatalogReady) renderRoutePicker(state, type, input.value);
  else void loadRoutePointOptions(state).then((loaded) => { if (loaded && input.matches(':focus')) renderRoutePicker(state, type, input.value); });
}

function handleRoutePickerKeydown(state, event) {
  const input = event.target.closest('[data-route-picker-input]');
  if (!input) return;
  const type = input.dataset.routePickerInput;
  const list = state.root.querySelector(`[data-route-options="${type}"]`);
  if (event.key === 'Escape') {
    closeRoutePicker(state, type);
    return;
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (!state.routeCatalogReady) { void loadRoutePointOptions(state); return; }
    if (list.hidden) renderRoutePicker(state, type, input.value);
    const options = list.querySelectorAll('[data-route-picker-option]');
    if (!options.length) return;
    const direction = event.key === 'ArrowDown' ? 1 : -1;
    const previous = Number.isInteger(state.routePickerCursor[type]) ? state.routePickerCursor[type] : -1;
    state.routePickerCursor[type] = Math.max(0, Math.min(options.length - 1, previous + direction));
    renderRoutePicker(state, type, input.value);
    list.querySelector(`[data-route-picker-option][aria-selected="true"]`)?.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (event.key === 'Enter' && !list.hidden) {
    const options = list.querySelectorAll('[data-route-picker-option]');
    if (!options.length) return;
    event.preventDefault();
    const cursor = Number.isInteger(state.routePickerCursor[type]) && state.routePickerCursor[type] >= 0 ? state.routePickerCursor[type] : 0;
    const option = options[Math.min(cursor, options.length - 1)];
    selectRoutePickerOption(state, type, Number(option.dataset.optionIndex));
  }
}

function commitTypedRouteDrive(state) {
  const input = state.root.querySelector('[data-route-picker-input="drive"]');
  const match = resolveRouteDrive(input.value, state.routeDrives);
  if (!match.drive) return false;
  selectRoutePickerOption(state, 'drive', match.index);
  return true;
}

function makeResultButton(item, type, secondary = '') {
  const glyph = type === 'system' ? '✦' : type === 'celestial' ? (String(item.type).toUpperCase() === 'STAR' ? '☼' : '◉') : '•';
  const depth = type === 'celestial' ? Math.min(4, Number(item._depth) || 0) : 0;
  const itemId = type === 'celestial' ? item.id : (item.instanceId || item.code || item.id);
  return `<button type="button" class="starmap-result-item" role="option" style="--starmap-depth:${depth}" data-item-type="${escapeHtml(type)}" data-item-id="${escapeHtml(itemId)}">
    <span class="starmap-result-glyph">${glyph}</span><span class="starmap-result-copy"><strong>${escapeHtml(item.nameZh || item.name || item.code)}</strong><small>${escapeHtml(secondary || item.name || item.type || '')}</small></span><span class="starmap-result-arrow">›</span>
  </button>`;
}

function renderSystemList(state) {
  if (!state.resultList || !state.galaxy) return;
  const search = state.root.querySelector('[data-search]').value.trim();
  const filter = state.root.querySelector('[data-type-filter]').value;
  if (search) {
    renderSearchResults(state, search, filter);
    return;
  }
  if (state.view === 'galaxy') {
    const systems = state.galaxy.systems;
    state.resultList.innerHTML = systems.map((system) => makeResultButton(system, 'system', `${Number(system.celestialObjectCount || 0)} 个天体 · ${Number(system.displayLocationCount ?? system.exactLocationCount ?? 0).toLocaleString('zh-CN')} 个地点`)).join('');
    state.root.querySelector('[data-list-kicker]').textContent = '开放星系';
    state.root.querySelector('[data-list-count]').textContent = `${systems.length}`;
  } else {
    const system = state.systemData;
    let entries;
    if (state.subview === 'locations') {
      const body = state.selectedBody;
      const locations = locationsForBody(system, body).filter((item) => !filter || item.type?.toUpperCase() === filter);
      entries = locations.map((item) => makeResultButton(item, 'location', `${locationTypeName(item.type)} · ${item.regionNameZh || item.parentNameZh || item.bodyNameZh || titleForSystem(system.system)}`));
    } else {
      const objects = bodyObjects(system);
      const matches = (item) => !filter || item.type === filter || (filter === 'MOON' && ['SATELLITE', 'MOON'].includes(item.type));
      const byId = new Map(objects.map((object) => [String(object.id), object]));
      const children = new Map();
      for (const object of objects) {
        const key = String(object.parentId ?? 'root');
        const group = children.get(key) || [];
        group.push(object);
        children.set(key, group);
      }
      const ordered = [];
      const visit = (parentId, depth = 0, visited = new Set()) => {
        for (const object of children.get(String(parentId ?? 'root')) || []) {
          if (visited.has(String(object.id))) continue;
          visited.add(String(object.id));
          if (matches(object)) ordered.push({ ...object, _depth: depth });
          visit(object.id, depth + 1, visited);
        }
      };
      visit(null);
      for (const object of objects) if (!byId.has(String(object.parentId)) && !ordered.some((entry) => entry.id === object.id) && matches(object)) ordered.push({ ...object, _depth: 0 });
      entries = ordered.map((item) => {
        const parent = byId.get(String(item.parentId));
        const type = BODY_TRANSLATIONS[String(item.type).toUpperCase()] || '天体';
        const detail = [type, item.subTypeZh || item.subType, parent ? `绕 ${parent.nameZh || parent.name} 运行` : '星系中心'].filter(Boolean).join(' · ');
        return makeResultButton(item, 'celestial', detail);
      });
      const mapLocations = state.orbitSpaceLocations || [];
      const visibleMapLocations = mapLocations.filter((item) => !filter || item.type?.toUpperCase() === filter);
      entries.push(...visibleMapLocations.map((item) => makeResultButton(item, 'location', `${locationTypeName(item.type)} · ${item.regionNameZh || item.bodyNameZh || titleForSystem(system.system)}`)));
      const anchoredUuids = new Set(mapLocations.map((item) => item.uuid).filter(Boolean));
      const unlocatedObjects = (system.celestialObjects || []).filter((item) => ['MANMADE', 'JUMPPOINT'].includes(String(item.type).toUpperCase())
        && !item.anchorPosition && (!filter || String(item.type).toUpperCase() === filter)
        && (!item.anchorUuid || !anchoredUuids.has(item.anchorUuid)));
      entries.push(...unlocatedObjects.map((item) => makeResultButton(item, 'celestial', `${BODY_TRANSLATIONS[String(item.type).toUpperCase()] || '空间地点'} · API 未提供坐标`)));
    }
    state.resultList.innerHTML = entries.length ? entries.join('') : '<div class="starmap-empty-list">这个视图暂时没有匹配对象</div>';
    const size = entries.length;
    state.root.querySelector('[data-list-count]').textContent = size.toLocaleString('zh-CN');
  }
}

async function ensureLocationIndex(state, { quiet = false } = {}) {
  if (state.locationsIndex) return state.locationsIndex;
  if (state.indexPromise) return state.indexPromise;
  if (!quiet) state.root.querySelector('[data-list-foot]').textContent = '正在载入地点搜索索引…';
  const hash = state.manifest?.files?.locationsIndex || state.manifest?.source?.gameVersion || '1';
  state.indexPromise = loadJson(`${BASE}/locations-index.json?v=${encodeURIComponent(hash)}`)
    .then((index) => {
      state.locationsIndex = index.locations || [];
      if (!quiet && !state.root.querySelector('[data-search]').value.trim()) state.root.querySelector('[data-list-foot]').textContent = '地点索引已就绪 · 支持中英文搜索';
      return state.locationsIndex;
    })
    .catch((error) => { if (!quiet) state.root.querySelector('[data-list-foot]').textContent = error.message; throw error; })
    .finally(() => { state.indexPromise = null; });
  return state.indexPromise;
}

async function handleSearch(state, value) {
  if (!state.galaxy) return;
  if (!value.trim()) { renderSystemList(state); return; }
  try {
    await ensureLocationIndex(state);
    if (!active || active !== state) return;
    if (state.root.querySelector('[data-search]').value !== value) return;
    renderSearchResults(state, value, state.root.querySelector('[data-type-filter]').value);
  } catch {}
}

function renderSearchResults(state, value, typeFilter = '') {
  const query = normalizeText(value);
  const items = [];
  const systemNames = systemsByCode(state);
  for (const system of state.galaxy.systems) {
    const text = normalizeText(`${system.nameZh} ${system.name} ${system.code} ${system.affiliation?.join(' ')}`);
    if (text.includes(query)) items.push({ rank: text.startsWith(query) ? 0 : 1, html: makeResultButton(system, 'system', `星系 · ${system.code}`) });
  }
  for (const location of state.locationsIndex || []) {
    if (isInternalJumpPointHelper(location)) continue;
    if (typeFilter && location.type?.toUpperCase() !== typeFilter) continue;
    const system = systemNames.get(location.system);
    const text = normalizeText(`${location.nameZh} ${location.name} ${location.type} ${location.system} ${location.bodyNameZh} ${location.regionNameZh} ${titleForSystem(system)}`);
    if (text.includes(query)) items.push({ rank: text.startsWith(query) ? 0 : 2, html: makeResultButton(location, 'location', `${locationTypeName(location.type)} · ${location.regionNameZh || location.bodyNameZh || titleForSystem(system)}`) });
  }
  items.sort((a, b) => a.rank - b.rank);
  const visible = items.slice(0, 80);
  state.resultList.innerHTML = visible.length ? visible.map((item) => item.html).join('') : '<div class="starmap-empty-list">没有匹配结果，请试试英文原名或所属星系</div>';
  state.root.querySelector('[data-list-kicker]').textContent = '搜索结果';
  state.root.querySelector('[data-list-count]').textContent = `${items.length}${items.length > visible.length ? '+' : ''}`;
  state.root.querySelector('[data-list-foot]').textContent = items.length > visible.length ? '显示前 80 条，请继续缩小搜索范围' : '支持中文与英文名称搜索';
}

async function selectSystem(state, system) {
  if (!system) return;
  state.hasInteracted = true;
  state.selectedSystem = state.galaxy.systems.find((item) => item.code === system.code) || system;
  state.selectedItem = state.selectedSystem;
  state.selectedBody = null;
  state.root.querySelector('[data-view="system"]').disabled = false;
  renderDetail(state, state.selectedSystem, 'system');
  if (state.view !== 'galaxy') {
    state.view = 'galaxy';
    state.systemData = null;
    updateSceneHead(state);
    renderSystemList(state);
  }
  drawGalaxy(state);
  const point = state.exactPointIndex?.get(state.selectedSystem.code);
  if (point) focusCamera(state, point, 108, true);
}

function waitForLayerFade() {
  return new Promise((resolve) => window.setTimeout(resolve, 105));
}

async function redrawLayer(state, render) {
  const scene = state.root.querySelector('[data-scene]');
  scene.classList.add('is-layer-transition');
  await waitForLayerFade();
  if (state.disposed) return;
  render();
  await new Promise((resolve) => requestAnimationFrame(resolve));
  scene.classList.remove('is-layer-transition');
  await new Promise((resolve) => window.setTimeout(resolve, 130));
}

async function enterSystem(state, system = state.selectedSystem) {
  if (!system || state.view === 'system' || state.layerTransition) return;
  state.layerTransition = true;
  state.cameraAnimationToken = (state.cameraAnimationToken || 0) + 1;
  try {
    state.selectedSystem = state.galaxy.systems.find((item) => item.code === system.code) || system;
    state.systemData = await getSystemData(state, system.code);
    if (state.disposed) return;
    await redrawLayer(state, () => {
      state.view = 'system';
      state.subview = 'orbits';
      state.selectedBody = bodyObjects(state.systemData).find((object) => object.type === 'PLANET' && object.anchorUuid)
        || bodyObjects(state.systemData).find((object) => object.type === 'STAR') || null;
      state.selectedItem = null;
      updateSceneHead(state);
      drawSystem(state);
      renderDetail(state, state.selectedSystem, 'system');
      setStatus(state, '星系数据已就绪');
    });
  } catch (error) {
    setStatus(state, error.message, true);
  } finally {
    state.layerTransition = false;
  }
}

async function enterBodyLocations(state, body) {
  if (!body || !state.systemData || state.layerTransition || state.view !== 'system' || state.subview === 'locations') return;
  if (String(body.type).toUpperCase() === 'STAR' || !hasBodyLocationLayer(state, body)) return;
  if (!body.anchorUuid && !Number.isFinite(body.regionRadiusMeters)) return;
  state.layerTransition = true;
  state.cameraAnimationToken = (state.cameraAnimationToken || 0) + 1;
  try {
    await redrawLayer(state, () => {
      state.selectedBody = body;
      state.selectedItem = body;
      state.subview = 'locations';
      updateSceneHead(state);
      drawSystem(state);
      renderDetail(state, body, 'celestial');
    });
  } finally {
    state.layerTransition = false;
  }
}

function hasBodyLocationLayer(state, body) {
  if (!state.systemData || !body || String(body.type).toUpperCase() === 'STAR') return false;
  return locationsForBody(state.systemData, body).length > 0;
}

async function returnToOrbits(state) {
  if (state.view !== 'system' || state.subview !== 'locations' || state.layerTransition) return;
  state.layerTransition = true;
  try {
    await redrawLayer(state, () => {
      state.subview = 'orbits';
      state.selectedItem = state.selectedBody || state.selectedSystem;
      updateSceneHead(state);
      drawSystem(state);
      focusCamera(state, { x: 0, y: 0, z: 0 }, state.systemFitRadius || systemViewFitRadius(state), false);
    });
  } finally {
    state.layerTransition = false;
  }
}

async function returnToGalaxy(state) {
  if (state.view !== 'system' || state.layerTransition) return;
  state.layerTransition = true;
  try {
    await redrawLayer(state, () => {
      state.view = 'galaxy';
      state.subview = 'orbits';
      state.selectedItem = state.selectedSystem;
      updateSceneHead(state);
      renderSystemList(state);
      drawGalaxy(state);
      const point = state.exactPointIndex?.get(state.selectedSystem?.code);
      if (point) focusCamera(state, point, 430, false);
      if (state.selectedSystem) renderDetail(state, state.selectedSystem, 'system');
    });
  } finally {
    state.layerTransition = false;
  }
}

function handleZoomThresholds(state, direction) {
  if (state.layerTransition) return;
  const systemPoint = state.exactPointIndex?.get(state.selectedSystem?.code);
  const centeredOnSystem = systemPoint && state.target.distanceTo(new state.THREE.Vector3(systemPoint.x, systemPoint.y, systemPoint.z)) < 42;
  const selectedBodyPoint = state.selectedItem?.id != null
    ? state.systemOrbitPositions?.get(state.selectedItem.id)
    : null;
  const centeredOnBody = selectedBodyPoint && state.target.distanceTo(new state.THREE.Vector3(selectedBodyPoint.x, selectedBodyPoint.y, selectedBodyPoint.z)) < 30;
  if (direction === 'in' && state.view === 'galaxy' && state.cameraRadius <= 68 && state.selectedSystem && centeredOnSystem) {
    void enterSystem(state, state.selectedSystem);
  } else if (direction === 'in' && state.view === 'system' && state.subview === 'orbits' && state.cameraRadius <= 68
    && (state.selectedItem?.anchorUuid || Number.isFinite(state.selectedItem?.regionRadiusMeters))
    && hasBodyLocationLayer(state, state.selectedItem) && centeredOnBody) {
    const body = state.systemData?.celestialObjects?.find((item) => String(item.id) === String(state.selectedItem.id));
    if (body) void enterBodyLocations(state, body);
  } else if (direction === 'out' && state.view === 'system' && state.subview === 'locations' && state.cameraRadius >= locationLayerExitRadius(state)) {
    void returnToOrbits(state);
  } else if (direction === 'out' && state.view === 'system' && state.subview === 'orbits' && state.cameraRadius >= systemViewExitRadius(state)) {
    void returnToGalaxy(state);
  }
}

async function selectLocation(state, location) {
  if (!location?.system) return;
  const system = systemsByCode(state).get(location.system);
  if (!system) return;
  state.selectedSystem = system;
  if (!state.systemData || state.systemData.system.code !== system.code) {
    state.systemData = await getSystemData(state, system.code);
  }
  const fullLocation = state.systemData.locations.find((item) => item.instanceId === location.instanceId)
    || state.systemData.locations.find((item) => item.uuid && item.uuid === location.uuid)
    || location;
  state.view = 'system';
  state.subview = 'locations';
  const objects = bodyObjects(state.systemData);
  const star = objects.find((object) => String(object.type).toUpperCase() === 'STAR');
  const parentByUuid = locationParentMap(objects);
  const region = objects.find((object) => String(object.id) === String(fullLocation.regionId));
  const spaceLocation = isOrbitalLocation(fullLocation, parentByUuid);
  state.selectedBody = region
    || (spaceLocation ? star : null)
    || objects.find((object) => String(object.id) === String(fullLocation.bodyId) || object.anchorUuid === fullLocation.bodyUuid)
    || (!fullLocation.bodyUuid && !fullLocation.bodyId ? star : null);
  state.selectedItem = fullLocation;
  updateSceneHead(state);
  drawSystem(state);
  renderDetail(state, fullLocation, 'location');
  const point = state.locationPointIndex?.get(fullLocation.instanceId) || { x: 0, y: 0, z: 0 };
  const selectedBodyType = String(state.selectedBody?.type || '').toUpperCase();
  const isSurfaceLocation = state.selectedBody && !['STAR', 'ASTEROID_BELT', 'ASTEROID_FIELD'].includes(selectedBodyType)
    && !isOrbitalLocation(fullLocation, parentByUuid);
  focusLocationCamera(state, point, isSurfaceLocation);
}

function focusLocationCamera(state, point, surfaceLocation = false) {
  if (surfaceLocation) {
    const direction = new state.THREE.Vector3(point.x, point.y, point.z);
    if (direction.lengthSq() > 0.01) {
      direction.normalize();
      state.theta = Math.atan2(direction.x, direction.z);
      state.phi = Math.acos(Math.max(-1, Math.min(1, direction.y)));
    }
  }
  focusCamera(state, point, surfaceLocation ? 28 : 65, true);
}

function selectCelestial(state, object, zoomRadius = 90) {
  if (!object) return;
  state.hasInteracted = true;
  state.selectedItem = object;
  if (object.anchorUuid || Number.isFinite(object.regionRadiusMeters)) state.selectedBody = object;
  renderDetail(state, object, 'celestial');
  const point = state.celestialPointIndex?.get(object.id);
  if (point) {
    if (state.marker) { state.mapGroup.remove(state.marker); state.marker = null; }
    makeMarker(state, point, String(object.type).toUpperCase() === 'STAR' ? 0xffd477 : 0x68d9ed);
    focusCamera(state, point, zoomRadius, true);
  }
}

function handleCelestialDoubleClick(state, object) {
  if (!object) return;
  const type = String(object.type).toUpperCase();
  if (state.view === 'system' && state.subview === 'orbits' && type !== 'STAR' && hasBodyLocationLayer(state, object)) {
    void enterBodyLocations(state, object);
    return;
  }
  selectCelestial(state, object, 58);
}

function focusLocation(state, location) {
  if (!location) return;
  if (state.view === 'system' && state.systemData?.system?.code === location.system) {
    const fullLocation = state.systemData.locations.find((item) => item.instanceId === location.instanceId)
      || state.systemData.locations.find((item) => item.uuid && item.uuid === location.uuid)
      || location;
    const point = state.locationPointIndex?.get(fullLocation.instanceId);
    if (state.subview === 'orbits' && point) {
      state.selectedItem = fullLocation;
      renderDetail(state, fullLocation, 'location');
      focusCamera(state, point, 52, true);
      return;
    }
  }
  void selectLocation(state, location);
}

function handleResultItemDoubleClick(state, itemButton) {
  const { itemType, itemId } = itemButton.dataset;
  if (itemType === 'system') {
    const system = state.galaxy.systems.find((item) => item.code === itemId);
    if (system) void enterSystem(state, system);
  } else if (itemType === 'celestial') {
    const object = state.systemData?.celestialObjects?.find((item) => String(item.id) === itemId);
    if (object) handleCelestialDoubleClick(state, object);
  } else if (itemType === 'location') {
    const location = state.locationsIndex?.find((item) => item.instanceId === itemId)
      || state.systemData?.locations?.find((item) => item.instanceId === itemId);
    if (location) focusLocation(state, location);
  }
}

function runDoubleClickOnce(state, key, callback) {
  const now = performance.now();
  if (state.lastDoubleClickKey === key && now - state.lastDoubleClickAt < 400) return;
  state.lastDoubleClickKey = key;
  state.lastDoubleClickAt = now;
  callback();
}

function canvasDoubleClickKey(event) {
  return `canvas:${Math.round(event.clientX / 8)}:${Math.round(event.clientY / 8)}`;
}

function renderDetail(state, item, kind) {
  const system = kind === 'system' ? item : state.selectedSystem;
  const name = kind === 'system' ? titleForSystem(item) : item.nameZh || item.name || item.type;
  const english = kind === 'system' ? item.name : (item.name || item.type);
  const isSystem = kind === 'system';
  const coordinate = kind === 'location' ? formatVector(item.position) : formatVector(item.position);
  const celestialObjects = state.systemData?.celestialObjects || [];
  const parentCelestial = kind === 'celestial'
    ? celestialObjects.find((entry) => String(entry.id) === String(item.parentId)) || null
    : null;
  const parentDistanceMeters = item.coordinateQuality !== 'location-proxy' && item.anchorPosition && parentCelestial?.anchorPosition
    ? Math.hypot(
      item.anchorPosition.x - parentCelestial.anchorPosition.x,
      item.anchorPosition.y - parentCelestial.anchorPosition.y,
      item.anchorPosition.z - parentCelestial.anchorPosition.z,
    )
    : null;
  const parentDistanceText = Number.isFinite(parentDistanceMeters)
    ? (parentDistanceMeters / 1000).toLocaleString('zh-CN', { maximumFractionDigits: 0 }) + ' km · API 坐标计算'
    : '未知';
  const precision = kind === 'location' ? 'API 世界坐标' : kind === 'celestial'
    ? (Number.isFinite(item.regionRadiusMeters)
      ? item.coordinateQuality === 'location-cluster-exact' ? '区域半径由 API 地点坐标聚合计算' : '区域轨道位置由天体轨道数据推导'
      : item.coordinateQuality === 'location-proxy' ? '德拉玛没有独立坐标，位置按轨道数据估算'
        : ['SATELLITE', 'MOON'].includes(String(item.type).toUpperCase()) ? 'API 坐标方向；卫星间距作展示展开以避免重叠'
          : item.anchorPosition ? 'API 天体世界坐标 · 系统内统一比例缩放' : '天体属性 · 估算位置')
    : item.position ? 'API 星系坐标' : '坐标未知';
  const metadata = isSystem
    ? `<div class="starmap-detail-grid"><div><span>星系代码</span><strong>${escapeHtml(item.code)}</strong></div><div><span>状态</span><strong>${item.statusCode === 'P' ? '已开放' : '未知'}</strong></div><div><span>恒星与行星记录</span><strong>${Number(item.celestialObjectCount || 0).toLocaleString('zh-CN')}</strong></div><div><span>可显示地点</span><strong>${Number(item.displayLocationCount ?? item.exactLocationCount ?? 0).toLocaleString('zh-CN')}</strong></div><div><span>阵营</span><strong>${escapeHtml(item.affiliation?.join('、') || '未知')}</strong></div><div><span>星系坐标</span><strong>${escapeHtml(coordinate)}</strong></div></div>`
    : kind === 'celestial'
      ? `<div class="starmap-detail-grid"><div><span>所属星系</span><strong>${escapeHtml(titleForSystem(system?.code ? system : state.selectedSystem))}</strong></div><div><span>天体类型</span><strong>${escapeHtml(BODY_TRANSLATIONS[String(item.type).toUpperCase()] || '天体')}</strong></div><div><span>天体类别</span><strong>${escapeHtml(item.subTypeZh || item.subType || '未知')}</strong></div><div><span>天体半径数据</span><strong>${Number.isFinite(item.radiusMeters) && item.radiusMeters > 0 ? `${(Number(item.radiusMeters) / 1000).toLocaleString('zh-CN', { maximumFractionDigits: 1 })} km · ${item.radiusSource === 'celestial-km' ? '星图数据' : '地点数据'}` : '未知'}</strong></div><div><span>距所属天体</span><strong>${escapeHtml(parentDistanceText)}</strong></div><div><span>宜居记录</span><strong>${item.habitable === true ? '是' : item.habitable === false ? '否' : '未知'}</strong></div><div><span>数据精度</span><strong>${escapeHtml(precision)}</strong></div>${item.anchorPosition ? `<div class="wide"><span>天体世界坐标</span><strong class="starmap-coordinate">${escapeHtml(formatVector(item.anchorPosition))}</strong></div>` : ''}${item.parentId || item.parentNameZh ? `<div class="wide"><span>所属天体或区域</span><strong>${escapeHtml(parentCelestial?.nameZh || item.parentNameZh || '恒星系')}</strong></div>` : ''}</div>`
      : `<div class="starmap-detail-grid"><div><span>所属星系</span><strong>${escapeHtml(titleForSystem(system))}</strong></div><div><span>地点类型</span><strong>${escapeHtml(locationTypeName(item.type))}</strong></div><div><span>所属天体</span><strong>${escapeHtml(item.bodyNameZh || item.parentNameZh || '未知')}</strong></div><div><span>所属区域</span><strong>${escapeHtml(item.regionNameZh || '未知')}</strong></div><div><span>父级地点</span><strong>${escapeHtml(item.parentNameZh || '未知')}</strong></div><div><span>数据精度</span><strong>${escapeHtml(precision)}</strong></div><div class="wide"><span>三维世界坐标</span><strong class="starmap-coordinate">${escapeHtml(coordinate)}</strong></div></div>`;
  const action = state.options.mode === 'select' && kind !== 'system'
    ? '<button type="button" class="starmap-primary-action" data-confirm-selection>选择这个地点</button>'
    : '';
  state.detailPanel.innerHTML = `<div class="starmap-detail-card"><div class="starmap-detail-kicker">${isSystem ? 'STAR SYSTEM' : escapeHtml(item.type || 'LOCATION')}</div><h3>${escapeHtml(name)}</h3><p class="starmap-detail-english">${escapeHtml(english || '')}</p>${metadata}${action}<div class="starmap-detail-foot">坐标和状态以当前数据快照为准</div></div>`;
  if (window.matchMedia('(max-width: 700px)').matches) state.detailPanel.classList.add('is-open');
  state.detailPanel.querySelector('[data-confirm-selection]')?.addEventListener('click', () => {
    state.options.onSelect?.({
      systemId: system?.id ?? null,
      systemCode: system?.code || item.system,
      locationId: item.uuid || item.instanceId || null,
      instanceId: item.instanceId || null,
      name: item.nameZh || item.name,
      nameEn: item.name || null,
      type: item.type || null,
      position: item.position || null,
      coordinateQuality: item.coordinateQuality || (kind === 'celestial' ? 'schematic' : 'unknown'),
    });
  }, { signal: state.abort.signal });
}

function renderDetailEmpty(state, message = '选择地图上的星系或地点') {
  state.detailPanel.classList.remove('is-open');
  state.detailPanel.innerHTML = `<div class="starmap-detail-empty"><span>✦</span><strong>${escapeHtml(message)}</strong><p>查看中文名称、所属位置、坐标和数据精度。星图快照存放在本站静态资源中。</p></div>`;
}

function handleClick(state, event) {
  const viewButton = event.target.closest('[data-view]');
  if (viewButton && !viewButton.disabled) {
    if (viewButton.dataset.view === 'galaxy') {
      state.view = 'galaxy';
      state.systemData = null;
      state.selectedItem = state.selectedSystem;
      state.root.querySelector('[data-subview]').hidden = true;
      updateSceneHead(state);
      renderSystemList(state);
      drawGalaxy(state);
      if (state.selectedSystem) renderDetail(state, state.selectedSystem, 'system');
      else renderDetailEmpty(state);
    } else void enterSystem(state);
    return;
  }
  const mode = event.target.closest('[data-mode]');
  if (mode && state.view === 'system') {
    state.subview = mode.dataset.mode;
    if (state.subview === 'locations' && !state.selectedBody?.anchorUuid && !Number.isFinite(state.selectedBody?.regionRadiusMeters)) {
      state.selectedBody = bodyObjects(state.systemData).find((object) => object.type === 'PLANET' && object.anchorUuid)
        || bodyObjects(state.systemData).find((object) => object.anchorUuid) || null;
    }
    state.selectedItem = state.subview === 'locations' ? state.selectedBody : state.selectedItem;
    drawSystem(state);
    if (state.selectedBody) renderDetail(state, state.selectedBody, 'celestial');
    return;
  }
  const itemButton = event.target.closest('[data-item-type]');
  if (itemButton) {
    const type = itemButton.dataset.itemType;
    const id = itemButton.dataset.itemId;
    if (type === 'system') {
      const system = state.galaxy.systems.find((item) => item.code === id);
      void selectSystem(state, system);
    } else if (type === 'location') {
      const location = state.locationsIndex?.find((item) => item.instanceId === id)
        || state.systemData?.locations?.find((item) => item.instanceId === id);
      if (location) void selectLocation(state, location);
    } else if (type === 'celestial') {
      const object = state.systemData?.celestialObjects?.find((item) => String(item.id) === id);
      selectCelestial(state, object);
    }
    return;
  }
  if (event.target.closest('[data-route-calc]')) { void calculateRoute(state); return; }
  if (event.target.closest('[data-list-reset]')) {
    state.root.querySelector('[data-search]').value = '';
    state.root.querySelector('[data-type-filter]').value = '';
    renderSystemList(state);
    return;
  }
  if (event.target.closest('[data-clear-search]')) {
    const input = state.root.querySelector('[data-search]');
    input.value = '';
    renderSystemList(state);
    input.focus();
    return;
  }
  if (event.target.closest('[data-back-system]')) {
    void returnToOrbits(state);
    return;
  }
  if (event.target.closest('[data-back-level]')) {
    if (state.subview === 'locations') void returnToOrbits(state);
    else void returnToGalaxy(state);
    return;
  }
  if (event.target.closest('[data-reset-view]')) { resetCamera(state); return; }
  if (event.target.closest('[data-focus]')) { focusSelected(state); return; }
  const zoom = event.target.closest('[data-zoom]');
  if (zoom) { const direction = zoom.dataset.zoom; state.cameraAnimationToken = (state.cameraAnimationToken || 0) + 1; state.cameraRadius = Math.max(24, Math.min(maxCameraRadius(state), state.cameraRadius * (direction === 'in' ? 0.82 : 1.22))); updateCamera(state); handleZoomThresholds(state, direction); }
}

function handleChange(state, event) {
  if (event.target.matches('[data-type-filter]')) renderSystemList(state);
  if (event.target.matches('[data-body-select]')) {
    state.selectedBody = bodyObjects(state.systemData).find((object) => String(object.id) === event.target.value) || null;
    state.selectedItem = state.selectedBody;
    drawSystem(state);
    if (state.selectedBody) renderDetail(state, state.selectedBody, 'celestial');
  }
  if (event.target.matches('[data-route-picker-input="drive"]')) commitTypedRouteDrive(state);
  if (event.target.matches('[data-route-fuel]')) {
    const driveInput = state.root.querySelector('[data-route-picker-input="drive"]');
    driveInput.value = '';
    driveInput.dataset.driveIndex = '';
    void calculateRoute(state);
  }
  if (event.target.matches('[data-route-from], [data-route-to]')) void calculateRoute(state);
}

function focusSelected(state) {
  const item = state.selectedItem;
  if (!item) { resetCamera(state); return; }
  if (state.view === 'galaxy' && item.position) {
    const point = state.exactPointIndex?.get(item.code) || normalizePoints([item], (entry) => entry.position, 185)[0];
    if (point) focusCamera(state, point, 100, true);
  } else if (item.instanceId) {
    const point = state.locationPointIndex?.get(item.instanceId);
    if (point) focusCamera(state, point, 55, true);
  } else if (Number.isFinite(item.id)) {
    const point = state.bodyPointIndex?.get(item.id) || state.celestialPointIndex?.get(item.id);
    if (point) focusCamera(state, point, 85, true);
  }
}

async function calculateRoute(state) {
  const fromLabel = state.root.querySelector('[data-route-from]').value.trim();
  const toLabel = state.root.querySelector('[data-route-to]').value.trim();
  const output = state.root.querySelector('[data-route-result]');
  if (!fromLabel || !toLabel) { output.textContent = '请选择起点和终点地点'; return; }
  const loaded = await loadRoutePointOptions(state);
  if (!loaded) return;
  const fromMatch = resolveRoutePoint(fromLabel, state.routePointList);
  const toMatch = resolveRoutePoint(toLabel, state.routePointList);
  if (!fromMatch.point || !toMatch.point) {
    const ambiguous = !fromMatch.point && fromMatch.matches.length > 1 ? ['起点', fromMatch.matches]
      : !toMatch.point && toMatch.matches.length > 1 ? ['终点', toMatch.matches] : null;
    if (!ambiguous) { output.textContent = '没有找到匹配地点，请输入完整名称或从候选列表中选择'; return; }
    output.innerHTML = `<strong>${ambiguous[0]}有多个匹配项</strong><span>请从候选列表选择完整名称</span><small>${ambiguous[1].map((point) => escapeHtml(point.label)).join('　/　')}</small>`;
    return;
  }
  const from = fromMatch.point;
  const to = toMatch.point;
  const rate = Number(state.root.querySelector('[data-route-fuel]').value);
  if (!Number.isFinite(rate) || rate <= 0 || rate > 100) { output.textContent = '请选择量子驱动器，或输入大于 0 且不超过 100 SCU/Gm 的手动油耗'; return; }
  const metrics = calculateRouteMetrics(from, to, {
    jumpPoints: state.galaxy.jumpPoints || [],
    systemDataByCode: state.routeSystemData,
    rateScuPerGm: rate,
  });
  if (metrics.error) { output.textContent = metrics.error; return; }
  const { distanceMeters, driveFuelScu, jumpFuelScu, jumpFuelComplete, fuelScu } = metrics;
  const gigaMeters = distanceMeters / 1_000_000_000;
  const kilometers = distanceMeters / 1000;
  const format = (value, maximumFractionDigits = 3) => value.toLocaleString('zh-CN', { maximumFractionDigits, minimumFractionDigits: maximumFractionDigits ? 2 : 0 });
  const distanceLabel = distanceMeters === 0
    ? '0 m'
    : distanceMeters >= 1_000_000_000
    ? `${format(gigaMeters)} Gm · ${format(kilometers, 0)} km`
    : `${format(kilometers, distanceMeters >= 1_000_000 ? 2 : 3)} km`;
  const fuelLabel = fuelScu.toLocaleString('zh-CN', { minimumFractionDigits: 4, maximumFractionDigits: 6 });
  const driveFuelLabel = driveFuelScu.toLocaleString('zh-CN', { minimumFractionDigits: 4, maximumFractionDigits: 6 });
  const jumpFuelLabel = jumpFuelScu.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  const routeTitle = metrics.path.length
    ? `星系内航段合计 ${distanceLabel} · ${metrics.path.length} 次跃迁`
    : `星系内直线距离 ${distanceLabel}`;
  const routeSystems = metrics.systems.map((code) => SYSTEM_LABELS[code] || code).join(' → ');
  const driveIndex = state.root.querySelector('[data-route-picker-input="drive"]').dataset.driveIndex;
  const drive = driveIndex === '' ? null : state.routeDrives[Number(driveIndex)];
  const driveName = drive ? `${drive.nameZh || drive.name}（${drive.name}）` : '';
  const fuelBreakdown = `${drive ? `${escapeHtml(driveName)}航段` : '手动油耗航段'} ${escapeHtml(driveFuelLabel)} SCU${metrics.path.length ? ` + 跃迁点 ${escapeHtml(jumpFuelLabel)} SCU` : ''}`;
  const totalFuelLabel = metrics.path.length && !jumpFuelComplete ? `已知油耗小计约 ${escapeHtml(fuelLabel)}` : `量子油约 ${escapeHtml(fuelLabel)}`;
  const note = metrics.path.length
    ? `路线经过 ${escapeHtml(routeSystems)}。星系间没有统一空间坐标，距离只累计各星系内至跃迁点的航段，不含跃迁通道长度；油耗按 ${escapeHtml(rate)} SCU/Gm 估算${jumpFuelComplete ? '，并计入数据记录的跃迁点燃料成本' : '，部分跃迁点燃料成本缺失，结果为已知成本小计'}。未计绕行及量子航行进出段。`
    : `按 ${escapeHtml(rate)} SCU/Gm 估算${drive ? `，使用 ${escapeHtml(driveName)} 驱动器` : '，使用手动油耗'}。未计绕行、起降和量子航行进出段。`;
  output.innerHTML = `<strong>${routeTitle}</strong><span>${escapeHtml(from.name)}（${escapeHtml(SYSTEM_LABELS[from.system] || from.system)}） → ${escapeHtml(to.name)}（${escapeHtml(SYSTEM_LABELS[to.system] || to.system)}） · ${totalFuelLabel} SCU</span><small>${fuelBreakdown} · ${note}</small>`;
}

function getEventCoordinates(state, event) {
  const rect = state.canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top, width: rect.width, height: rect.height };
}

function pickCanvasItem(state, event, doubleClick = false) {
  if (!state.renderer || !state.hitTargets.length || state.drag?.moved || state.suppressPick || state.layerTransition) return;
  const point = getEventCoordinates(state, event);
  state.pointer.set((point.x / point.width) * 2 - 1, -(point.y / point.height) * 2 + 1);
  state.raycaster.setFromCamera(state.pointer, state.camera);
  const hit = state.raycaster.intersectObjects(state.hitTargets, false)[0];
  if (!hit) {
    if (!doubleClick) restoreMapOrigin(state);
    return;
  }
  const object = hit.object;
  const value = object.userData.value || object.userData.values?.[hit.index];
  if (!value) return;
  if (object.userData.kind === 'system' || object.userData.kind === 'systems') {
    if (doubleClick) void enterSystem(state, value);
    else void selectSystem(state, value);
  }
  else if (object.userData.kind === 'locations') focusLocation(state, value);
  else if (object.userData.kind === 'celestial') {
    if (doubleClick) handleCelestialDoubleClick(state, value);
    else selectCelestial(state, value);
  }
}

function restoreMapOrigin(state) {
  state.selectedItem = null;
  if (state.view === 'galaxy') {
    state.selectedSystem = null;
    const systemButton = state.root.querySelector('[data-view="system"]');
    if (systemButton) systemButton.disabled = true;
    renderDetailEmpty(state);
  } else if (state.subview === 'locations' && state.selectedBody) {
    renderDetail(state, state.selectedBody, 'celestial');
  } else if (state.selectedSystem) {
    renderDetail(state, state.selectedSystem, 'system');
  }
  if (state.marker) {
    state.mapGroup?.remove(state.marker);
    state.marker.traverse((object) => {
      object.geometry?.dispose?.();
      if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose?.());
      else object.material?.dispose?.();
    });
    state.marker = null;
  }
}

function pointerDown(state, event) {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  state.hasInteracted = true;
  state.cameraAnimationToken = (state.cameraAnimationToken || 0) + 1;
  state.canvas.setPointerCapture?.(event.pointerId);
  state.pointerMap.set(event.pointerId, { x: event.clientX, y: event.clientY, type: event.pointerType });
  if (state.pointerMap.size === 1) state.drag = { x: event.clientX, y: event.clientY, moved: false, pan: event.shiftKey };
  if (state.pointerMap.size === 2) {
    const points = [...state.pointerMap.values()];
    state.touchGesture = { distance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y), midX: (points[0].x + points[1].x) / 2, midY: (points[0].y + points[1].y) / 2 };
    state.drag = null;
  }
  event.preventDefault();
}

function pointerMove(state, event) {
  if (!state.pointerMap.has(event.pointerId)) return;
  state.pointerMap.set(event.pointerId, { x: event.clientX, y: event.clientY, type: event.pointerType });
  if (state.pointerMap.size >= 2 && state.touchGesture) {
    const points = [...state.pointerMap.values()];
    const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    const midX = (points[0].x + points[1].x) / 2;
    const midY = (points[0].y + points[1].y) / 2;
    if (Math.abs(distance - state.touchGesture.distance) + Math.abs(midX - state.touchGesture.midX) + Math.abs(midY - state.touchGesture.midY) > 3) state.touchGesture.moved = true;
    const previousCameraRadius = state.cameraRadius;
    state.cameraRadius = Math.max(28, Math.min(maxCameraRadius(state), state.cameraRadius * (state.touchGesture.distance / Math.max(distance, 1))));
    panCamera(state, midX - state.touchGesture.midX, midY - state.touchGesture.midY);
    state.touchGesture = { distance, midX, midY };
    updateCamera(state);
    const zoomDirection = state.cameraRadius < previousCameraRadius ? 'in'
      : state.cameraRadius > previousCameraRadius ? 'out' : null;
    if (zoomDirection) handleZoomThresholds(state, zoomDirection);
    event.preventDefault();
    return;
  }
  if (!state.drag) return;
  const dx = event.clientX - state.drag.x;
  const dy = event.clientY - state.drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 2) state.drag.moved = true;
  if (state.drag.pan || event.shiftKey) panCamera(state, dx, dy);
  else {
    state.theta -= dx * 0.006;
    state.phi = Math.max(0.12, Math.min(Math.PI - 0.12, state.phi + dy * 0.006));
  }
  state.drag.x = event.clientX;
  state.drag.y = event.clientY;
  updateCamera(state);
  event.preventDefault();
}

function pointerUp(state, event) {
  if (state.drag?.moved || state.touchGesture?.moved) {
    state.suppressPick = true;
    setTimeout(() => { state.suppressPick = false; }, 0);
  }
  state.pointerMap.delete(event.pointerId);
  state.touchGesture = null;
  if (!state.pointerMap.size) state.drag = null;
  else if (state.pointerMap.size === 1) {
    const [point] = state.pointerMap.values();
    state.drag = { x: point.x, y: point.y, moved: true, pan: true };
  }
}

function panCamera(state, dx, dy) {
  if (!state.camera) return;
  const right = new state.THREE.Vector3().setFromMatrixColumn(state.camera.matrix, 0);
  const up = new state.THREE.Vector3().setFromMatrixColumn(state.camera.matrix, 1);
  const scale = state.cameraRadius * 0.0018;
  state.target.addScaledVector(right, -dx * scale).addScaledVector(up, dy * scale);
}

function wheelZoom(state, event) {
  event.preventDefault();
  if (state.layerTransition) return;
  state.hasInteracted = true;
  state.cameraAnimationToken = (state.cameraAnimationToken || 0) + 1;
  const direction = event.deltaY > 0 ? 'out' : event.deltaY < 0 ? 'in' : null;
  state.cameraRadius = Math.max(24, Math.min(maxCameraRadius(state), state.cameraRadius * Math.exp(event.deltaY * 0.001)));
  updateCamera(state);
  if (direction) handleZoomThresholds(state, direction);
}

function updateCamera(state) {
  if (!state.camera) return;
  const sinPhi = Math.sin(state.phi);
  state.camera.position.set(
    state.target.x + state.cameraRadius * sinPhi * Math.sin(state.theta),
    state.target.y + state.cameraRadius * Math.cos(state.phi),
    state.target.z + state.cameraRadius * sinPhi * Math.cos(state.theta),
  );
  state.camera.lookAt(state.target);
  state.camera.updateMatrixWorld();
  updateLocationModelLod(state);
  drawNameLabels(state, { reflow: false });
}

function focusCamera(state, point, radius = 100, animate = false) {
  if (!state.camera || !point) return;
  const token = state.cameraAnimationToken = (state.cameraAnimationToken || 0) + 1;
  const nextTarget = new state.THREE.Vector3(point.x, point.y, point.z);
  if (!animate) {
    state.target.copy(nextTarget);
    state.cameraRadius = radius;
    updateCamera(state);
    return;
  }
  const fromTarget = state.target.clone();
  const fromRadius = state.cameraRadius;
  const start = performance.now();
  const duration = 380;
  const ease = (t) => 1 - (1 - t) ** 3;
  const tick = (now) => {
    if (state.disposed || state.cameraAnimationToken !== token) return;
    const progress = Math.min(1, (now - start) / duration);
    const amount = ease(progress);
    state.target.lerpVectors(fromTarget, nextTarget, amount);
    state.cameraRadius = fromRadius + (radius - fromRadius) * amount;
    updateCamera(state);
    if (progress < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function resetCamera(state) {
  if (state.view === 'galaxy' && state.exactPointIndex?.size) {
    state.hasInteracted = false;
    state.target?.set(0, 0, 0);
    state.theta = 0.24;
    state.phi = 1.12;
    fitGalaxyView(state);
    return;
  }
  state.target?.set(0, 0, 0);
  state.theta = 0.24;
  state.phi = 1.12;
  if (state.view === 'system' && state.subview === 'orbits') {
    state.cameraRadius = 230;
    updateCamera(state);
    state.cameraRadius = systemViewFitRadius(state);
    state.systemFitRadius = state.cameraRadius;
  } else state.cameraRadius = state.view === 'galaxy' ? 265 : 230;
  updateCamera(state);
}

function handleSelectSystemMode(state, code) {
  if (!code) return;
  state.selectedSystem = systemsByCode(state).get(code) || null;
  state.selectedItem = state.selectedSystem;
  state.root.querySelector('[data-view="system"]').disabled = !state.selectedSystem;
  renderDetailEmpty(state, `已选择 ${titleForSystem(state.selectedSystem)}`);
  if (state.selectedSystem) renderDetail(state, state.selectedSystem, 'system');
}

export function cancelStarMapTool() {
  if (!active) return;
  active.dispose();
  active = null;
}

export async function openStarMapTool(body, options = {}) {
  cancelStarMapTool();
  ensureStyles();
  const state = createState(body, options);
  active = state;
  makeElements(state);
  await loadInitial(state);
  if (state.disposed || !state.galaxy) return;
  const focusSystem = options.focusSystemCode && state.galaxy.systems.find((item) => item.code === options.focusSystemCode);
  if (focusSystem) await selectSystem(state, focusSystem);
  if (focusSystem && options.autoEnter) await enterSystem(state, focusSystem);
}

export function openStarmapPicker(body, { focusSystemCode = '', focusLocationId = '', onSelect } = {}) {
  return openStarMapTool(body, { mode: 'select', focusSystemCode, focusLocationId, autoEnter: Boolean(focusSystemCode), onSelect });
}
