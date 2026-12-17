// 蓝图目录的生成与发布共用逻辑。
export const BLUEPRINT_UPSTREAM = 'https://api.star-citizen.wiki/api/blueprints';
export const BLUEPRINT_CATALOG_KEY = 'blueprints/v1/catalog.json';
const STAGING_KEY = 'blueprints/v1/staging.json';
const PAGE_SIZE = 200;
const MAX_ITEMS = 6000;
const PAGES_PER_RUN = 5;
const ITEM_UPSTREAM = 'https://api.star-citizen.wiki/api/items';
const ITEM_IMAGE_META_KEY = 'blueprints/v1/images/meta.json';
const ITEM_IMAGE_STAGING_KEY = 'blueprints/v1/images/staging.json';
const ITEM_IMAGE_PREFIX = 'blueprints/v1/images/shard-';
const ITEM_IMAGE_PAGE_SIZE = 200;
const ITEM_IMAGE_PAGES_PER_RUN = 3;
const MAX_ITEM_IMAGE_PAGE_BYTES = 5_000_000;
const MAX_CRAFTABLE_ITEMS = 5000;
export const BLUEPRINT_DISPLAY_PAGE_SIZE = 30;

export function makeBlueprintPage(catalog, page) {
  if (catalog?.schemaVersion !== 1 || !Array.isArray(catalog.items)
      || !Number.isInteger(page) || page < 1) return null;
  const pages = Math.max(1, Math.ceil(catalog.items.length / BLUEPRINT_DISPLAY_PAGE_SIZE));
  if (page > pages) return null;
  const start = (page - 1) * BLUEPRINT_DISPLAY_PAGE_SIZE;
  return {
    schemaVersion: 1, updatedAt: catalog.updatedAt, total: catalog.items.length,
    page, pageSize: BLUEPRINT_DISPLAY_PAGE_SIZE, pages,
    typeLabels: [...new Set(catalog.items.map((item) => item.typeLabel).filter(Boolean))],
    items: catalog.items.slice(start, start + BLUEPRINT_DISPLAY_PAGE_SIZE),
  };
}

export function compactBlueprint(row) {
  if (!row || typeof row.uuid !== 'string' || !/^[\da-f-]{36}$/i.test(row.uuid)) {
    throw new Error('蓝图目录条目格式不正确');
  }
  return {
    uuid: row.uuid, name: row.output_name || row.output?.name || '', className: row.output_class || '',
    outputItemUuid: row.output_item_uuid || row.output?.uuid || '',
    key: row.key || '',
    type: row.output?.type || '', typeLabel: row.output?.type_label || '',
    subType: row.output?.sub_type || '', grade: row.output?.grade ?? null,
    craftSeconds: row.craft_time_seconds ?? null,
    availableByDefault: row.is_available_by_default === true,
    ingredientCount: row.ingredient_count ?? null,
    missionCount: row.unlocking_missions_count ?? null,
    materials: [...new Set((Array.isArray(row.ingredients) ? row.ingredients : [])
      .map((item) => item?.name).filter((name) => typeof name === 'string' && name))],
    version: row.game_version || '', webUrl: row.web_url || '',
  };
}

export async function fetchBlueprintPage(page, fetcher = fetch) {
  const url = new URL(BLUEPRINT_UPSTREAM);
  url.searchParams.set('page[size]', String(PAGE_SIZE));
  url.searchParams.set('page[number]', String(page));
  const response = await fetcher(url, {
    headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error('蓝图目录 API 返回 HTTP ' + response.status);
  const raw = await response.text();
  if (raw.length > 5000000) throw new Error('蓝图目录单页超过大小上限');
  const payload = JSON.parse(raw);
  const meta = payload?.meta;
  if (!Array.isArray(payload.data) || !Number.isInteger(meta?.total)
      || meta.total < 1 || meta.total > MAX_ITEMS || meta.current_page !== page
      || meta.per_page !== PAGE_SIZE || meta.last_page !== Math.ceil(meta.total / PAGE_SIZE)
      || payload.data.length !== Math.min(PAGE_SIZE, meta.total - (page - 1) * PAGE_SIZE)) {
    throw new Error('蓝图目录分页格式不正确');
  }
  return { items: payload.data.map(compactBlueprint), total: meta.total, pages: meta.last_page };
}

export function makeBlueprintCatalog(items, updatedAt, total) {
  if (items.length !== total || new Set(items.map((item) => item.uuid)).size !== total) {
    throw new Error('蓝图目录条目数量或唯一标识不一致');
  }
  return { schemaVersion: 1, updatedAt, source: BLUEPRINT_UPSTREAM, total, items };
}

export async function buildBlueprintCatalog(fetcher = fetch, updatedAt = new Date().toISOString()) {
  const first = await fetchBlueprintPage(1, fetcher);
  const items = [...first.items];
  for (let page = 2; page <= first.pages; page += 1) {
    const result = await fetchBlueprintPage(page, fetcher);
    if (result.total !== first.total) throw new Error('蓝图目录更新期间分页发生变化');
    items.push(...result.items);
  }
  return makeBlueprintCatalog(items, updatedAt, first.total);
}

export async function refreshBlueprintCatalog(env, scheduledTime = Date.now()) {
  const kv = env?.MISSIONS_SNAPSHOT;
  if (!kv) throw new Error('缺少 MISSIONS_SNAPSHOT KV 绑定');
  const updatedAt = new Date(scheduledTime).toISOString();
  const day = updatedAt.slice(0, 10);
  const latest = await kv.get(BLUEPRINT_CATALOG_KEY, { type: 'json', cacheTtl: 60 });
  if (latest?.schemaVersion === 1 && latest.updatedAt?.startsWith(day)) return { complete: true, total: latest.total };
  const stage = await kv.get(STAGING_KEY, { type: 'json', cacheTtl: 60 });
  const resume = stage?.day === day && Number.isInteger(stage.nextPage)
    && stage.nextPage >= 2 && stage.nextPage <= stage.pages
    && Number.isInteger(stage.total) && stage.total > 0 && stage.total <= MAX_ITEMS
    && stage.pages === Math.ceil(stage.total / PAGE_SIZE)
    && Array.isArray(stage.items) && stage.items.length === (stage.nextPage - 1) * PAGE_SIZE;
  let items = resume ? stage.items : [];
  let page = resume ? stage.nextPage : 1;
  let total = resume ? stage.total : null;
  let pages = resume ? stage.pages : null;
  for (let count = 0; count < PAGES_PER_RUN; count += 1, page += 1) {
    const result = await fetchBlueprintPage(page);
    if (total !== null && result.total !== total) {
      await kv.delete(STAGING_KEY);
      throw new Error('蓝图目录更新期间分页发生变化');
    }
    total = result.total;
    pages = result.pages;
    items.push(...result.items);
    if (page === pages) {
      let catalog;
      try { catalog = makeBlueprintCatalog(items, updatedAt, total); }
      catch (error) { await kv.delete(STAGING_KEY); throw error; }
      await kv.put(BLUEPRINT_CATALOG_KEY, JSON.stringify(catalog));
      await kv.delete(STAGING_KEY);
      return { complete: true, total };
    }
  }
  await kv.put(STAGING_KEY, JSON.stringify({ day, nextPage: page, total, pages, items }), { expirationTtl: 3 * 86400 });
  return { complete: false, nextPage: page, pages };
}

function blueprintItemImageUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname !== 'media.starcitizen.tools'
        || url.username || url.password) return '';
    return url.href.slice(0, 2048);
  } catch { return ''; }
}

function compactCraftableItem(item) {
  if (!item || typeof item.uuid !== 'string' || !/^[\da-f-]{36}$/i.test(item.uuid)) {
    throw new Error('成品物品条目标识格式不正确');
  }
  const values = {
    health_maxhealth: item.durability?.health,
    itemresource_coolantgeneration: item.cooler?.coolant_segment_generation,
    itemresource_powergeneration: item.power_plant?.power_segment_generation,
    shield_maxhealth: item.shield?.max_shield_health ?? item.shield?.max_health,
  };
  return {
    imageUrl: blueprintItemImageUrl(item.images?.thumbnail_url || item.images?.original_url),
    descriptionZh: String(item.description?.zh_CN || '').slice(0, 6000),
    descriptionEn: String(item.description?.en_EN || '').slice(0, 6000),
    baseValues: Object.fromEntries(Object.entries(values).filter(([, value]) => Number.isFinite(value))),
    version: typeof item.version === 'string' ? item.version.slice(0, 80) : '',
  };
}

async function fetchCraftableItemPage(page, fetcher = fetch) {
  const url = new URL(ITEM_UPSTREAM);
  url.searchParams.set('page[size]', String(ITEM_IMAGE_PAGE_SIZE));
  url.searchParams.set('page[number]', String(page));
  url.searchParams.set('filter[is_craftable]', '1');
  const response = await fetcher(url, {
    headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error('成品物品 API 返回 HTTP ' + response.status);
  const raw = await response.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_ITEM_IMAGE_PAGE_BYTES) {
    throw new Error('成品物品 API 页面超过大小上限');
  }
  const payload = JSON.parse(raw);
  const meta = payload?.meta;
  if (!Array.isArray(payload.data) || !Number.isInteger(meta?.total)
      || meta.total < 1 || meta.total > MAX_CRAFTABLE_ITEMS
      || meta.current_page !== page || meta.per_page !== ITEM_IMAGE_PAGE_SIZE
      || meta.last_page !== Math.ceil(meta.total / ITEM_IMAGE_PAGE_SIZE)
      || payload.data.length !== Math.min(ITEM_IMAGE_PAGE_SIZE, meta.total - (page - 1) * ITEM_IMAGE_PAGE_SIZE)) {
    throw new Error('成品物品 API 分页结构不正确');
  }
  return { items: payload.data.map((item) => [item.uuid.toLowerCase(), compactCraftableItem(item)]),
    total: meta.total, pages: meta.last_page };
}

function imageShardName(uuid) {
  return ITEM_IMAGE_PREFIX + uuid[0].toLowerCase() + '.json';
}

function imageShardKey(key) {
  return ITEM_IMAGE_PREFIX + key.toLowerCase() + '.json';
}

export async function refreshBlueprintItemImages(env, scheduledTime = Date.now()) {
  const kv = env?.MISSIONS_SNAPSHOT;
  if (!kv) throw new Error('缺少 MISSIONS_SNAPSHOT KV 绑定');
  const updatedAt = new Date(scheduledTime).toISOString();
  const day = updatedAt.slice(0, 10);
  const latest = await kv.get(ITEM_IMAGE_META_KEY, { type: 'json', cacheTtl: 60 });
  if (latest?.schemaVersion === 1 && latest.updatedAt?.startsWith(day)) {
    return { complete: true, total: latest.total, unchanged: true };
  }
  const stage = await kv.get(ITEM_IMAGE_STAGING_KEY, { type: 'json', cacheTtl: 60 });
  const stagedCount = stage?.items && typeof stage.items === 'object' ? Object.keys(stage.items).length : -1;
  const resume = stage?.day === day && Number.isInteger(stage.nextPage)
    && stage.nextPage >= 2 && stage.nextPage <= stage.pages
    && Number.isInteger(stage.total) && stage.total > 0 && stage.total <= MAX_CRAFTABLE_ITEMS
    && stage.pages === Math.ceil(stage.total / ITEM_IMAGE_PAGE_SIZE)
    && stage.completedThrough === stage.nextPage - 1
    && stagedCount === stage.completedThrough * ITEM_IMAGE_PAGE_SIZE;
  const items = resume ? stage.items : Object.create(null);
  let page = resume ? stage.nextPage : 1;
  let total = resume ? stage.total : null;
  let pages = resume ? stage.pages : null;
  for (let count = 0; count < ITEM_IMAGE_PAGES_PER_RUN; count += 1, page += 1) {
    const result = await fetchCraftableItemPage(page);
    if (total !== null && result.total !== total) {
      await kv.delete(ITEM_IMAGE_STAGING_KEY);
      throw new Error('成品物品列表更新期间分页发生变化');
    }
    total = result.total;
    pages = result.pages;
    for (const [uuid, preview] of result.items) items[uuid] = preview;
    if (page === pages) {
      if (Object.keys(items).length !== total) {
        await kv.delete(ITEM_IMAGE_STAGING_KEY);
        throw new Error('成品物品快照数量不完整');
      }
      const buckets = Object.fromEntries('0123456789abcdef'.split('').map((key) => [key, Object.create(null)]));
      for (const [uuid, preview] of Object.entries(items)) buckets[uuid[0]][uuid] = preview;
      const oldMeta = await kv.get(ITEM_IMAGE_META_KEY, { type: 'json', cacheTtl: 60 });
      const oldShards = await Promise.all('0123456789abcdef'.split('').map((key) =>
        kv.get(imageShardKey(key), { type: 'json', cacheTtl: 60 })));
      const oldItems = Object.assign(Object.create(null), ...oldShards.map((shard) => shard?.items || {}));
      let changedImages = 0;
      for (const [uuid, preview] of Object.entries(items)) {
        if (preview.imageUrl && oldItems[uuid]?.imageUrl !== preview.imageUrl) changedImages += 1;
      }
      for (const key of Object.keys(buckets)) {
        await kv.put(imageShardKey(key), JSON.stringify({
          schemaVersion: 1, updatedAt, items: buckets[key],
        }), { expirationTtl: 7 * 24 * 60 * 60 });
      }
      const imageCount = Object.values(items).filter((entry) => entry.imageUrl).length;
      await kv.put(ITEM_IMAGE_META_KEY, JSON.stringify({
        schemaVersion: 1, updatedAt, total, imageCount, changedImages,
        previousUpdatedAt: oldMeta?.updatedAt || null,
      }), { expirationTtl: 7 * 24 * 60 * 60 });
      await kv.delete(ITEM_IMAGE_STAGING_KEY);
      return { complete: true, total, imageCount, changedImages };
    }
  }
  await kv.put(ITEM_IMAGE_STAGING_KEY, JSON.stringify({
    day, nextPage: page, completedThrough: page - 1, total, pages, items,
  }), { expirationTtl: 3 * 24 * 60 * 60 });
  return { complete: false, nextPage: page, pages, total };
}

async function readBlueprintItemPreview(kv, uuid, gameVersion = '') {
  if (typeof uuid !== 'string' || !/^[\da-f-]{36}$/i.test(uuid)) return null;
  try {
    const shard = await kv?.get(imageShardName(uuid.toLowerCase()), { type: 'json', cacheTtl: 60 });
    const item = shard?.schemaVersion === 1 ? shard.items?.[uuid.toLowerCase()] : null;
    if (!item) return null;
    return {
      imageUrl: item.imageUrl || '',
      descriptionZh: item.descriptionZh || '',
      descriptionEn: item.descriptionEn || '',
      baseValues: item.version && item.version === gameVersion ? item.baseValues || {} : {},
    };
  } catch { return null; }
}

export async function serveBlueprintCatalog(request, env) {
  const url = new URL(request.url);
  const pageMatch = url.pathname.match(/^\/blueprints\/v1\/pages\/([1-9]\d{0,2})\.json$/);
  if ((!pageMatch && url.pathname !== '/blueprints/v1/catalog.json') || url.search) {
    return new Response('Not Found', { status: 404 });
  }
  if (!env?.MISSIONS_SNAPSHOT) return new Response('蓝图目录 KV 尚未绑定', { status: 503 });
  if (env.MISSION_API_LIMITER) {
    const key = 'blueprints|' + (request.headers.get('CF-Connecting-IP') || 'unknown');
    const { success } = await env.MISSION_API_LIMITER.limit({ key });
    if (!success) return new Response('请求过于频繁', { status: 429, headers: { 'Retry-After': '60' } });
  }
  const cacheKey = new Request(url.origin + url.pathname);
  let cache;
  try {
    cache = globalThis.caches?.default;
    const hit = cache && await cache.match(cacheKey);
    if (hit) return hit;
  } catch {}
  const catalog = await env.MISSIONS_SNAPSHOT.get(BLUEPRINT_CATALOG_KEY, { type: 'json', cacheTtl: 3600 });
  if (catalog?.schemaVersion !== 1 || !Array.isArray(catalog.items) || !catalog.items.length) {
    return new Response('蓝图目录暂时不可用', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  const data = pageMatch ? makeBlueprintPage(catalog, Number(pageMatch[1])) : catalog;
  if (!data) return new Response('蓝图页码不存在', { status: 404 });
  const response = new Response(JSON.stringify(data), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300, s-maxage=3600' },
  });
  if (cache) try { await cache.put(cacheKey, response.clone()); } catch {}
  return response;
}

async function readItemPreview(blueprint, fetcher) {
  const uuid = blueprint?.output_item_uuid;
  if (typeof uuid !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid)) return null;
  try {
    const response = await fetcher('https://api.star-citizen.wiki/api/items/' + uuid, {
      headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    const raw = await response.text();
    if (raw.length > 3000000) return null;
    const item = JSON.parse(raw)?.data;
    if (item?.uuid?.toLowerCase() !== uuid.toLowerCase()) return null;
    const values = {
      health_maxhealth: item.durability?.health,
      itemresource_coolantgeneration: item.cooler?.coolant_segment_generation,
      itemresource_powergeneration: item.power_plant?.power_segment_generation,
      shield_maxhealth: item.shield?.max_shield_health ?? item.shield?.max_health,
    };
    const baseValues = Object.fromEntries(Object.entries(values).filter(([, value]) => Number.isFinite(value)));
    return {
      imageUrl: blueprintItemImageUrl(item.images?.thumbnail_url || item.images?.original_url),
      descriptionZh: String(item.description?.zh_CN || '').slice(0, 6000),
      descriptionEn: String(item.description?.en_EN || '').slice(0, 6000),
      baseValues: item.version && item.version === blueprint.game_version ? baseValues : {},
    };
  } catch { return null; }
}

export async function serveBlueprintDetail(request, env = {}, context = {}, fetcher = fetch) {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/api\/blueprint-details\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
  const jsonError = (message, status, extra = {}) => new Response(JSON.stringify({ error: message }), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
  if (!match || url.search) return jsonError('蓝图标识无效', 400);
  if (request.method !== 'GET') return jsonError('仅支持 GET', 405, { Allow: 'GET' });
  if (env.MISSION_API_LIMITER) {
    const { success } = await env.MISSION_API_LIMITER.limit({
      key: 'blueprint-detail|' + (request.headers.get('CF-Connecting-IP') || 'unknown'),
    });
    if (!success) return jsonError('请求过于频繁，请稍后再试', 429, { 'Retry-After': '60' });
  }
  const uuid = match[1].toLowerCase();
  const key = new Request(url.origin + '/api/blueprint-details/' + uuid + '?cache=v3');
  const detailStorageKey = 'blueprints/v1/details/' + uuid + '.json';
  let cache;
  let cached;
  try {
    cache = globalThis.caches?.default;
    cached = cache && await cache.match(key);
    if (cached && Date.now() < Number(cached.headers.get('X-Blueprint-Refresh-After'))) {
      const headers = new Headers(cached.headers);
      headers.set('Cache-Control', 'public, max-age=' + (Number(headers.get('X-Blueprint-Refresh-After')) - Date.now() < 3600000 ? 60 : 3600));
      return new Response(cached.body, { status: cached.status, headers });
    }
  } catch {}
  try {
    const shared = await env?.MISSIONS_SNAPSHOT?.get(detailStorageKey, { type: 'json', cacheTtl: 60 });
    if (shared?.schemaVersion === 1 && shared.payload?.data?.uuid?.toLowerCase() === uuid) {
      const body = JSON.stringify(shared.payload);
      const storedAt = Date.parse(shared.updatedAt);
      const response = new Response(body, { headers: {
        'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600',
        'X-Blueprint-Refresh-After': String(Number.isFinite(storedAt) ? storedAt + 24 * 60 * 60 * 1000 : Date.now() + 24 * 60 * 60 * 1000),
        'X-Blueprint-Cache': 'kv',
      } });
      if (cache) {
        const write = cache.put(key, response.clone()).catch(() => {});
        if (context.waitUntil) context.waitUntil(write);
        else await write;
      }
      return response;
    }
    const catalog = await env?.MISSIONS_SNAPSHOT?.get(BLUEPRINT_CATALOG_KEY, { type: 'json', cacheTtl: 3600 });
    const catalogItem = Array.isArray(catalog?.items) ? catalog.items.find((item) => item.uuid === uuid) : null;
    const [upstream, snapshotPreview] = await Promise.all([
      fetcher(BLUEPRINT_UPSTREAM + '/' + uuid, {
        headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(15000),
      }),
      readBlueprintItemPreview(env?.MISSIONS_SNAPSHOT, catalogItem?.outputItemUuid, catalogItem?.version),
    ]);
    if (!upstream.ok) {
      if (upstream.status === 404) return jsonError('未找到该蓝图', 404);
      throw new Error('蓝图详情接口返回 HTTP ' + upstream.status);
    }
    const raw = await upstream.text();
    if (raw.length > 2000000) throw new Error('蓝图详情超过大小上限');
    const payload = JSON.parse(raw);
    if (payload?.data?.uuid?.toLowerCase() !== uuid) throw new Error('蓝图详情格式不正确');
    const preview = snapshotPreview || await readItemPreview(payload.data, fetcher);
    if (preview) payload.item_preview = preview;
    const body = JSON.stringify(payload);
    const freshMs = 86400000;
    const stored = new Response(body, { headers: {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=604800',
      'X-Blueprint-Refresh-After': String(Date.now() + freshMs),
    } });
    const detailWrite = env?.MISSIONS_SNAPSHOT
      ? env.MISSIONS_SNAPSHOT.put(detailStorageKey, JSON.stringify({
        schemaVersion: 1, updatedAt: new Date().toISOString(), payload,
      }), { expirationTtl: 24 * 60 * 60 }).catch(() => {})
      : Promise.resolve();
    const writes = [detailWrite];
    if (cache) writes.push(cache.put(key, stored.clone()).catch(() => {}));
    if (writes.length) {
      const write = Promise.all(writes);
      if (context.waitUntil) context.waitUntil(write);
      else await write;
    }
    return new Response(body, { headers: {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600',
      'X-Blueprint-Cache': 'miss',
    } });
  } catch {
    if (cached) {
      const headers = new Headers(cached.headers);
      headers.set('X-Data-Stale', '1');
      headers.set('Cache-Control', 'public, max-age=60');
      return new Response(cached.body, { status: 200, headers });
    }
    return jsonError('蓝图详情暂时无法载入，请稍后重试', 502);
  }
}
