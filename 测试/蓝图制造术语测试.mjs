import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BLUEPRINT_TYPES, BLUEPRINT_TERMS } from '../脚本/数据/蓝图术语.js';
import { exactGlossaryTerm, loadTermIndexes } from '../脚本/工具/任务查询.js';

const root = new URL('../脚本/数据/', import.meta.url);
const readJson = async (name) => JSON.parse(await readFile(new URL(name, root), 'utf8'));

test('现有蓝图的制造部位、属性和返还材料均有中文术语', async () => {
  const base = '静态快照/v1/蓝图/';
  const [manifest, compact, bundle] = await Promise.all([
    readJson(base + 'latest.json'), readJson('任务翻译词库.json'), readJson('任务预翻译.json'),
  ]);
  const originalFetch = globalThis.fetch;
  let indexes;
  try {
    globalThis.fetch = async () => Response.json(compact);
    indexes = await loadTermIndexes();
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(indexes.blueprint.get('electronics'), '电子元件');
  assert.equal(indexes.blueprint.get('signal processor'), '信号处理器');
  assert.equal(exactGlossaryTerm('Stock', indexes.english), 'Stock');
  const missing = new Set();
  function check(name, id) {
    if (typeof name !== 'string' || !name.trim()) return;
    const text = name.trim();
    const translated = BLUEPRINT_TERMS.get(text) || BLUEPRINT_TYPES.get(text)
      || indexes.blueprint.get(text.toLocaleLowerCase('en-US'))
      || bundle.blueprints?.[id]?.terms?.[text] || bundle.blueprints?.[id]?.missions?.[text]
      || exactGlossaryTerm(text, indexes.english) || bundle.blueprintTerms?.[text];
    if (!/[\u3400-\u9fff]/.test(translated)) missing.add(text);
  }
  function visit(node, id) {
    if (!node) return;
    check(/^<=.*=>$/.test(node.Name || '') ? node.Key : node.Name, id);
    for (const modifier of node.Modifiers || []) check(modifier.Name || modifier.Key, id);
    for (const child of node.Children || []) visit(child, id);
  }
  for (let page = 1; page <= manifest.pages; page++) {
    const payload = await readJson(`${base}details/${manifest.sourceSha}/page-${page}.json`);
    for (const item of payload.items) {
      const id = item.UUID.toLowerCase();
      for (const tier of item.Tiers || []) visit(tier.Requirements, id);
      for (const entry of item.Dismantle?.Returns || []) check(entry.Name, id);
    }
  }
  assert.deepEqual([...missing], []);
});
