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
};
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));
const normalizeText = (value) => String(value ?? '').normalize('NFKC').toLocaleLowerCase('zh-CN').replace(/[\s\-_'.’]/g, '');
let active;
let threePromise;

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
  link.href = '/样式/星图.css?v=starmap-2';
  document.head.append(link);
}

function titleForSystem(system) {
  return system?.nameZh || SYSTEM_LABELS[system?.code] || system?.name || system?.code || '未知星系';
}

function formatVector(position) {
  if (!position || ![position.x, position.y, position.z].every(Number.isFinite)) return '未知';
  return [position.x, position.y, position.z].map((number) => Number(number.toPrecision(5)).toLocaleString('zh-CN')).join(' · ');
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
      <div class="starmap-brand"><span class="starmap-brand-mark">✦</span><div><h3>星际星图</h3><p data-version>斯坦顿、派罗、尼克斯开放星系</p></div></div>
      <div class="starmap-view-switch" role="group" aria-label="地图层级">
        <button type="button" data-view="galaxy" class="is-active">星系总览</button>
        <button type="button" data-view="system" disabled>星系结构</button>
      </div>
      <label class="starmap-search"><span aria-hidden="true">⌕</span><input type="search" data-search placeholder="搜索星系、行星、空间站或地点" autocomplete="off"><button type="button" data-clear-search aria-label="清除搜索">×</button></label>
    </header>
    <div class="starmap-routebar">
      <strong>跳跃路线</strong>
      <label><span>起点</span><select data-route-from aria-label="路线起点"><option value="">选择星系</option></select></label>
      <span class="starmap-route-arrow">→</span>
      <label><span>终点</span><select data-route-to aria-label="路线终点"><option value="">选择星系</option></select></label>
      <button type="button" data-route-calc>计算路线</button>
      <div class="starmap-route-result" data-route-result>选择起点和终点后计算跳跃关系</div>
    </div>
    <div class="starmap-main">
      <aside class="starmap-list-panel">
        <div class="starmap-list-head"><div><span data-list-kicker>已知星系</span><strong data-list-count>—</strong></div><button type="button" data-list-reset title="清除筛选">重置</button></div>
        <div class="starmap-filter-row"><label><span>类型</span><select data-type-filter><option value="">全部对象</option><option value="STAR">恒星</option><option value="PLANET">行星</option><option value="MOON">卫星</option><option value="STATION">空间站</option><option value="OUTPOST">前哨站</option><option value="JUMPPOINT">跳跃点</option></select></label></div>
        <div class="starmap-result-list" data-results role="listbox" aria-label="星图搜索结果"></div>
        <div class="starmap-list-foot" data-list-foot>单击聚焦，滚轮缩放进入下一级，双击快速进入</div>
      </aside>
      <main class="starmap-scene-wrap">
        <div class="starmap-scene-head"><div><span data-scene-eyebrow>STELLAR CARTOGRAPHY</span><strong data-scene-title>星系总览</strong></div><div class="starmap-scene-actions"><button type="button" data-focus>聚焦选中</button><button type="button" data-reset-view>重置视角</button></div></div>
        <div class="starmap-scene" data-scene>
          <canvas data-canvas aria-label="可交互的三维星图" tabindex="0"></canvas>
          <div class="starmap-scene-status" data-scene-status role="status">正在准备星图…</div>
          <div class="starmap-name-layer" data-name-layer aria-hidden="true"></div>
          <div class="starmap-legend" data-legend></div>
          <div class="starmap-controls-hint">单击聚焦　·　滚轮切换层级　·　双击快速进入　·　Shift + 左键平移</div>
          <div class="starmap-zoom-controls"><button type="button" data-zoom="out" aria-label="缩小">−</button><button type="button" data-zoom="in" aria-label="放大">＋</button></div>
        </div>
        <div class="starmap-subview" data-subview hidden><button type="button" data-mode="orbits" class="is-active">天体结构</button><button type="button" data-mode="locations">天体地点图</button><label data-body-select-wrap hidden><span>地点范围</span><select data-body-select aria-label="选择天体、星区或星系太空"></select></label><button type="button" data-back-system hidden>返回天体结构</button><span data-precision-note></span></div>
      </main>
      <aside class="starmap-detail-panel" data-detail-panel>
        <div class="starmap-detail-empty"><span>✦</span><strong>选择星系、天体、区域或地点</strong><p>查看行星表面、卫星、星际空间和小行星带中的地点。</p></div>
      </aside>
    </div>
    <footer class="starmap-footer"><span>数据版本 <b data-footer-version>读取中</b></span><span>Star Citizen Wiki 社区数据 · 非官方星图</span><a href="https://api.star-citizen.wiki" target="_blank" rel="noopener">数据来源 ↗</a></footer>
  </section>`;
}

function createState(body, options) {
  const content = body.closest('.modal-content');
  const overlay = document.querySelector('#modal-overlay');
  const abort = new AbortController();
  const state = {
    body, content, overlay, options, abort, disposed: false, manifest: null, galaxy: null,
    systemCache: new Map(), locationsIndex: null, selectedSystem: null, selectedItem: null, selectedBody: null,
    view: 'galaxy', subview: 'orbits', route: [], renderer: null, scene: null, camera: null,
    mapGroup: null, hitTargets: [], marker: null, nameLabels: [], frame: 0, resizeObserver: null,
    pointerMap: new Map(), drag: null, touchGesture: null,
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
  state.root.addEventListener('click', (event) => handleClick(state, event), { signal });
  state.root.addEventListener('change', (event) => handleChange(state, event), { signal });
  state.root.querySelector('[data-search]').addEventListener('input', (event) => handleSearch(state, event.target.value), { signal });
  state.root.querySelector('[data-search]').addEventListener('focus', () => { void ensureLocationIndex(state); }, { once: true, signal });
  state.canvas.addEventListener('pointerdown', (event) => pointerDown(state, event), { signal });
  state.canvas.addEventListener('pointermove', (event) => pointerMove(state, event), { signal });
  state.canvas.addEventListener('pointerup', (event) => pointerUp(state, event), { signal });
  state.canvas.addEventListener('pointercancel', (event) => pointerUp(state, event), { signal });
  state.canvas.addEventListener('wheel', (event) => wheelZoom(state, event), { passive: false, signal });
  state.canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
  state.canvas.addEventListener('click', (event) => pickCanvasItem(state, event), { signal });
  state.canvas.addEventListener('dblclick', (event) => pickCanvasItem(state, event, true), { signal });
  state.resultList.addEventListener('dblclick', (event) => {
    const itemButton = event.target.closest('[data-item-type]');
    if (!itemButton) return;
    const { itemType, itemId } = itemButton.dataset;
    if (itemType === 'system') {
      const system = state.galaxy.systems.find((item) => item.code === itemId);
      if (system) void enterSystem(state, system);
    } else if (itemType === 'celestial') {
      const object = state.systemData?.celestialObjects?.find((item) => String(item.id) === itemId);
      if (object) void enterBodyLocations(state, object);
    }
  }, { signal });
}

function addAction(signal, element, name, callback) {
  element.addEventListener(name, callback, { signal });
}

async function loadInitial(state) {
  const versionLine = state.root.querySelector('[data-version]');
  try {
    state.manifest = await loadJson(`${BASE}/manifest.json`, { noCache: true });
    const galaxyPath = `${BASE}/galaxy.json?v=${encodeURIComponent(state.manifest.files?.galaxy || state.manifest.source?.gameVersion || '1')}`;
    state.galaxy = await loadJson(galaxyPath);
    if (!Array.isArray(state.galaxy.systems) || !state.galaxy.systems.length) throw new Error('星系索引为空');
    const version = state.manifest.source?.gameVersion || state.galaxy.sourceVersion || '未知';
    versionLine.textContent = `Live ${version} · ${state.galaxy.systems.length} 个星系`;
    state.root.querySelector('[data-footer-version]').textContent = version;
    buildRouteSelects(state);
    await initRenderer(state);
    renderSystemList(state);
    updateSceneHead(state);
    drawGalaxy(state);
    setStatus(state, '地图已就绪 · 单击聚焦，缩放进入下一级');
  } catch (error) {
    versionLine.textContent = '星图数据暂不可用';
    state.root.querySelector('[data-footer-version]').textContent = '载入失败';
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
  clearTimeout(state.nameLayoutTimer);
  state.nameLayoutTimer = null;
}

function addNameLabel(state, name, point, kind) {
  if (!name || !point) return;
  state.nameLabels.push({ id: state.nameLabels.length, name: String(name), point, kind });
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
      element.style.left = `${x}px`;
      element.style.top = `${y - 5}px`;
    }
    scheduleNameLayout(state);
    return;
  }

  const locationLimit = state.cameraRadius < 52 ? 300 : state.cameraRadius < 100 ? 180 : 90;
  const candidates = [];
  const previouslyVisible = state.visibleNameLabels || new Set();
  const context = state.nameMeasureContext || (state.nameMeasureContext = document.createElement('canvas').getContext('2d'));
  for (const label of state.nameLabels) {
    if (label.kind === 'location' && state.cameraRadius > 330) continue;
    vector.set(label.point.x, label.point.y, label.point.z).project(state.camera);
    if (vector.z < -1 || vector.z > 1) continue;
    const x = Math.round((vector.x * 0.5 + 0.5) * rect.width);
    const y = Math.round((-vector.y * 0.5 + 0.5) * rect.height);
    if (x < 8 || y < 8 || x > rect.width - 8 || y > rect.height - 8) continue;
    candidates.push({ ...label, x, y, wasVisible: previouslyVisible.has(label.id) });
  }
  const nextVisible = new Set();
  candidates.sort((a, b) => Number(b.wasVisible) - Number(a.wasVisible)
    || (a.kind === 'location' ? 1 : 0) - (b.kind === 'location' ? 1 : 0)
    || a.id - b.id);
  let locationsDrawn = 0;
  const occupied = [];
  const visibleItems = [];
  for (const item of candidates) {
    if (item.kind === 'location' && locationsDrawn >= locationLimit) continue;
    const fontSize = item.kind === 'system' ? 13 : 11;
    context.font = `600 ${fontSize}px Segoe UI, Microsoft YaHei, sans-serif`;
    const textWidth = item.textWidth ?? (item.textWidth = context.measureText(item.name).width);
    const boxWidth = Math.min(rect.width * 0.48, textWidth + 14);
    const box = { left: item.x - boxWidth / 2, right: item.x + boxWidth / 2, top: item.y - 22, bottom: item.y - 4 };
    if (occupied.some((prior) => box.left < prior.right + 3 && box.right + 3 > prior.left && box.top < prior.bottom + 2 && box.bottom + 2 > prior.top)) continue;
    occupied.push(box);
    nextVisible.add(item.id);
    visibleItems.push({ ...item, boxWidth, fontSize });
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
    element.style.left = `${item.x}px`;
    element.style.top = `${item.y - 5}px`;
    element.style.maxWidth = `${item.boxWidth}px`;
    element.style.fontSize = `${item.fontSize}px`;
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
    addNameLabel(state, titleForSystem(system), point, 'system');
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
  if (state.route.length > 1) {
    const routeCoordinates = [];
    for (let index = 1; index < state.route.length; index += 1) {
      const from = nodeByCode.get(state.route[index - 1]);
      const to = nodeByCode.get(state.route[index]);
      if (from && to) routeCoordinates.push(from.x, from.y, from.z, to.x, to.y, to.z);
    }
    const routeGeometry = new THREE.BufferGeometry();
    routeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(routeCoordinates, 3));
    state.mapGroup.add(new THREE.LineSegments(routeGeometry, new THREE.LineBasicMaterial({ color: 0xffd477, transparent: true, opacity: 0.98, depthWrite: false })));
  }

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
  ASTEROID_BELT: '小行星带', ASTEROID_FIELD: '小行星区域',
};
const LOCATION_TRANSLATIONS = {
  STAR: '恒星', PLANET: '行星', MOON: '卫星', LANDINGZONE: '城市与港口', CITY: '城市', STATION: '空间站',
  SPACESTATION: '空间站', OUTPOST: '前哨站', RESTSTOP: '服务站', JUMPPOINT: '跳跃点', ASTEROID: '小行星区域',
  CAVE: '洞穴', SETTLEMENT: '聚居地', CLUSTER: '星区', ASTEROIDBELT: '小行星带', ASTEROIDFIELD: '小行星区域', UNKNOWN: '未知地点',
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

const SPACE_LOCATION_NAME = /station|comm array|covalex|grim hex|gateway|jump point|asteroid mining|orbituary|ghost arena|ruin station|维克洛百货|通讯阵列|通信阵列|通讯矩阵|通信矩阵|空间站|星门|跳跃点|轨道讣闻|小行星采矿|竞技场/i;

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
  const locations = data.locations || [];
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

function orbitPositions(data) {
  const objects = bodyObjects(data);
  const star = objects.find((object) => String(object.type).toUpperCase() === 'STAR') || objects[0];
  const starAnchor = star?.anchorPosition || { x: 0, y: 0, z: 0 };
  const positions = new Map();
  const physicalTypes = new Set(['STAR', 'PLANET', 'SATELLITE', 'MOON']);
  const physical = objects.filter((object) => physicalTypes.has(String(object.type).toUpperCase()));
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
  const extents = [
    ...physical.map(exactRadius).filter(Number.isFinite),
    ...objects.map((object) => Number(object.regionRadiusMeters)).filter((value) => Number.isFinite(value) && value > 0),
    ...objects.map(fallbackDistance).filter((value) => Number.isFinite(value) && value > 0),
  ];
  const maxRadiusMeters = Math.max(1, ...extents);
  const worldScale = 132 / maxRadiusMeters;
  const project = (point) => ({
    x: (point.x - starAnchor.x) * worldScale,
    y: (point.y - starAnchor.y) * worldScale,
    z: (point.z - starAnchor.z) * worldScale,
  });
  if (star) positions.set(star.id, { x: 0, y: 0, z: 0 });
  for (const object of physical) {
    if (object.id === star?.id) continue;
    if (hasExactAnchor(object)) positions.set(object.id, project(object.anchorPosition));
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
    const radius = radiusMeters > 0
      ? radiusMeters * worldScale
      : (kind === 'JUMPPOINT' ? 0 : 3 + (index % 4) * 1.2);
    const direction = {
      x: Math.cos(latitude) * Math.cos(angle),
      y: Math.sin(latitude),
      z: Math.cos(latitude) * Math.sin(angle),
    };
    const regionCenter = object.regionCenterPosition
      && ['x', 'y', 'z'].every((axis) => Number.isFinite(Number(object.regionCenterPosition[axis])))
      ? project(object.regionCenterPosition)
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
    const parentPoint = positions.get(parentId) || { x: 0, y: 0, z: 0 };
    for (const [index, object] of (children.get(String(parentId ?? 'root')) || []).entries()) {
      if (visited.has(String(object.id))) continue;
      visited.add(String(object.id));
      if (!positions.has(object.id)) positions.set(object.id, fallbackPoint(object, parentPoint, index));
      placeChildren(object.id, depth + 1);
    }
  };
  if (star) placeChildren(star.id);
  for (const object of objects) {
    if (positions.has(object.id)) continue;
    const parentPoint = positions.get(object.parentId) || { x: 0, y: 0, z: 0 };
    positions.set(object.id, fallbackPoint(object, parentPoint, positions.size));
  }
  return { objects, positions, star };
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
  if (object.appearance === 'PLANET_GAS') {
    const points = [];
    for (let step = 0; step < 120; step += 1) {
      const angle = step / 120 * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(angle) * radius * 1.46, Math.sin(angle) * radius * 1.46, 0));
    }
    const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0xcaa979, transparent: true, opacity: 0.38, depthWrite: false }));
    group.add(ring);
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
  if (surfaceBody) {
    addCelestialSphere(state, { ...body, appearance: body.appearance || 'DEFAULT' }, bodyPosition, 55);
  } else {
    const star = objects.find((object) => String(object.type).toUpperCase() === 'STAR');
    if (star) {
      addCelestialSphere(state, { ...star, appearance: 'DEFAULT' }, bodyPosition, 10);
      if (!isStar) addNameLabel(state, star.nameZh || star.name, bodyPosition, 'celestial');
    }
    if (isStar) {
      for (const object of objects) {
        const objectKind = String(object.type).toUpperCase();
        if (objectKind === 'STAR' || !object.anchorPosition) continue;
        const point = projectWorldPosition(object.anchorPosition);
        addCelestialSphere(state, { ...object, appearance: object.appearance || 'DEFAULT' }, point, bodyRadius(object) * 0.5);
        addNameLabel(state, object.nameZh || object.name, point, 'celestial');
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
        point = { x: 0, y: 0, z: 56.8 };
      } else point = { x: dx / length * 56.8, y: dy / length * 56.8, z: dz / length * 56.8 };
    } else {
      point = projectWorldPosition(location.position);
    }
    visibleLocations.push(location);
    mapped.push(point);
    addNameLabel(state, location.nameZh || location.name, point, 'location');
    positions.push(point.x, point.y, point.z);
    const color = encodeColor(THREE, location.hidden ? 0x8c9ba3 : locationColor(location.type));
    colors.push(color.r, color.g, color.b);
  }
  addNameLabel(state, body.nameZh || body.name, bodyPosition, 'celestial');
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
  state.celestialPointIndex = new Map([[body.id, bodyPosition]]);
  const childBodies = objects.filter((entry) => String(entry.parentId) === String(body.id));
  const viewLabel = surfaceBody ? '表面与近轨道地点' : isRegion ? '区域内地点' : '星系太空地点';
  const precision = surfaceBody ? '地表地点贴合天体表面，轨道设施使用 API 世界坐标' : isRegion ? '按 API 世界坐标映射到小行星带' : '汇总星系内太空地点并按 API 世界坐标定位';
  state.root.querySelector('[data-precision-note]').textContent = `${visibleLocations.length.toLocaleString('zh-CN')} 条地点 · ${childBodies.length} 个下级天体 · ${precision}`;
  state.root.querySelector('[data-legend]').innerHTML = surfaceBody
    ? `<span><i class="location"></i>表面地点</span><span><i class="station"></i>空间站与城市</span><span><i class="moon"></i>特殊记录</span>`
    : `<span><i class="star"></i>恒星系中心</span><span><i class="planet"></i>天体锚点</span><span><i class="location"></i>${isRegion ? '区域地点' : '空间地点'}</span>`;
  state.root.querySelector('[data-list-kicker]').textContent = `${body.nameZh || body.name} · ${viewLabel}`;
  state.root.querySelector('[data-list-count]').textContent = visibleLocations.length.toLocaleString('zh-CN');
  state.root.querySelector('[data-list-foot]').textContent = visibleLocations.length ? '点击地点可放大定位，并查看所属天体、区域与坐标' : '当前对象没有可定位的地点记录';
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
    state.root.querySelector('[data-body-select-wrap]').hidden = true;
    state.root.querySelector('[data-back-system]').hidden = true;
    const { objects, positions, star } = orbitPositions(data);
    state.bodyPointIndex = positions;
    state.systemOrbitPositions = positions;
    state.celestialPointIndex = positions;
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
        addRegionOrbit(state, object, positions.get(object.parentId) || { x: 0, y: 0, z: 0 }, positions.get(object.id));
      } else addCelestialSphere(state, object, positions.get(object.id), bodyRadius(object));
      addNameLabel(state, object.nameZh || object.name, positions.get(object.id), ['ASTEROID_BELT', 'ASTEROID_FIELD'].includes(kind) ? 'location' : 'celestial');
    }
    if (state.selectedItem?.id != null) {
      const point = positions.get(state.selectedItem.id);
      if (point) makeMarker(state, point, 0xffd477);
    }
    note.textContent = '单击聚焦，继续缩放查看天体地点；双击快速进入。轨道按统一比例显示，球体为辨识效果放大。';
    state.root.querySelector('[data-legend]').innerHTML = `<span><i class="star"></i>恒星</span><span><i class="planet"></i>行星</span><span><i class="moon"></i>卫星</span><span><i class="location"></i>小行星带与区域</span><span><i class="orbit"></i>所属层级轨道</span>`;
    state.root.querySelector('[data-list-kicker]').textContent = `${titleForSystem(data.system)} · 天体结构`;
    state.root.querySelector('[data-list-count]').textContent = objects.length.toLocaleString('zh-CN');
    state.root.querySelector('[data-list-foot]').textContent = '点击天体聚焦，滚轮放大查看地点，双击快速进入';
    renderSystemList(state);
    if (state.selectedItem?.id != null) focusCamera(state, positions.get(state.selectedItem.id) || { x: 0, y: 0, z: 0 }, 105, false);
    else focusCamera(state, { x: 0, y: 0, z: 0 }, 230, false);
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

function buildRouteSelects(state) {
  const options = state.galaxy.systems.map((system) => `<option value="${escapeHtml(system.code)}">${escapeHtml(titleForSystem(system))} · ${escapeHtml(system.name)}</option>`).join('');
  for (const select of state.root.querySelectorAll('[data-route-from], [data-route-to]')) {
    select.insertAdjacentHTML('beforeend', options);
  }
}

function makeResultButton(item, type, secondary = '') {
  const glyph = type === 'system' ? '✦' : type === 'celestial' ? (String(item.type).toUpperCase() === 'STAR' ? '☼' : '◉') : '•';
  const depth = type === 'celestial' ? Math.min(4, Number(item._depth) || 0) : 0;
  return `<button type="button" class="starmap-result-item" role="option" style="--starmap-depth:${depth}" data-item-type="${escapeHtml(type)}" data-item-id="${escapeHtml(item.instanceId || item.code || item.id)}">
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
    state.resultList.innerHTML = systems.map((system) => makeResultButton(system, 'system', `${Number(system.celestialObjectCount || 0)} 个天体 · ${Number(system.exactLocationCount || 0).toLocaleString('zh-CN')} 个地点`)).join('');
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
    }
    state.resultList.innerHTML = entries.length ? entries.join('') : '<div class="starmap-empty-list">这个视图暂时没有匹配对象</div>';
    const size = entries.length;
    state.root.querySelector('[data-list-count]').textContent = size.toLocaleString('zh-CN');
  }
}

async function ensureLocationIndex(state) {
  if (state.locationsIndex) return state.locationsIndex;
  if (state.indexPromise) return state.indexPromise;
  state.root.querySelector('[data-list-foot]').textContent = '正在载入地点搜索索引…';
  const hash = state.manifest?.files?.locationsIndex || state.manifest?.source?.gameVersion || '1';
  state.indexPromise = loadJson(`${BASE}/locations-index.json?v=${encodeURIComponent(hash)}`)
    .then((index) => {
      state.locationsIndex = index.locations || [];
      if (!state.root.querySelector('[data-search]').value.trim()) state.root.querySelector('[data-list-foot]').textContent = '地点索引已就绪 · 支持中英文搜索';
      return state.locationsIndex;
    })
    .catch((error) => { state.root.querySelector('[data-list-foot]').textContent = error.message; throw error; })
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
  if (!body || !state.systemData || state.layerTransition || state.view !== 'system') return;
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

async function returnToOrbits(state) {
  if (state.view !== 'system' || state.subview !== 'locations' || state.layerTransition) return;
  state.layerTransition = true;
  try {
    await redrawLayer(state, () => {
      state.subview = 'orbits';
      state.selectedItem = state.selectedBody || state.selectedSystem;
      updateSceneHead(state);
      drawSystem(state);
      const point = state.systemOrbitPositions?.get(state.selectedBody?.id) || { x: 0, y: 0, z: 0 };
      focusCamera(state, point, 345, false);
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

function handleZoomThresholds(state) {
  if (state.layerTransition) return;
  const systemPoint = state.exactPointIndex?.get(state.selectedSystem?.code);
  const centeredOnSystem = systemPoint && state.target.distanceTo(new state.THREE.Vector3(systemPoint.x, systemPoint.y, systemPoint.z)) < 42;
  const selectedBodyPoint = state.selectedItem?.id != null
    ? state.systemOrbitPositions?.get(state.selectedItem.id)
    : null;
  const centeredOnBody = selectedBodyPoint && state.target.distanceTo(new state.THREE.Vector3(selectedBodyPoint.x, selectedBodyPoint.y, selectedBodyPoint.z)) < 30;
  if (state.view === 'galaxy' && state.cameraRadius <= 68 && state.selectedSystem && centeredOnSystem) {
    void enterSystem(state, state.selectedSystem);
  } else if (state.view === 'system' && state.subview === 'orbits' && state.cameraRadius <= 48
    && (state.selectedItem?.anchorUuid || Number.isFinite(state.selectedItem?.regionRadiusMeters)) && centeredOnBody) {
    const body = state.systemData?.celestialObjects?.find((item) => String(item.id) === String(state.selectedItem.id));
    if (body) void enterBodyLocations(state, body);
  } else if (state.view === 'system' && state.subview === 'locations' && state.cameraRadius >= 325) {
    void returnToOrbits(state);
  } else if (state.view === 'system' && state.subview === 'orbits' && state.cameraRadius >= 425) {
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
  state.selectedBody = bodyObjects(state.systemData).find((object) => String(object.id) === String(fullLocation.regionId))
    || bodyObjects(state.systemData).find((object) => String(object.id) === String(fullLocation.bodyId) || object.anchorUuid === fullLocation.bodyUuid) || null;
  state.selectedItem = fullLocation;
  updateSceneHead(state);
  drawSystem(state);
  renderDetail(state, fullLocation, 'location');
  focusCamera(state, state.locationPointIndex?.get(fullLocation.instanceId) || { x: 0, y: 0, z: 0 }, 65, true);
}

function selectCelestial(state, object) {
  if (!object) return;
  state.selectedItem = object;
  if (object.anchorUuid || Number.isFinite(object.regionRadiusMeters)) state.selectedBody = object;
  renderDetail(state, object, 'celestial');
  const point = state.celestialPointIndex?.get(object.id);
  if (point) {
    if (state.marker) { state.mapGroup.remove(state.marker); state.marker = null; }
    makeMarker(state, point, String(object.type).toUpperCase() === 'STAR' ? 0xffd477 : 0x68d9ed);
    focusCamera(state, point, 90, true);
  }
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
      : item.coordinateQuality === 'location-proxy' ? '德拉玛没有独立坐标，位置按轨道数据估算' : item.anchorPosition ? 'API 天体世界坐标 · 系统内统一比例缩放' : '天体属性 · 估算位置')
    : item.position ? 'API 星系坐标' : '坐标未知';
  const metadata = isSystem
    ? `<div class="starmap-detail-grid"><div><span>星系代码</span><strong>${escapeHtml(item.code)}</strong></div><div><span>状态</span><strong>${item.statusCode === 'P' ? '已开放' : '未知'}</strong></div><div><span>恒星与行星记录</span><strong>${Number(item.celestialObjectCount || 0).toLocaleString('zh-CN')}</strong></div><div><span>精确地点记录</span><strong>${Number(item.exactLocationCount || 0).toLocaleString('zh-CN')}</strong></div><div><span>阵营</span><strong>${escapeHtml(item.affiliation?.join('、') || '未知')}</strong></div><div><span>星系坐标</span><strong>${escapeHtml(coordinate)}</strong></div></div>`
    : kind === 'celestial'
      ? `<div class="starmap-detail-grid"><div><span>所属星系</span><strong>${escapeHtml(titleForSystem(system?.code ? system : state.selectedSystem))}</strong></div><div><span>天体类型</span><strong>${escapeHtml(BODY_TRANSLATIONS[String(item.type).toUpperCase()] || '天体')}</strong></div><div><span>天体类别</span><strong>${escapeHtml(item.subTypeZh || item.subType || '未知')}</strong></div><div><span>天体半径数据</span><strong>${Number.isFinite(item.radiusMeters) && item.radiusMeters > 0 ? `${(Number(item.radiusMeters) / 1000).toLocaleString('zh-CN', { maximumFractionDigits: 1 })} km · ${item.radiusSource === 'celestial-km' ? '星图数据' : '地点数据'}` : '未知'}</strong></div><div><span>距所属天体</span><strong>${escapeHtml(parentDistanceText)}</strong></div><div><span>宜居记录</span><strong>${item.habitable === true ? '是' : item.habitable === false ? '否' : '未知'}</strong></div><div><span>数据精度</span><strong>${escapeHtml(precision)}</strong></div>${item.anchorPosition ? `<div class="wide"><span>天体世界坐标</span><strong class="starmap-coordinate">${escapeHtml(formatVector(item.anchorPosition))}</strong></div>` : ''}${item.parentId ? `<div class="wide"><span>所属天体</span><strong>${escapeHtml(state.systemData?.celestialObjects?.find((entry) => entry.id === item.parentId)?.nameZh || '恒星系')}</strong></div>` : ''}</div>`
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
  if (event.target.closest('[data-route-calc]')) { calculateRoute(state); return; }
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
    state.subview = 'orbits';
    state.selectedItem = state.selectedBody || state.selectedSystem;
    drawSystem(state);
    return;
  }
  if (event.target.closest('[data-reset-view]')) { resetCamera(state); return; }
  if (event.target.closest('[data-focus]')) { focusSelected(state); return; }
  const zoom = event.target.closest('[data-zoom]');
  if (zoom) { state.cameraAnimationToken = (state.cameraAnimationToken || 0) + 1; state.cameraRadius = Math.max(24, Math.min(1000, state.cameraRadius * (zoom.dataset.zoom === 'in' ? 0.82 : 1.22))); updateCamera(state); handleZoomThresholds(state); }
}

function handleChange(state, event) {
  if (event.target.matches('[data-type-filter]')) renderSystemList(state);
  if (event.target.matches('[data-body-select]')) {
    state.selectedBody = bodyObjects(state.systemData).find((object) => String(object.id) === event.target.value) || null;
    state.selectedItem = state.selectedBody;
    drawSystem(state);
    if (state.selectedBody) renderDetail(state, state.selectedBody, 'celestial');
  }
  if (event.target.matches('[data-route-from], [data-route-to]')) calculateRoute(state, true);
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

function calculateRoute(state, quiet = false) {
  const from = state.root.querySelector('[data-route-from]').value;
  const to = state.root.querySelector('[data-route-to]').value;
  const output = state.root.querySelector('[data-route-result]');
  if (!from || !to) { if (!quiet) output.textContent = '请先选择路线起点和终点'; return; }
  if (from === to) { output.textContent = '起点和终点相同'; return; }
  const graph = new Map(state.galaxy.systems.map((system) => [system.code, []]));
  for (const jump of state.galaxy.jumpPoints || []) {
    if (!graph.has(jump.from) || !graph.has(jump.to) || jump.from === jump.to) continue;
    graph.get(jump.from).push(jump.to);
    graph.get(jump.to).push(jump.from);
  }
  const queue = [from];
  const previous = new Map([[from, null]]);
  while (queue.length && !previous.has(to)) {
    const current = queue.shift();
    for (const next of graph.get(current) || []) if (!previous.has(next)) { previous.set(next, current); queue.push(next); }
  }
  if (!previous.has(to)) { output.textContent = '现有跳跃点数据中没有连接路线'; state.route = []; drawGalaxy(state); return; }
  const path = [];
  for (let current = to; current; current = previous.get(current)) path.unshift(current);
  state.route = path;
  const names = systemsByCode(state);
  output.innerHTML = `<strong>${path.length - 1} 次跳跃</strong><span>${path.map((code) => escapeHtml(titleForSystem(names.get(code)))).join(' <i>→</i> ')}</span><small>依据社区跳跃点关系计算，不代表实时通行状态</small>`;
  if (state.view === 'galaxy') drawGalaxy(state);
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
  if (!hit) return;
  const object = hit.object;
  const value = object.userData.value || object.userData.values?.[hit.index];
  if (!value) return;
  if (object.userData.kind === 'system' || object.userData.kind === 'systems') {
    if (doubleClick) void enterSystem(state, value);
    else void selectSystem(state, value);
  }
  else if (object.userData.kind === 'locations') void selectLocation(state, value);
  else if (object.userData.kind === 'celestial') {
    if (doubleClick && state.view === 'system') void enterBodyLocations(state, value);
    else selectCelestial(state, value);
  }
}

function pointerDown(state, event) {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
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
    state.cameraRadius = Math.max(28, Math.min(900, state.cameraRadius * (state.touchGesture.distance / Math.max(distance, 1))));
    panCamera(state, midX - state.touchGesture.midX, midY - state.touchGesture.midY);
    state.touchGesture = { distance, midX, midY };
    updateCamera(state);
    handleZoomThresholds(state);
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
  state.cameraAnimationToken = (state.cameraAnimationToken || 0) + 1;
  state.cameraRadius = Math.max(24, Math.min(1000, state.cameraRadius * Math.exp(event.deltaY * 0.001)));
  updateCamera(state);
  handleZoomThresholds(state);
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
  state.target?.set(0, 0, 0);
  state.theta = 0.24;
  state.phi = 1.12;
  state.cameraRadius = state.view === 'galaxy' ? 265 : 230;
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
