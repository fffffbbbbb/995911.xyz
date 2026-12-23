
import assert from 'node:assert/strict';
import {
  SnapshotCoordinator,
  handleFetch,
  snapshotMaxAgeMs,
} from '../云端任务/实时数据快照/实时数据快照.mjs';
import {
  formatSnapshotTime,
  nextSnapshotRefreshAt,
  readLocalSnapshot,
  SNAPSHOT_CACHE_VERSION,
  startSnapshotRefreshLoop,
  writeLocalSnapshot,
} from '../脚本/公共/快照缓存.js';

const MINUTE = 60_000;
const originalFetch = globalThis.fetch;
const originalNow = Date.now;
const originalLocalStorage = globalThis.localStorage;
const originalDocument = globalThis.document;
const originalWindow = globalThis.window;
const originalSetTimeout = globalThis.setTimeout;
const originalClearTimeout = globalThis.clearTimeout;

function makeKv(initial = {}) {
  const values = new Map(Object.entries(initial));
  const trace = [];
  return {
    values,
    trace,
    async getWithMetadata(key) {
      const item = values.get(key);
      return item ? { value: item.value, metadata: item.metadata || null } : null;
    },
    async get(key) {
      const item = values.get(key);
      return item ? item.value : null;
    },
    async put(key, value, options = {}) {
      trace.push('put:' + key);
      values.set(key, { value, metadata: options.metadata || null });
    },
    async delete(key) {
      trace.push('delete:' + key);
      values.delete(key);
    },
  };
}

function makeState() {
  const values = new Map();
  let alarmAt = null;
  return {
    storage: {
      async get(key) { return values.get(key); },
      async put(key, value) { values.set(key, structuredClone(value)); },
      async delete(key) { values.delete(key); },
      async setAlarm(timestamp) { alarmAt = timestamp; },
      async deleteAlarm() { alarmAt = null; },
      async getAlarm() { return alarmAt; },
    },
    values,
    get alarmAt() { return alarmAt; },
  };
}

function statusResponse(summaryStatus = 'operational') {
  return JSON.stringify({
    systems: [{ name: 'Persistent Universe', status: summaryStatus }],
    summaryStatus,
  });
}

const globalCalls = { status: 0 };
let statusBody = statusResponse();
let failStatus = false;
const statusFetchMock = async (input) => {
  const url = String(input);
  if (url.includes('status.robertsspaceindustries.com')) {
    globalCalls.status += 1;
    if (failStatus) return new Response('upstream unavailable', { status: 503 });
    return new Response(statusBody, { status: 200 });
  }
  throw new Error('Unexpected upstream request: ' + url);
};
globalThis.fetch = statusFetchMock;

try {
  let now = Date.UTC(2026, 11, 23, 8, 0);
  Date.now = () => now;
  assert.equal(snapshotMaxAgeMs('status'), 10 * MINUTE);
  assert.equal(snapshotMaxAgeMs('wbccu'), 4 * 60 * MINUTE);
  assert.equal(snapshotMaxAgeMs('rates'), 4 * 60 * MINUTE);
  assert.equal(snapshotMaxAgeMs('festivals'), 12 * 60 * MINUTE);
  assert.equal(nextSnapshotRefreshAt('status', now), now + 10 * MINUTE);

  const kv = makeKv();
  const state = makeState();
  const coordinator = new SnapshotCoordinator(state, { LIVE_DATA: kv });
  const coordinatorRequest = new Request('https://snapshot-coordinator.internal/refresh?kind=status');

  const first = await coordinator.fetch(coordinatorRequest);
  assert.equal(first.status, 200, 'first visit creates the missing snapshot');
  assert.equal(first.headers.get('X-Data-Stale'), '0');
  assert.equal(Number(first.headers.get('X-Snapshot-Checked-At')), now);
  assert.equal(Number(first.headers.get('X-Snapshot-Updated-At')), now);
  assert.equal(Number(first.headers.get('X-Snapshot-Refresh-At')), now + 10 * MINUTE);
  assert.equal(globalCalls.status, 1);
  assert.equal(kv.values.has('snapshot:v1:status'), true, 'snapshot is stored in the existing KV key');

  const cached = await coordinator.fetch(coordinatorRequest);
  assert.equal(cached.headers.get('X-Snapshot-Checked-At'), String(now));
  assert.equal(globalCalls.status, 1, 'fresh snapshot avoids an upstream request');

  now += 10 * MINUTE;
  kv.trace.length = 0;
  const unchanged = await coordinator.fetch(coordinatorRequest);
  assert.equal(globalCalls.status, 2, 'an expired snapshot refreshes on the next visit');
  assert.equal(unchanged.headers.get('X-Data-Stale'), '0');
  assert.equal(Number(unchanged.headers.get('X-Snapshot-Checked-At')), now);
  assert.equal(Number(unchanged.headers.get('X-Snapshot-Updated-At')), now - 10 * MINUTE,
    'content timestamp remains unchanged when upstream data is identical');
  assert.equal(kv.trace.some((item) => item === 'put:snapshot:v1:status'), false,
    'unchanged payload does not write the snapshot to KV');
  assert.equal(Number((await state.storage.get('snapshot:status')).checkedAt), now,
    'last successful check is persisted separately from the KV data-change time');

  now += 10 * MINUTE;
  statusBody = statusResponse('degraded');
  const changed = await coordinator.fetch(coordinatorRequest);
  assert.equal(globalCalls.status, 3);
  assert.equal(Number(changed.headers.get('X-Snapshot-Checked-At')), now);
  assert.equal(Number(changed.headers.get('X-Snapshot-Updated-At')), now);
  assert.equal(kv.trace.includes('put:snapshot:v1:status'), true, 'changed payload overwrites the current KV snapshot');

  now += 10 * MINUTE;
  failStatus = true;
  const failed = await coordinator.fetch(coordinatorRequest);
  assert.equal(failed.status, 200, 'upstream failure retains and serves last known good data');
  assert.equal(failed.headers.get('X-Data-Stale'), '1');
  assert.equal(Number(failed.headers.get('X-Snapshot-Updated-At')), now - 10 * MINUTE);
  assert.equal(state.alarmAt, now + MINUTE, 'failure schedules an automatic retry');
  const beforeSuppressedRetry = globalCalls.status;
  const stillStale = await coordinator.fetch(coordinatorRequest);
  assert.equal(stillStale.headers.get('X-Data-Stale'), '1');
  assert.equal(globalCalls.status, beforeSuppressedRetry, 'concurrent visitors respect retry backoff');

  now = state.alarmAt;
  failStatus = false;
  statusBody = statusResponse('operational');
  await coordinator.alarm();
  const recovered = await state.storage.get('snapshot:status');
  assert.equal(recovered.stale, false, 'alarm retry recovers without needing another visitor');
  assert.equal(recovered.checkedAt, now);
  assert.equal(state.alarmAt, null, 'successful retry clears the alarm');

  const firstFailureState = makeState();
  const firstFailureCoordinator = new SnapshotCoordinator(firstFailureState, { LIVE_DATA: makeKv() });
  failStatus = true;
  const firstFailure = await firstFailureCoordinator.fetch(coordinatorRequest);
  assert.equal(firstFailure.status, 503, 'first-ever upstream failure reports temporary unavailability');
  assert.equal(firstFailureState.alarmAt, now + MINUTE, 'first-ever failure is persisted for automatic retry');
  assert.equal((await firstFailureState.storage.get('snapshot:status')).body, '');
  failStatus = false;
  statusBody = statusResponse('operational');
  now = firstFailureState.alarmAt;
  await firstFailureCoordinator.alarm();
  assert.equal((await firstFailureState.storage.get('snapshot:status')).stale, false,
    'alarm retry can create the first snapshot without waiting for another visitor');

  const alarmRaceState = makeState();
  const alarmRaceCoordinator = new SnapshotCoordinator(alarmRaceState, { LIVE_DATA: makeKv() });
  await alarmRaceState.storage.put('kind', 'status');
  await alarmRaceState.storage.put('snapshot:status', {
    body: statusResponse(), contentType: 'application/json; charset=utf-8',
    updatedAt: now - 10 * MINUTE, checkedAt: now - 10 * MINUTE,
    nextRefreshAt: now - 1, stale: true, retryAt: now - 1, failures: 1, lastError: 'test',
  });
  let releaseAlarmFetch;
  const alarmGate = new Promise((resolve) => { releaseAlarmFetch = resolve; });
  let alarmFetchCount = 0;
  globalThis.fetch = async (input) => {
    if (String(input).includes('status.robertsspaceindustries.com')) {
      alarmFetchCount += 1;
      await alarmGate;
      return new Response(statusResponse(), { status: 200 });
    }
    throw new Error('Unexpected alarm race request');
  };
  const alarmRunning = alarmRaceCoordinator.alarm();
  await new Promise((resolve) => setImmediate(resolve));
  const visitorDuringAlarm = alarmRaceCoordinator.fetch(coordinatorRequest);
  releaseAlarmFetch();
  await alarmRunning;
  const alarmRaceResponse = await visitorDuringAlarm;
  assert.equal(alarmRaceResponse.status, 200, 'visitor racing a background alarm still receives a Response');
  assert.equal(alarmFetchCount, 1, 'visitor and alarm share the same in-flight upstream refresh');
  globalThis.fetch = statusFetchMock;

  const legacyTimestamp = now - 24 * 60 * MINUTE;
  const legacyKv = makeKv({
    'snapshot:v1:status': {
      value: statusResponse('old'),
      metadata: { updatedAt: legacyTimestamp, checkedAt: legacyTimestamp, contentType: 'application/json; charset=utf-8' },
    },
  });
  const legacyCoordinator = new SnapshotCoordinator(makeState(), { LIVE_DATA: legacyKv });
  const legacyCallsBefore = globalCalls.status;
  const migrated = await legacyCoordinator.fetch(coordinatorRequest);
  assert.equal(migrated.status, 200);
  assert.equal(migrated.headers.get('X-Data-Stale'), '0', 'a legacy KV value is not served as fresh after migration');
  assert.equal(Number(migrated.headers.get('X-Snapshot-Checked-At')), now,
    'first visit immediately rechecks an old stored snapshot');
  assert.equal(Number(migrated.headers.get('X-Snapshot-Updated-At')), now,
    'changed upstream data replaces the old snapshot timestamp');
  assert.equal(globalCalls.status, legacyCallsBefore + 1);

  const routedState = makeState();
  const routedCoordinator = new SnapshotCoordinator(routedState, { LIVE_DATA: kv });
  const routedEnv = {
    SNAPSHOT_COORDINATOR: {
      idFromName(name) { return name; },
      get() { return { fetch: (request) => routedCoordinator.fetch(request) }; },
    },
  };
  const routed = await handleFetch(new Request('https://995911.xyz/api/server-status'), routedEnv);
  assert.equal(routed.status, 200, 'public API route reaches the globally coordinated snapshot');
  assert.equal(routed.headers.get('X-Snapshot-Source'), 'durable-object');
  const wrongMethod = await handleFetch(new Request('https://995911.xyz/api/wbccu'), routedEnv);
  assert.equal(wrongMethod.status, 405);

  const concurrentState = makeState();
  const concurrentKv = makeKv();
  const concurrentCoordinator = new SnapshotCoordinator(concurrentState, { LIVE_DATA: concurrentKv });
  let releaseStatus;
  const gate = new Promise((resolve) => { releaseStatus = resolve; });
  let concurrentCalls = 0;
  globalThis.fetch = async (input) => {
    if (String(input).includes('status.robertsspaceindustries.com')) {
      concurrentCalls += 1;
      await gate;
      return new Response(statusResponse(), { status: 200 });
    }
    throw new Error('Unexpected concurrent upstream request');
  };
  const concurrentRequest = new Request('https://snapshot-coordinator.internal/refresh?kind=status');
  const left = concurrentCoordinator.fetch(concurrentRequest);
  const right = concurrentCoordinator.fetch(concurrentRequest);
  await new Promise((resolve) => setImmediate(resolve));
  releaseStatus();
  const pair = await Promise.all([left, right]);
  assert.equal(concurrentCalls, 1, 'simultaneous visitors share one upstream refresh');
  assert.equal(pair[0].headers.get('X-Snapshot-Checked-At'), pair[1].headers.get('X-Snapshot-Checked-At'));

  const storage = new Map([['legacy', JSON.stringify({
    data: { rows: [] },
    scheduleVersion: SNAPSHOT_CACHE_VERSION - 1,
    savedAt: now - 24 * 60 * MINUTE,
    expiresAt: now + 60 * MINUTE,
  })]]);
  globalThis.localStorage = {
    getItem(key) { return storage.get(key) || null; },
    setItem(key, value) { storage.set(key, value); },
  };
  const invalidatedLegacy = readLocalSnapshot('legacy', 'wbccu');
  assert.equal(invalidatedLegacy.fresh, false, 'old schedule-based browser snapshots are refreshed once');
  storage.set('expired', JSON.stringify({
    data: { systems: [] },
    cacheVersion: SNAPSHOT_CACHE_VERSION,
    checkedAt: now - 24 * 60 * MINUTE,
    contentUpdatedAt: now - 24 * 60 * MINUTE,
    expiresAt: now - 1,
  }));
  const expiredLocal = readLocalSnapshot('expired', 'status');
  assert.equal(expiredLocal.fresh, false, 'an expired local snapshot triggers an on-demand refresh');
  assert.equal(expiredLocal.stale, true, 'expired local data is clearly marked stale in cache state');
  const cacheResponse = new Response('{}', { headers: {
    'X-Snapshot-Updated-At': String(now - MINUTE),
    'X-Snapshot-Checked-At': String(now),
    'X-Snapshot-Refresh-At': String(now + 10 * MINUTE),
    'X-Data-Stale': '0',
  } });
  const local = writeLocalSnapshot('current', 'status', { systems: [] }, cacheResponse);
  assert.equal(local.fresh, true);
  assert.equal(local.checkedAt, now);
  assert.equal(local.contentUpdatedAt, now - MINUTE);
  assert.match(formatSnapshotTime(now), /^2026-12-23 \d{2}:\d{2}$/);

  const documentListeners = new Map();
  const windowListeners = new Map();
  const fakeDocument = {
    visibilityState: 'visible',
    addEventListener(name, listener) {
      const listeners = documentListeners.get(name) || new Set();
      listeners.add(listener);
      documentListeners.set(name, listeners);
    },
    removeEventListener(name, listener) { documentListeners.get(name)?.delete(listener); },
  };
  const fakeWindow = {
    addEventListener(name, listener) {
      const listeners = windowListeners.get(name) || new Set();
      listeners.add(listener);
      windowListeners.set(name, listeners);
    },
    removeEventListener(name, listener) { windowListeners.get(name)?.delete(listener); },
  };
  const timers = new Map();
  let timerId = 0;
  globalThis.document = fakeDocument;
  globalThis.window = fakeWindow;
  globalThis.setTimeout = (callback, delay) => {
    const id = ++timerId;
    timers.set(id, { callback, at: now + delay });
    return id;
  };
  globalThis.clearTimeout = (id) => timers.delete(id);
  const loopCalls = [];
  const stopLoop = startSnapshotRefreshLoop('status', async (options) => {
    loopCalls.push(options);
    return now + snapshotMaxAgeMs('status');
  });
  const flushLoop = () => new Promise((resolve) => setImmediate(resolve));
  await flushLoop();
  assert.deepEqual(loopCalls[0], { initial: true, forceRefresh: false });
  assert.equal(timers.size, 1, 'an active page schedules a refresh at snapshot expiry');

  let [scheduledId, scheduledTimer] = [...timers.entries()][0];
  now = scheduledTimer.at;
  timers.delete(scheduledId);
  scheduledTimer.callback();
  await flushLoop();
  assert.deepEqual(loopCalls[1], { initial: false, forceRefresh: true },
    'a long-open page checks for new data when the cache expires');

  [scheduledId, scheduledTimer] = [...timers.entries()][0];
  now = scheduledTimer.at;
  fakeDocument.visibilityState = 'hidden';
  timers.delete(scheduledId);
  scheduledTimer.callback();
  await flushLoop();
  assert.equal(loopCalls.length, 2, 'a suspended background tab avoids unnecessary refresh calls');
  fakeDocument.visibilityState = 'visible';
  for (const listener of windowListeners.get('pageshow') || []) listener();
  await flushLoop();
  assert.equal(loopCalls.length, 3, 'returning from browser sleep immediately catches up');
  assert.ok(windowListeners.has('online'), 'network recovery wakes the refresh loop');
  [scheduledId, scheduledTimer] = [...timers.entries()][0];
  now = scheduledTimer.at;
  fakeDocument.visibilityState = 'hidden';
  timers.delete(scheduledId);
  scheduledTimer.callback();
  fakeDocument.visibilityState = 'visible';
  for (const listener of windowListeners.get('online') || []) listener();
  await flushLoop();
  assert.equal(loopCalls.length, 4, 'restored network immediately retries an overdue refresh');
  stopLoop();
  assert.equal(timers.size, 0, 'stopping a refresh loop clears its timer');
  assert.equal((windowListeners.get('pageshow') || new Set()).size, 0);

  console.log('按需快照测试通过：按需刷新、长时间停留、休眠与网络恢复补查、内容不变不写 KV、时间格式、并发合并和故障重试。');
} finally {
  globalThis.fetch = originalFetch;
  Date.now = originalNow;
  globalThis.setTimeout = originalSetTimeout;
  globalThis.clearTimeout = originalClearTimeout;
  if (originalDocument === undefined) delete globalThis.document;
  else globalThis.document = originalDocument;
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
  if (originalLocalStorage === undefined) delete globalThis.localStorage;
  else globalThis.localStorage = originalLocalStorage;
}
