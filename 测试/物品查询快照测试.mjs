import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ITEMS_ROOT = join(ROOT, '脚本', '数据', '静态快照', 'v1', '物品');
const manifest = JSON.parse(await readFile(join(ITEMS_ROOT, 'latest.json'), 'utf8'));
const index = JSON.parse(await readFile(join(ITEMS_ROOT, 'index.json'), 'utf8'));

assert.equal(manifest.schemaVersion, 1, '物品快照版本应为 1');
assert.match(manifest.sourceSha, /^[\da-f]{40}$/i, '上游 SHA 必须完整');
assert.equal(index.schemaVersion, manifest.schemaVersion);
assert.equal(index.sourceSha, manifest.sourceSha);
assert.equal(index.total, manifest.total);
assert.equal(index.items.length, manifest.total);
assert.equal(manifest.total, 9999, '剔除载具并合并重复展示项后应有 9,999 条');
assert.equal(manifest.excludedVehicleRecordCount, 1105, '载具条目应从物品目录剔除');
assert.equal(manifest.mergedDuplicateCount, 4250, '相同展示数据应合并');
assert.equal(manifest.representedSourceRecordCount, 14249, '合并记录应保留来源记录总数');
assert.match(manifest.contentVersion || '', /^[\da-f]{40}-.+$/, '内容版本应随本机译文更新');
assert.ok(manifest.translatedDescriptionCount > 0, '应将物品说明译文写入快照');
assert.equal(manifest.categories.other.label, '物品与杂物');

const seen = new Set();
const visibleRows = new Set();
const miscIndexItems = index.items.filter((item) => item.type === 'Misc');
assert.equal(miscIndexItems.length, 440, '杂物细分应展示去重后的 440 个条目');
assert.equal(miscIndexItems.reduce((sum, item) => sum + (item.sourceRecordCount || 1), 0), 539, '合并后的杂物应覆盖原始 539 条记录');
let detailCount = 0;
let imageCount = 0;
let representedSourceRecordCount = 0;
for (const [category, summary] of Object.entries(manifest.categories)) {
  assert.ok(summary.total > 0, `${category} 分类应有数据`);
  let categoryCount = 0;
  for (let pageNumber = 1; pageNumber <= summary.pages; pageNumber += 1) {
    const pagePath = join(ITEMS_ROOT, 'details', category, `page-${pageNumber}.json`);
    const page = JSON.parse(await readFile(pagePath, 'utf8'));
    assert.equal(page.sourceSha, manifest.sourceSha);
    assert.equal(page.category, category);
    assert.equal(page.page, pageNumber);
    assert.ok(Array.isArray(page.items) && page.items.length > 0);
    for (const item of page.items) {
      assert.equal(item.category, category);
      assert.notEqual(item.type, 'NOITEM_Vehicle', `载具不应出现在物品目录：${item.id}`);
      assert.ok(!seen.has(item.id), `物品 UUID 重复：${item.id}`);
      seen.add(item.id);
      representedSourceRecordCount += item.sourceRecordCount || 1;
      const visibleFields = Object.fromEntries(Object.entries(item)
        .filter(([key]) => !['id', 'className', 'detailPage', 'sourceRecordCount'].includes(key)));
      const visibleSignature = JSON.stringify(visibleFields);
      assert.ok(!visibleRows.has(visibleSignature), `展示信息重复但未合并：${item.id}`);
      visibleRows.add(visibleSignature);
      if (item.type === 'Misc') assert.equal(item.typeZh, '杂物', `Misc 应显示为杂物：${item.id}`);
      categoryCount += 1;
      detailCount += 1;
      if (item.image) {
        assert.match(item.image, /^\/图片\/蓝图成品\/[\da-f]{24}\.avif$/i);
        await access(join(ROOT, item.image.slice(1)));
        imageCount += 1;
      }
      if (item.description && item.descriptionZh) assert.ok(item.descriptionZh.trim(), `物品说明译文为空：${item.id}`);
    }
  }
  assert.equal(categoryCount, summary.total, `${category} 分类详情数量不一致`);
}

assert.equal(Object.values(manifest.categories).reduce((total, row) => total + row.total, 0), manifest.total);
assert.equal(detailCount, manifest.total);
assert.equal(seen.size, manifest.total);
assert.equal(representedSourceRecordCount, manifest.representedSourceRecordCount);
assert.equal(imageCount, manifest.imageCount);
assert.equal(index.items.filter((item) => /^\/(?:图片|images)\//.test(item.image || '')).length, imageCount);
console.log(`物品快照通过：${manifest.total} 条，${Object.keys(manifest.categories).length} 类，${imageCount} 张蓝图复用图。`);
