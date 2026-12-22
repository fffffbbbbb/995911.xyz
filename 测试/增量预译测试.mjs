import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createGlossaryMatcher,
  estimateNeurons,
  glossaryFingerprint,
  sourceHash,
  syncIncrementalPretranslations,
  translateWithGlossary,
  translationFingerprint,
} from '../维护工具/同步增量预译.mjs';

const glossary = createGlossaryMatcher([
  { english: 'Stanton', chinese: '斯坦顿', category: '星系与地点', aliases: ['Stanton System'] },
  { english: 'Omnisky III Cannon', chinese: '制空 III 加农炮', category: '舰船配件', aliases: [] },
]);

test('source fingerprints are stable and change with English source text', () => {
  assert.equal(sourceHash('A Batch from Scratch'), sourceHash('A Batch from Scratch'));
  assert.notEqual(sourceHash('A Batch from Scratch'), sourceHash('A Different Mission'));
  assert.equal(sourceHash('').length, 64);
});

test('estimated neuron accounting rounds up conservatively', () => {
  assert.equal(estimateNeurons(0, 0), 0);
  assert.equal(estimateNeurons(100, 100), 7);
});

test('only glossary changes that match a source invalidate its term fingerprint', () => {
  const source = 'Travel through Stanton';
  const oldIndex = createGlossaryMatcher([{ english: 'Stanton', chinese: '斯坦顿', category: '星系与地点' }]);
  const changedIndex = createGlossaryMatcher([{ english: 'Stanton', chinese: '斯坦顿星系', category: '星系与地点' }]);
  const unrelatedIndex = createGlossaryMatcher([
    { english: 'Stanton', chinese: '斯坦顿', category: '星系与地点' },
    { english: 'Anvil Aerospace', chinese: '安维尔航天', category: '制造商' },
  ]);
  assert.notEqual(glossaryFingerprint(source, oldIndex), glossaryFingerprint(source, changedIndex));
  assert.equal(glossaryFingerprint(source, oldIndex), glossaryFingerprint(source, unrelatedIndex));
  assert.notEqual(translationFingerprint(source, oldIndex), translationFingerprint(source, changedIndex));
  assert.equal(translationFingerprint(source, oldIndex), translationFingerprint(source, unrelatedIndex));
});

test('exact glossary matches do not call the model', async () => {
  const translated = await translateWithGlossary('Omnisky III Cannon', glossary, async () => {
    throw new Error('A full glossary match should bypass AI.');
  });
  assert.equal(translated, '制空 III 加农炮');
});

test('terms and task placeholders survive model translation', async () => {
  let calls = 0;
  const translated = await translateWithGlossary(
    'Travel from Stanton to the Omnisky III Cannon storage area [Pickup1|Address].',
    glossary,
    async (chunk) => {
      calls += 1;
      return chunk.replace('Travel from', '从').replace('to the', '前往').replace('storage area', '储存区域');
    },
  );
  assert.equal(calls, 1);
  assert.match(translated, /斯坦顿/);
  assert.match(translated, /制空 III 加农炮/);
  assert.match(translated, /\[Pickup1\|Address\]/);
  assert.doesNotMatch(translated, /QZPH\d{6}XQZ/);
});

test('incremental sync merges AI translations into task, blueprint, and news JSON', async () => {
  const root = await mkdtemp(join(tmpdir(), 'sc-pretranslation-test-'));
  const data = join(root, '脚本', '数据');
  const snapshotId = 'test-snapshot';
  const snapshotRoot = join(data, '静态快照', 'v1');
  await mkdir(join(snapshotRoot, '任务', 'snapshots', snapshotId), { recursive: true });
  await mkdir(join(snapshotRoot, '蓝图'), { recursive: true });
  const uuid = '091ffb61-7733-4ebe-8cef-66ec15de2320';
  const blueprintUuid = '280f47b7-8434-410c-b854-380768fdccec';
  const sourceSha = 'a'.repeat(40);
  const writeJson = async (path, value) => writeFile(path, `${JSON.stringify(value)}\n`, 'utf8');
  try {
    await writeJson(join(snapshotRoot, '任务', 'latest.json'), {
      snapshotId, pageCount: 1, sourceSha,
    });
    await writeJson(join(snapshotRoot, '任务', 'snapshots', snapshotId, 'page-1.json'), {
      data: [{
        uuid,
        title: 'A New Task',
        description: 'Deliver cargo from Stanton to the station [Pickup1|Address].',
      }],
    });
    await writeJson(join(snapshotRoot, '蓝图', 'catalog.json'), {
      items: [{ uuid: blueprintUuid, name: 'Unknown Tuning Device', className: '', typeLabel: 'Weapon Attachment', materials: [] }],
    });
    await writeJson(join(data, '游戏术语表.json'), {
      terms: [{ english: 'Stanton', chinese: '斯坦顿', aliases: [], category: '星系与地点' }],
    });
    await writeJson(join(data, '任务预翻译.json'), {
      schemaVersion: 1, tasks: {}, blueprints: {}, blueprintTerms: {},
    });
    await writeJson(join(data, 'CommLink最新新闻.json'), {
      entries: [{
        title: 'A New Official Update',
        description: 'A short update from Stanton.',
        published: '2026-12-21',
        url: 'https://robertsspaceindustries.com/en/comm-link/transmission/test',
      }],
    });

    let calls = 0;
    const result = await syncIncrementalPretranslations({
      root,
      accountId: 'test-account',
      apiToken: 'test-token',
      fetchImpl: async (_url, options) => {
        calls += 1;
        const request = JSON.parse(options.body);
        return new Response(JSON.stringify({
          success: true,
          result: { translated_text: `译文 ${request.text}` },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      },
      log: () => {},
    });

    const bundle = JSON.parse(await readFile(join(data, '任务预翻译.json'), 'utf8'));
    const translatedNews = JSON.parse(await readFile(join(data, 'CommLink最新新闻.json'), 'utf8'));
    assert.ok(calls > 0);
    assert.equal(result.modelCalls, calls);
    assert.match(bundle.tasks[uuid].title, /译文/);
    assert.match(bundle.tasks[uuid].description, /斯坦顿/);
    assert.match(bundle.tasks[uuid].description, /\[Pickup1\|Address\]/);
    assert.match(bundle.blueprints[blueprintUuid].terms['Unknown Tuning Device'], /译文/);
    assert.match(translatedNews.entries[0].title_zh, /译文/);
    assert.match(translatedNews.entries[0].description_zh, /斯坦顿/);
    assert.equal(bundle.tasks[uuid].titleFingerprintSha256,
      translationFingerprint('A New Task', createGlossaryMatcher([
        { english: 'Stanton', chinese: '斯坦顿', aliases: [], category: '星系与地点' },
      ])));
    assert.equal(bundle.tasks[uuid].descriptionFingerprintSha256,
      translationFingerprint('Deliver cargo from Stanton to the station [Pickup1|Address].', createGlossaryMatcher([
        { english: 'Stanton', chinese: '斯坦顿', aliases: [], category: '星系与地点' },
      ])));
    assert.ok(translatedNews.entries[0].title_glossary_sha256);
    assert.equal(bundle.translationUsage.dailyEstimatedNeuronBudget, 4000);
  } finally {
    if (!root.startsWith(join(tmpdir(), 'sc-pretranslation-test-'))) {
      throw new Error(`Refusing to remove unexpected test fixture path: ${root}`);
    }
    await rm(root, { recursive: true, force: true });
  }
});
