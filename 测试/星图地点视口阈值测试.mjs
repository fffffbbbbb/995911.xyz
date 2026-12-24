import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const sourceUrl = new URL('../脚本/工具/星图.js', import.meta.url);
const threeUrl = new URL('../脚本/第三方/three.min.js', import.meta.url);
const source = await readFile(sourceUrl, 'utf8');
const threeSource = await readFile(threeUrl, 'utf8');
const threeContext = { console: { log() {}, warn() {}, error() {} } };
vm.runInNewContext(threeSource, threeContext);
const THREE = threeContext.THREE;

const helperStart = source.indexOf('function requiredCameraRadius(');
const helperEnd = source.indexOf('\nfunction makeMarker(', helperStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, '找不到地点视口缩放计算函数');
const { locationLayerExitRadius, maxCameraRadius } = new Function(
  `${source.slice(helperStart, helperEnd)}\nreturn { locationLayerExitRadius, maxCameraRadius };`,
)();

function aimCamera(state) {
  const sinPhi = Math.sin(state.phi);
  state.camera.position.set(
    state.target.x + state.cameraRadius * sinPhi * Math.sin(state.theta),
    state.target.y + state.cameraRadius * Math.cos(state.phi),
    state.target.z + state.cameraRadius * sinPhi * Math.cos(state.theta),
  );
  state.camera.lookAt(state.target);
  state.camera.updateMatrixWorld();
}

function makeState(aspect) {
  const state = {
    THREE,
    camera: new THREE.PerspectiveCamera(45, aspect, 0.1, 2000),
    target: new THREE.Vector3(),
    theta: 0.24,
    phi: 1.12,
    cameraRadius: 240,
    view: 'system',
    subview: 'locations',
    locationLayerPoints: [],
  };
  aimCamera(state);
  const right = new THREE.Vector3().setFromMatrixColumn(state.camera.matrixWorld, 0).normalize();
  const up = new THREE.Vector3().setFromMatrixColumn(state.camera.matrixWorld, 1).normalize();
  state.locationLayerPoints = [
    right.clone().multiplyScalar(126),
    right.clone().multiplyScalar(-126),
    up.clone().multiplyScalar(126),
    up.clone().multiplyScalar(-126),
  ];
  return state;
}

function assertPointsFit(state, radius) {
  state.cameraRadius = radius;
  aimCamera(state);
  for (const point of state.locationLayerPoints) {
    const projected = point.clone().project(state.camera);
    assert.ok(Math.abs(projected.x) < 0.8, `横向仍超出视口，NDC=${projected.x}`);
    assert.ok(Math.abs(projected.y) < 0.8, `纵向仍超出视口，NDC=${projected.y}`);
    assert.ok(projected.z > -1 && projected.z < 1, `地点仍在相机裁切范围外，NDC=${projected.z}`);
  }
}

test('手机窄屏先完整展示远端地点，再允许返回上一级', () => {
  const state = makeState(0.62);
  const exitRadius = locationLayerExitRadius(state);
  assert.ok(exitRadius > 325, `远端点应提高缩小阈值，实际 ${exitRadius}`);
  assert.ok(exitRadius <= 1700, `退出阈值超过允许范围，实际 ${exitRadius}`);
  assertPointsFit(state, exitRadius);
  assert.equal(maxCameraRadius(state), 1800);
});

test('地点层以所选远端位置为视角中心时仍会重新计算完整视野', () => {
  const state = makeState(0.62);
  state.target.copy(state.locationLayerPoints[0]);
  aimCamera(state);
  const exitRadius = locationLayerExitRadius(state);
  assert.ok(exitRadius > 325, `远端目标应延后层级切换，实际 ${exitRadius}`);
  assert.ok(exitRadius <= maxCameraRadius(state), `退出阈值超过最大缩小距离，实际 ${exitRadius}`);
  assertPointsFit(state, exitRadius);
});

test('桌面宽屏和非地点视图使用各自的缩放上限', () => {
  const state = makeState(1.6);
  const exitRadius = locationLayerExitRadius(state);
  assertPointsFit(state, exitRadius);
  assert.equal(maxCameraRadius(state), 1800);
  state.subview = 'orbits';
  assert.equal(maxCameraRadius(state), 1000);
});

test('地点标牌不会在固定缩小距离被提前隐藏，触控缩放使用地点层上限', () => {
  assert.match(source, /state\.subview === 'locations' \? Math\.max\(600, state\.nameLabels\.length\)/);
  assert.doesNotMatch(source, /label\.kind === 'location' && state\.cameraRadius > 330/);
  assert.match(source, /Math\.min\(maxCameraRadius\(state\), state\.cameraRadius \* \(state\.touchGesture\.distance/);
});
