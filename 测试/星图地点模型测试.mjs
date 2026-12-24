import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../脚本/工具/星图.js', import.meta.url), 'utf8');
const threeSource = await readFile(new URL('../脚本/第三方/three.min.js', import.meta.url), 'utf8');
const context = { console: { log() {}, warn() {}, error() {} } };
vm.runInNewContext(threeSource, context);
const THREE = context.THREE;

function extractFunction(name, nextName) {
  const start = source.indexOf(`function ${name}(`);
  const end = source.indexOf(`\nfunction ${nextName}(`, start);
  assert.ok(start >= 0 && end > start, `找不到 ${name}`);
  return new Function('THREE', `${source.slice(start, end)}\nreturn ${name};`)(THREE);
}

const readLocationModelGlb = extractFunction('readLocationModelGlb', 'loadLocationModelTemplate');
const locationModelStyle = extractFunction('locationModelStyle', 'readLocationModelGlb');
const bodyRadiusForTest = extractFunction('bodyRadius', 'addRegionOrbit');
const locationModelTargetDiameter = (() => {
  const start = source.indexOf('function locationModelTargetDiameter(');
  const end = source.indexOf('\nfunction readLocationModelGlb(', start);
  assert.ok(start >= 0 && end > start, '找不到地点模型比例逻辑');
  const locationParentMap = extractFunction('locationParentMap', 'locationRadiusRatio');
  return new Function('locationModelStyle', 'locationParentMap', 'bodyRadius', `${source.slice(start, end)}\nreturn locationModelTargetDiameter;`)(
    locationModelStyle, locationParentMap, bodyRadiusForTest,
  );
})();
const detailFactorStart = source.indexOf('function locationModelDetailFactor(');
const detailFactorEnd = source.indexOf('\nfunction buildLocationModelGroup(', detailFactorStart);
assert.ok(detailFactorStart >= 0 && detailFactorEnd > detailFactorStart, '找不到地点模型近景层级逻辑');
const locationModelDetailFactor = new Function(`${source.slice(detailFactorStart, detailFactorEnd)}\nreturn locationModelDetailFactor;`)();
const isLocationLabelInDetailRange = new Function(`${source.slice(detailFactorStart, detailFactorEnd)}\nreturn isLocationLabelInDetailRange;`)();
const focusCameraStart = source.indexOf('function focusLocationCamera(');
const focusCameraEnd = source.indexOf('\nfunction selectCelestial(', focusCameraStart);
assert.ok(focusCameraStart >= 0 && focusCameraEnd > focusCameraStart, '找不到表面地点聚焦逻辑');
const focusLocationCamera = new Function('THREE', 'focusCamera', `${source.slice(focusCameraStart, focusCameraEnd)}\nreturn focusLocationCamera;`)(THREE, (...args) => focusCalls.push(args));
const focusCalls = [];
const modelNames = ['orbital-station', 'settlement', 'outpost', 'cave', 'jump-point', 'asteroid-cluster', 'navigation-beacon'];

test('七种原创地点模型均为有效 GLB，且单个资源控制在 100 KB 内', async () => {
  let totalBytes = 0;
  for (const name of modelNames) {
    const url = new URL(`../星图模型/${name}.glb`, import.meta.url);
    const file = await readFile(url);
    totalBytes += file.byteLength;
    assert.ok(file.byteLength < 100 * 1024, `${name} 超过 100 KB`);
    const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    const template = readLocationModelGlb(buffer, THREE);
    assert.ok(template.parts.length > 0, `${name} 没有可渲染网格`);
    assert.ok(template.maxDimension > 0 && template.maxDimension < 13, `${name} 模型尺寸边界异常`);
    assert.ok(Number.isFinite(template.minY), `${name} 缺少地表落点边界`);
    for (const part of template.parts) {
      assert.ok(part.geometry.getAttribute('position').count > 0, `${name} 网格没有顶点`);
      assert.ok(part.geometry.index.count > 0, `${name} 网格没有三角面`);
      assert.ok(part.material.name, `${name} 网格没有材质名称`);
      part.geometry.dispose();
    }
  }
  assert.ok(totalBytes < 400 * 1024, `模型包总计 ${(totalBytes / 1024).toFixed(1)} KB`);
});

test('地点类型映射到有区分度的本地模型', () => {
  const cases = [
    [{ type: 'Manmade' }, 'orbital-station'],
    [{ type: 'Outpost' }, 'outpost'],
    [{ type: 'Outpost', name: 'Cave Entrance' }, 'cave'],
    [{ type: 'LandingZone' }, 'settlement'],
    [{ type: 'JumpPoint' }, 'jump-point'],
    [{ type: 'Asteroid_ValidQT' }, 'asteroid-cluster'],
    [{ type: 'PointOfInterest' }, 'navigation-beacon'],
  ];
  for (const [location, expectedAsset] of cases) assert.equal(locationModelStyle(location).asset, expectedAsset);
});

test('星系视图模型按关联天体缩放，地表模型保持在天体尺度内', () => {
  const moon = { id: 'moon-1', anchorUuid: 'moon-anchor', type: 'MOON', radiusMeters: 1_000_000 };
  const planet = { id: 'planet-1', anchorUuid: 'planet-anchor', type: 'PLANET', radiusMeters: 7_450_000 };
  const state = {
    systemData: { celestialObjects: [moon, planet] },
    celestialPointIndex: new Map([[moon.id, { x: 0, y: 0, z: 0 }], [planet.id, { x: 20, y: 0, z: 0 }]]),
  };
  const moonLocation = { type: 'Outpost', bodyUuid: moon.anchorUuid };
  const moonDiameter = locationModelTargetDiameter(state, moonLocation, { x: 0, y: 0, z: 0 }, false);
  const planetDiameter = locationModelTargetDiameter(state, { type: 'Manmade', bodyUuid: planet.anchorUuid }, { x: 20, y: 0, z: 0 }, false);
  const surfaceDiameter = locationModelTargetDiameter(state, moonLocation, { x: 0, y: 55.12, z: 0 }, true);
  assert.ok(moonDiameter < bodyRadiusForTest(moon), '小天体旁的模型必须明显小于天体直径');
  assert.ok(planetDiameter > moonDiameter, '关联较大天体的设施模型应按天体相对放大');
  assert.ok(surfaceDiameter < 55.12 * 0.1, '地表示意模型必须远小于星球');
  assert.ok(planetDiameter <= 0.62, '星系视图模型应小于最小天体直径');
  const largestSelectedModel = Math.max(...[
    { type: 'Asteroid' }, { type: 'JumpPoint' }, { type: 'Cave' }, { type: 'LandingZone' },
    { type: 'Outpost' }, { type: 'Manmade' }, { type: 'PointOfInterest' },
  ].map((location) => locationModelStyle(location).worldMaxDiameter * 1.25));
  assert.ok(largestSelectedModel < 0.85, '选中模型也不能大于星图中最小行星的直径');
});

test('模型加载启用版本缓存，地点模型采用连续淡出层级', () => {
  assert.match(source, /LOCATION_MODEL_VERSION = 'v1'/);
  assert.match(source, /cache: 'force-cache'/);
  assert.match(source, /function updateLocationModelLod\(/);
  assert.match(source, /group\.userData\.lodStart = 110/);
  assert.match(source, /group\.userData\.lodEnd = 300/);
});

test('聚焦地表地点时镜头从天体外侧观察模型', () => {
  const state = { THREE, theta: 0.24, phi: 1.12 };
  focusLocationCamera(state, { x: 0, y: 55.12, z: 0 }, true);
  assert.ok(Math.abs(state.theta) < 1e-6);
  assert.ok(Math.abs(state.phi) < 1e-6);
  assert.equal(focusCalls.at(-1)[2], 28);
  const orbitalState = { THREE, theta: 0.24, phi: 1.12 };
  focusLocationCamera(orbitalState, { x: 100, y: 0, z: 0 }, false);
  assert.equal(orbitalState.theta, 0.24);
  assert.equal(focusCalls.at(-1)[2], 65);
});

test('近景只突出焦点附近的设施模型，远处地点回到标记层', () => {
  assert.equal(locationModelDetailFactor(0, 28, true), 1.25);
  assert.equal(locationModelDetailFactor(0, 28), 1);
  assert.equal(locationModelDetailFactor(100, 28), 0);
  const middle = locationModelDetailFactor(28, 28);
  assert.ok(middle > 0 && middle < 1, `过渡距离应平滑渐隐，实际 ${middle}`);
  assert.equal(isLocationLabelInDetailRange(100, 28), false);
  assert.equal(isLocationLabelInDetailRange(20, 28), true);
  assert.equal(isLocationLabelInDetailRange(100, 28, true), true);
  assert.equal(isLocationLabelInDetailRange(100, 150), true);
});
