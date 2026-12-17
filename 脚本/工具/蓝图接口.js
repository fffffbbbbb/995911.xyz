import { readBlueprintCache, writeBlueprintCache } from './蓝图本地缓存.js?v=1';
import { loadBlueprintManifest } from './蓝图分页.js?v=2';

const UPSTREAM = 'https://api.star-citizen.wiki/api';
const STATIC_BASE = '/脚本/数据/静态快照/v1/蓝图';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sourceRequests = new Map();
const sourcePending = new Set();

function safeBlueprintImageUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.hostname === 'media.starcitizen.tools'
        && !url.username && !url.password) return url.href.slice(0, 2048);
  } catch {}
  return '';
}

async function loadSourceBlueprints(sourceSha, pageNumber, fetcher, onNetwork) {
  let version = /^[\da-f]{40}$/i.test(sourceSha || '') ? sourceSha : '';
  if (!version) {
    const manifest = await loadBlueprintManifest(onNetwork);
    version = manifest.sourceSha;
  }
  const cacheKey = 'detail-page:' + version + ':' + pageNumber;
  const cached = await readBlueprintCache(cacheKey);
  if (cached?.value?.schemaVersion === 1 && cached.value.page === pageNumber
      && cached.value.sourceSha === version && Array.isArray(cached.value.items)
      && cached.value.items.every((row) => UUID_PATTERN.test(row?.UUID || '') && row?.Output && Array.isArray(row?.Tiers))) {
    return new Map(cached.value.items.map((row) => [row.UUID.toLowerCase(), row]));
  }
  const requestKey = version + ':' + pageNumber;
  if (!sourceRequests.has(requestKey)) {
    const url = new URL(`${STATIC_BASE}/details/${version}/page-${pageNumber}.json`, location.origin);
    url.searchParams.set('v', version);
    onNetwork?.({ kind: 'source' });
    sourcePending.add(requestKey);
    const task = (async () => {
      const response = await fetcher(url, {
        signal: AbortSignal.timeout(60000), headers: { Accept: 'application/json' }, cache: 'default',
      });
      if (!response.ok) throw new Error('本站蓝图详情页载入失败（HTTP ' + response.status + '）');
      const sourcePage = await response.json();
      if (sourcePage?.schemaVersion !== 1 || sourcePage.sourceSha !== version
          || sourcePage.page !== pageNumber || sourcePage.pageSize !== 30
          || !Number.isInteger(sourcePage.total) || sourcePage.total < 1
          || !Number.isInteger(sourcePage.pages) || pageNumber > sourcePage.pages
          || sourcePage.pages !== Math.ceil(sourcePage.total / 30)
          || !Array.isArray(sourcePage.items) || sourcePage.items.length < 1
          || sourcePage.items.length !== Math.min(30, sourcePage.total - (pageNumber - 1) * 30)
          || !sourcePage.items.every((row) => UUID_PATTERN.test(row?.UUID || '') && row?.Output && Array.isArray(row?.Tiers))) {
        throw new Error('本站蓝图详情页格式不正确');
      }
      await writeBlueprintCache(cacheKey, sourcePage);
      return new Map(sourcePage.items.map((row) => [row.UUID.toLowerCase(), row]));
    })().finally(() => {
      sourcePending.delete(requestKey);
      if (sourceRequests.get(requestKey) === task) sourceRequests.delete(requestKey);
    });
    sourceRequests.set(requestKey, task);
    task.catch(() => {});
  } else if (sourcePending.has(requestKey)) onNetwork?.({ kind: 'source' });
  return sourceRequests.get(requestKey);
}

function mapModifier(modifier) {
  if (!modifier || typeof modifier !== 'object') return null;
  const quality = modifier.QualityRange || {};
  const range = modifier.ModifierRange || {};
  return {
    property_key: typeof modifier.Key === 'string' ? modifier.Key : '',
    property_uuid: typeof modifier.UUID === 'string' ? modifier.UUID : '',
    label: typeof modifier.Name === 'string' ? modifier.Name : '',
    value_range_type: String(modifier.ValueRangeType || '').toLowerCase(),
    quality_range: {
      min: Number.isFinite(quality.Min) ? quality.Min : null,
      max: Number.isFinite(quality.Max) ? quality.Max : null,
    },
    modifier_range: {
      at_min_quality: Number.isFinite(range.AtMinQuality) ? range.AtMinQuality : null,
      at_max_quality: Number.isFinite(range.AtMaxQuality) ? range.AtMaxQuality : null,
    },
  };
}

function mapRequirement(node) {
  if (!node || typeof node !== 'object') return null;
  const kind = String(node.Kind || '').toLowerCase();
  const modifiers = (Array.isArray(node.Modifiers) ? node.Modifiers : []).map(mapModifier).filter(Boolean);
  if (kind === 'group' || Array.isArray(node.Children)) {
    return {
      kind: 'group',
      key: String(node.Key || ''),
      name: String(node.Name || ''),
      required_count: Number.isFinite(node.RequiredCount) ? node.RequiredCount : 1,
      modifiers,
      children: (Array.isArray(node.Children) ? node.Children : []).map(mapRequirement).filter(Boolean),
    };
  }
  return {
    kind,
    uuid: String(node.UUID || ''),
    name: String(node.Name || ''),
    quantity: Number.isFinite(node.Quantity) ? node.Quantity : null,
    quantity_scu: Number.isFinite(node.QuantityScu) ? node.QuantityScu : null,
    min_quality: Number.isFinite(node.MinQuality) ? node.MinQuality : null,
    modifiers,
  };
}

function collectLeaves(node, leaves = []) {
  if (!node || typeof node !== 'object') return leaves;
  if (String(node.Kind || '').toLowerCase() === 'group' || Array.isArray(node.Children)) {
    for (const child of node.Children || []) collectLeaves(child, leaves);
  } else if (node.Name) leaves.push(node);
  return leaves;
}

function normalizeBlueprint(source, gameVersion, unlockingMissions, sourceSha) {
  const output = source.Output || {};
  const tiers = (Array.isArray(source.Tiers) ? source.Tiers : []).map((tier, index) => ({
    tier_index: Number.isFinite(tier.TierIndex) ? tier.TierIndex : index,
    craft_time_seconds: Number.isFinite(tier.CraftTimeSeconds) ? tier.CraftTimeSeconds : null,
    requirements: {
      kind: String(tier.Requirements?.Kind || 'root'),
      children: (Array.isArray(tier.Requirements?.Children) ? tier.Requirements.Children : [])
        .map(mapRequirement).filter(Boolean),
    },
  }));
  const modifiers = new Map();
  for (const tier of source.Tiers || []) {
    const visit = (entry) => {
      if (!entry || typeof entry !== 'object') return;
      for (const modifier of entry.Modifiers || []) {
        const mapped = mapModifier(modifier);
        if (!mapped) continue;
        const key = mapped.property_key || mapped.property_uuid || mapped.label;
        if (key && !modifiers.has(key)) modifiers.set(key, mapped);
      }
      for (const child of entry.Children || []) visit(child);
    };
    visit(tier.Requirements);
  }
  const dismantle = source.Dismantle || {};
  const data = {
    uuid: String(source.UUID || '').toLowerCase(),
    key: String(source.Key || ''),
    name: String(output.Name || ''),
    output_name: String(output.Name || ''),
    output_class: String(output.Class || ''),
    output_item_uuid: String(output.UUID || '').toLowerCase(),
    type: String(output.Type || ''),
    sub_type: String(output.Subtype || ''),
    grade: output.Grade ?? null,
    game_version: gameVersion || '',
    tiers,
    craft_time_seconds: tiers[0]?.craft_time_seconds ?? null,
    ingredient_count: collectLeaves(source.Tiers?.[0]?.Requirements).length,
    summary_properties: [...modifiers.values()].map((modifier) => ({
      property_key: modifier.property_key,
      property_uuid: modifier.property_uuid,
      label: modifier.label || modifier.property_key,
    })),
    dismantle: {
      time_seconds: Number.isFinite(dismantle.TimeSeconds) ? dismantle.TimeSeconds : null,
      efficiency: Number.isFinite(dismantle.Efficiency) ? dismantle.Efficiency : null,
    },
    dismantle_returns: (Array.isArray(dismantle.Returns) ? dismantle.Returns : []).map((entry) => ({
      kind: String(entry.Kind || '').toLowerCase(),
      uuid: String(entry.UUID || ''),
      name: String(entry.Name || ''),
      quantity: Number.isFinite(entry.Quantity) ? entry.Quantity : null,
      quantity_scu: Number.isFinite(entry.QuantityScu) ? entry.QuantityScu : null,
    })),
    unlocking_missions: Array.isArray(unlockingMissions) ? unlockingMissions : [],
    web_url: `https://github.com/StarCitizenWiki/scunpacked-data/blob/${sourceSha}/blueprints.json`,
    link: `https://github.com/StarCitizenWiki/scunpacked-data/blob/${sourceSha}/blueprints.json`,
  };
  return data;
}

export async function loadBlueprintItemPreview(itemId, blueprint = {}, {
  signal,
  onNetwork,
  fetcher = fetch,
} = {}) {
  if (!UUID_PATTERN.test(itemId || '')) return null;
  const normalizedId = itemId.toLowerCase();
  const cacheKey = 'item-preview:v1:' + normalizedId;
  const cached = await readBlueprintCache(cacheKey);
  if (cached?.value?.schemaVersion === 1 && Object.prototype.hasOwnProperty.call(cached.value, 'preview')) {
    return cached.value.preview || null;
  }
  try {
    const timeout = AbortSignal.timeout(6000);
    const previewSignal = signal && typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, timeout]) : signal || timeout;
    onNetwork?.({ kind: 'image' });
    const response = await fetcher(UPSTREAM + '/items/' + normalizedId, { signal: previewSignal, credentials: 'omit' });
    if (!response.ok) {
      if (response.status === 404) await writeBlueprintCache(cacheKey, { schemaVersion: 1, preview: null });
      return null;
    }
    const item = (await response.json())?.data;
    if (item?.uuid?.toLowerCase() !== normalizedId) return null;
    const values = {
      health_maxhealth: item.durability?.health,
      itemresource_coolantgeneration: item.cooler?.coolant_segment_generation,
      itemresource_powergeneration: item.power_plant?.power_segment_generation,
      shield_maxhealth: item.shield?.max_shield_health ?? item.shield?.max_health,
    };
    const preview = {
      imageUrl: safeBlueprintImageUrl(item.images?.thumbnail_url || item.images?.original_url),
      descriptionZh: String(item.description?.zh_CN || '').slice(0, 6000),
      descriptionEn: String(item.description?.en_EN || '').slice(0, 6000),
      baseValues: item.version && item.version === blueprint.game_version
        ? Object.fromEntries(Object.entries(values).filter(([, value]) => Number.isFinite(value))) : {},
    };
    await writeBlueprintCache(cacheKey, { schemaVersion: 1, preview });
    return preview;
  } catch { return null; }
}

export async function loadBlueprintDetail(uuid, {
  signal,
  sourceSha = '',
  detailPage = 1,
  gameVersion = '',
  unlockingMissions = [],
  localImageAvailable = false,
  onNetwork,
  fetcher = fetch,
} = {}) {
  if (!UUID_PATTERN.test(uuid)) throw new Error('蓝图标识无效');
  if (!Number.isInteger(detailPage) || detailPage < 1 || detailPage > 1000) throw new Error('蓝图详情页码无效');
  let version = /^[\da-f]{40}$/i.test(sourceSha || '') ? sourceSha : '';
  if (!version) version = (await loadBlueprintManifest(onNetwork)).sourceSha;
  const source = await loadSourceBlueprints(version, detailPage, fetcher, onNetwork);
  const raw = source.get(uuid.toLowerCase());
  if (!raw) throw new Error('本站静态蓝图数据中没有找到这条记录');
  const data = normalizeBlueprint(raw, gameVersion, unlockingMissions, version);
  const preview = localImageAvailable ? null : await loadBlueprintItemPreview(data.output_item_uuid, data,
    { signal, fetcher, onNetwork });
  return { data, item_preview: preview };
}
