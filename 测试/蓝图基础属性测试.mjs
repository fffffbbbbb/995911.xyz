import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildBlueprintBaseStats } from '../维护工具/蓝图基础属性.mjs';
import { blueprintModifierAt, blueprintModifierEndpoints, combineBlueprintChanges, blueprintBaseChange, resolveBlueprintModifiers,
  formatBlueprintAmount, formatBlueprintSigned } from '../脚本/工具/蓝图数值.js';
import { loadBlueprintDetail } from '../脚本/工具/蓝图接口.js';

const sha = '997c6a2e221c432ab8dfd43cbbca640b4e2e8494';
const root = new URL('../脚本/数据/静态快照/v1/蓝图/', import.meta.url);
const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), 'utf8'));

test('只提取有对应物品和属性的基础值，不改变修正数据', () => {
  const blueprints = [{ Output: { UUID: 'ABC' }, Tiers: [{ Requirements: { Children: [{ Modifiers: [
    { Key: 'weapon_damage', ValueRangeType: 'linear' }, { Key: 'new_property', ValueRangeType: 'linear' },
  ] }] } }] }];
  const result = buildBlueprintBaseStats(blueprints, [{ reference: 'abc', stdItem: { Weapon: { Damage: { AlphaTotal: 14.5 } } } }], sha);
  assert.deepEqual(result.items, { abc: { weapon_damage: [14.5, ''] } });
  assert.throws(() => buildBlueprintBaseStats(blueprints, [], 'invalid'));
});

test('倍率与分段整数分别计算，未提供基础值时不推算', () => {
  const multiplier = { value_range_type: 'linear', quality_range: { min: 0, max: 1000 },
    modifier_range: { at_min_quality: 0.925, at_max_quality: 1.075 } };
  const changes = combineBlueprintChanges([blueprintModifierAt(multiplier, 1000)]);
  assert.deepEqual(changes, { kind: 'multiplier', value: 7.5 });
  const base = blueprintBaseChange([14.5, ''], changes);
  assert.equal(base.result.toFixed(2), '15.59');
  assert.equal(base.delta.toFixed(2), '1.09');
  assert.equal(blueprintBaseChange(null, changes), null);
  const additive = { value_range_type: 'linear_integer_additive', value_segments: [
    { quality_min: 0, quality_max: 499, additive_at_start: -1, additive_at_end: -1 },
    { quality_min: 500, quality_max: 1000, additive_at_start: 2, additive_at_end: 2 },
  ] };
  assert.deepEqual(combineBlueprintChanges([blueprintModifierAt(additive, 800)]), { kind: 'additive', value: 2 });
  assert.equal(blueprintBaseChange([10, '点'], { kind: 'additive', value: 2 }).result, 12);
  assert.equal(combineBlueprintChanges([{ kind: 'additive', value: 2 }, { kind: 'multiplier', value: 1 }]), null);
  assert.equal(formatBlueprintAmount(30, '%'), '30%');
  assert.equal(formatBlueprintSigned(-1.0875), '−1.09');
  const segmented = { value_range_type: 'linear', value_segments: [
    { quality_min: 0, quality_max: 500, modifier_at_start: 0.8, modifier_at_end: 1 },
    { quality_min: 501, quality_max: 1000, modifier_at_start: 1, modifier_at_end: 1.2 },
  ] };
  assert.deepEqual(blueprintModifierEndpoints(segmented).map((entry) => entry.value), [0.8, 1.2]);
  assert.equal(blueprintModifierAt(segmented, 1000).value, 1.2);
});

test('固定属性不覆盖有效曲线，也不吞掉其他材料的修正', () => {
  const fixed = { property_uuid: 'id', property_key: 'armor_damagemitigation', value_range_type: 'fixed' };
  const linear = { ...fixed, value_range_type: 'linear', quality_range: { min: 0, max: 1000 },
    modifier_range: { at_min_quality: 0.9, at_max_quality: 1.1 } };
  assert.equal(resolveBlueprintModifiers([fixed], [linear])[0].value_range_type, 'linear');
  assert.equal(resolveBlueprintModifiers([fixed], [])[0].value_range_type, 'fixed');
  const fixedChange = blueprintModifierAt(fixed, 500);
  const linearChange = blueprintModifierAt(linear, 1000);
  assert.deepEqual(combineBlueprintChanges([linearChange, fixedChange]), { kind: 'multiplier', value: 10 });
  assert.deepEqual(combineBlueprintChanges([fixedChange]), { kind: 'fixed', value: 0 });
  assert.equal(combineBlueprintChanges([linearChange, null]), null);
  assert.equal(blueprintBaseChange([30, '%'], fixedChange).result, 30);
});

test('实际护甲固定标记和步枪子项正确继承上级曲线', async () => {
  const catalog = await readJson('catalog.json');
  const previous = globalThis.location;
  globalThis.location = new URL('http://localhost');
  try {
    async function load(name) {
      const item = catalog.items.find((row) => row.name === name);
      return (await loadBlueprintDetail(item.uuid, { sourceSha: sha, detailPage: item.detailPage,
        fetcher: async (url) => {
          const path = decodeURIComponent(new URL(url).pathname);
          if (path.includes('/基础属性/')) return Response.json(await readJson('基础属性/' + sha + '.json'));
          return Response.json(await readJson('details/' + sha + '/page-' + item.detailPage + '.json'));
        } })).data.tiers[0].requirements.children;
    }
    const armor = await load('Aves Arms');
    const carapace = armor.find((group) => group.name === 'Armored Carapace').modifiers[0];
    const support = armor.find((group) => group.name === 'Support Structure').modifiers[0];
    assert.equal(support.value_range_type, 'fixed');
    assert.deepEqual(combineBlueprintChanges([blueprintModifierAt(carapace, 1000), blueprintModifierAt(support, 1000)]),
      { kind: 'multiplier', value: 10 });
    const rifle = await load('Parallax Energy Assault Rifle');
    const power = rifle.find((group) => group.name === 'Power Regulator');
    assert.equal(power.children[0].modifiers[0].value_range_type, 'linear');
    assert.deepEqual(blueprintModifierAt(power.children[0].modifiers[0], 1000), { kind: 'multiplier', value: 1.1 });
  } finally {
    if (previous === undefined) delete globalThis.location;
    else globalThis.location = previous;
  }
});

test('实际 FS-9 蓝图读取本站基础数据，缺失属性不虚构', async () => {
  const catalog = await readJson('catalog.json');
  const item = catalog.items.find((row) => row.name === 'FS-9 LMG');
  const previous = globalThis.location;
  globalThis.location = new URL('http://localhost');
  try {
    const result = await loadBlueprintDetail(item.uuid, { sourceSha: sha, detailPage: item.detailPage,
      fetcher: async (url) => {
        const path = decodeURIComponent(new URL(url).pathname);
        if (path.includes('/基础属性/')) return Response.json(await readJson('基础属性/' + sha + '.json'));
        if (path.includes('/details/')) return Response.json(await readJson('details/' + sha + '/page-' + item.detailPage + '.json'));
        throw new Error('意外请求');
      } });
    assert.deepEqual(result.data.base_stats.weapon_damage, [14.5, '']);
    assert.deepEqual(result.data.base_stats.weapon_firerate, [650, 'rpm']);
    assert.equal(result.data.base_stats.weapon_recoil_kick, undefined);
  } finally {
    if (previous === undefined) delete globalThis.location;
    else globalThis.location = previous;
  }
});

test('基础数据暂时不可用时仍显示蓝图，并允许之后重试', async () => {
  const version = 'b'.repeat(40);
  const id = '280f47b7-8434-410c-b854-380768fdccec';
  const output = '26838ca7-418a-47d2-8429-7339ebbb8993';
  const page = { schemaVersion: 1, sourceSha: version, page: 1, pageSize: 30, total: 1, pages: 1,
    items: [{ UUID: id, Output: { UUID: output, Name: 'Example' }, Tiers: [{ Requirements: {
      Children: [{ Name: 'Material', Modifiers: [{ Key: 'weapon_damage', ValueRangeType: 'linear' }] }],
    } }] }] };
  const previous = globalThis.location;
  globalThis.location = new URL('http://localhost');
  try {
    const result = await loadBlueprintDetail(id, { sourceSha: version, fetcher: async (url) =>
      String(url).includes('details') ? Response.json(page) : new Response('', { status: 404 }) });
    assert.equal(result.data.uuid, id);
    assert.equal(result.data.base_stats_ready, false);
    assert.deepEqual(result.data.base_stats, {});
  } finally {
    if (previous === undefined) delete globalThis.location;
    else globalThis.location = previous;
  }
});
