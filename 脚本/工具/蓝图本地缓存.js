// 蓝图目录与已查看详情在浏览器中保留 24 小时。
export const BLUEPRINT_CACHE_TTL = 24 * 60 * 60 * 1000;
const DB_NAME = 'sc-blueprint-cache-v1';
const STORE = 'entries';
let databasePromise;

export function isFreshBlueprintRecord(record, now = Date.now()) {
  return Boolean(record && Number.isFinite(record.cachedAt)
    && record.cachedAt <= now && now - record.cachedAt < BLUEPRINT_CACHE_TTL
    && Object.prototype.hasOwnProperty.call(record, 'value'));
}

function pruneExpiredRecords(database) {
  try {
    const transaction = database.transaction(STORE, 'readwrite');
    const request = transaction.objectStore(STORE).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (!isFreshBlueprintRecord(cursor.value)) cursor.delete();
      cursor.continue();
    };
  } catch {}
}

function openDatabase() {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      let settled = false;
      const finish = (database) => {
        if (settled) { database?.close(); return; }
        settled = true;
        resolve(database);
      };
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) {
          request.result.createObjectStore(STORE, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => { database.close(); databasePromise = null; };
        if (!settled) pruneExpiredRecords(database);
        finish(database);
      };
      request.onerror = request.onblocked = () => finish(null);
    } catch { resolve(null); }
  });
  return databasePromise;
}

export async function readBlueprintCache(key) {
  const database = await openDatabase();
  if (!database) return null;
  return new Promise((resolve) => {
    try {
      const request = database.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      request.onsuccess = () => resolve(isFreshBlueprintRecord(request.result) ? request.result : null);
      request.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

export async function writeBlueprintCache(key, value) {
  const record = { key, cachedAt: Date.now(), value };
  const database = await openDatabase();
  if (database) await new Promise((resolve) => {
    try {
      const transaction = database.transaction(STORE, 'readwrite');
      const store = transaction.objectStore(STORE);
      store.put(record);
      transaction.oncomplete = transaction.onerror = transaction.onabort = () => resolve();
    } catch { resolve(); }
  });
  return record;
}
