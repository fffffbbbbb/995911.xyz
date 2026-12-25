import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../脚本/工具/星图.js', import.meta.url), 'utf8');
const distanceStart = source.indexOf('function distanceMetersBetweenPositions(');
const distanceEnd = source.indexOf('\nfunction typeColor(', distanceStart);
assert.ok(distanceStart >= 0 && distanceEnd > distanceStart, '找不到路线计算函数');
const routeMath = new Function(
  'hasRoutePosition',
  `${source.slice(distanceStart, distanceEnd)}\nreturn { distanceMetersBetweenPositions, estimateQuantumFuelScu, findJumpPath, calculateRouteMetrics };`,
)((position) => Boolean(position && ['x', 'y', 'z'].every((axis) => Number.isFinite(Number(position[axis])))));

const optionStart = source.indexOf('function hasRoutePosition(');
const optionEnd = source.indexOf('\nfunction makeResultButton(', optionStart);
assert.ok(optionStart >= 0 && optionEnd > optionStart, '找不到地点选择项生成函数');
const internalStart = source.indexOf('function isInternalJumpPointHelper(');
const internalEnd = source.indexOf('\nfunction locationParentMap(', internalStart);
assert.ok(internalStart >= 0 && internalEnd > internalStart, '找不到星图内部辅助地点识别函数');
const isInternalJumpPointHelper = new Function(`${source.slice(internalStart, internalEnd)}\nreturn isInternalJumpPointHelper;`)();
const helpers = new Function(
  'normalizeText', 'BODY_TRANSLATIONS', 'locationTypeName', 'SYSTEM_LABELS', 'titleForSystem', 'isInternalJumpPointHelper',
  `${source.slice(optionStart, optionEnd)}\nreturn { createRoutePointOptions, resolveRoutePoint };`,
)(
  (value) => String(value ?? '').normalize('NFKC').toLocaleLowerCase('zh-CN').replace(/[\s\-_'.’]/g, ''),
  { STAR: '恒星', PLANET: '行星', SATELLITE: '卫星', MOON: '卫星', ASTEROID: '小行星', JUMPPOINT: '跳跃点' },
  (type) => ({ Planet: '行星', Moon: '卫星', Station: '空间站', Outpost: '前哨站' }[type] || String(type || '地点')),
  { STANTON: '斯坦顿星系', PYRO: '派罗星系', NYX: '尼克斯星系' },
  (system) => system.nameZh || system.code,
  isInternalJumpPointHelper,
);
const driveStart = source.indexOf('function routeDriveDisplay(');
const driveEnd = source.indexOf('\nfunction getRoutePickerMatches(', driveStart);
assert.ok(driveStart >= 0 && driveEnd > driveStart, '找不到量子驱动器搜索函数');
const driveHelpers = new Function(
  'normalizeText', `${source.slice(driveStart, driveEnd)}\nreturn { routeDriveDisplay, resolveRouteDrive };`,
)((value) => String(value ?? '').normalize('NFKC').toLocaleLowerCase('zh-CN').replace(/[\s\-_'.’]/g, ''));

const galaxy = await readFile(new URL('../星图数据/galaxy.json', import.meta.url), 'utf8').then(JSON.parse);
const locationData = await readFile(new URL('../星图数据/locations-index.json', import.meta.url), 'utf8').then(JSON.parse);
const systems = new Map(await Promise.all(galaxy.systems.map(async (system) => [
  system.code,
  await readFile(new URL(`../星图数据/系统/${system.code}.json`, import.meta.url), 'utf8').then(JSON.parse),
])));
const routePoints = galaxy.systems.flatMap((system) => helpers.createRoutePointOptions(
  systems.get(system.code), locationData.locations, system.code, system,
));

test('星图按三维坐标计算同星系两地点直线距离', () => {
  assert.equal(routeMath.distanceMetersBetweenPositions({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 12 }), 13);
  assert.equal(routeMath.distanceMetersBetweenPositions({ x: 1, y: 2, z: 3 }, { x: 1, y: 2, z: 3 }), 0);
  assert.equal(routeMath.distanceMetersBetweenPositions({ x: 0, y: 0 }, { x: 1, y: 1, z: 1 }), null);
});

test('量子油估算按 SCU/Gm 换算并拒绝无效参数', () => {
  assert.equal(routeMath.estimateQuantumFuelScu(2_000_000_000, 0.008), 0.016);
  assert.equal(routeMath.estimateQuantumFuelScu(0, 0.008), 0);
  assert.equal(routeMath.estimateQuantumFuelScu(1000, 0), null);
  assert.equal(routeMath.estimateQuantumFuelScu(-1, 0.008), null);
});

test('路线候选包括三个开放星系的恒星、天体和有坐标地点', () => {
  assert.ok(routePoints.length > 500, `路线候选应覆盖全部星系，目前只有 ${routePoints.length} 个`);
  assert.ok(routePoints.some((point) => point.system === 'STANTON' && point.name === '斯坦顿恒星'));
  assert.ok(routePoints.some((point) => point.system === 'PYRO' && point.name === '派罗恒星'));
  assert.ok(routePoints.some((point) => point.system === 'NYX' && point.name === '尼克斯恒星'));
  assert.ok(routePoints.some((point) => point.system === 'STANTON' && point.type === '行星' && point.name === '赫斯顿'));
  assert.ok(routePoints.some((point) => point.id.startsWith('location:') && point.type));
  assert.equal(new Set(routePoints.map((point) => point.label)).size, routePoints.length, '候选显示名称必须唯一');
  assert.ok(routePoints.every((point) => point.system && ['x', 'y', 'z'].every((axis) => Number.isFinite(point.position[axis]))));
  assert.ok(routePoints.every((point) => !/^jumppoint(?:locationsecurity-\d+|turrets)$/i.test(point.englishName || '')), '路线候选不应包含跳跃点内部辅助对象');
});

test('可以直接输入恒星中英文名并唯一解析到对应星系', () => {
  assert.equal(helpers.resolveRoutePoint('Stanton', routePoints).point?.system, 'STANTON');
  assert.equal(helpers.resolveRoutePoint('尼克斯星系', routePoints).point?.name, '尼克斯恒星');
  assert.equal(helpers.resolveRoutePoint('赫斯顿', routePoints).point?.system, 'STANTON');
});

test('斯坦顿至尼克斯星系沿派罗连接，累计系统内航段与跃迁油耗', () => {
  const from = helpers.resolveRoutePoint('Stanton', routePoints).point;
  const to = helpers.resolveRoutePoint('Nyx', routePoints).point;
  const metrics = routeMath.calculateRouteMetrics(from, to, {
    jumpPoints: galaxy.jumpPoints,
    systemDataByCode: systems,
    rateScuPerGm: 0.008,
  });
  assert.equal(metrics.error, undefined);
  assert.equal(metrics.path.length, 2);
  assert.deepEqual(metrics.systems, ['STANTON', 'PYRO', 'NYX']);
  assert.ok(metrics.distanceMeters > 0);
  assert.equal(metrics.jumpFuelScu, 0.48);
  assert.equal(metrics.fuelScu, metrics.driveFuelScu + 0.48);
  assert.equal(metrics.jumpFuelComplete, true);
});

test('跃迁连接支持反向走通', () => {
  const path = routeMath.findJumpPath(galaxy.jumpPoints, 'NYX', 'STANTON');
  assert.equal(path.length, 2);
  assert.equal(path[0].fromSystem, 'NYX');
  assert.equal(path[0].fromJumpUuid, '63105afc-38df-48cc-b570-8eba703a57d7');
  assert.equal(path[0].toJumpUuid, '80bac534-3e84-4a2d-97c2-3edefa2d5bef');
  assert.equal(path[1].toSystem, 'STANTON');
});

test('本地量子驱动器目录包含有效耗油率', async () => {
  const data = await readFile(new URL('../星图数据/量子驱动器.json', import.meta.url), 'utf8').then(JSON.parse);
  assert.equal(data.sourceVersion, '4.10.3');
  assert.equal(data.drives.length, 58);
  assert.ok(data.drives.every((drive) => drive.name && drive.size >= 1 && drive.size <= 4 && drive.fuelScuPerGm > 0));
  assert.ok(data.drives.some((drive) => drive.name === 'Atlas' && drive.fuelScuPerGm === 0.00755));
});

test('量子驱动器中文名称按游戏术语表匹配', async () => {
  const [data, glossary] = await Promise.all([
    readFile(new URL('../星图数据/量子驱动器.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../脚本/数据/游戏术语表.json', import.meta.url), 'utf8').then(JSON.parse),
  ]);
  assert.equal(data.translationSource, '脚本/数据/游戏术语表.json');
  for (const drive of data.drives) {
    const terms = glossary.terms.filter((term) => term.english === drive.name
      || (term.aliases || []).includes(drive.name));
    const preferred = terms.find((term) => term.category === '舰船配件') || terms[0];
    assert.ok(preferred, `术语表缺少 ${drive.name}`);
    assert.equal(drive.nameZh, preferred.chinese, `${drive.name} 应采用术语表译名`);
  }
});

test('量子驱动器列表可按中文名和英文名输入搜索', async () => {
  const data = await readFile(new URL('../星图数据/量子驱动器.json', import.meta.url), 'utf8').then(JSON.parse);
  const localized = driveHelpers.resolveRouteDrive('擎天之神', data.drives);
  const english = driveHelpers.resolveRouteDrive('Atlas', data.drives);
  assert.equal(localized.drive?.name, 'Atlas');
  assert.equal(english.drive?.nameZh, '擎天之神');
  assert.equal(driveHelpers.routeDriveDisplay(localized.drive), '擎天之神（Atlas） · S1');
});

test('路线栏支持地点输入、候选选择、驱动器选择与手动油耗', () => {
  assert.doesNotMatch(source, /data-route-system/);
  assert.match(source, /data-route-from/);
  assert.match(source, /data-route-to/);
  assert.match(source, /data-route-picker-input="from" role="combobox"/);
  assert.match(source, /data-route-picker-input="to" role="combobox"/);
  assert.match(source, /data-route-picker-input="drive" role="combobox"/);
  assert.match(source, /data-route-options="from"[^>]+role="listbox"/);
  assert.match(source, /data-route-options="to"[^>]+role="listbox"/);
  assert.match(source, /data-route-options="drive"[^>]+role="listbox"/);
  assert.match(source, /const visible = matches;/);
  assert.doesNotMatch(source, /matches\.slice\(0,\s*limit\)/);
  assert.match(source, /量子驱动器\.json\?v=4\.10\.3-zh1/);
  assert.match(source, /航程与油量估算/);
  assert.match(source, /data-route-calc>计算</);
  assert.match(source, /data-route-clear-all/);
  for (const field of ['from', 'to', 'drive', 'fuel']) assert.match(source, new RegExp(`data-route-clear-field="${field}"`));
  assert.doesNotMatch(source, /data-footer-version|数据版本|Live \$\{version\}/);
  assert.doesNotMatch(source, /<select data-route-(?:from|to|drive)/);
  assert.doesNotMatch(source, /<datalist/);
  assert.match(source, /data-route-fuel/);
  assert.match(source, /findJumpPath/);
  assert.doesNotMatch(source, /点到点航程/);
  assert.doesNotMatch(source, /跳跃路线|计算路线/);
});
