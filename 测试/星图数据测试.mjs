import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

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
  assert.ok(locations.length >= 1000, '星图地点快照疑似不完整');
  assert.equal(new Set(locations.map((location) => location.instanceId)).size, locations.length);
  assert.ok(locations.every((location) => location.position && ['x', 'y', 'z'].every((axis) => Number.isFinite(location.position[axis]))));
  assert.ok(manifest.counts.duplicateUuidGroups > 0);
  assert.ok(manifest.counts.duplicateUuidRows > 0);
  assert.ok(locations.every((location) => (location.bodyId && location.bodyNameZh)
    || (!location.bodyId && location.bodyMatch === 'system-space-root' && location.bodyNameZh === '星系太空地点')),
  '每个地点都应归到天体，或明确标记为星系太空根地点');
  assert.equal(manifest.files.locationsIndex, hash(JSON.stringify(index, null, 2) + '\n'));
});

test('出生点只按启动前可选地点的初始标记识别', async () => {
  const catalog = JSON.parse(await readFile(new URL('../星图重建/构建-v2/数据/starmap-catalog.json', import.meta.url), 'utf8'));
  const spawnRows = catalog.objects.filter((object) => object.kind === 'location' && /^@ui_pregame_port_/i.test(String(object.recordNameKey ?? '')));
  const expected = new Set(['18区', '六角湾', '罗威尔', '新巴贝奇', '奥里森', '死局空间站', '列夫斯基']);
  assert.deepEqual(new Set(spawnRows.map((object) => object.nameZh || object.name)), expected);
  assert.equal(spawnRows.length, expected.size, 'multiple catalog entity kinds sharing a spawn key must not create duplicate labels');
});



test('Stanton、Nyx、Pyro 的系统分片与地点条数一致', async () => {
  const galaxy = await load('galaxy.json');
  const index = await load('locations-index.json');
  for (const code of ['STANTON', 'NYX', 'PYRO']) {
    const shard = await load('系统/' + code + '.json');
    const counted = index.locations.filter((location) => location.system === code).length;
    const internalHelperCount = shard.locations.filter((location) => !location.uuid
      && String(location.type || '').toLowerCase() === 'unknown'
      && /^jumppoint(?:locationsecurity-\d+|turrets)$/i.test(String(location.name || '').trim())).length;
    assert.equal(shard.system.code, code);
    assert.equal(shard.locations.length, counted);
    assert.equal(shard.locations.length, galaxy.systems.find((system) => system.code === code)?.exactLocationCount);
    assert.equal(galaxy.systems.find((system) => system.code === code)?.displayLocationCount, shard.locations.length - internalHelperCount);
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
    assert.ok(!shard.locations.some((location) => /^a18_munwrk_(?:chapter[1-3]|prologue)$/i.test(location.name)), `${code} 不应把任务章节内部标记当作可导航地点`);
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
  let checked = 0;
  for (const [code, names] of Object.entries(expected)) {
    const shard = await load(`系统/${code}.json`);
    for (const [english, chinese] of Object.entries(names)) {
      const object = shard.celestialObjects.find((item) => item.name === english);
      if (!object) continue;
      checked += 1;
      assert.equal(object.nameZh, chinese, `${english} 的星图专名译法不正确`);
    }
  }
  const stanton = await load('系统/STANTON.json');
  const wreckSite = stanton.celestialObjects.find((object) => object.name === 'Stanton - Pyro Jump Point Wreck Site');
  if (wreckSite) {
    checked += 1;
    assert.equal(wreckSite.nameZh, '斯坦顿星系 · 派罗跳跃点残骸地点');
  }
  assert.ok(checked >= 8, '当前上游星图中的有效跳跃点记录过少');
});

test('新增地点专名通过本地术语表翻译', async () => {
  const glossary = JSON.parse(await readFile(new URL('../脚本/数据/游戏术语表.json', import.meta.url), 'utf8'));
  const expected = new Map([
    ["Connor's", '康纳哨站'],
    ['TPF', 'TPF 哨站'],
    ['The Garden', '花园哨站'],
    ['Pyro Jump Point Wreck Site', '派罗跳跃点残骸地点'],
  ]);
  for (const [english, chinese] of expected) {
    assert.ok(glossary.terms.some((term) => term.category === '星系与地点' && term.english === english && term.chinese === chinese), `${english} 缺少星图专名翻译`);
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
