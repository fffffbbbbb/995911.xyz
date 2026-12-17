import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildBlueprintTranslations } from '../维护工具/生成蓝图预译.mjs';

test('蓝图专用译法和源键上下文优先，任务预译保持完整', () => {
  const original = { schemaVersion: 1, tasks: { task: { title: '任务', description: '正文' } },
    blueprints: { a: { terms: { Other: '已有译文' }, missions: {} } } };
  const catalog = { items: [{ uuid: 'a', name: 'Mercury', className: 'cool_s03_mercury_scitem',
    typeLabel: 'Cooler', materials: ['Iron'] }] };
  const glossary = { terms: [
    { english: 'Mercury', chinese: '水银', sourceKeys: ['item_Name_COOL_S03_Mercury'] },
    { english: 'Mercury', chinese: '汞', sourceKeys: ['items_commodities_mercury'] },
    { english: 'Iron', chinese: '铁', sourceKeys: [] },
  ] };
  const result = buildBlueprintTranslations(catalog, glossary, original);
  assert.deepEqual(result.tasks, original.tasks);
  assert.equal(result.blueprints.a.terms.Mercury, '水银');
  assert.equal(result.blueprints.a.terms.Other, '已有译文');
  assert.equal(result.blueprintTerms.Iron, '铁');
  assert.equal(result.blueprintTerms.Barrel, undefined);
  assert.deepEqual(buildBlueprintTranslations(catalog, glossary, result), result);
});

test('已保存的蓝图预译覆盖当前目录中的有名称条目', async () => {
  const read = async (name) => JSON.parse(await readFile(new URL('../脚本/数据/' + name, import.meta.url), 'utf8'));
  const [catalog, bundle] = await Promise.all([read('蓝图目录.json'), read('任务预翻译.json')]);
  for (const item of catalog.items) {
    if (item.name) assert.ok(bundle.blueprints[item.uuid]?.terms?.[item.name], item.name);
  }
  const glossary = await read('游戏术语表.json');
  const term = glossary.terms.find((entry) => entry.english === 'Barrel');
  assert.equal(term.chinese, '炮管');
  assert.ok(term.aliases.includes('Barrels'));
});
