import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {
  MISSION_CATEGORY_LABELS, UNCLASSIFIED_CATEGORY, categoryKey,
  missionCategoryValue, missionCategoryOptions, matchesMissionCategory, summarizeMissionCategories,
} from '../脚本/数据/任务分类.js';
import { BLUEPRINT_TERMS } from '../脚本/数据/蓝图术语.js';

const dataRoot = new URL('../脚本/数据/', import.meta.url);
const readJson = async (path) => JSON.parse(await readFile(new URL(path, dataRoot), 'utf8'));

test('任务分类索引与全部快照记录一致，分类有中文且筛选数量正确', async () => {
  const base = '静态快照/v1/任务/';
  const manifest = await readJson(base + 'latest.json');
  const missions = [];
  for (let page = 1; page <= manifest.pageCount; page++) {
    const payload = await readJson(`${base}snapshots/${manifest.snapshotId}/page-${page}.json`);
    missions.push(...payload.data);
  }
  assert.equal(missions.length, manifest.total);
  const summary = summarizeMissionCategories(missions);
  assert.deepEqual(manifest.categoryCounts, summary.categoryCounts);
  assert.deepEqual(manifest.giverCounts, summary.giverCounts);
  const options = missionCategoryOptions(manifest.categoryCounts);
  assert.equal(options.reduce((sum, item) => sum + item.count, 0), manifest.total);
  for (const item of options) {
    assert.notEqual(item.name, UNCLASSIFIED_CATEGORY, '快照出现了需要补译的分类');
    assert.match(item.label, /[\u4e00-\u9fff]/);
    assert.equal(missions.filter((mission) => matchesMissionCategory(mission, item.name)).length, item.count);
  }
});

test('缺失和新分类可用未分类筛选，兼容对象形式', () => {
  assert.equal(missionCategoryValue({ mission_type: { name: 'Ship Mining' } }), 'Ship Mining');
  assert.equal(categoryKey('  SHIP Mining '), 'ship mining');
  const summary = summarizeMissionCategories([{ reward_scope: 'New Category' }, {}, { category: 'Hauling' }]);
  const options = missionCategoryOptions(summary.categoryCounts);
  assert.equal(options.find((item) => item.name === UNCLASSIFIED_CATEGORY).count, 2);
  assert.equal(matchesMissionCategory({}, UNCLASSIFIED_CATEGORY), true);
  assert.equal(matchesMissionCategory({ reward_scope: 'New Category' }, UNCLASSIFIED_CATEGORY), true);
  assert.equal(matchesMissionCategory({ reward_scope: 'Hauling' }, UNCLASSIFIED_CATEGORY), false);
});

test('蓝图术语和共用词库一致，压缩词库与源文件同步', async () => {
  const source = await readFile(new URL('游戏术语表.json', dataRoot));
  const glossary = JSON.parse(source.toString('utf8'));
  const compact = await readJson('任务翻译词库.json');
  assert.equal(glossary.source.termCount, glossary.terms.length);
  assert.equal(compact.sourceSha256, createHash('sha256').update(source).digest('hex'));
  for (const [english, blueprintChinese, glossaryChinese] of [
    ['Impact Force', '伤害', '冲击力'],
    ['Emitter', '发射器', '发射器'],
    ['Aperture Iris', '虹膜光阑', '虹膜光阑'],
  ]) {
    assert.equal(BLUEPRINT_TERMS.get(english), blueprintChinese);
    assert.ok(glossary.terms.some((term) => term.english === english && term.chinese === glossaryChinese));
    assert.ok(compact.terms.some(([name, label]) => name === english && label === glossaryChinese));
  }
  assert.equal(MISSION_CATEGORY_LABELS.get('hauling - planetary'), '行星货运');
});
