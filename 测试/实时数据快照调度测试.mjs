import assert from 'node:assert/strict';
import {
  dueJobs,
  handleFetch,
  nextRefreshAt,
  scheduled,
  snapshotScheduleForDay as workerScheduleForDay,
} from '../云端任务/实时数据快照/实时数据快照.mjs';
import {
  nextSnapshotRefreshAt,
  snapshotScheduleForDay as clientScheduleForDay,
} from '../脚本/公共/快照缓存.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const kinds = ['wbccu', 'rates', 'status', 'festivals', 'funding'];
const priority = ['wbccu', 'rates', 'status', 'festivals', 'funding'];

function makeKv(initial = {}, failKey = null) {
  const values = new Map(Object.entries(initial));
  const trace = [];
  return {
    trace,
    values,
    async getWithMetadata(key) {
      const item = values.get(key);
      return item ? { value: item.value, metadata: item.metadata } : null;
    },
    async get(key) {
      const item = values.get(key);
      return item ? item.value : null;
    },
    async put(key, value, options = {}) {
      trace.push(`put:${key}`);
      if (key === failKey) throw new Error('simulated KV write failure');
      values.set(key, { value, metadata: options.metadata || null });
    },
    async delete(key) {
      trace.push(`delete:${key}`);
      values.delete(key);
    },
  };
}

function mockUpstreams(trace, { failWbccu = false } = {}) {
  let shouldFailWbccu = failWbccu;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes('/setAuthToken')) {
      trace.push('fetch:wbccu-token');
      return new Response(JSON.stringify({ data: 'test-token' }), { status: 200 });
    }
    if (url.includes('/upgrade/graphql')) {
      trace.push('fetch:wbccu');
      if (shouldFailWbccu) return new Response('temporary error', { status: 503 });
      return new Response(JSON.stringify([{ data: { to: { ships: [{ id: 'ship-1', skus: [{ price: 10 }] }] } } }]), { status: 200 });
    }
    if (url.includes('status.robertsspaceindustries.com')) {
      trace.push('fetch:status');
      return new Response(JSON.stringify({ systems: [{ name: 'PU', status: 'operational' }] }), { status: 200 });
    }
    if (url.includes('getCrowdfundStats')) {
      trace.push('fetch:funding');
      return new Response(JSON.stringify({ data: { funds: 100, fans: 200 } }), { status: 200 });
    }
    if (url.includes('boc.cn')) {
      trace.push('fetch:rates');
      return new Response('<td>美元</td><td>现汇买入价</td>', { status: 200 });
    }
    if (url.includes('eahi.org')) {
      trace.push('fetch:festivals');
      return new Response(JSON.stringify({ data: [{ en: 'Event', start: '2026-01-01', end: '2026-01-02' }] }), { status: 200 });
    }
    throw new Error(`Unexpected upstream URL ${url}`);
  };
  return { recoverWbccu() { shouldFailWbccu = false; } };
}

function snapshotPuts(kv) {
  return kv.trace.filter((item) => item.startsWith('put:snapshot:v1:'));
}

function assertOrdered(actual, expected) {
  let cursor = -1;
  for (const item of expected) {
    const next = actual.indexOf(item, cursor + 1);
    assert.notEqual(next, -1, `Missing or out-of-order item: ${item}\n${actual.join('\n')}`);
    cursor = next;
  }
}

const beijingMidnight = Date.UTC(2026, 11, 31, 16, 0);
const expectedWbccuMinutes = [0, 5, 10, 30, 90, 150, 210, 240, 480, 720, 960, 1200];
const expectedCounts = { wbccu: 12, status: 144, funding: 6, rates: 6, festivals: 2 };

for (let day = 0; day < 14; day += 1) {
  const dayStart = beijingMidnight + day * DAY;
  for (const kind of kinds) {
    const workerSlots = workerScheduleForDay(kind, dayStart);
    const clientSlots = clientScheduleForDay(kind, dayStart);
    assert.deepEqual(workerSlots, clientSlots, `${kind} Worker/client schedule mismatch`);
    assert.equal(workerSlots.length, expectedCounts[kind], `${kind} daily schedule count`);
  }
  assert.deepEqual(
    workerScheduleForDay('wbccu', dayStart).map((slot) => (slot - dayStart) / MINUTE),
    expectedWbccuMinutes,
    'WBCCU fixed update times',
  );
  assert.deepEqual(
    workerScheduleForDay('festivals', dayStart).map((slot) => (slot - dayStart) / (60 * MINUTE)),
    [0, 12],
    'festival daily update times',
  );
}

for (let minute = 0; minute < 7 * 24 * 60; minute += 17) {
  const timestamp = beijingMidnight + minute * MINUTE;
  for (const kind of kinds) {
    assert.equal(nextRefreshAt(kind, timestamp), nextSnapshotRefreshAt(kind, timestamp), `${kind} next refresh mismatch`);
  }
}

assert.deepEqual(dueJobs(beijingMidnight), ['wbccu', 'status', 'funding', 'rates', 'festivals']);

const originalFetch = globalThis.fetch;
const originalNow = Date.now;
try {
  let now = beijingMidnight;
  Date.now = () => now;

  const kv = makeKv();
  mockUpstreams(kv.trace);
  const env = { LIVE_DATA: kv };

  await scheduled({ scheduledTime: beijingMidnight }, env);
  assertOrdered(kv.trace, priority.map((kind) => `put:snapshot:v1:${kind}`));
  assert.equal(snapshotPuts(kv).length, 5, 'first load stores all snapshots');

  kv.trace.length = 0;
  now += 10_000;
  await scheduled({ scheduledTime: beijingMidnight }, env);
  assert.equal(snapshotPuts(kv).length, 0, 'unchanged snapshots are not written');
  assert.equal(kv.trace.filter((item) => item.startsWith('fetch:')).length, 6, 'same-slot poll still fetches the planned upstreams');

  const retryKv = makeKv({
    'snapshot:v1:status': {
      value: JSON.stringify({ systems: [{ name: 'PU', status: 'previous' }] }),
      metadata: { contentType: 'application/json; charset=utf-8', updatedAt: beijingMidnight - DAY },
    },
  });
  const upstreams = mockUpstreams(retryKv.trace, { failWbccu: true });
  const retryEnv = { LIVE_DATA: retryKv };
  now = beijingMidnight;
  await scheduled({ scheduledTime: beijingMidnight }, retryEnv);
  assert.equal(retryKv.trace.filter((item) => item === 'fetch:wbccu').length, 2, 'WBCCU gets one immediate retry');
  assert.equal(retryKv.trace.filter((item) => item.startsWith('fetch:') && item !== 'fetch:wbccu' && item !== 'fetch:wbccu-token').length, 0, 'lower-priority jobs wait for failed WBCCU');
  const retryRecord = JSON.parse(retryKv.values.get('snapshot:v1:retry:wbccu').value);
  assert.deepEqual(retryRecord.pendingKinds, ['rates', 'status', 'festivals', 'funding']);
  assert.equal(retryRecord.nextRetryAt, beijingMidnight + MINUTE, 'first stepped retry is one minute after failure');
  const pendingStatus = await handleFetch(new Request('https://995911.xyz/api/server-status'), { LIVE_DATA: retryKv });
  assert.equal(pendingStatus.headers.get('X-Data-Stale'), '1', 'queued snapshots are identified as stale while a higher-priority job retries');

  retryKv.trace.length = 0;
  upstreams.recoverWbccu();
  now = beijingMidnight + MINUTE;
  await scheduled({ scheduledTime: now }, retryEnv);
  assertOrdered(retryKv.trace, priority.map((kind) => `put:snapshot:v1:${kind}`));
  assert.equal(snapshotPuts(retryKv).length, 5, 'successful retry drains the saved queue in the same invocation');
  assert.equal(retryKv.values.has('snapshot:v1:retry:wbccu'), false, 'successful retry state is removed');

  const oldRatesBody = '<td>旧汇率快照</td>';
  const writeFailureKv = makeKv({
    'snapshot:v1:rates': {
      value: oldRatesBody,
      metadata: { contentType: 'text/html; charset=utf-8', updatedAt: beijingMidnight - DAY },
    },
  }, 'snapshot:v1:rates');
  mockUpstreams(writeFailureKv.trace);
  now = beijingMidnight;
  await scheduled({ scheduledTime: beijingMidnight }, { LIVE_DATA: writeFailureKv });
  assert.equal(writeFailureKv.values.get('snapshot:v1:rates').value, oldRatesBody, 'failed KV write retains the last good snapshot');
  assert.equal(writeFailureKv.values.has('snapshot:v1:retry:rates'), true, 'failed KV write schedules a retry');
  assert.deepEqual(JSON.parse(writeFailureKv.values.get('snapshot:v1:retry:rates').value).pendingKinds, ['status', 'festivals', 'funding']);
  assert.equal(writeFailureKv.trace.includes('fetch:status'), false, 'queue does not skip a failed higher-priority task');
} finally {
  globalThis.fetch = originalFetch;
  Date.now = originalNow;
}

console.log('实时数据快照调度测试通过：14 天时刻校验、优先级队列、无变化跳过写入、失败重试与队列续跑。');
