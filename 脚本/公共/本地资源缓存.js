const DATABASE_NAME = '995911-local-resource-cache-v1';
const STORE_NAME = 'resources';
const CACHE_TTL = 24 * 60 * 60 * 1000;

let databasePromise;

function pruneExpiredRecords(database) {
  try {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const request = transaction.objectStore(STORE_NAME).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const cachedAt = cursor.value?.cachedAt;
      const age = Date.now() - cachedAt;
      if (!Number.isFinite(cachedAt) || age < 0 || age >= CACHE_TTL) cursor.delete();
      cursor.continue();
    };
  } catch {}
}

function openDatabase() {
  if (databasePromise) return databasePromise;
  if (!globalThis.indexedDB) return Promise.resolve(null);

  databasePromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DATABASE_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) {
          request.result.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          databasePromise = null;
        };
        pruneExpiredRecords(database);
        resolve(database);
      };
      request.onerror = request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return databasePromise;
}

export async function readLocalResource(key) {
  const database = await openDatabase();
  if (!database) return null;
  return new Promise((resolve) => {
    try {
      const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key);
      request.onsuccess = () => {
        const record = request.result;
        if (!record || !Number.isFinite(record.cachedAt)) return resolve(null);
        const age = Date.now() - record.cachedAt;
        if (age < 0 || age >= CACHE_TTL) {
          void deleteLocalResource(key);
          return resolve(null);
        }
        resolve(record.value ?? null);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function writeLocalResource(key, value) {
  const database = await openDatabase();
  if (!database) return false;
  return new Promise((resolve) => {
    try {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put({ key, cachedAt: Date.now(), value });
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = transaction.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function deleteLocalResource(key) {
  const database = await openDatabase();
  if (!database) return;
  try {
    database.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).delete(key);
  } catch {}
}
