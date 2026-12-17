import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLUEPRINT_CACHE_TTL, isFreshBlueprintRecord, readBlueprintCache, writeBlueprintCache,
} from '../脚本/工具/蓝图本地缓存.js';

test('缓存从写入时间起有效 24 小时，过期和异常记录不使用', () => {
  const now = 1_000_000_000;
  assert.equal(isFreshBlueprintRecord({ cachedAt: now, value: {} }, now), true);
  assert.equal(isFreshBlueprintRecord({ cachedAt: now - BLUEPRINT_CACHE_TTL + 1, value: {} }, now), true);
  assert.equal(isFreshBlueprintRecord({ cachedAt: now - BLUEPRINT_CACHE_TTL, value: {} }, now), false);
  assert.equal(isFreshBlueprintRecord({ cachedAt: now + 1, value: {} }, now), false);
  assert.equal(isFreshBlueprintRecord({ cachedAt: now }, now), false);
  assert.equal(isFreshBlueprintRecord(null, now), false);
});

test('浏览器不支持 IndexedDB 时仍返回可用的内存记录', async () => {
  assert.equal(await readBlueprintCache('catalog'), null);
  const record = await writeBlueprintCache('detail:test', { data: { uuid: 'test' } });
  assert.equal(record.value.data.uuid, 'test');
  assert.equal(isFreshBlueprintRecord(record), true);
});
