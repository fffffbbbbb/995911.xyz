import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLUEPRINT_CATALOG_KEY, compactBlueprint, makeBlueprintCatalog, makeBlueprintPage,
  refreshBlueprintCatalog, serveBlueprintCatalog, serveBlueprintDetail,
} from '../云端任务/任务快照/蓝图目录.mjs';

const uuid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const row = (n) => ({ uuid: uuid(n), output_name: 'Item ' + n, output: { type_label: 'Cooler' },
  ingredients: [{ name: 'Resource' }], ingredient_count: 1 });

function memoryKv() {
  const data = new Map();
  return {
    data,
    async get(key) { return data.has(key) ? JSON.parse(data.get(key)) : null; },
    async put(key, value) { data.set(key, value); },
    async delete(key) { data.delete(key); },
  };
}

test('目录压缩保留可搜索字段并拒绝重复标识', () => {
  const item = compactBlueprint(row(1));
  assert.deepEqual(item.materials, ['Resource']);
  assert.equal(item.typeLabel, 'Cooler');
  assert.equal(item.outputItemUuid, '');
  assert.throws(() => makeBlueprintCatalog([item, item], '2026-12-16', 2));
  assert.equal(compactBlueprint({ uuid: uuid(2) }).name, '');
});

test('首页和后续页只返回各自的 30 条并保留分类信息', async () => {
  const items = Array.from({ length: 65 }, (_, i) => compactBlueprint(row(i + 1)));
  const catalog = makeBlueprintCatalog(items, '2026-12-16', items.length);
  const first = makeBlueprintPage(catalog, 1);
  assert.equal(first.items.length, 30);
  assert.equal(first.pages, 3);
  assert.deepEqual(first.typeLabels, ['Cooler']);
  assert.equal(makeBlueprintPage(catalog, 3).items.length, 5);
  assert.equal(makeBlueprintPage(catalog, 4), null);
  const kv = memoryKv();
  await kv.put(BLUEPRINT_CATALOG_KEY, JSON.stringify(catalog));
  const response = await serveBlueprintCatalog(new Request('https://example.com/blueprints/v1/pages/2.json'),
    { MISSIONS_SNAPSHOT: kv });
  assert.equal((await response.json()).items[0].uuid, uuid(31));
});

test('分批更新完成后才替换目录，重复触发不会再次请求', async () => {
  const originalFetch = globalThis.fetch;
  const kv = memoryKv();
  let calls = 0;
  globalThis.fetch = async (url) => {
    calls += 1;
    const page = Number(new URL(url).searchParams.get('page[number]'));
    const count = Math.min(200, 1050 - (page - 1) * 200);
    return Response.json({ data: Array.from({ length: count }, (_, i) => row((page - 1) * 200 + i + 1)),
      meta: { total: 1050, current_page: page, per_page: 200, last_page: 6 } });
  };
  try {
    assert.equal((await refreshBlueprintCatalog({ MISSIONS_SNAPSHOT: kv }, Date.parse('2026-12-16T16:00:00Z'))).complete, false);
    assert.equal(await kv.get(BLUEPRINT_CATALOG_KEY), null);
    assert.equal((await refreshBlueprintCatalog({ MISSIONS_SNAPSHOT: kv }, Date.parse('2026-12-16T16:05:00Z'))).complete, true);
    assert.equal((await kv.get(BLUEPRINT_CATALOG_KEY)).total, 1050);
    await refreshBlueprintCatalog({ MISSIONS_SNAPSHOT: kv }, Date.parse('2026-12-16T16:10:00Z'));
    assert.equal(calls, 6);
    const response = await serveBlueprintCatalog(new Request('https://example.com/blueprints/v1/catalog.json'), { MISSIONS_SNAPSHOT: kv });
    assert.equal((await response.json()).items.length, 1050);
  } finally { globalThis.fetch = originalFetch; }
});

test('详情限制请求路径、验证上游标识并处理错误', async () => {
  const request = new Request('https://example.com/api/blueprint-details/' + uuid(1));
  const ok = await serveBlueprintDetail(request, {}, {}, async () => Response.json({ data: { uuid: uuid(1) } }));
  assert.equal(ok.status, 200);
  const mismatch = await serveBlueprintDetail(request, {}, {}, async () => Response.json({ data: { uuid: uuid(2) } }));
  assert.equal(mismatch.status, 502);
  const invalid = await serveBlueprintDetail(new Request('https://example.com/api/blueprint-details/not-a-uuid'));
  assert.equal(invalid.status, 400);
  const limited = await serveBlueprintDetail(request, { MISSION_API_LIMITER: { limit: async () => ({ success: false }) } });
  assert.equal(limited.status, 429);
});

test('成品预览仅使用同版本基础值，成品请求失败时仍返回蓝图', async () => {
  const request = new Request('https://example.com/api/blueprint-details/' + uuid(1));
  const blueprint = { uuid: uuid(1), output_item_uuid: uuid(2), game_version: 'v1' };
  const fetcher = async (url) => url.includes('/blueprints/')
    ? Response.json({ data: blueprint })
    : Response.json({ data: { uuid: uuid(2), version: 'v1', durability: { health: 640 },
      images: [{ thumbnail_url: 'https://untrusted.example/image' }] } });
  const payload = await (await serveBlueprintDetail(request, {}, {}, fetcher)).json();
  assert.equal(payload.item_preview.baseValues.health_maxhealth, 640);
  assert.equal(payload.item_preview.thumbnail, undefined);
  const failedPreview = await serveBlueprintDetail(request, {}, {}, async (url) => {
    if (url.includes('/blueprints/')) return Response.json({ data: blueprint });
    throw new Error('offline');
  });
  assert.equal(failedPreview.status, 200);
  assert.equal((await failedPreview.json()).data.uuid, uuid(1));
});
