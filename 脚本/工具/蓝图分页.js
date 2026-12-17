import { isFreshBlueprintRecord, readBlueprintCache, writeBlueprintCache } from './蓝图本地缓存.js?v=1';

const PAGE_SIZE = 30;
const STATIC_BASE = '/脚本/数据/静态快照/v1/蓝图';
const pages = new Map();
const pageRequests = new Map();
const manifestListeners = new Set();
let blueprintManifestPromise;
let blueprintManifestRecord;
let manifestFetching = false;

function validManifest(data) {
  return data?.schemaVersion === 1 && /^[\da-f]{40}$/i.test(data.sourceSha || '')
    && Number.isInteger(data.total) && data.total > 0
    && data.pages === Math.ceil(data.total / PAGE_SIZE);
}

export function validBlueprintPage(data, expectedPage) {
  return data?.schemaVersion === 1 && data.page === expectedPage && data.pageSize === PAGE_SIZE
    && /^[\da-f]{40}$/i.test(data.sourceSha || '')
    && Number.isInteger(data.total) && data.total > 0
    && data.pages === Math.ceil(data.total / PAGE_SIZE)
    && expectedPage >= 1 && expectedPage <= data.pages
    && Array.isArray(data.typeLabels) && Array.isArray(data.items)
    && data.items.length === Math.min(PAGE_SIZE, data.total - (expectedPage - 1) * PAGE_SIZE)
    && data.items.every((item) => typeof item?.uuid === 'string');
}

export async function loadBlueprintManifest(onNetwork) {
  if (isFreshBlueprintRecord(blueprintManifestRecord)) return blueprintManifestRecord.value;
  if (onNetwork) {
    manifestListeners.add(onNetwork);
    if (manifestFetching) onNetwork({ kind: 'manifest' });
  }
  try {
    if (!blueprintManifestPromise) {
      blueprintManifestPromise = (async () => {
        const cached = await readBlueprintCache('static-manifest:v1');
        if (validManifest(cached?.value)) {
          blueprintManifestRecord = cached;
          return cached.value;
        }
        manifestFetching = true;
        try {
          for (const listener of manifestListeners) listener({ kind: 'manifest' });
          const response = await fetch(STATIC_BASE + '/latest.json', { cache: 'default' });
          if (!response.ok) throw new Error('蓝图数据索引暂时无法读取');
          const data = await response.json();
          if (!validManifest(data)) throw new Error('蓝图数据索引格式不正确');
          blueprintManifestRecord = await writeBlueprintCache('static-manifest:v1', data);
          return data;
        } finally { manifestFetching = false; }
      })().finally(() => { blueprintManifestPromise = null; });
    }
    return await blueprintManifestPromise;
  } finally {
    if (onNetwork) manifestListeners.delete(onNetwork);
  }
}

export function sliceBlueprintPage(catalog, page) {
  if (!catalog?.items || !Number.isInteger(page) || page < 1) return null;
  const total = catalog.items.length;
  const count = Math.ceil(total / PAGE_SIZE);
  if (page > count) return null;
  return {
    schemaVersion: 1, updatedAt: catalog.updatedAt, total, page, pageSize: PAGE_SIZE, pages: count,
    typeLabels: [...new Set(catalog.items.map((item) => item.typeLabel).filter(Boolean))],
    items: catalog.items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    isSeed: catalog.isSeed === true,
    sourceSha: catalog.sourceSha || '',
  };
}

async function fetchPage(url, page, sourceSha = '') {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    const data = await response.json();
    return validBlueprintPage(data, page) && (!sourceSha || data.sourceSha === sourceSha) ? data : null;
  } catch { return null; }
  finally { clearTimeout(timer); }
}

export async function loadBlueprintPage(page, loadCatalog, onNetwork) {
  const memory = pages.get(page);
  if (isFreshBlueprintRecord(memory)) return memory.value;
  const cached = await readBlueprintCache('static-page:v1:' + page);
  if (cached && validBlueprintPage(cached.value, page) && !cached.value.isSeed) {
    pages.set(page, cached);
    return cached.value;
  }
  let manifest = null;
  try { manifest = await loadBlueprintManifest(onNetwork); } catch {}
  const completed = pages.get(page);
  if (isFreshBlueprintRecord(completed)) return completed.value;
  let data = null;
  if (manifest) {
    const requestKey = manifest.sourceSha + ':' + page;
    onNetwork?.({ kind: 'page', page });
    if (!pageRequests.has(requestKey)) {
      const task = (async () => {
        const result = await fetchPage(STATIC_BASE + `/pages/page-${page}.json?v=${encodeURIComponent(manifest.sourceSha)}`, page, manifest.sourceSha);
        if (result) pages.set(page, await writeBlueprintCache('static-page:v1:' + page, result));
        return result;
      })()
        .finally(() => { if (pageRequests.get(requestKey) === task) pageRequests.delete(requestKey); });
      pageRequests.set(requestKey, task);
    }
    data = await pageRequests.get(requestKey);
  }
  if (data) return data;
  // 分页文件不可用时，从本站完整的 SCUnpacked 目录读取。
  const catalog = await loadCatalog(onNetwork);
  data = sliceBlueprintPage(catalog, page);
  if (!data) throw new Error('蓝图页码不存在，请刷新目录。');
  return data;
}
