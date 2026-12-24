import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../脚本/工具/星图.js', import.meta.url), 'utf8');
const threeSource = await readFile(new URL('../脚本/第三方/three.min.js', import.meta.url), 'utf8');
const executableSource = source
  .replace(/^import .*?;\s*/m, '')
  .replace(/\bexport\s+/g, '');
const context = { console: { log() {}, warn() {}, error() {} } };
vm.createContext(context);
vm.runInContext(`${executableSource}\nglobalThis.__orbitPositions = orbitPositions; globalThis.__fitSystemView = systemViewFitRadius; globalThis.__handleZoomThresholds = handleZoomThresholds; globalThis.__maxCameraRadius = maxCameraRadius; globalThis.__bodyRadius = bodyRadius;`, context);
const threeContext = { console: { log() {}, warn() {}, error() {} } };
vm.runInNewContext(threeSource, threeContext);
const THREE = threeContext.THREE;

async function loadSystem(code) {
  const data = JSON.parse(await readFile(new URL(`../星图数据/系统/${code}.json`, import.meta.url), 'utf8'));
  return { data, layout: context.__orbitPositions(data) };
}

function radius(point) {
  return Math.hypot(point.x, point.y, point.z);
}

test('尼克斯小行星带的轨道字段不会把行星缩成中心一团', async () => {
  const { data, layout } = await loadSystem('NYX');
  const planet = (name) => {
    const object = data.celestialObjects.find((entry) => entry.nameZh === name);
    return layout.positions.get(object.id);
  };

  assert.equal(layout.compressed, false, '尼克斯当前有效绘制范围无需压缩');
  assert.ok(radius(planet('尼克斯 III')) > 95, '外侧行星应占据清晰可见的轨道范围');
  assert.ok(radius(planet('尼克斯 I')) > 15, '内侧行星应与恒星保持可辨距离');

  const altered = structuredClone(data);
  altered.celestialObjects.find((entry) => entry.nameZh === '基格小行星带').distance = 9999;
  const changedLayout = context.__orbitPositions(altered);
  const originalPoint = planet('尼克斯 III');
  const changedPlanet = altered.celestialObjects.find((entry) => entry.nameZh === '尼克斯 III');
  const changedPoint = changedLayout.positions.get(changedPlanet.id);
  assert.ok(Math.hypot(originalPoint.x - changedPoint.x, originalPoint.y - changedPoint.y, originalPoint.z - changedPoint.z) < 1e-8,
    '区域已有实际半径时，不应被未用于绘制的 distance 字段改变缩放');
});

test('三个开放星系的天体与空间地点投影都保持有限且有可见范围', async () => {
  for (const code of ['STANTON', 'NYX', 'PYRO']) {
    const { layout } = await loadSystem(code);
    const points = [
      ...layout.positions.values(),
      ...layout.spaceLocations.map((location) => layout.project(location.position)),
    ];
    assert.ok(points.length > 0, `${code} 应有可绘制坐标`);
    assert.ok(points.every((point) => [point.x, point.y, point.z].every(Number.isFinite)), `${code} 出现无效坐标`);
    assert.ok(Math.max(...points.map(radius)) > 100, `${code} 的初始星系范围不应挤在中心`);
  }
});

test('派罗 IV 虽在源数据中归类为行星，也会与母体派罗 V 拉开显示距离', async () => {
  const { data, layout } = await loadSystem('PYRO');
  const planetV = data.celestialObjects.find((object) => object.name === 'Pyro V');
  const planetIV = data.celestialObjects.find((object) => object.name === 'Pyro IV');
  assert.ok(planetV && planetIV, '快照应有派罗 V 与派罗 IV');
  assert.equal(planetIV.type, 'PLANET', '保留上游天体类型');
  assert.equal(String(planetIV.parentId), String(planetV.id), '派罗 IV 的上游父级是派罗 V');

  const projectedV = layout.positions.get(planetV.id);
  const projectedIV = layout.positions.get(planetIV.id);
  const projectedDistance = Math.hypot(projectedIV.x - projectedV.x, projectedIV.y - projectedV.y, projectedIV.z - projectedV.z);
  const visibleClearance = context.__bodyRadius(planetV) + context.__bodyRadius(planetIV) + 1.1;
  assert.ok(projectedDistance >= visibleClearance, '显示坐标需足以分开两颗球体，真实坐标仍留在快照中');
  assert.ok(projectedDistance < 20, '分离只用于避免视觉重叠，不能把子天体推到系统外圈');
});

test('空地点视图说明数据快照缺少坐标而不是加载失败', () => {
  assert.match(source, /当前星图快照没有提供「\$\{bodyName\}」的地表地点坐标/);
  assert.match(source, /这里留空表示缺少可用地点数据，不代表加载失败/);
  assert.match(source, /data-no-data-copy/);
});

test('派罗 RMB 地点显示中文释义，保留代码后缀；小行星群编号继续保留', async () => {
  const { data } = await loadSystem('PYRO');
  const rmb = data.locations.find((location) => location.name === 'RMB-KYUS');
  const cluster = data.locations.find((location) => location.name === 'Cluster KKE-717');
  assert.equal(rmb?.nameZh, '焰火联合远程采矿基地-KYUS');
  assert.equal(cluster?.nameZh, '小行星群 KKE-717');
  assert.match(source, /RMB = Remote Mining Base/);
});

test('尼克斯 QV 采矿点与已有关联星区仍保留', async () => {
  const { data } = await loadSystem('NYX');
  assert.equal(data.locations.filter((location) => location.name === 'QV Extraction Station').length, 40);
  assert.ok(data.celestialObjects.some((object) => object.derivedRegion === 'QV_EXTRACTION'));
});

test('系统初始视野在手机与桌面比例下都能完整容纳天体和太空地点', async () => {
  for (const code of ['STANTON', 'NYX', 'PYRO']) {
    const { layout } = await loadSystem(code);
    for (const aspect of [0.62, 1.4]) {
      const state = {
        THREE,
        camera: new THREE.PerspectiveCamera(45, aspect, 0.1, 5000),
        target: new THREE.Vector3(),
        theta: 0.24,
        phi: 1.12,
        cameraRadius: 230,
        systemOrbitPositions: layout.positions,
        orbitSpaceLocations: layout.spaceLocations,
        systemProjection: layout.project,
      };
      const aim = () => {
        const sinPhi = Math.sin(state.phi);
        state.camera.position.set(
          state.cameraRadius * sinPhi * Math.sin(state.theta),
          state.cameraRadius * Math.cos(state.phi),
          state.cameraRadius * sinPhi * Math.cos(state.theta),
        );
        state.camera.lookAt(state.target);
        state.camera.updateMatrixWorld();
      };
      aim();
      state.cameraRadius = context.__fitSystemView(state);
      aim();
      assert.ok(state.cameraRadius <= 1000, `${code} 的完整视野超出系统视角缩放上限`);
      const points = [
        ...layout.positions.values(),
        ...layout.spaceLocations.map((location) => layout.project(location.position)),
      ];
      for (const point of points) {
        const projected = new THREE.Vector3(point.x, point.y, point.z).project(state.camera);
        assert.ok(Math.abs(projected.x) < 0.8, `${code} 横向地点仍超出初始画面`);
        assert.ok(Math.abs(projected.y) < 0.8, `${code} 纵向地点仍超出初始画面`);
      }
    }
  }
});

test('星系层级只在缩小时回退，且按自适配视野计算回退距离', () => {
  const state = {
    layerTransition: false,
    view: 'system',
    subview: 'orbits',
    selectedSystem: { code: 'NYX' },
    selectedItem: null,
    exactPointIndex: new Map(),
    systemFitRadius: 875,
    cameraRadius: 1200,
    target: new THREE.Vector3(),
    THREE,
  };
  context.__returnCount = 0;
  context.returnToGalaxy = () => { context.__returnCount += 1; };

  context.__handleZoomThresholds(state, 'in');
  assert.equal(context.__returnCount, 0, '放大不能触发回到星系总览');
  state.cameraRadius = 900;
  context.__handleZoomThresholds(state, 'out');
  assert.equal(context.__returnCount, 0, '刚开始缩小仍应留在当前星系');
  state.cameraRadius = 1200;
  context.__handleZoomThresholds(state, 'out');
  assert.equal(context.__returnCount, 1, '缩小超过当前系统视野阈值后才回到星系总览');
  assert.ok(context.__maxCameraRadius(state) > 1200, '缩放上限应允许越过回退阈值');
});

test('场景标题栏的返回上一级按钮排在聚焦按钮前，并按层级返回', () => {
  const actions = source.match(/<div class="starmap-scene-actions">([\s\S]*?)<\/div>/)?.[1] || '';
  assert.ok(actions.indexOf('data-back-level') >= 0 && actions.indexOf('data-back-level') < actions.indexOf('data-focus'));
  assert.match(source, /if \(state\.subview === 'locations'\) void returnToOrbits\(state\);\s*else void returnToGalaxy\(state\);/);
});
