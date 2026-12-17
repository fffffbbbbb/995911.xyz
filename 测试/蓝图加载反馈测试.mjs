import test from 'node:test';
import assert from 'node:assert/strict';

function createMemoryIndexedDB() {
  const records = new Map();
  const database = {
    objectStoreNames: { contains: () => true },
    transaction() {
      const transaction = {
        objectStore() {
          return {
            openCursor() {
              const request = {};
              queueMicrotask(() => { request.result = null; request.onsuccess?.(); });
              return request;
            },
            get(key) {
              const request = {};
              queueMicrotask(() => { request.result = structuredClone(records.get(key)); request.onsuccess?.(); });
              return request;
            },
            put(record) {
              records.set(record.key, structuredClone(record));
              queueMicrotask(() => transaction.oncomplete?.());
            },
          };
        },
      };
      return transaction;
    },
  };
  return {
    records,
    open() {
      const request = {};
      queueMicrotask(() => { request.result = database; request.onsuccess?.(); });
      return request;
    },
  };
}

test('仅未缓存的数据触发下载反馈，重新打开模块后仍从浏览器缓存读取', async () => {
  const original = { indexedDB: globalThis.indexedDB, fetch: globalThis.fetch, location: globalThis.location };
  const database = createMemoryIndexedDB();
  const sha = 'a'.repeat(40);
  const id = '280f47b7-8434-410c-b854-380768fdccec';
  const calls = [];
  const events = [];
  const page = (number) => ({
    schemaVersion: 1, sourceSha: sha, page: number, pageSize: 30, total: 31, pages: 2,
    typeLabels: [], items: Array.from({ length: number === 1 ? 30 : 1 }, (_, i) => ({ uuid: `${number}-${i}` })),
  });
  try {
    globalThis.indexedDB = database;
    globalThis.location = new URL('http://localhost');
    globalThis.fetch = async (url) => {
      const path = decodeURIComponent(new URL(String(url), 'http://localhost').pathname);
      calls.push(path);
      if (path.endsWith('/latest.json')) return Response.json({ schemaVersion: 1, sourceSha: sha, total: 31, pages: 2 });
      if (path.includes('/pages/')) return Response.json(page(Number(path.match(/page-(\d+)/)[1])));
      if (path.includes('/details/')) return Response.json({
        schemaVersion: 1, sourceSha: sha, page: 1, pageSize: 30, total: 1, pages: 1,
        items: [{ UUID: id, Output: { Name: 'Example' }, Tiers: [] }],
      });
      throw Error('意外请求 ' + path);
    };
    const notify = (event) => events.push(event.kind);
    const first = await import('../脚本/工具/蓝图分页.js?test=first');
    await first.loadBlueprintPage(1, null, notify);
    assert.deepEqual(events.splice(0), ['manifest', 'page']);
    assert.equal(calls.length, 2);

    // 新模块模拟刷新页面，IndexedDB 数据仍然存在。
    const reopened = await import('../脚本/工具/蓝图分页.js?test=reopened');
    await reopened.loadBlueprintPage(1, null, notify);
    await reopened.loadBlueprintManifest(notify);
    assert.deepEqual(events, []);
    assert.equal(calls.length, 2);

    await reopened.loadBlueprintPage(2, null, notify);
    assert.deepEqual(events.splice(0), ['page']);
    assert.equal(calls.length, 3);

    const { loadBlueprintDetail } = await import('../脚本/工具/蓝图接口.js?test=first');
    await loadBlueprintDetail(id, { sourceSha: sha, onNetwork: notify });
    assert.deepEqual(events.splice(0), ['detail']);
    await loadBlueprintDetail(id, { sourceSha: sha, onNetwork: notify });
    assert.deepEqual(events, []);
    assert.equal(calls.length, 4);

    database.records.get('static-manifest:v1').cachedAt = Date.now() - 24 * 60 * 60 * 1000;
    const expired = await import('../脚本/工具/蓝图分页.js?test=expired');
    await expired.loadBlueprintManifest(notify);
    assert.deepEqual(events, ['manifest']);
    assert.equal(calls.length, 5);
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});
