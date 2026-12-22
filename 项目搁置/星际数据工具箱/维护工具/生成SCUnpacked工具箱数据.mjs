import { readFile, mkdir, writeFile, rename, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SOURCE = resolve(process.env.SCUNPACKED_SOURCE_DIR || join(ROOT, '.scunpacked-data'));
const OUTPUT_ROOT = resolve(process.env.SCUNPACKED_OUTPUT_DIR || join(ROOT, '脚本', '数据', 'SCUnpacked工具箱'));
const STATE = join(OUTPUT_ROOT, '同步状态.json');
const REPO = 'StarCitizenWiki/scunpacked-data';
let TERM_MAP = new Map();
const text = (v) => typeof v === 'string' ? v.trim() : '';
const local = (v) => { const raw = text(v); return TERM_MAP.get(raw.toLocaleLowerCase('en-US')) || raw; };
const num = (v) => Number.isFinite(v) ? v : null;
const positive = (v) => Number.isFinite(v) && v > 0 ? v : null;
const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const read = async (p) => JSON.parse(await readFile(resolve(SOURCE, p), 'utf8'));
const write = async (p, value) => { await mkdir(dirname(p), { recursive: true }); const t = `${p}.tmp`; await writeFile(t, JSON.stringify(value)); await rm(p, { force: true }); await rename(t, p); };

function inferredTradeSystem(className) {
  const prefix = text(className).match(/^DC_([^_]+)/i)?.[1]?.toLowerCase();
  return ({ stan: 'Stanton', pyro: 'Pyro', nyx: 'Nyx', terra: 'Terra', magnus: 'Magnus', odin: 'Odin', castra: 'Castra' })[prefix] || '';
}

function normalizeResources(resources, locations) {
  const byId = new Map((Array.isArray(resources) ? resources : []).filter(obj).map((r) => [text(r.UUID).toLowerCase(), {
    uuid: text(r.UUID), name: local(/PLACEHOLDER|UNINITIALIZED/i.test(text(r.Name)) ? r.Key : (r.Name || r.Key)), nameOriginal: /PLACEHOLDER|UNINITIALIZED/i.test(text(r.Name)) ? text(r.Key) : text(r.Name || r.Key), kind: local(r.Kind), description: text(r.Description),
    parts: (r.Composition?.Parts || []).map((p) => ({ name: local(p.Name || p.Resource?.Name || p.UUID), min: num(p.MinPercentage), max: num(p.MaxPercentage), chance: num(p.Probability), quality: num(p.QualityScale) })).filter((p) => p.name),
  }]).filter(([id, r]) => id && r.name));
  const placements = [];
  for (const loc of Array.isArray(locations) ? locations : []) {
    if (!obj(loc)) continue;
      const groups = Array.isArray(loc.Groups) ? loc.Groups : [];
    const siteRows = Array.isArray(loc.Locations) && loc.Locations.length ? loc.Locations : [loc.Provider || {}];
    for (const site of siteRows) for (const group of groups) {
      const deposits = (group?.Deposits || group?.Resources || []).map((d) => {
        const id = text(d.ResourceUUID || d.UUID || d.Resource?.UUID).toLowerCase();
        const r = byId.get(id);
        return r ? { uuid: r.uuid, name: r.name, weight: num(d.RelativeProbability ?? d.Probability), min: num(d.MinPercentage), max: num(d.MaxPercentage) } : null;
      }).filter(Boolean);
      if (deposits.length) placements.push({ location: local(site.Name || site.DisplayName || loc.Provider?.Name), locationOriginal: text(site.Name || site.DisplayName || loc.Provider?.Name), system: local(site.System || loc.System || loc.StarSystem), systemOriginal: text(site.System || loc.System || loc.StarSystem), group: local(group.GroupName || group.Name || group.Key), probability: num(group.GroupProbability), deposits });
    }
  }
  return { resources: [...byId.values()], placements };
}

function normalizeFaction(raw) {
  const rows = [];
  const seen = new Set();
  const scopeLabel = (value) => {
    const rawScope = text(value?.ScopeName || value?.DisplayName || value?.Name || value);
    const providerScope = rawScope.match(/^MissionProviderReputation_(.+)$/i);
    if (providerScope) return `任务发布者声望 · ${local(providerScope[1])}`;
    if (/^(FactionReputation|Standing)$/i.test(rawScope)) return '阵营声望';
    if (rawScope) return rawScope.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[_.]+/).map((part) => local(part)).join(' · ');
    return '声望等级';
  };
  const addStanding = (standing, scope) => {
    if (!obj(standing)) return;
    const name = local(standing.DisplayName || standing.Name);
    const minimum = num(standing.MinReputation ?? standing.MinStanding ?? standing.Reputation);
    if (!name || minimum === null) return;
    const label = scopeLabel(scope);
    const key = `${name}|${minimum}|${label}`;
    if (seen.has(key)) return;
    seen.add(key);
    rows.push({ name, min: minimum, scope: label, drift: num(standing.DriftReputation), driftHours: num(standing.DriftTimeHours), gated: standing.Gated === true });
  };
  const walkScopes = (value) => {
    if (Array.isArray(value)) { value.forEach(walkScopes); return; }
    if (!obj(value)) return;
    if (Array.isArray(value.Standings)) for (const standing of value.Standings) addStanding(standing, value);
    for (const child of Object.values(value)) if (obj(child) || Array.isArray(child)) walkScopes(child);
  };
  walkScopes(raw.Reputation || raw);
  for (const record of [raw.Reputation?.Hostility, raw.Reputation?.Allied]) {
    if (obj(record?.Standing)) addStanding(record.Standing, record.Scope);
  }
  return rows;
}

function normalizeHauling(tasksRoot, translations = {}) {
  const out = [];
  for (const page of tasksRoot?.pages || []) for (const t of page.data || []) if (t.has_hauling || t.hauling_orders?.length) {
    const orders = t.hauling_orders || [];
    const translated = translations[t.uuid] || {};
    out.push({ uuid: t.uuid, title: text(translated.title) || local(t.title), titleOriginal: t.title, description: text(translated.description), descriptionOriginal: text(t.description), giver: local(t.mission_giver), systems: (t.star_systems || []).map(local), systemsOriginal: t.star_systems || [], locations: (t.starmap_locations || []).map(local),
      reward: t.reward_min, currency: t.reward_currency, reputation: t.reputation_gained || [], rank: t.min_standing || null,
      orders: orders.map((o) => ({ kind: local(o.kind), minAmount: positive(o.min_amount), maxAmount: positive(o.max_amount), minScu: positive(o.min_scu), maxScu: positive(o.max_scu), maxContainerSize: positive(o.max_container_size), items: (o.items || []).map(local), tags: (o.tags || []).map(local) })) });
  }
  return out;
}

function normalizeStarmap(starmap, positions) {
  const pos = new Map();
  for (const p of positions?.entities || []) {
    const id = text(p.uuid).toLowerCase();
    if (!id) continue;
    if (!pos.has(id)) pos.set(id, []);
    pos.get(id).push(p);
  }
  const connections = new Map();
  for (const edge of positions?.connections || []) for (const id of [text(edge.entry_uuid).toLowerCase(), text(edge.exit_uuid).toLowerCase()]) {
    if (!id) continue;
    if (!connections.has(id)) connections.set(id, []);
    connections.get(id).push({ entry: text(edge.entry_uuid).toLowerCase(), exit: text(edge.exit_uuid).toLowerCase(), fuelCost: num(edge.fuel_cost) });
  }
  return (Array.isArray(starmap) ? starmap : []).filter((e) => text(e.UUID) && !/PLACEHOLDER|UNINITIALIZED/i.test(text(e.Name))).map((e) => {
    const candidates = pos.get(text(e.UUID).toLowerCase()) || [];
    const p = candidates.length === 1 ? candidates[0] : null;
    const systemOriginal = text(p?.system || candidates[0]?.system || e.SourceSystem);
    return { uuid: text(e.UUID).toLowerCase(), name: local(e.Name), nameOriginal: text(e.Name), type: local(e.Type?.Name || e.Type), parent: text(e.ParentUUID).toLowerCase(),
      system: local(systemOriginal), systemOriginal, x: num(p?.x), y: num(p?.y), z: num(p?.z), coordinateAmbiguous: candidates.length > 1, hidden: Boolean(e.HideInStarmap || e.Hidden || candidates.some((candidate) => candidate.hidden)), qtValid: p ? p.qt_valid === true : (typeof e.Type?.ValidQuantumTravelDestination === 'boolean' ? e.Type.ValidQuantumTravelDestination : null),
      connections: connections.get(text(e.UUID).toLowerCase()) || [] };
  });
}

async function main() {
  const sourceSha = String(process.env.SCUNPACKED_SOURCE_SHA || '').toLowerCase();
  if (!/^[a-f0-9]{40}$/.test(sourceSha)) throw new Error('需要 SCUNPACKED_SOURCE_SHA (40 位提交哈希)');
  const glossary = JSON.parse(await readFile(join(ROOT, '脚本', '数据', '游戏术语表.json'), 'utf8'));
  TERM_MAP = new Map();
  for (const term of glossary.terms || []) if (text(term.english) && text(term.chinese)) {
    for (const name of [term.english, ...(term.aliases || [])]) {
      const key = text(name).toLocaleLowerCase('en-US'); if (key && !TERM_MAP.has(key)) TERM_MAP.set(key, text(term.chinese));
    }
  }
  const [commodities, tradeMapRaw, resources, resourceLocations, starmap, positions, ships] = await Promise.all([
    read('resources/commodities.json'), read('resources/commodity_trade_locations.json'),
    read('resources/resources.json'), read('resources/locations.json'), read('starmap.json'), read('starmap_positions.json'), read('ships.json'),
  ]);
  const normalizedStarmap = normalizeStarmap(starmap, positions);
  const starmapById = new Map(normalizedStarmap.map((x) => [x.uuid, x]));
  const commodityById = new Map((commodities || []).filter(obj).map((c) => [text(c.UUID).toLowerCase(), c]));
  const normalizedTradeLocations = new Map();
  const pairs = (tradeMapRaw || []).filter(obj).map((row) => {
    const commodity = commodityById.get(text(row.CommodityUUID).toLowerCase());
    const resolve = (list) => (Array.isArray(list) ? list : []).map((x) => {
      const id = text(x.TradeLocationUUID || x.UUID);
      if (!id) return null;
      if (!normalizedTradeLocations.has(id.toLowerCase())) {
        const fallbackName = text(x.TradeLocationDisplayName || x.Name || x.TradeLocationClassName);
        const starmapLocation = starmapById.get(text(x.StarmapObjectUUID).toLowerCase());
        const inferredSystem = inferredTradeSystem(x.TradeLocationClassName);
        normalizedTradeLocations.set(id.toLowerCase(), { uuid: id, name: local(fallbackName), nameOriginal: fallbackName, className: local(x.TradeLocationClassName), system: starmapLocation?.system || local(inferredSystem), systemOriginal: starmapLocation?.systemOriginal || inferredSystem });
      }
      return id;
    }).filter(Boolean);
    return { uuid: text(row.CommodityUUID), name: local(commodity?.Name || row.CommodityName), nameOriginal: text(commodity?.Name || row.CommodityName),
      refined: local(commodity?.RefinedVersionName), sellAt: resolve(row.SoldAt), buyAt: resolve(row.BoughtAt) };
  }).filter((x) => x.name);
  const resourceData = normalizeResources(resources, resourceLocations);
  const factions = [];
  const factionDir = join(SOURCE, 'factions');
  const { readdir } = await import('node:fs/promises');
  for (const file of (await readdir(factionDir)).filter((n) => n.endsWith('.json'))) {
    const raw = await read(join(factionDir, file)); const rows = normalizeFaction(raw);
    if (rows.length) factions.push({ id: file.replace(/\.json$/i, ''), name: local(raw.Name || raw.DisplayName || rows[0].name), nameOriginal: text(raw.Name || raw.DisplayName || rows[0].name), tiers: rows });
  }
  const missionLatest = JSON.parse(await readFile(join(ROOT, '脚本', '数据', '静态快照', 'v1', '任务', 'latest.json'), 'utf8'));
  const taskPagePromises = Array.from({ length: missionLatest.pageCount }, (_, i) => readFile(join(ROOT, '脚本', '数据', '静态快照', 'v1', '任务', 'snapshots', missionLatest.snapshotId, `page-${i + 1}.json`), 'utf8').then(JSON.parse));
  const taskPages = await Promise.all(taskPagePromises);
  const missionTranslations = JSON.parse(await readFile(join(ROOT, '脚本', '数据', '任务预翻译.json'), 'utf8'));
  const missions = normalizeHauling({ pages: taskPages }, missionTranslations.tasks || {});
  const blueprintCatalog = JSON.parse(await readFile(join(ROOT, '脚本', '数据', '静态快照', 'v1', '蓝图', 'catalog.json'), 'utf8'));
  const blueprintMaterials = new Map();
  for (const b of blueprintCatalog.items || []) for (const m of b.materials || []) {
    const blueprint = { uuid: b.uuid, name: local(b.name), nameOriginal: text(b.name), type: local(b.typeLabel) };
    for (const key of new Set([text(m).toLowerCase(), local(m).toLowerCase()])) if (key) {
      if (!blueprintMaterials.has(key)) blueprintMaterials.set(key, []);
      blueprintMaterials.get(key).push(blueprint);
    }
  }
  const resourceIndex = resourceData.resources.map((r) => ({ ...r, blueprints: [...new Map([r.name, r.nameOriginal].filter(Boolean).flatMap((name) => blueprintMaterials.get(name.toLowerCase()) || []).map((b) => [b.uuid, b])).values()] }));
  const sourceUrl = `https://github.com/${REPO}/tree/${sourceSha}`;
  const updatedAt = new Date().toISOString();
  const cargoCatalog = JSON.parse(await readFile(join(ROOT, '脚本', '数据', '货舱目录.json'), 'utf8'));
  const shipsData = (cargoCatalog.ships || []).filter((ship) => ship.totalScu > 0 && Array.isArray(ship.racks) && ship.racks.length)
    .map((ship) => ({ id: text(ship.id), name: text(ship.name), nameZh: text(ship.nameZh), cargoSCU: num(ship.totalScu), grids: ship.racks.map((rack) => ({ scu: num(rack.capacityScu), width: num(rack.grid?.width), length: num(rack.grid?.length), stack: num(rack.grid?.stack) })) }))
    .filter((ship) => ship.id && ship.name);
  const canonicalShipName = (name) => String(name || '').toLocaleLowerCase('en-US').replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).slice(1).join('');
  const rawShipNames = new Set((Array.isArray(ships) ? ships : []).map((ship) => canonicalShipName(ship.Name)).filter(Boolean));
  const cargoShips = shipsData.filter((ship) => rawShipNames.has(canonicalShipName(ship.name)));
  const outputs = {
    trade: { commodities: pairs, locations: [...normalizedTradeLocations.values()], ships: shipsData },
    mining: { resources: resourceIndex, locations: resourceData.placements },
    starmap: normalizedStarmap,
    hauling: { tasks: missions, ships: cargoShips },
    factions,
  };
  const sizes = {};
  for (const [key, value] of Object.entries(outputs)) {
    const bytes = Buffer.byteLength(JSON.stringify(value));
    if (bytes > 8_000_000) throw new Error(`${key} 预数据超过 8 MB 安全上限`);
    sizes[key] = bytes;
    await write(join(OUTPUT_ROOT, `${key}.json`), { schemaVersion: 1, sourceSha, updatedAt, source: sourceUrl, data: value });
  }
  await write(join(OUTPUT_ROOT, 'manifest.json'), { schemaVersion: 1, sourceSha, updatedAt, source: sourceUrl,
    files: Object.fromEntries(Object.keys(outputs).map((k) => [k, `/脚本/数据/SCUnpacked工具箱/${k}.json?v=${sourceSha.slice(0, 12)}`])), sizes,
    totals: { commodities: pairs.length, resources: resourceIndex.length, resourceLocations: resourceData.placements.length, locations: normalizedStarmap.length, hauling: missions.length, factions: factions.length, ships: shipsData.length, haulingShips: cargoShips.length } });
  await write(STATE, { schemaVersion: 1, sourceSha, updatedAt, sizes, totals: { commodities: pairs.length, resources: resourceIndex.length, resourceLocations: resourceData.placements.length, locations: normalizedStarmap.length, hauling: missions.length, factions: factions.length, ships: shipsData.length, haulingShips: cargoShips.length } });
  console.log(`工具箱预数据已生成。商品 ${pairs.length}，资源 ${resourceIndex.length}，地点 ${normalizedStarmap.length}，货运任务 ${missions.length}，阵营 ${factions.length}，飞船 ${shipsData.length}。`);
}

await main();
