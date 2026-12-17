import { readBlueprintCache, writeBlueprintCache } from './蓝图本地缓存.js?v=1';
import { loadBlueprintManifest } from './蓝图分页.js?v=3';
import { resolveBlueprintModifiers } from './蓝图数值.js?v=2';

const STATIC_BASE = '/脚本/数据/静态快照/v1/蓝图';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sourceRequests = new Map();
const baseStatsRequests = new Map();
const baseStatsMemory = new Map();

function validBaseStats(value, version) {
  return value?.schemaVersion === 1 && value.sourceSha === version && value.items
    && typeof value.items === 'object' && !Array.isArray(value.items);
}

async function loadBaseStats(version, fetcher, onNetwork) {
  if (baseStatsMemory.has(version)) return baseStatsMemory.get(version);
  const cached = await readBlueprintCache('base-stats:' + version);
  if (validBaseStats(cached?.value, version)) {
    baseStatsMemory.set(version, cached.value);
    return cached.value;
  }
  if (!baseStatsRequests.has(version)) {
    onNetwork?.({ kind: 'base-stats' });
    const url = new URL(`${STATIC_BASE}/基础属性/${version}.json`, location.origin);
    url.searchParams.set('v', version);
    const task = (async () => {
      const response = await fetcher(url, {
        signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' }, cache: 'default',
      });
      if (!response.ok) throw new Error('蓝图基础属性载入失败');
      const value = await response.json();
      if (!validBaseStats(value, version)) throw new Error('蓝图基础属性格式不正确');
      baseStatsMemory.set(version, value);
      await writeBlueprintCache('base-stats:' + version, value);
      return value;
    })().finally(() => {
      if (baseStatsRequests.get(version) === task) baseStatsRequests.delete(version);
    });
    baseStatsRequests.set(version, task);
    task.catch(() => {});
  }
  return baseStatsRequests.get(version);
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
  // 同一页正在下载时，共用请求的调用方也需要显示等待状态。
  onNetwork?.({ kind: 'detail', page: pageNumber });
  if (!sourceRequests.has(requestKey)) {
    const url = new URL(`${STATIC_BASE}/details/${version}/page-${pageNumber}.json`, location.origin);
    url.searchParams.set('v', version);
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
      if (sourceRequests.get(requestKey) === task) sourceRequests.delete(requestKey);
    });
    sourceRequests.set(requestKey, task);
    task.catch(() => {});
  }
  return sourceRequests.get(requestKey);
}

function mapModifier(modifier) {
  if (!modifier || typeof modifier !== 'object') return null;
  const quality = modifier.QualityRange || {};
  const range = modifier.ModifierRange || {};
  const fixed = !modifier.ValueRangeType && Array.isArray(modifier.QualityRange) && !modifier.QualityRange.length
    && Array.isArray(modifier.ModifierRange) && !modifier.ModifierRange.length
    && (!Array.isArray(modifier.ValueSegments) || !modifier.ValueSegments.length);
  return {
    property_key: typeof modifier.Key === 'string' ? modifier.Key : '',
    property_uuid: typeof modifier.UUID === 'string' ? modifier.UUID : '',
    label: typeof modifier.Name === 'string' ? modifier.Name : '',
    value_range_type: fixed ? 'fixed' : String(modifier.ValueRangeType || '').toLowerCase(),
    quality_range: {
      min: Number.isFinite(quality.Min) ? quality.Min : null,
      max: Number.isFinite(quality.Max) ? quality.Max : null,
    },
    modifier_range: {
      at_min_quality: Number.isFinite(range.AtMinQuality) ? range.AtMinQuality : null,
      at_max_quality: Number.isFinite(range.AtMaxQuality) ? range.AtMaxQuality : null,
    },
    value_segments: (Array.isArray(modifier.ValueSegments) ? modifier.ValueSegments : []).map((segment) => ({
      quality_min: Number.isFinite(segment.QualityMin) ? segment.QualityMin : null,
      quality_max: Number.isFinite(segment.QualityMax) ? segment.QualityMax : null,
      additive_at_start: Number.isFinite(segment.AdditiveAtStart) ? segment.AdditiveAtStart : null,
      additive_at_end: Number.isFinite(segment.AdditiveAtEnd) ? segment.AdditiveAtEnd : null,
      modifier_at_start: Number.isFinite(segment.ModifierAtStart) ? segment.ModifierAtStart : null,
      modifier_at_end: Number.isFinite(segment.ModifierAtEnd) ? segment.ModifierAtEnd : null,
    })),
  };
}

function mapRequirement(node, inherited = []) {
  if (!node || typeof node !== 'object') return null;
  const kind = String(node.Kind || '').toLowerCase();
  const modifiers = resolveBlueprintModifiers(
    (Array.isArray(node.Modifiers) ? node.Modifiers : []).map(mapModifier).filter(Boolean), inherited,
  );
  if (kind === 'group' || Array.isArray(node.Children)) {
    return {
      kind: 'group',
      key: String(node.Key || ''),
      name: String(node.Name || ''),
      required_count: Number.isFinite(node.RequiredCount) ? node.RequiredCount : 1,
      modifiers,
      children: (Array.isArray(node.Children) ? node.Children : [])
        .map((child) => mapRequirement(child, modifiers.length ? modifiers : inherited)).filter(Boolean),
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
        .map((child) => mapRequirement(child, (tier.Requirements?.Modifiers || []).map(mapModifier).filter(Boolean))).filter(Boolean),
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

export async function loadBlueprintDetail(uuid, {
  sourceSha = '',
  detailPage = 1,
  gameVersion = '',
  unlockingMissions = [],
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
  data.base_stats_ready = true;
  if (data.summary_properties.length && data.output_item_uuid) {
    // 基础属性是可选数据，缺失时仍显示来源提供的修正。
    try {
      const stats = await loadBaseStats(version, fetcher, onNetwork);
      data.base_stats = stats.items[data.output_item_uuid] || {};
    } catch { data.base_stats = {}; data.base_stats_ready = false; }
  } else data.base_stats = {};
  return { data };
}
