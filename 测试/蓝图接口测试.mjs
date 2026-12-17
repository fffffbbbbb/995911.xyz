import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { loadBlueprintDetail, loadBlueprintItemPreview } from '../脚本/工具/蓝图接口.js';

const id = '280f47b7-8434-410c-b854-380768fdccec';
const itemId = '26838ca7-418a-47d2-8429-7339ebbb8993';
const sourceSha = '997c6a2e221c432ab8dfd43cbbca640b4e2e8494';
const previousLocation = globalThis.location;
globalThis.location = new URL('http://localhost');
after(() => {
  if (previousLocation === undefined) delete globalThis.location;
  else globalThis.location = previousLocation;
});

function pageFixture() {
  return {
    schemaVersion: 1, sourceSha, page: 1, pageSize: 30, total: 1, pages: 1,
    items: [{ UUID: id, Key: 'test', Output: { UUID: itemId, Name: 'Example' },
      Tiers: [{ TierIndex: 0, CraftTimeSeconds: 60, Requirements: { Children: [] } }] }],
  };
}

test('从本站静态页读取并整理蓝图详情', async () => {
  const calls = [];
  const payload = await loadBlueprintDetail(id, { sourceSha, localImageAvailable: true,
    fetcher: async (url) => { calls.push(String(url)); return Response.json(pageFixture()); } });
  assert.equal(payload.data.uuid, id);
  assert.equal(payload.data.output_item_uuid, itemId);
  assert.equal(payload.data.craft_time_seconds, 60);
  assert.equal(payload.item_preview, null);
  assert.equal(calls.length, 1);
  const url = new URL(calls[0]);
  assert.equal(decodeURIComponent(url.pathname), '/脚本/数据/静态快照/v1/蓝图/details/' + sourceSha + '/page-1.json');
  assert.equal(url.searchParams.get('v'), sourceSha);
});

test('拒绝无效标识、失败响应和不完整的静态页', async () => {
  await assert.rejects(loadBlueprintDetail('invalid', { sourceSha }), /标识无效/);
  await assert.rejects(loadBlueprintDetail(id, { sourceSha,
    fetcher: async () => new Response('', { status: 404 }) }), /HTTP 404/);
  await assert.rejects(loadBlueprintDetail(id, { sourceSha,
    fetcher: async () => Response.json({ ...pageFixture(), items: [] }) }), /格式不正确/);
});

test('缺少本地图片时校验物品预览，失败时允许继续显示详情', async () => {
  const preview = await loadBlueprintItemPreview(itemId, { game_version: 'v1' }, {
    fetcher: async () => Response.json({ data: { uuid: itemId, version: 'v1', durability: { health: 640 } } }),
  });
  assert.equal(preview.baseValues.health_maxhealth, 640);
  assert.equal(await loadBlueprintItemPreview(itemId, {}, {
    fetcher: async () => new Response('', { status: 404 }),
  }), null);
});
