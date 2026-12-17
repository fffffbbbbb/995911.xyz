import { isFreshBlueprintRecord, readBlueprintCache, writeBlueprintCache } from './蓝图本地缓存.js?v=1';

const PAGE_SIZE = 30;
const STATIC_BASE = '/脚本/数据/静态快照/v1/蓝图';
const pages = new Map();
let blueprintManifestPromise;
let blueprintManifestRecord;

export function validBlueprintPage(data, expectedPage) {
  return data?.schemaVersion === 1 && data.page === expectedPage && data.pageSize === PAGE_SIZE
    && Number.isInteger(data.total) && data.total > 0
    && data.pages === Math.ceil(data.total / PAGE_SIZE)
    && expectedPage >= 1 && expectedPage <= data.pages
    && Array.isArray(data.typeLabels) && Array.isArray(data.items)
    && data.items.length === Math.min(PAGE_SIZE, data.total - (expectedPage - 1) * PAGE_SIZE)
    && data.items.every((item) => typeof item?.uuid === 'string');
}

export async function loadBlueprintManifest(onNetwork) {
  if (blueprintManifestRecord && Date.now() - blueprintManifestRecord.fetchedAt < 5 * 60 * 1000) {
    return blueprintManifestRecord.value;
  }
  if (!blueprintManifestPromise) {
    onNetwork?.({ kind: 'manifest' });
    blueprintManifestPromise = (async () => {
      const response = await fetch(STATIC_BASE + '/latest.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('蓝图数据索引暂时无法读取');
      const data = await response.json();
      if (data?.schemaVersion !== 1 || !/^[\da-f]{40}$/i.test(data.sourceSha || '')
          || !Number.isInteger(data.total) || data.total < 1
          || data.pages !== Math.ceil(data.total / PAGE_SIZE)) throw new Error('蓝图数据索引格式不正确');
      blueprintManifestRecord = { value: data, fetchedAt: Date.now() };
      return data;
    })().finally(() => { blueprintManifestPromise = null; });
  }
  return blueprintManifestPromise;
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
  const cached = await readBlueprintCache('page:' + page);
  if (cached && validBlueprintPage(cached.value, page) && !cached.value.isSeed) {
    pages.set(page, cached);
    return cached.value;
  }
  let manifest = null;
  try { manifest = await loadBlueprintManifest(onNetwork); } catch {}
  onNetwork?.({ kind: 'page', page });
  let data = manifest
    ? await fetchPage(STATIC_BASE + `/pages/page-${page}.json?v=${encodeURIComponent(manifest.sourceSha)}`, page, manifest.sourceSha)
    : null;
  if (data) {
    const record = await writeBlueprintCache('page:' + page, data);
    pages.set(page, record);
    return data;
  }
  if (page === 1) {
    data = await fetchPage('/脚本/数据/蓝图首页.json', page);
    if (data) return { ...data, isSeed: true };
  }
  // 兼容尚未部署分页路由的服务，也让旧目录可供搜索和翻页。
  const catalog = await loadCatalog(onNetwork);
  data = sliceBlueprintPage(catalog, page);
  if (!data) throw new Error('蓝图页码不存在，请刷新目录。');
  return data;
}
