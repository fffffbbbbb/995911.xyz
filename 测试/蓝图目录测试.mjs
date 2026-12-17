import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';

const base = new URL('../脚本/数据/静态快照/v1/蓝图/', import.meta.url);
const readJson = async (path) => JSON.parse(await readFile(new URL(path, base), 'utf8'));

test('静态蓝图目录、分页和制造详情使用同一版本', async () => {
  const [manifest, catalog] = await Promise.all([readJson('latest.json'), readJson('catalog.json')]);
  assert.match(manifest.sourceSha, /^[\da-f]{40}$/);
  assert.equal(catalog.sourceSha, manifest.sourceSha);
  assert.equal(catalog.items.length, manifest.total);
  assert.equal(new Set(catalog.items.map((item) => item.uuid)).size, manifest.total);
  for (let page = 1; page <= manifest.pages; page++) {
    const [list, details] = await Promise.all([
      readJson(`pages/page-${page}.json`), readJson(`details/${manifest.sourceSha}/page-${page}.json`),
    ]);
    assert.equal(list.sourceSha, manifest.sourceSha);
    assert.equal(details.sourceSha, manifest.sourceSha);
    assert.equal(list.items.length, details.items.length);
    assert.deepEqual(list.items.map((item) => item.uuid.toLowerCase()),
      details.items.map((item) => item.UUID.toLowerCase()));
    assert.ok(list.items.every((item) => item.detailPage === page));
  }
});

test('本地蓝图图片索引指向存在的 AVIF 文件', async () => {
  const imageBase = new URL('../图片/蓝图成品/', import.meta.url);
  const index = JSON.parse(await readFile(new URL('索引.json', imageBase), 'utf8'));
  const files = [...new Set(Object.values(index.items))];
  assert.equal(files.length, index.assets);
  for (const file of files) {
    assert.match(file, /^[\da-f]{24}\.avif$/i);
    assert.ok((await stat(new URL(file, imageBase))).size > 0);
  }
});
