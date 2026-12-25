import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../星图数据/', import.meta.url);
const load = async (relative) => JSON.parse(await readFile(new URL(relative, root), 'utf8'));
const hash = (text) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');

test('银河快照覆盖星系、跳跃关系与可用三维坐标', async () => {
  const [manifest, galaxy] = await Promise.all([load('manifest.json'), load('galaxy.json')]);
  assert.equal(galaxy.schemaVersion, 1);
  assert.equal(galaxy.sourceVersion, manifest.source.gameVersion);
  assert.equal(manifest.source.gameRelease, manifest.source.gameVersion.split('-')[0]);
  assert.equal(galaxy.systems.length, manifest.counts.systems);
  assert.equal(galaxy.systems.length, 3);
  assert.deepEqual(new Set(galaxy.systems.map((system) => system.code)), new Set(['STANTON', 'PYRO', 'NYX']));
  assert.ok(galaxy.systems.every((system) => system.code && system.position && ['x', 'y', 'z'].every((axis) => Number.isFinite(system.position[axis]))));
  assert.equal(galaxy.jumpPoints.length, manifest.counts.jumpPoints);
  assert.ok(galaxy.jumpPoints.every((jump) => jump.from && jump.to));
  assert.equal(manifest.files.galaxy, hash(JSON.stringify(galaxy, null, 2) + '\n'));
  assert.equal(galaxy.systems.find((system) => system.code === 'STANTON')?.nameZh, '斯坦顿星系');
  assert.equal(galaxy.systems.find((system) => system.code === 'PYRO')?.nameZh, '派罗星系');
  assert.equal(galaxy.systems.find((system) => system.code === 'NYX')?.nameZh, '尼克斯星系');
});

test('地点索引保留重复 UUID 的独立坐标实例', async () => {
  const [manifest, index] = await Promise.all([load('manifest.json'), load('locations-index.json')]);
  const locations = index.locations;
  assert.equal(locations.length, manifest.counts.exactLocationRows);
  assert.equal(locations.length, 1804);
  assert.equal(new Set(locations.map((location) => location.instanceId)).size, locations.length);
  assert.ok(locations.every((location) => location.position && ['x', 'y', 'z'].every((axis) => Number.isFinite(location.position[axis]))));
  assert.ok(manifest.counts.duplicateUuidGroups > 0);
  assert.ok(manifest.counts.duplicateUuidRows > 0);
  assert.ok(locations.every((location) => (location.bodyId && location.bodyNameZh)
    || (!location.bodyId && location.bodyMatch === 'system-space-root' && location.bodyNameZh === '星系太空地点')),
  '每个地点都应归到天体，或明确标记为星系太空根地点');
  assert.equal(manifest.files.locationsIndex, hash(JSON.stringify(index, null, 2) + '\n'));
});

test('星图名称不在每帧渲染时重排', async () => {
  const source = await readFile(new URL('../脚本/工具/星图.js', import.meta.url), 'utf8');
  const start = source.indexOf('const render = () => {');
  const end = source.indexOf('\n    render();', start);
  assert.ok(start >= 0 && end > start, '找不到星图渲染循环');
  assert.doesNotMatch(source.slice(start, end), /drawNameLabels\(/, '名称排版不应在每帧渲染循环里重算');
  assert.match(source, /function scheduleNameLayout\(state, delay = 110\)/, '相机移动结束后应使用延迟布局');
  assert.match(source, /drawNameLabels\(state, \{ reflow: false \}\)/, '相机移动时应只更新现有标签位置');
});

test('星系太空地点视图收录轨道设施和恒星系空间记录', async () => {
  const source = await readFile(new URL('../脚本/工具/星图.js', import.meta.url), 'utf8');
  const start = source.indexOf('const SPACE_LOCATION_NAME =');
  const end = source.indexOf('\nfunction orbitPositions(', start);
  assert.ok(start >= 0 && end > start, '找不到太空地点分类函数');
  const helpers = new Function('bodyObjects', `${source.slice(start, end)}; return { locationsForBody, isInternalJumpPointHelper };`)(
    (data) => data.celestialObjects.filter((object) => ['STAR', 'PLANET', 'SATELLITE', 'MOON', 'ASTEROID', 'ASTEROID_BELT', 'ASTEROID_FIELD'].includes(String(object.type).toUpperCase())),
  );
  const requiredSpaceRecords = {
    STANTON: ['Comm Array ST4-22', 'Grim HEX', 'Port Tressler', 'Terra Gateway', 'Vision Center'],
    PYRO: ['Orbituary', 'Ruin Station'],
    NYX: ['Asteroid Mining Base'],
  };
  for (const [code, requiredNames] of Object.entries(requiredSpaceRecords)) {
    const shard = await load(`系统/${code}.json`);
    const star = shard.celestialObjects.find((object) => object.type === 'STAR');
    const spaceLocations = helpers.locationsForBody(shard, star);
    const names = new Set(spaceLocations.map((location) => location.name));
    for (const name of requiredNames) assert.ok(names.has(name), `${code} 太空地点视图漏了 ${name}`);
    assert.ok(spaceLocations.length > 0);
    assert.ok(spaceLocations.every((location) => !helpers.isInternalJumpPointHelper(location)), `${code} 地图地点混入了跳跃点内部辅助对象`);
  }
  const stanton = await load('系统/STANTON.json');
  const star = stanton.celestialObjects.find((object) => object.type === 'STAR');
  const stantonSpaceNames = new Set(helpers.locationsForBody(stanton, star).map((location) => location.name));
  assert.ok(!stantonSpaceNames.has('Security Post Awala'), '地表安保站不应被误判为太空设施');

  for (const code of ['STANTON', 'PYRO', 'NYX']) {
    const shard = await load(`系统/${code}.json`);
    const selectableBodies = shard.celestialObjects.filter((object) => object.anchorUuid || Number.isFinite(object.regionRadiusMeters));
    const visibleInstances = new Set(selectableBodies.flatMap((body) => helpers.locationsForBody(shard, body).map((location) => location.instanceId)));
    const missing = shard.locations.filter((location) => !helpers.isInternalJumpPointHelper(location) && !visibleInstances.has(location.instanceId));
    assert.deepEqual(missing, [], `${code} 有 API 地点没有进入任何天体、区域或星系太空列表`);
    const helpersInSource = shard.locations.filter(helpers.isInternalJumpPointHelper);
    assert.equal(helpersInSource.length, 6, `${code} 应保留源数据中的 6 条内部辅助坐标`);
  }

  const nyx = await load('系统/NYX.json');
  const delamar = nyx.celestialObjects.find((object) => object.name === 'Delamar');
  assert.ok(helpers.locationsForBody(nyx, delamar).some((location) => location.name === 'Levski'), '天体坐标由 Levski 位置代用时，不能把这个地点自身过滤掉');
});

test('Stanton、Nyx、Pyro 的系统分片与地点条数一致', async () => {
  const galaxy = await load('galaxy.json');
  const index = await load('locations-index.json');
  for (const code of ['STANTON', 'NYX', 'PYRO']) {
    const shard = await load('系统/' + code + '.json');
    const counted = index.locations.filter((location) => location.system === code).length;
    assert.equal(shard.system.code, code);
    assert.equal(shard.locations.length, counted);
    assert.equal(shard.locations.length, galaxy.systems.find((system) => system.code === code)?.exactLocationCount);
    assert.equal(galaxy.systems.find((system) => system.code === code)?.displayLocationCount, shard.locations.length - 6);
    assert.ok(shard.locations.every((location) => location.coordinateQuality === 'exact'));
    assert.ok(shard.celestialObjects.find((object) => object.type === 'STAR')?.anchorPosition, `${code} 恒星缺少地点坐标锚点`);
    const objectIds = new Set(shard.celestialObjects.map((object) => String(object.id)));
    assert.ok(shard.locations.every((location) => location.bodyId
      ? objectIds.has(String(location.bodyId))
      : location.bodyMatch === 'system-space-root' && location.bodyNameZh === '星系太空地点'),
    `${code} 有地点指向不存在的天体，也没有明确标记为星系太空地点`);
    const isChinese = (value) => [...String(value || '')].some((character) => character.codePointAt(0) >= 0x3400 && character.codePointAt(0) <= 0x9fff);
    const internalCode = /^(?:<=\s*UNINITIALIZED\s*=>|NT-999-|UGF_|PYAM-|RMB-|WIP\s|R R P\d+ L\d+|jumppoint)/i;
    const untranslated = [...new Set(shard.locations.filter((location) => !isChinese(location.nameZh) && !internalCode.test(location.name)).map((location) => location.name))];
    assert.deepEqual(untranslated, [], `${code} 仍有可本地化地点名没有走术语表`);
    assert.ok(shard.celestialObjects.every((object) => isChinese(object.nameZh) || internalCode.test(object.name)), `${code} 天体或区域名称未本地化`);
    const unresolvedParents = shard.celestialObjects.filter((object) => object.parentId != null
      && !objectIds.has(String(object.parentId)) && !object.parentNameZh);
    assert.deepEqual(unresolvedParents, [], `${code} 存在未显示来源名称的孤立父级引用`);
  }
});

test('星图跳跃目标采用地点专用术语，不误用同名厂商词条', async () => {
  const expected = {
    STANTON: {
      'Stanton - Terra': '斯坦顿星系 · 泰拉',
      'Stanton - Magnus': '斯坦顿星系 · 马格努斯',
    },
    PYRO: {
      'Pyro - Oso': '派罗星系 · 奥索',
      'Pyro - Castra': '派罗星系 · 卡斯塔',
      'Pyro - Terra': '派罗星系 · 泰拉',
      'Pyro - Cano': '派罗星系 · 卡诺',
      'Pyro - Hadrian': '派罗星系 · 哈德良',
    },
    NYX: {
      'Nyx - Castra': '尼克斯星系 · 卡斯塔',
      'Nyx - Bremen': '尼克斯星系 · 布莱梅',
      'Nyx - Virgil': '尼克斯星系 · 维吉尔',
      'Nyx - Odin': '尼克斯星系 · 奥丁',
      'Nyx - Tohil': '尼克斯星系 · 托希尔',
    },
  };
  for (const [code, names] of Object.entries(expected)) {
    const shard = await load(`系统/${code}.json`);
    for (const [english, chinese] of Object.entries(names)) {
      assert.equal(shard.celestialObjects.find((object) => object.name === english)?.nameZh, chinese, `${english} 的星图专名译法不正确`);
    }
  }
});

test('开放区域和缺失父级地点已映射到小行星带、行星或星系空间', async () => {
  const nyx = await load('系统/NYX.json');
  const regions = new Map(nyx.celestialObjects.filter((object) => Number.isFinite(object.regionRadiusMeters)).map((object) => [object.name, object]));
  for (const name of ['Glaciem Ring', 'Keeger Belt', 'QV Extraction Station Area']) {
    const region = regions.get(name);
    assert.ok(region, `缺少区域 ${name}`);
    assert.ok(nyx.locations.some((location) => String(location.regionId) === String(region.id)), `${name} 没有关联地点`);
  }
  assert.ok(nyx.celestialObjects.find((object) => object.name === 'Delamar')?.coordinateQuality === 'location-proxy');
  assert.ok(nyx.locations.every((location) => location.bodyId
    || (location.bodyMatch === 'system-space-root' && location.bodyNameZh === '星系太空地点')));
});

test('天体坐标采用 API 锚点，半径采用一致来源，行星距离顺序正确', async () => {
  const readVectorDistance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  for (const code of ['STANTON', 'PYRO', 'NYX']) {
    const shard = await load('系统/' + code + '.json');
    const star = shard.celestialObjects.find((object) => object.type === 'STAR');
    assert.ok(star?.anchorPosition, code + ' 缺少恒星坐标');
    assert.ok(Number.isFinite(star.radiusMeters) && star.radiusMeters > 0, code + ' 缺少恒星半径');
    for (const object of shard.celestialObjects.filter((entry) => ['PLANET', 'SATELLITE', 'MOON'].includes(entry.type))) {
      if (object.coordinateQuality === 'location-proxy') continue;
      assert.ok(object.anchorPosition, code + ' 的 ' + object.name + ' 缺少真实坐标锚点');
      assert.ok(Number.isFinite(object.radiusMeters) && object.radiusMeters > 0, code + ' 的 ' + object.name + ' 缺少地点半径');
      assert.equal(object.radiusSource, 'location-m');
    }
  }
  const stanton = await load('系统/STANTON.json');
  const star = stanton.celestialObjects.find((object) => object.type === 'STAR');
  const ordered = ['Hurston', 'Crusader', 'ArcCorp', 'microTech'].map((name) => stanton.celestialObjects.find((object) => object.name === name));
  const positionDistances = ordered.map((object) => readVectorDistance(object.anchorPosition, star.anchorPosition));
  assert.ok(positionDistances.every((distance, index) => index === 0 || distance > positionDistances[index - 1]), 'Stanton 行星世界坐标应与轨道距离顺序一致');
  assert.equal(ordered[0].radiusMeters, 1_000_000);
  assert.equal(ordered[1].radiusMeters, 7_450_000);
});

test('系统视图投影产生有限位置且不改写源坐标锚点', async () => {
  const source = await readFile(new URL('../脚本/工具/星图.js', import.meta.url), 'utf8');
  const executableSource = source.replace(/^import .*?;\s*/m, '').replace(/\bexport\s+/g, '');
  const context = { console: { log() {}, warn() {}, error() {} } };
  vm.createContext(context);
  vm.runInContext(`${executableSource}\nglobalThis.__orbitPositions = orbitPositions; globalThis.__createRoutePointOptions = createRoutePointOptions; globalThis.__isInternalJumpPointHelper = isInternalJumpPointHelper;`, context);
  for (const code of ['STANTON', 'PYRO', 'NYX']) {
    const shard = await load('系统/' + code + '.json');
    const originalAnchors = new Map(shard.celestialObjects
      .filter((object) => object.anchorPosition)
      .map((object) => [String(object.id), JSON.stringify(object.anchorPosition)]));
    const { positions, spaceLocations, project } = context.__orbitPositions(shard);
    assert.ok(spaceLocations.every((location) => !context.__isInternalJumpPointHelper(location)), `${code} 星系视图显示了跳跃点内部辅助对象`);
    const routeOptions = context.__createRoutePointOptions(shard, shard.locations, code, shard.system);
    assert.ok(routeOptions.every((point) => !/^jumppoint(?:locationsecurity-\d+|turrets)$/i.test(point.englishName || '')), `${code} 航程选择列表显示了跳跃点内部辅助对象`);
    const points = [...positions.values(), ...spaceLocations.map((location) => project(location.position))];
    assert.ok(points.length > 0, `${code} 应有可投影的位置`);
    assert.ok(points.every((point) => ['x', 'y', 'z'].every((axis) => Number.isFinite(point[axis]))), `${code} 投影含无效坐标`);
    for (const object of shard.celestialObjects.filter((entry) => entry.anchorPosition)) {
      assert.equal(JSON.stringify(object.anchorPosition), originalAnchors.get(String(object.id)), `${code} 的 ${object.name} 源坐标被投影修改`);
    }
  }
});

test('星系路线按跳跃点关系可以找到 Stanton 与 Pyro 之间的路径', async () => {
  const galaxy = await load('galaxy.json');
  const adjacency = new Map(galaxy.systems.map((system) => [system.code, new Set()]));
  for (const jump of galaxy.jumpPoints) {
    if (!adjacency.has(jump.from) || !adjacency.has(jump.to)) continue;
    adjacency.get(jump.from).add(jump.to);
    adjacency.get(jump.to).add(jump.from);
  }
  const visited = new Set(['STANTON']);
  const queue = ['STANTON'];
  while (queue.length) {
    const current = queue.shift();
    for (const next of adjacency.get(current) || []) if (!visited.has(next)) { visited.add(next); queue.push(next); }
  }
  assert.ok(visited.has('PYRO'));
});

test('所有星系分片均存在且与清单哈希一致', async () => {
  const manifest = await load('manifest.json');
  const entries = Object.entries(manifest.files.systems);
  assert.equal(entries.length, manifest.counts.systemShards);
  for (const [code, expectedHash] of entries) {
    const filename = code.replace(/[^A-Z0-9_-]/gi, '_') + '.json';
    const raw = await readFile(new URL('系统/' + filename, root), 'utf8');
    const shard = JSON.parse(raw);
    assert.equal(hash(raw), expectedHash, `${code} 分片哈希不一致`);
    assert.equal(shard.system.code, code);
    assert.ok(Array.isArray(shard.locations));
    assert.ok(Array.isArray(shard.celestialObjects));
  }
});

test('浏览器星图模块只读本站静态快照，不调用社区 API', async () => {
  const source = await readFile(new URL('../脚本/工具/星图.js', import.meta.url), 'utf8');
  assert.match(source, /const BASE = '\/星图数据'/);
  assert.doesNotMatch(source, /https:\/\/api\.star-citizen\.wiki\/api/);
  assert.match(source, /readLocalResource/);
  assert.match(source, /writeLocalResource/);
});
