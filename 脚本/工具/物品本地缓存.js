const DB_NAME = 'sc-item-catalog-cache-v1';
const STORE_NAME = 'entries';
const CACHE_TTL = 24 * 60 * 60 * 1000;
let databasePromise;

function fresh(record, now = Date.now()) {
  return Boolean(record && Number.isFinite(record.cachedAt) && record.cachedAt <= now
    && now - record.cachedAt < CACHE_TTL && Object.prototype.hasOwnProperty.call(record, 'value'));
}

function openDatabase() {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) {
          request.result.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => { database.close(); databasePromise = null; };
        try {
          const cursorRequest = database.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).openCursor();
          cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result;
            if (!cursor) return;
            if (!fresh(cursor.value)) cursor.delete();
            cursor.continue();
          };
        } catch {}
        resolve(database);
      };
      request.onerror = request.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return databasePromise;
}

export async function readItemCache(key) {
  const database = await openDatabase();
  if (!database) return null;
  return new Promise((resolve) => {
    try {
      const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key);
      request.onsuccess = () => resolve(fresh(request.result) ? request.result.value : null);
      request.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

export async function writeItemCache(key, value) {
  const database = await openDatabase();
  if (!database) return value;
  await new Promise((resolve) => {
    try {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put({ key, cachedAt: Date.now(), value });
      transaction.oncomplete = transaction.onerror = transaction.onabort = () => resolve();
    } catch { resolve(); }
  });
  return value;
}
