import { access, cp, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { summarizeMissionCategories } from '../脚本/数据/任务分类.js';
import { buildBlueprintBaseStats } from './蓝图基础属性.mjs';
import { writeItemSnapshot } from './物品查询/物品快照.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DATA_ROOT = join(ROOT, '脚本', '数据', '静态快照', 'v1');
const TASK_ROOT = join(DATA_ROOT, '任务');
const BLUEPRINT_ROOT = join(DATA_ROOT, '蓝图');
const ITEM_ROOT = join(DATA_ROOT, '物品');
const STATE_FILE = join(ROOT, '脚本', '数据', '静态同步状态.json');
const SOURCE_REPO = 'StarCitizenWiki/scunpacked-data';
const TASK_PAGE_SIZE = 200;
const BLUEPRINT_PAGE_SIZE = 30;
const MAX_TASKS = 10000;
const MAX_BLUEPRINTS = 6000;
const MAX_CONTRACTS = 10000;
const TASK_ENTRY_TYPES = new Set(['contracts', 'mission_broker', 'legacy', 'pvp', 'intro']);
const SYSTEM_NAMES = new Set(['Stanton', 'Pyro', 'Nyx', 'Terra', 'Odin', 'Vega', 'Sol', 'Magnus', 'Baker', 'Tamsa']);
const BLUEPRINT_TYPE_LABELS = new Map([
  ['Cargo', 'Cargo'], ['Char_Armor_Arms', 'Arms (Armor)'], ['Char_Armor_Backpack', 'Backpack (Armor)'],
  ['Char_Armor_Helmet', 'Helmet (Armor)'], ['Char_Armor_Legs', 'Legs (Armor)'],
  ['Char_Armor_Torso', 'Torso (Armor)'], ['Char_Armor_Undersuit', 'Undersuit (Armor)'],
  ['Char_Clothing_Feet', 'Shoes'], ['Char_Clothing_Legs', 'Legs'],
  ['Char_Clothing_Torso_0', 'Shirt'], ['Char_Clothing_Torso_1', 'Jacket'],
  ['Container', 'Container'], ['Cooler', 'Cooler'], ['DockingCollar', 'Docking Collar'],
  ['MiningModifier', 'Mining Modifier'], ['Misc', 'Misc'], ['PowerPlant', 'Power Plant'],
  ['QuantumDrive', 'Quantum Drive'], ['Radar', 'Radar'], ['SalvageHead', 'Salvage Head'],
  ['SalvageModifier', 'Salvage Modifier'], ['Shield', 'Shield'], ['TractorBeam', 'Tractor Beam'],
  ['WeaponAttachment', 'Weapon Attachment'], ['WeaponGun', 'Weapon Gun'],
  ['WeaponMining', 'Weapon Mining'], ['WeaponPersonal', 'FPS Weapon'],
]);

function fail(message) {
  throw new Error(message);
}

function isRecord(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function asText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function usableMissionText(value) {
  const text = asText(value);
  if (!text || /^(?:\[[^\]\r\n]+\]|<\s*=.*?=\s*>|<(?:none|unknown)>|~mission\([^)]*\))$/i.test(text)) return '';
  return text;
}

function cleanMissionTitle(value) {
  return usableMissionText(value)
    .replace(/~mission\([^)]*\)/gi, ' ')
    .replace(/\[[^\]\r\n]+\]/g, ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^\s*[:|–—-]+\s*|\s*[:|–—-]+\s*$/g, '')
    .trim();
}

function asNumber(value) {
  return Number.isFinite(value) ? value : null;
}

function asPositiveNumber(value) {
  const number = asNumber(value);
  return number !== null && number > 0 ? number : null;
}

function uniqueText(values) {
  return [...new Set(values.map(asText).filter(Boolean))];
}

function normalizeStanding(value) {
  if (!isRecord(value)) return null;
  return {
    name: asText(value.Name) || null,
    min_reputation: asNumber(value.MinReputation),
  };
}

function normalizeBlueprintRewards(contract, sourceSha) {
  const result = [];
  for (const pool of Array.isArray(contract.Blueprints) ? contract.Blueprints : []) {
    const chance = asNumber(pool?.Chance);
    for (const item of Array.isArray(pool?.PoolContents) ? pool.PoolContents : []) {
      const itemUuid = asText(item?.ItemUUID).toLowerCase();
      const blueprintUuid = asText(item?.BlueprintUUID).toLowerCase();
      if (!asText(item?.ItemName) && !itemUuid && !blueprintUuid) continue;
      result.push({
        name: asText(item?.ItemName) || asText(item?.BlueprintName) || itemUuid || blueprintUuid,
        uuid: itemUuid || blueprintUuid,
        blueprint_uuid: blueprintUuid,
        chance,
        link: blueprintUuid ? `https://github.com/${SOURCE_REPO}/blob/${sourceSha}/blueprints.json` : '',
      });
    }
  }
  return result;
}

function resolvedLocationEntries(contract) {
  const output = [];
  const add = (location, source) => {
    if (!isRecord(location)) return;
    const name = asText(location.Name || location.DisplayName);
    const uuid = asText(location.StarmapUUID || location.UUID || location.LocationUUID || location.LocationTemplateUUID).toLowerCase();
    if (name || uuid) output.push({ name, uuid, source });
  };
  const walk = (value, source) => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item, source);
      return;
    }
    if (!isRecord(value)) return;
    if (Array.isArray(value.ResolvedLocations)) {
      for (const entry of value.ResolvedLocations) add(entry, source);
    }
    for (const [key, child] of Object.entries(value)) {
      if (key !== 'ResolvedLocations') walk(child, source);
    }
  };
  walk(contract.LocationPools, 'pool');
  walk(contract.AvailabilityLocations, 'fixed');
  walk(contract.RequiredLocations, 'fixed');
  const seen = new Set();
  return output.filter((entry) => {
    const key = `${entry.source}|${entry.uuid}|${entry.name.toLocaleLowerCase('en-US')}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function createStarmapIndex(starmap, positions = null) {
  const entries = (Array.isArray(starmap) ? starmap : []).filter((entry) => /^[\da-f-]{36}$/i.test(entry?.UUID || ''));
  const positioned = Array.isArray(positions?.entities) ? positions.entities : [];
  for (const entry of positioned) {
    if (!/^[\da-f-]{36}$/i.test(entry?.uuid || '')) continue;
    entries.push({
      UUID: entry.uuid,
      Name: entry.name,
      ParentUUID: entry.parent_uuid,
      Type: { Name: entry.type },
      SourceSystem: entry.system,
    });
  }
  return new Map(entries.map((entry) => [entry.UUID.toLowerCase(), entry]));
}

function systemForLocation(uuid, starmapIndex) {
  let current = starmapIndex.get(String(uuid || '').toLowerCase());
  const visited = new Set();
  let rootName = '';
  for (let depth = 0; current && depth < 20; depth += 1) {
    const currentUuid = String(current.UUID || '').toLowerCase();
    if (!currentUuid || visited.has(currentUuid)) break;
    visited.add(currentUuid);
    const name = asText(current.Name);
    const type = typeof current.Type === 'string' ? current.Type : asText(current.Type?.Name || current.Type?.Type);
    const systemKey = asText(current.SourceSystem || current.system).toLowerCase();
    const sourceSystem = [...SYSTEM_NAMES].find((candidate) => candidate.toLowerCase() === systemKey);
    if (sourceSystem) return sourceSystem;
    if (name && (SYSTEM_NAMES.has(name) || /star.?system|solar.?system/i.test(type))) return name;
    if (name && !current.ParentUUID) rootName = name;
    current = starmapIndex.get(String(current.ParentUUID || '').toLowerCase());
  }
  return SYSTEM_NAMES.has(rootName) ? rootName : '';
}

function normalizeHaulingOrders(value) {
  if (!Array.isArray(value)) return [];
  return value.map((order) => {
    if (!isRecord(order)) return { description: asText(order) };
    const items = Array.isArray(order.Items) ? order.Items.map((item) => asText(item?.Name || item?.UUID)).filter(Boolean) : [];
    return {
      kind: asText(order.Kind || order.Type),
      items,
      min_amount: asPositiveNumber(order.MinAmount),
      max_amount: asPositiveNumber(order.MaxAmount),
      min_scu: asPositiveNumber(order.MinScu ?? order.MinSCU),
      max_scu: asPositiveNumber(order.MaxScu ?? order.MaxSCU),
      max_container_size: asPositiveNumber(order.MaxContainerSize ?? order.ContainerSize ?? order.MaxBoxSize),
      tags: uniqueText((order.Tags || order.RequiredTags || []).map?.((tag) => tag?.Name || tag) || []),
      description: asText(order.Description || order.Summary),
    };
  });
}

function normalizeReputation(entries) {
  return (Array.isArray(entries) ? entries : []).map((entry) => ({
    faction: asText(entry?.Faction?.Name || entry?.Faction) || null,
    faction_uuid: asText(entry?.FactionUUID || entry?.Faction?.UUID).toLowerCase() || null,
    scope: asText(entry?.Scope?.Name || entry?.Scope) || null,
    tier: asText(entry?.Tier) || null,
    amount: asNumber(entry?.Amount),
  })).filter((entry) => entry.faction || entry.scope || entry.amount !== null);
}

export function normalizeContract(contract, starmapIndex, gameVersion, sourceSha) {
  if (!isRecord(contract) || !/^[\da-f-]{36}$/i.test(contract.UUID || '')) return null;
  const entryType = asText(contract.entry_type).toLowerCase();
  if (!TASK_ENTRY_TYPES.has(entryType)) return null;
  const uuid = contract.UUID.toLowerCase();
  const titleTokens = uniqueText(Array.isArray(contract.MissionTokens?.Title)
    ? contract.MissionTokens.Title.map(cleanMissionTitle) : []);
  const debugName = asText(contract.DebugName);
  const readableDebugName = debugName.replace(/^(?:PU|Mission|Contract)_+/i, '').replace(/[_-]+/g, ' ').trim();
  const rawTitle = asText(contract.DisplayTitle) || asText(contract.Title);
  const containsTitleToken = /~mission\(|\[[^\]\r\n]+\]/i.test(rawTitle);
  const cleanTitle = cleanMissionTitle(contract.DisplayTitle) || cleanMissionTitle(contract.Title);
  const incompleteCleanTitle = /^['’]s\b/i.test(cleanTitle) || !/[A-Za-z0-9\u3400-\u9fff]/.test(cleanTitle);
  const title = containsTitleToken && titleTokens.length ? titleTokens[0]
    : containsTitleToken && incompleteCleanTitle ? readableDebugName || uuid
      : cleanTitle || titleTokens[0] || readableDebugName || uuid;
  const searchTitles = uniqueText([title, ...titleTokens, rawTitle]);
  const explicitDescription = usableMissionText(contract.DisplayDescription) || usableMissionText(contract.Description);
  const descriptionVariants = uniqueText(Array.isArray(contract.MissionTokens?.Description)
    ? contract.MissionTokens.Description.map(usableMissionText) : []);
  const description = explicitDescription || descriptionVariants[0] || '';
  if (title.length > 300) fail(`任务 ${uuid} 标题过长`);
  const reward = isRecord(contract.FixedReward) ? contract.FixedReward
    : isRecord(contract.CalculatedReward) ? contract.CalculatedReward : {};
  const rawLocations = resolvedLocationEntries(contract);
  const systemsFromLocations = rawLocations.map((entry) => systemForLocation(entry.uuid, starmapIndex));
  const systemsFromDebugName = [...SYSTEM_NAMES].filter((system) => new RegExp(`(?<![A-Za-z])${system}(?![A-Za-z])`, 'i').test(debugName));
  const starSystems = uniqueText([...systemsFromLocations, ...systemsFromDebugName]);
  const systemSet = new Set(starSystems.map((name) => name.toLocaleLowerCase('en-US')));
  const allLocationNames = uniqueText(rawLocations.map((entry) => entry.name)
    .filter((name) => !systemSet.has(name.toLocaleLowerCase('en-US'))));
  const fixedLocations = uniqueText(rawLocations.filter((entry) => entry.source === 'fixed').map((entry) => entry.name)
    .filter((name) => !systemSet.has(name.toLocaleLowerCase('en-US'))));
  const locations = fixedLocations.length ? fixedLocations : allLocationNames.length <= 20 ? allLocationNames : [];
  const blueprints = normalizeBlueprintRewards(contract, sourceSha);
  const cooldownSource = isRecord(contract.Cooldown) ? contract.Cooldown : {};
  const lifetime = isRecord(contract.Lifetime) ? contract.Lifetime : {};
  const crime = isRecord(contract.CrimeStat) ? contract.CrimeStat : {};
  const faction = isRecord(contract.Faction) ? {
    name: asText(contract.Faction.Name) || null,
    uuid: asText(contract.Faction.UUID).toLowerCase() || null,
  } : null;
  const prerequisites = [contract.Prerequisites, contract.BrokerReputationPrerequisites, contract.BrokerReputationRequirements]
    .some((value) => Array.isArray(value) ? value.length > 0 : Boolean(value));
  const chain = Boolean(contract.Chain || contract.ChainUUID || contract.MissionChain || contract.MissionChainUUID);
  const combat = (Array.isArray(contract.Combat) && contract.Combat.length > 0)
    || (Array.isArray(contract.EntitySpawns) && contract.EntitySpawns.length > 0);
  const rewardItems = Array.isArray(contract.RewardItems) ? contract.RewardItems : [];
  const sourceUrl = `https://github.com/${SOURCE_REPO}/blob/${sourceSha}/contracts/${uuid}.json`;
  const personal = asNumber(cooldownSource.PersonalSeconds);
  const abandoned = asNumber(cooldownSource.AbandonedSeconds);
  return {
    uuid,
    title,
    search_titles: searchTitles,
    description,
    search_descriptions: uniqueText([description, ...descriptionVariants]),
    description_is_variant: !explicitDescription && descriptionVariants.length > 0,
    mission_giver: asText(contract.MissionGiver) || null,
    debug_name: asText(contract.DebugName) || null,
    mission_type: asText(contract.MissionType?.Name || contract.Type) || null,
    reward_scope: asText(contract.MissionType?.Name || contract.Type) || null,
    faction,
    rank_index: asNumber(contract.RankIndex),
    illegal: contract.Illegal === true,
    legality_label: contract.Illegal === true ? 'Illegal' : 'Legal',
    shareable: typeof contract.Shareable === 'boolean' ? contract.Shareable : null,
    once_only: typeof contract.OnceOnly === 'boolean' ? contract.OnceOnly : null,
    has_combat: Boolean(combat),
    has_defend_objective: Boolean(contract.DefendObjective || contract.HasDefendObjective),
    enemy_count_min: null,
    enemy_count_max: null,
    reward_min: asNumber(reward.Amount),
    reward_max: asNumber(reward.Max),
    reward_currency: asText(reward.Currency) || null,
    reward_items: rewardItems,
    time_to_complete_minutes: asNumber(contract.TimeToComplete),
    star_systems: starSystems,
    starmap_locations: locations,
    search_locations: allLocationNames,
    merged_locations: [],
    variant_count: 1,
    variants: [{ uuid, link: sourceUrl }],
    has_blueprints: blueprints.length > 0,
    blueprints,
    has_chain: chain,
    has_prerequisites: prerequisites,
    has_hauling: Array.isArray(contract.HaulingOrders) && contract.HaulingOrders.length > 0,
    min_standing: normalizeStanding(contract.MinStanding),
    max_standing: normalizeStanding(contract.MaxStanding),
    min_standing_name: asText(contract.MinStanding?.Name) || null,
    max_standing_name: asText(contract.MaxStanding?.Name) || null,
    reputation_prerequisite: prerequisites ? JSON.stringify(contract.BrokerReputationPrerequisites || contract.BrokerReputationRequirements || contract.Prerequisites) : null,
    cost: asNumber(contract.Cost),
    min_crime_stat: asNumber(crime.Min),
    max_crime_stat: asNumber(crime.Max),
    available_in_prison: contract.AvailableInPrison === true,
    not_for_release: contract.NotForRelease === true,
    work_in_progress: contract.WorkInProgress === true,
    released: contract.NotForRelease !== true && contract.WorkInProgress !== true,
    reputation_gained: normalizeReputation(contract.ReputationGained),
    reputation_lost: normalizeReputation(contract.ReputationLost),
    max_players_per_instance: asNumber(contract.MaxPlayersPerInstance),
    max_instances_per_player: asNumber(lifetime.MaxInstancesPerPlayer),
    cooldown: {
      label: personal === null ? null : `${personal} seconds`,
      personal_seconds: personal,
      abandoned_seconds: abandoned,
      personal_variation_seconds: asNumber(cooldownSource.PersonalVariationSeconds),
      abandoned_variation_seconds: asNumber(cooldownSource.AbandonedVariationSeconds),
    },
    cooldown_seconds: personal,
    cooldown_label: personal === null ? null : `${personal} seconds`,
    reaccept_after_abandoning: typeof contract.ReacceptAfterAbandoning === 'boolean' ? contract.ReacceptAfterAbandoning : null,
    reaccept_after_failing: typeof contract.ReacceptAfterFailing === 'boolean' ? contract.ReacceptAfterFailing : null,
    fail_if_became_criminal: typeof contract.FailIfBecameCriminal === 'boolean' ? contract.FailIfBecameCriminal : null,
    hauling_orders: normalizeHaulingOrders(contract.HaulingOrders),
    hauling_summary: normalizeHaulingOrders(contract.HaulingOrders),
    reputation_amount: normalizeReputation(contract.ReputationGained).reduce((total, entry) => total + (entry.amount || 0), 0) || null,
    version: gameVersion,
    game_version: gameVersion,
    source_entry_type: entryType,
    source_url: sourceUrl,
    link: sourceUrl,
    web_url: sourceUrl,
  };
}

function makeTaskSnapshot(tasks, sourceSha, updatedAt) {
  const ordered = tasks.sort((a, b) => a.title.localeCompare(b.title, 'en') || a.uuid.localeCompare(b.uuid));
  const pageCount = Math.max(1, Math.ceil(ordered.length / TASK_PAGE_SIZE));
  const snapshotId = `sc-${sourceSha.slice(0, 12)}-c2`;
  const pages = [];
  for (let page = 1; page <= pageCount; page += 1) {
    const start = (page - 1) * TASK_PAGE_SIZE;
    const data = ordered.slice(start, start + TASK_PAGE_SIZE);
    pages.push({
      data,
      links: { first: null, last: null, prev: page > 1 ? page - 1 : null, next: page < pageCount ? page + 1 : null },
      meta: { current_page: page, from: start + 1, last_page: pageCount, per_page: TASK_PAGE_SIZE,
        to: start + data.length, total: ordered.length },
      snapshot_id: snapshotId,
      snapshot_updated_at: updatedAt,
      source_sha: sourceSha,
    });
  }
  return { pages, total: ordered.length, pageCount, snapshotId, ...summarizeMissionCategories(ordered) };
}

async function readScunpackedSource(sourceDir, sourceSha, gameVersion) {
  let contractEntries;
  try { contractEntries = await readdir(join(sourceDir, 'contracts'), { withFileTypes: true }); }
  catch { fail(`找不到 SCUnpacked 合约目录：${join(sourceDir, 'contracts')}`); }
  const files = contractEntries.filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.json'));
  if (!files.length || files.length > MAX_CONTRACTS) fail('SCUnpacked 合约文件数量不符合预期');
  const starmapPath = join(sourceDir, 'starmap.json');
  const blueprintsPath = join(sourceDir, 'blueprints.json');
  const [starmap, positions, blueprints, items] = await Promise.all([
    readFile(starmapPath, 'utf8').then(JSON.parse),
    readFile(join(sourceDir, 'starmap_positions.json'), 'utf8').then(JSON.parse),
    readFile(blueprintsPath, 'utf8').then(JSON.parse),
    readFile(join(sourceDir, 'items.json'), 'utf8').then(JSON.parse),
  ]);
  if (!Array.isArray(starmap) || !Array.isArray(positions?.entities) || !Array.isArray(blueprints)) {
    fail('SCUnpacked 星图或蓝图数据格式不符合预期');
  }
  const starmapIndex = createStarmapIndex(starmap, positions);
  const tasks = [];
  const entryTypes = new Map();
  for (const file of files) {
    let contract;
    try { contract = JSON.parse(await readFile(join(sourceDir, 'contracts', file.name), 'utf8')); }
    catch (error) { fail(`SCUnpacked 合约 ${file.name} 无法解析：${error.message}`); }
    const entryType = asText(contract?.entry_type || 'unknown').toLowerCase();
    entryTypes.set(entryType, (entryTypes.get(entryType) || 0) + 1);
    const task = normalizeContract(contract, starmapIndex, gameVersion, sourceSha);
    if (task) tasks.push(task);
  }
  if (!tasks.length || tasks.length > MAX_TASKS) fail(`SCUnpacked 任务数量 ${tasks.length} 不符合预期`);
  if (!Array.isArray(items)) fail('SCUnpacked 物品数据格式不符合预期');
  return { contracts: files.length, tasks, blueprints, items, entryTypes };
}

function readSourceCommit(sourceDir) {
  try {
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: sourceDir, encoding: 'utf8' }).trim().toLowerCase();
    const committedAt = execFileSync('git', ['show', '-s', '--format=%cI', 'HEAD'], { cwd: sourceDir, encoding: 'utf8' }).trim();
    if (/^[\da-f]{40}$/.test(sha)) return { sha, committedAt: committedAt || null };
  } catch {}
  const sha = String(globalThis.process?.env?.SCUNPACKED_SOURCE_SHA || '').toLowerCase();
  if (/^[\da-f]{40}$/.test(sha)) return { sha, committedAt: null };
  fail('无法读取 SCUnpacked 提交标识，请使用 GitHub checkout 或设置 SCUNPACKED_SOURCE_SHA');
}

function collectBlueprintLeaves(node, leaves = []) {
  if (!isRecord(node)) return leaves;
  if (String(node.Kind || '').toLowerCase() === 'group' || Array.isArray(node.Children)) {
    for (const child of node.Children || []) collectBlueprintLeaves(child, leaves);
  } else if (typeof node.Name === 'string' && node.Name.trim()) {
    leaves.push(node);
  }
  return leaves;
}

function buildBlueprintMissionIndex(taskPages) {
  const index = new Map();
  for (const mission of taskPages.flatMap((page) => page.data)) {
    for (const blueprint of Array.isArray(mission.blueprints) ? mission.blueprints : []) {
      const uuid = String(blueprint?.blueprint_uuid || '').toLowerCase();
      if (!uuid) continue;
      if (!index.has(uuid)) index.set(uuid, []);
      const rows = index.get(uuid);
      if (rows.some((entry) => entry.uuid === mission.uuid)) continue;
      rows.push({
        uuid: mission.uuid,
        title: String(mission.title || ''),
        reward_scope: String(mission.reward_scope || ''),
        chance: Number.isFinite(blueprint.chance) ? blueprint.chance : null,
        web_url: String(mission.web_url || ''),
      });
    }
  }
  return index;
}

function compactSourceBlueprint(source, gameVersion, missionIndex, sourceSha) {
  const row = source;
  const output = row?.Output;
  if (!isRecord(row) || !/^[\da-f-]{36}$/i.test(row.UUID || '') || !isRecord(output)) {
    fail('上游蓝图目录存在格式不正确的条目');
  }
  const tier = (Array.isArray(row.Tiers) ? row.Tiers : [])[0];
  const requirements = tier?.Requirements;
  const leaves = collectBlueprintLeaves(requirements);
  const rewardPools = Array.isArray(row.Availability?.RewardPools) ? row.Availability.RewardPools : [];
  const unlockingMissions = missionIndex.get(row.UUID.toLowerCase()) || [];
  const outputType = String(output.Type || '');
  return {
    uuid: row.UUID.toLowerCase(),
    name: String(output.Name || ''),
    className: String(output.Class || ''),
    outputItemUuid: String(output.UUID || '').toLowerCase(),
    key: String(row.Key || ''),
    type: outputType,
    typeLabel: BLUEPRINT_TYPE_LABELS.get(outputType) || outputType.replace(/([a-z0-9])([A-Z])/g, '$1 $2'),
    subType: String(output.Subtype || ''),
    grade: output.Grade ?? null,
    craftSeconds: Number.isFinite(tier?.CraftTimeSeconds) ? tier.CraftTimeSeconds : null,
    availableByDefault: row.Availability?.Default === true,
    ingredientCount: leaves.length,
    missionCount: Math.max(rewardPools.length, unlockingMissions.length),
    unlockingMissions,
    materials: [...new Set(leaves.map((leaf) => String(leaf.Name || '').trim()).filter(Boolean))],
    version: gameVersion,
    webUrl: `https://github.com/${SOURCE_REPO}/blob/${sourceSha}/blueprints.json`,
  };
}

function makeBlueprintPage(catalog, page) {
  const pages = Math.max(1, Math.ceil(catalog.items.length / BLUEPRINT_PAGE_SIZE));
  const start = (page - 1) * BLUEPRINT_PAGE_SIZE;
  return {
    schemaVersion: 1,
    sourceSha: catalog.sourceSha,
    updatedAt: catalog.updatedAt,
    total: catalog.items.length,
    page,
    pageSize: BLUEPRINT_PAGE_SIZE,
    pages,
    typeLabels: [...new Set(catalog.items.map((item) => item.typeLabel).filter(Boolean))],
    items: catalog.items.slice(start, start + BLUEPRINT_PAGE_SIZE),
  };
}

function validateBlueprints(source) {
  if (!Array.isArray(source) || source.length < 1 || source.length > MAX_BLUEPRINTS) {
    fail('上游蓝图目录数量不符合预期');
  }
  const ids = new Set();
  for (const blueprint of source) {
    const id = String(blueprint?.UUID || '').toLowerCase();
    if (!/^[\da-f-]{36}$/.test(id) || ids.has(id)) fail('上游蓝图标识缺失或重复');
    ids.add(id);
    if (!Array.isArray(blueprint.Tiers) || !isRecord(blueprint.Output)) fail(`蓝图 ${id} 缺少制造数据`);
  }
}

async function readPreviousState() {
  try { return JSON.parse(await readFile(STATE_FILE, 'utf8')); }
  catch { return null; }
}

async function itemSnapshotReady(sourceSha) {
  try {
    const latest = JSON.parse(await readFile(join(ITEM_ROOT, 'latest.json'), 'utf8'));
    const index = JSON.parse(await readFile(join(ITEM_ROOT, 'index.json'), 'utf8'));
    const pagesReady = await Promise.all(Object.entries(latest?.categories || {}).map(async ([category, entry]) => {
      if (!Number.isInteger(entry?.pages) || entry.pages < 1) return false;
      try {
        await Promise.all(Array.from({ length: entry.pages }, (_, page) => (
          access(join(ITEM_ROOT, 'details', category, `page-${page + 1}.json`))
        )));
        return true;
      } catch { return false; }
    }));
    return latest?.schemaVersion === 1 && latest?.sourceSha === sourceSha
      && Number.isInteger(latest?.total) && index?.schemaVersion === 1
      && index?.sourceSha === sourceSha && index?.total === latest.total
      && Array.isArray(index?.items) && index.items.length === latest.total
      && Number.isInteger(latest?.excludedVehicleRecordCount)
      && Number.isInteger(latest?.mergedDuplicateCount)
      && Number.isInteger(latest?.representedSourceRecordCount)
      && index.items.every((item) => item.type !== 'NOITEM_Vehicle' && Number.isInteger(item.sourceRecordCount))
      && pagesReady.length > 0 && pagesReady.every(Boolean);
  } catch { return false; }
}

async function readCurrentGameVersion() {
  try {
    const current = JSON.parse(await readFile(join(BLUEPRINT_ROOT, 'catalog.json'), 'utf8'));
    const version = current.items?.find((item) => typeof item.version === 'string')?.version;
    return typeof version === 'string' ? version : '';
  } catch { return ''; }
}

async function writeJson(path, payload) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, JSON.stringify(payload), 'utf8');
  await rm(path, { force: true });
  await rename(temporary, path);
}

async function writeBlueprintData(source, updatedAt, sourceSha, gameVersion, missionIndex, baseStats, outputRoot = BLUEPRINT_ROOT) {
  const sourceHistoryPath = join(BLUEPRINT_ROOT, 'source-history.json');
  let previousSourceHistory = [];
  try {
    const history = JSON.parse(await readFile(sourceHistoryPath, 'utf8'));
    if (Array.isArray(history?.sources)) previousSourceHistory = history.sources.filter((sha) => /^[\da-f]{40}$/i.test(sha));
  } catch {}
  const sourceHistory = [...new Set([sourceSha, ...previousSourceHistory])].slice(0, 3);
  for (const oldSha of sourceHistory.slice(1)) {
    try {
      const oldDetails = join(BLUEPRINT_ROOT, 'details', oldSha);
      const retainedDetails = join(outputRoot, 'details', oldSha);
      await mkdir(dirname(retainedDetails), { recursive: true });
      await cp(oldDetails, retainedDetails, { recursive: true, force: true });
      try {
        await mkdir(join(outputRoot, '基础属性'), { recursive: true });
        await cp(join(BLUEPRINT_ROOT, '基础属性', oldSha + '.json'), join(outputRoot, '基础属性', oldSha + '.json'), { force: true });
      } catch {}
    } catch {}
  }
  await writeJson(join(outputRoot, 'source-history.json'), { schemaVersion: 1, sources: sourceHistory });
  await writeJson(join(outputRoot, '基础属性', sourceSha + '.json'), baseStats);
  const catalog = {
    schemaVersion: 1,
    updatedAt,
    sourceSha,
    source: `https://github.com/${SOURCE_REPO}/tree/${sourceSha}`,
    total: source.length,
    items: source.map((row, index) => ({
      ...compactSourceBlueprint(row, gameVersion, missionIndex, sourceSha),
      detailPage: Math.floor(index / BLUEPRINT_PAGE_SIZE) + 1,
    })),
  };
  if (new Set(catalog.items.map((item) => item.uuid)).size !== catalog.total) fail('蓝图目录 UUID 重复');
  const pages = Math.ceil(catalog.total / BLUEPRINT_PAGE_SIZE);
  const catalogBytes = JSON.stringify(catalog);
  if (Buffer.byteLength(catalogBytes) > 8_000_000) fail('生成的蓝图目录超过大小上限');
  await writeJson(join(outputRoot, 'catalog.json'), catalog);
  await writeJson(join(outputRoot, 'latest.json'), {
    schemaVersion: 1, sourceSha, updatedAt, total: catalog.total,
    pageSize: BLUEPRINT_PAGE_SIZE, pages,
    detailsPath: `details/${sourceSha}`,
    source: `https://github.com/${SOURCE_REPO}/tree/${sourceSha}`,
  });
  const pageRoot = join(outputRoot, 'pages');
  await mkdir(pageRoot, { recursive: true });
  const detailsRoot = join(outputRoot, 'details', sourceSha);
  await mkdir(detailsRoot, { recursive: true });
  for (let page = 1; page <= pages; page += 1) {
    await writeJson(join(pageRoot, `page-${page}.json`), makeBlueprintPage(catalog, page));
    const start = (page - 1) * BLUEPRINT_PAGE_SIZE;
    await writeJson(join(detailsRoot, `page-${page}.json`), {
      schemaVersion: 1, sourceSha, updatedAt, total: catalog.total,
      page, pageSize: BLUEPRINT_PAGE_SIZE, pages,
      items: source.slice(start, start + BLUEPRINT_PAGE_SIZE),
    });
  }
  return { total: catalog.total, pages };
}

async function cleanupTaskSnapshots(currentSnapshotId, taskRoot = TASK_ROOT) {
  const snapshotsPath = join(taskRoot, 'snapshots');
  let entries = [];
  try { entries = await (await import('node:fs/promises')).readdir(snapshotsPath, { withFileTypes: true }); }
  catch { return; }
  const old = [];
  for (const entry of entries.filter((candidate) => candidate.isDirectory() && candidate.name !== currentSnapshotId)) {
    let updatedAt = 0;
    try {
      const page = JSON.parse(await readFile(join(snapshotsPath, entry.name, 'page-1.json'), 'utf8'));
      updatedAt = Date.parse(page.snapshot_updated_at || '') || 0;
    } catch {}
    old.push({ name: entry.name, updatedAt });
  }
  old.sort((a, b) => b.updatedAt - a.updatedAt || b.name.localeCompare(a.name));
  for (const entry of old.slice(2)) await rm(join(snapshotsPath, entry.name), { recursive: true, force: true });
}

export async function syncScUnpackedStaticData({ force = false, log = console.log } = {}) {
  const sourceDir = resolve(globalThis.process?.env?.SCUNPACKED_SOURCE_DIR || join(ROOT, '.scunpacked-data'));
  const sourceCommit = readSourceCommit(sourceDir);
  const sourceSha = sourceCommit.sha;
  const previous = await readPreviousState();
  const hasCurrentItemSnapshot = await itemSnapshotReady(sourceSha);
  if (!force && previous?.schemaVersion >= 2 && previous?.taskSource === 'contracts'
      && previous?.sourceSha === sourceSha && previous?.itemSnapshotSchema === 2 && hasCurrentItemSnapshot) {
    log(`SCUnpacked 未更新（${sourceSha.slice(0, 12)}），本次无需生成静态数据。`);
    return { changed: false, sourceSha };
  }

  const updatedAt = new Date().toISOString();
  log(`发现 SCUnpacked 新版本 ${sourceSha.slice(0, 12)}，开始构建静态数据。`);
  const gameVersion = await readCurrentGameVersion();
  const source = await readScunpackedSource(sourceDir, sourceSha, gameVersion);
  validateBlueprints(source.blueprints);
  const tasks = source.tasks.map((mission) => ({ ...mission, version: gameVersion, game_version: gameVersion }));
  const taskSnapshot = makeTaskSnapshot(tasks, sourceSha, updatedAt);
  const taskSnapshotId = taskSnapshot.snapshotId;
  const latest = {
    schemaVersion: 1,
    snapshotId: taskSnapshotId,
    updatedAt,
    pageSize: TASK_PAGE_SIZE,
    pageCount: taskSnapshot.pageCount,
    total: taskSnapshot.total,
    categoryCounts: taskSnapshot.categoryCounts,
    giverCounts: taskSnapshot.giverCounts,
    source: `https://github.com/${SOURCE_REPO}/tree/${sourceSha}`,
    sourceSha,
    gameVersion,
  };
  const stageRoot = `${DATA_ROOT}.next`;
  const backupRoot = `${DATA_ROOT}.previous`;
  const stageTaskRoot = join(stageRoot, '任务');
  const stageBlueprintRoot = join(stageRoot, '蓝图');
  const stageItemRoot = join(stageRoot, '物品');
  await rm(stageRoot, { recursive: true, force: true });
  await rm(backupRoot, { recursive: true, force: true });
  try {
    await cp(join(TASK_ROOT, 'snapshots'), join(stageTaskRoot, 'snapshots'), { recursive: true, force: true });
  } catch {}
  await mkdir(join(stageTaskRoot, 'snapshots', taskSnapshotId), { recursive: true });
  for (let index = 0; index < taskSnapshot.pages.length; index += 1) {
    await writeJson(join(stageTaskRoot, 'snapshots', taskSnapshotId, `page-${index + 1}.json`), taskSnapshot.pages[index]);
  }
  await writeJson(join(stageTaskRoot, 'latest.json'), latest);
  const missionIndex = buildBlueprintMissionIndex(taskSnapshot.pages);
  const blueprintSummary = await writeBlueprintData(
    source.blueprints, updatedAt, sourceSha, gameVersion, missionIndex,
    buildBlueprintBaseStats(source.blueprints, source.items, sourceSha), stageBlueprintRoot,
  );
  const itemSummary = await writeItemSnapshot(source.items, {
    sourceSha,
    updatedAt,
    outputRoot: stageItemRoot,
  });
  await cleanupTaskSnapshots(taskSnapshotId, stageTaskRoot);
  try { await rename(DATA_ROOT, backupRoot); } catch {}
  await rename(stageRoot, DATA_ROOT);
  await rm(backupRoot, { recursive: true, force: true });
  const state = {
    schemaVersion: 2,
    taskSource: 'contracts',
    sourceRepo: SOURCE_REPO,
    sourceSha,
    sourceCommittedAt: sourceCommit.committedAt,
    updatedAt,
    gameVersion,
    tasks: { snapshotId: taskSnapshotId, total: taskSnapshot.total, pages: taskSnapshot.pageCount,
      sourceContracts: source.contracts, entryTypes: Object.fromEntries(source.entryTypes) },
    blueprints: blueprintSummary,
    itemSnapshotSchema: 2,
    items: {
      total: itemSummary.total,
      sourceItemCount: itemSummary.sourceItemCount,
      imageCount: itemSummary.imageCount,
      translatedNameCount: itemSummary.translatedNameCount,
      categories: Object.fromEntries(Object.entries(itemSummary.categories).map(([key, value]) => [key, value.total])),
    },
  };
  await writeJson(STATE_FILE, state);
  const filesystem = await import('node:fs/promises');
  const detailFiles = await filesystem.readdir(join(BLUEPRINT_ROOT, 'details', sourceSha));
  const detailSizes = await Promise.all(detailFiles.map(async (file) => (
    await filesystem.stat(join(BLUEPRINT_ROOT, 'details', sourceSha, file))
  ).size));
  const blueprintDataSize = detailSizes.reduce((total, size) => total + size, 0);
  log(`静态同步完成：读取合约 ${source.contracts} 条，任务 ${taskSnapshot.total} 条 / ${taskSnapshot.pageCount} 页，蓝图 ${blueprintSummary.total} 条，物品 ${itemSummary.total} 条（${itemSummary.imageCount} 条复用图片），蓝图详情 ${(blueprintDataSize / 1_000_000).toFixed(2)} MB / ${blueprintSummary.pages} 页。`);
  return { changed: true, sourceSha, state };
}

const argv = globalThis.process?.argv || [];
const launchedDirectly = argv[1]
  && resolve(argv[1]) === resolve(fileURLToPath(import.meta.url));
if (launchedDirectly) {
  try {
    await syncScUnpackedStaticData({ force: globalThis.process?.env?.FORCE_STATIC_SYNC === '1' });
    if (globalThis.process) globalThis.process.exitCode = 0;
  } catch (error) {
    console.error(error?.stack || error);
    if (globalThis.process) globalThis.process.exitCode = 1;
  }
}
