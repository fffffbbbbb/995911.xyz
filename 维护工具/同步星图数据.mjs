import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, '星图数据');
const SYSTEM_DIR = path.join(DATA_DIR, '系统');
const API = 'https://api.star-citizen.wiki/api';
const GLOSSARY_PATH = path.join(ROOT, '脚本', '数据', '游戏术语表.json');
const FORCE = process.argv.includes('--force') || process.env.STAR_MAP_FORCE === 'true';
const OPEN_SYSTEM_CODES = new Set(['STANTON', 'PYRO', 'NYX']);
const LOCALE_SYSTEM_NAMES = {
  STANTON: '斯坦顿星系',
  PYRO: '派罗星系',
  NYX: '尼克斯星系',
};
const LOCALE_SYSTEM_DESCRIPTIONS = {
  STANTON: '尽管地球联合帝国（UEE）仍掌握整个星系的权利，政府已将四颗行星出售给四家巨型企业，使其成为帝国中仅有的私人拥有世界。这里仍受 UEE 共同法律和标准刑法约束，但治安由各行星的私人安保团队负责。',
  PYRO: '派罗星系的六颗行星会因中心耀变星不规律的耀斑而遭遇酷热与危险辐射。2493 年被发现后，当地有价值的矿产很快便被开采。派罗合并公司曾建造一座轨道平台作为业务中心，但只短暂使用便将其废弃。此后，这里成为黑市商人与交战海盗帮派的避难所，并被称为废墟空间站。',
  NYX: '尼克斯星系于 SEY 2582 年被发现。UEE 认定其三颗行星都不适合地球化，因此没有将其纳入领土。2655 年，一群政治活动人士和难民逃离梅瑟政权，迁入德拉玛。这颗大型小行星位于星系深处的小行星带，内部有一座废弃矿业设施。',
};
const SYSTEM_CODE_ALIASES = { AILKA: "AYR'KA" };
// 少量核心天体在现有 INI 术语表中尚无独立条目，使用项目同一术语表补齐。
const CELESTIAL_NAME_TRANSLATIONS = {
  Stanton: '斯坦顿',
  Crusader: '克鲁萨德',
  Hurston: '赫斯顿',
  ArcCorp: '弧光',
  microTech: '微科',
  Ita: '伊塔',
  Lyria: '莉莉娅',
  Wala: '瓦拉',
  Daymar: '戴马尔',
  Calliope: '卡利俄佩',
  Cellin: '塞林',
  Yela: '耶拉',
  Aberdeen: '阿伯丁',
  Euterpe: '欧忒耳佩',
  Magda: '玛格达',
  Clio: '克利俄',
  Arial: '阿里尔',
  Pyro: '派罗',
  Adir: '阿迪尔',
  Monox: '莫诺克斯',
  Fuego: '费戈',
  Vuur: '维尤尔',
  'Pyro V': '派罗 V',
  Terminus: '终点星',
  'Pyro I': '派罗 I',
  Bloom: '布卢姆',
  Ignis: '伊格尼斯',
  Vatra: '瓦特拉',
  Fairo: '费罗',
  'Pyro IV': '派罗 IV',
  Nyx: '尼克斯',
  Delamar: '德拉玛',
  'Nyx I': '尼克斯 I',
  'Nyx II': '尼克斯 II',
  'Nyx III': '尼克斯 III',
  'CommArray SCC': '通信阵列 SCC',
  'Covalex Hub Gundo': '科瓦莱什货运枢纽·贡多',
  'ICC ScanHub Stanton': 'ICC 斯坦顿扫描枢纽',
};
const STAR_NAME_TRANSLATIONS = {
  Stanton: '斯坦顿恒星',
  Pyro: '派罗恒星',
  Nyx: '尼克斯恒星',
};
const LOCATION_NAME_TRANSLATIONS = {
  'Checkmate Station': '死局空间站',
  'Checkmate Clinic': '死局空间站诊所',
  'Ruin Station': '废墟空间站',
  'Aaron Halo': '亚伦环',
  'Grim HEX': '六角湾',
  'Greycat Stanton I Production Complex-B': '灰猫斯坦顿 I 生产综合体-B',
  'QV Extraction Station Area': 'QV 采矿站区域',
};

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function releaseFromVersion(code) {
  return String(code || '').split('-')[0].trim();
}

function jsonText(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

async function readJson(file, fallback = null) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function makeTranslationIndex(glossary) {
  const choices = new Map();
  const locationChoices = new Map();
  for (const term of glossary?.terms || []) {
    if (typeof term.english !== 'string' || typeof term.chinese !== 'string') continue;
    const english = term.english.trim();
    const chinese = term.chinese.trim();
    if (!english || !chinese || english.length > 100 || !/[\u3400-\u9fff]/.test(chinese)) continue;
    const key = english.toLocaleLowerCase('en-US');
    const list = choices.get(key) || new Map();
    const priority = term.category === '星系与地点' ? 100 : term.category === '游戏术语与名称' ? 50 : 10;
    list.set(chinese, Math.max(list.get(chinese) || 0, priority));
    if (term.category === '星系与地点') {
      const locationList = locationChoices.get(key) || new Map();
      locationList.set(chinese, Math.max(locationList.get(chinese) || 0, priority));
      locationChoices.set(key, locationList);
    }
    for (const alias of Array.isArray(term.aliases) ? term.aliases : []) {
      const aliasKey = String(alias || '').trim().toLocaleLowerCase('en-US');
      if (!aliasKey) continue;
      const aliasChoices = choices.get(aliasKey) || new Map();
      aliasChoices.set(chinese, Math.max(aliasChoices.get(chinese) || 0, priority));
      choices.set(aliasKey, aliasChoices);
      if (term.category === '星系与地点') {
        const locationList = locationChoices.get(aliasKey) || new Map();
        locationList.set(chinese, Math.max(locationList.get(chinese) || 0, priority));
        locationChoices.set(aliasKey, locationList);
      }
    }
    choices.set(key, list);
  }
  const resolved = (source) => new Map([...source].map(([key, list]) => {
    const sorted = [...list].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'));
    const top = sorted.filter(([, priority]) => priority === sorted[0][1]);
    return [key, top.length === 1 ? top[0][0] : null];
  }));
  const index = resolved(choices);
  index.phrases = [...resolved(locationChoices)]
    .filter(([, target]) => target)
    .sort((a, b) => b[0].length - a[0].length);
  return index;
}

function translate(value, index, overrides = {}) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const text = value.trim();
  const override = Object.entries(overrides).find(([source]) => source.toLocaleUpperCase('en-US') === text.toLocaleUpperCase('en-US'))?.[1];
  if (override) return override;
  if (CELESTIAL_NAME_TRANSLATIONS[text]) return CELESTIAL_NAME_TRANSLATIONS[text];
  const exact = index.get(text.toLocaleLowerCase('en-US'));
  if (exact) return exact;
  // 用项目已有地点词条翻译复合名称，保留编号和字母代码。
  let output = text;
  for (const [source, target] of index.phrases || []) {
    if (source.length < 3) continue;
    const escaped = source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    output = output.replace(new RegExp(`(^|[^A-Za-z0-9])${escaped}(?=$|[^A-Za-z0-9])`, 'ig'), (_match, prefix) => `${prefix}${target}`);
  }
  return output;
}

function translateCelestialName(value, systemName, systemNameZh, translationIndex) {
  const text = String(value || '');
  const prefix = `${systemName} - `;
  if (text.startsWith(prefix)) {
    const suffix = text.slice(prefix.length);
    return `${systemNameZh} · ${translate(suffix, translationIndex, LOCATION_NAME_TRANSLATIONS)}`;
  }
  return STAR_NAME_TRANSLATIONS[text]
    || translate(text, translationIndex, { ...CELESTIAL_NAME_TRANSLATIONS, ...LOCATION_NAME_TRANSLATIONS });
}

async function fetchJson(url) {
  const headers = { accept: 'application/json', 'user-agent': '995911.xyz-starmap-data-sync/1.0' };
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(45_000) });
  if (!response.ok) throw new Error(`上游请求失败 ${response.status} ${url}`);
  const data = await response.json();
  return { lastModified: response.headers.get('last-modified'), data };
}

async function fetchLocationSizes(version) {
  const sizes = new Map();
  let expectedPages = 1;
  let expectedTotal = null;
  let fetched = 0;
  let lastModified = null;
  for (let page = 1; page <= expectedPages; page += 1) {
    const url = API + '/locations?page%5Bsize%5D=200&page%5Bnumber%5D=' + page + '&version=' + encodeURIComponent(version);
    const response = await fetchJson(url);
    const payload = response.data;
    if (!Array.isArray(payload?.data)) throw new Error('地点尺寸接口第 ' + page + ' 页数据格式异常');
    if (page === 1) {
      expectedPages = Math.max(1, Number(payload.meta?.last_page) || 1);
      expectedTotal = Number(payload.meta?.total);
      lastModified = response.lastModified;
      if (expectedPages > 30) throw new Error('地点尺寸分页数量异常：' + expectedPages);
    }
    if (!payload.data.length && page <= expectedPages) throw new Error('地点尺寸接口第 ' + page + ' 页为空');
    fetched += payload.data.length;
    for (const location of payload.data) {
      const size = Number(location.size);
      if (location.uuid && Number.isFinite(size) && size > 0) sizes.set(location.uuid, size);
    }
  }
  if (Number.isFinite(expectedTotal) && fetched !== expectedTotal) {
    throw new Error('地点尺寸分页不完整：读取 ' + fetched + ' / ' + expectedTotal);
  }
  return { sizes, lastModified, fetched };
}

async function relocalizeExistingSnapshot() {
  const manifest = await readJson(path.join(DATA_DIR, 'manifest.json'));
  const galaxy = await readJson(path.join(DATA_DIR, 'galaxy.json'));
  const glossary = await readJson(GLOSSARY_PATH, { terms: [] });
  if (!manifest || !galaxy || !Array.isArray(galaxy.systems)) throw new Error('找不到可重新汉化的本地星图快照');
  const translationIndex = makeTranslationIndex(glossary);
  const details = new Map();
  const systemHashes = {};

  for (const code of OPEN_SYSTEM_CODES) {
    const file = path.join(SYSTEM_DIR, `${code}.json`);
    const shard = await readJson(file);
    if (!shard?.system || !Array.isArray(shard.locations) || !Array.isArray(shard.celestialObjects)) {
      throw new Error(`本地星图分片不完整：${code}`);
    }
    const systemNameZh = translate(shard.system.name, translationIndex, LOCALE_SYSTEM_NAMES);
    shard.system.nameZh = systemNameZh;
    shard.system.description = LOCALE_SYSTEM_DESCRIPTIONS[code] || shard.system.description || null;

    for (const object of shard.celestialObjects) {
      object.nameZh = translateCelestialName(object.name, shard.system.name, systemNameZh, translationIndex);
      object.subTypeZh = object.subType ? translate(object.subType, translationIndex, LOCATION_NAME_TRANSLATIONS) : null;
      if (object.name === 'Delamar' && !object.anchorUuid) {
        const levski = shard.locations.find((location) => location.name.toLocaleLowerCase('en-US') === 'levski');
        if (levski?.uuid) {
          object.anchorUuid = levski.uuid;
          object.anchorSourceName = 'Levski';
          object.anchorPosition = levski.position;
          object.coordinateQuality = 'location-proxy';
        }
      }
    }
    for (const location of shard.locations) {
      location.nameZh = translate(location.name, translationIndex, LOCATION_NAME_TRANSLATIONS);
      if (location.parentName) location.parentNameZh = translate(location.parentName, translationIndex, LOCATION_NAME_TRANSLATIONS);
    }
    linkLocationsAndRegions(shard.system, shard.celestialObjects, shard.locations, translationIndex);
    const parents = new Map(shard.locations.filter((location) => location.uuid).map((location) => [location.uuid, location]));
    for (const location of shard.locations) {
      const parent = parents.get(location.parentUuid);
      if (parent) {
        location.parentName = parent.name;
        location.parentNameZh = parent.nameZh;
      }
    }
    details.set(code, shard);
    const content = jsonText(shard);
    systemHashes[code] = sha256(content);
    await writeFile(file, content, 'utf8');
  }

  galaxy.systems = galaxy.systems.filter((system) => OPEN_SYSTEM_CODES.has(system.code));
  for (const system of galaxy.systems) {
    system.nameZh = translate(system.name, translationIndex, LOCALE_SYSTEM_NAMES);
    const shard = details.get(system.code);
    if (shard) system.exactLocationCount = shard.locations.length;
  }
  const searchIndex = [...details.values()].flatMap((shard) => shard.locations.map((location) => ({
    instanceId: location.instanceId,
    uuid: location.uuid,
    name: location.name,
    nameZh: location.nameZh,
    type: location.type,
    system: location.system,
    parentUuid: location.parentUuid,
    parentNameZh: location.parentNameZh || null,
    bodyUuid: location.bodyUuid || null,
    bodyId: location.bodyId || null,
    bodyNameZh: location.bodyNameZh || null,
    bodyMatch: location.bodyMatch || null,
    regionId: location.regionId || null,
    regionNameZh: location.regionNameZh || null,
    regionType: location.regionType || null,
    regionMatch: location.regionMatch || null,
    hidden: location.hidden,
    qtValid: location.qtValid,
    position: location.position,
  })));
  const indexDocument = { schemaVersion: 1, sourceVersion: galaxy.sourceVersion, locations: searchIndex };
  const indexContent = jsonText(indexDocument);
  const galaxyContent = jsonText(galaxy);
  manifest.updatedAt = new Date().toISOString();
  manifest.counts.systems = galaxy.systems.length;
  manifest.counts.systemShards = details.size;
  manifest.counts.derivedRegions = [...details.values()].reduce((sum, shard) => sum + shard.celestialObjects.filter((object) => object.derivedRegion).length, 0);
  manifest.files = {
    ...manifest.files,
    galaxy: sha256(galaxyContent),
    locationsIndex: sha256(indexContent),
    systems: systemHashes,
  };
  await writeFile(path.join(DATA_DIR, 'galaxy.json'), galaxyContent, 'utf8');
  await writeFile(path.join(DATA_DIR, 'locations-index.json'), indexContent, 'utf8');
  await writeFile(path.join(DATA_DIR, 'manifest.json'), jsonText(manifest), 'utf8');
  console.log(`已使用项目术语表离线重建星图汉化与地点归属，共 ${searchIndex.length} 条地点记录，派生区域 ${manifest.counts.derivedRegions} 个。未请求上游 API。`);
}

function finiteVector(value) {
  return value && [value.x, value.y, value.z].every(Number.isFinite);
}

function systemCodeFromEndpoint(endpoint, fallback = '') {
  const url = endpoint?.system_api_url || '';
  let code = url.split('/').filter(Boolean).at(-1);
  try { code = decodeURIComponent(code || ''); } catch {}
  const candidate = code || String(fallback).split('.')[0];
  if (!candidate || !/^[A-Z0-9'_-]+$/i.test(candidate)) return '';
  const normalized = candidate.toUpperCase();
  return SYSTEM_CODE_ALIASES[normalized] || normalized;
}

function normalizeJumpPoint(point) {
  return {
    id: point.id,
    size: point.size || null,
    direction: point.direction || null,
    from: systemCodeFromEndpoint(point.entry, point.entry?.code),
    to: systemCodeFromEndpoint(point.exit, point.exit?.code),
    fromCode: point.entry?.code || null,
    toCode: point.exit?.code || null,
    fromName: point.entry?.designation || point.entry?.code || null,
    toName: point.exit?.designation || point.exit?.code || null,
    fromStatus: point.entry?.status || null,
    toStatus: point.exit?.status || null,
    source: 'starsystems.jumppoints',
  };
}

function normalizeCelestialObject(object, translationIndex, systemName, systemNameZh, locations, locationSizesByUuid) {
  const englishName = object.name || object.designation || object.code || 'Object ' + object.id;
  const kind = String(object.type || '').toUpperCase();
  const localLabel = translateCelestialName(englishName, systemName, systemNameZh, translationIndex);
  let nameZh = localLabel === englishName ? englishName : localLabel;
  const prefix = systemName + ' - ';
  const localizedPrefix = systemNameZh + ' · ';
  if (nameZh === englishName && systemNameZh !== systemName && englishName.startsWith(prefix)) {
    nameZh = localizedPrefix + englishName.slice(prefix.length);
  }
  const anchorLocation = ['STAR', 'PLANET', 'SATELLITE', 'MOON'].includes(kind)
    ? (locations.find((location) => location.name.toLocaleLowerCase('en-US') === englishName.toLocaleLowerCase('en-US')
      && (kind === 'STAR' ? location.type === 'Star'
        : kind === 'PLANET' ? location.type === 'Planet'
          : location.type === 'Moon')) || null)
    : null;
  const proxyLocation = !anchorLocation && englishName === 'Delamar'
    ? locations.find((location) => location.name === 'Levski') || null
    : null;
  const anchor = anchorLocation || proxyLocation;
  const locationRadiusMeters = anchorLocation ? locationSizesByUuid.get(anchorLocation.uuid) ?? null : null;
  // Stellar celestial sizes are published in kilometres. Planet and moon sizes
  // in that feed mix incompatible units, so use the versioned location size in metres.
  const radiusMeters = kind === 'STAR'
    ? (Number(object.size) > 5 ? Number(object.size) * 1000 : locationRadiusMeters)
    : locationRadiusMeters;
  const radiusSource = kind === 'STAR' && Number(object.size) > 5
    ? 'celestial-km'
    : Number.isFinite(radiusMeters) ? 'location-m' : null;
  return {
    id: object.id,
    code: object.code || null,
    name: englishName,
    nameZh,
    type: object.type || 'UNKNOWN',
    subType: object.sub_type?.name || null,
    subTypeZh: translate(object.sub_type?.name, translationIndex) || null,
    parentId: object.parent_id ?? null,
    designation: object.designation || null,
    distance: Number.isFinite(object.distance) ? object.distance : null,
    latitude: Number.isFinite(object.latitude) ? object.latitude : null,
    longitude: Number.isFinite(object.longitude) ? object.longitude : null,
    orbitPeriod: Number.isFinite(object.orbit_period) ? object.orbit_period : null,
    size: Number.isFinite(object.size) ? object.size : null,
    radiusMeters: Number.isFinite(radiusMeters) && radiusMeters > 0 ? radiusMeters : null,
    radiusSource,
    habitable: typeof object.habitable === 'boolean' ? object.habitable : null,
    appearance: object.appearance || null,
    affiliation: (object.affiliation || []).map((item) => typeof item === 'string' ? item : item?.name).filter(Boolean),
    anchorUuid: anchor?.uuid || null,
    anchorSourceName: proxyLocation ? 'Levski' : englishName,
    anchorPosition: null,
    coordinateQuality: proxyLocation ? 'location-proxy' : finiteVector(object.position) ? 'exact' : 'schematic',
  };
}

function normalizeLocation(raw, translationIndex, occurrence) {
  const system = String(raw.system || '').toUpperCase();
  const originalName = String(raw.name || raw.type || 'Unknown location');
  const nameZh = translate(originalName, translationIndex, LOCATION_NAME_TRANSLATIONS);
  const coordinate = { x: raw.x, y: raw.y, z: raw.z };
  const idSeed = `${system}|${raw.uuid || ''}|${raw.x}|${raw.y}|${raw.z}|${occurrence}`;
  return {
    instanceId: `${raw.uuid || 'no-uuid'}:${sha256(idSeed).slice(0, 10)}`,
    uuid: raw.uuid || null,
    name: originalName,
    nameZh,
    type: raw.type || 'Unknown',
    system,
    parentUuid: raw.parent_uuid || null,
    hidden: Boolean(raw.hidden),
    qtValid: raw.qt_valid !== false,
    position: coordinate,
    coordinateQuality: 'exact',
  };
}

function median(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function vectorDistance(a, b) {
  if (!finiteVector(a) || !finiteVector(b)) return null;
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function linkLocationsAndRegions(system, celestialObjects, locations, translationIndex) {
  const locationByUuid = new Map(locations.filter((location) => location.uuid).map((location) => [location.uuid, location]));
  const objectById = new Map(celestialObjects.map((object) => [String(object.id), object]));
  const bodyObjectByUuid = new Map();
  for (const object of celestialObjects) {
    const anchor = locationByUuid.get(object.anchorUuid);
    if (!anchor) continue;
    object.anchorPosition = anchor.position;
    object.coordinateQuality = object.anchorSourceName && object.anchorSourceName !== object.name ? 'location-proxy' : 'exact';
    bodyObjectByUuid.set(anchor.uuid, object);
  }

  const locationByParent = new Map(locations.filter((location) => location.uuid).map((location) => [location.uuid, location.parentUuid]));
  for (const location of locations) {
    delete location.bodyUuid;
    delete location.bodyId;
    delete location.bodyNameZh;
    delete location.bodyMatch;
    delete location.regionId;
    delete location.regionNameZh;
    delete location.regionType;
    let cursor = location.parentUuid;
    const visited = new Set();
    while (cursor && !visited.has(cursor)) {
      visited.add(cursor);
      const body = bodyObjectByUuid.get(cursor);
      if (body) {
        location.bodyUuid = body.anchorUuid;
        location.bodyId = body.id;
        location.bodyNameZh = body.nameZh;
        location.bodyMatch = 'parent-hierarchy';
        break;
      }
      cursor = locationByParent.get(cursor) || null;
    }
    if (location.uuid && bodyObjectByUuid.has(location.uuid)) {
      const self = bodyObjectByUuid.get(location.uuid);
      location.bodyUuid = self.anchorUuid;
      location.bodyId = self.id;
      location.bodyNameZh = self.nameZh;
      location.bodyMatch = 'self-anchor';
    }
    const parent = locationByUuid.get(location.parentUuid);
    if (parent) {
      location.parentName = parent.name;
      location.parentNameZh = parent.nameZh;
      location.parentType = parent.type;
    }
  }

  const physicalBodies = celestialObjects.filter((object) => ['PLANET', 'SATELLITE', 'MOON'].includes(String(object.type).toUpperCase()) && object.anchorPosition);
  const star = celestialObjects.find((object) => String(object.type).toUpperCase() === 'STAR');
  for (const location of locations) {
    if (location.bodyId) continue;
    if (/^jumppoint/i.test(location.name) && star?.anchorUuid) {
      location.bodyUuid = star.anchorUuid;
      location.bodyId = star.id;
      location.bodyNameZh = star.nameZh;
      location.regionNameZh = '跳跃点周边空间';
      location.regionType = 'JUMP_POINT_SPACE';
      location.regionMatch = 'location-kind';
      continue;
    }
    const nearest = physicalBodies.map((body) => ({
      body,
      distance: vectorDistance(location.position, body.anchorPosition),
    })).filter((item) => Number.isFinite(item.distance)).sort((a, b) => a.distance - b.distance)[0];
    if (nearest && nearest.distance <= 2_000_000) {
      location.bodyUuid = nearest.body.anchorUuid;
      location.bodyId = nearest.body.id;
      location.bodyNameZh = nearest.body.nameZh;
      location.bodyMatch = 'coordinate-nearest';
    } else if (star?.anchorUuid) {
      location.bodyUuid = star.anchorUuid;
      location.bodyId = star.id;
      location.bodyNameZh = star.nameZh;
      location.bodyMatch = 'system-space-fallback';
    }
  }

  const starAnchor = star?.anchorPosition || { x: 0, y: 0, z: 0 };
  const starPlanets = celestialObjects.filter((object) => String(object.type).toUpperCase() === 'PLANET'
    && String(object.parentId) === String(star?.id) && object.anchorPosition && Number(object.distance) > 0);
  const orbitScale = median(starPlanets.map((object) => vectorDistance(object.anchorPosition, starAnchor) / object.distance));

  const regions = celestialObjects.filter((object) => ['ASTEROID_BELT', 'ASTEROID_FIELD'].includes(String(object.type).toUpperCase()));
  for (const region of regions) {
    const parentObject = objectById.get(String(region.parentId));
    const centerObject = parentObject?.anchorPosition ? parentObject : star;
    const center = centerObject?.anchorPosition || starAnchor;
    const nameKey = region.name.toLocaleLowerCase('en-US');
    const directLocations = locations.filter((location) => location.name.toLocaleLowerCase('en-US').includes(nameKey));
    const directRadii = directLocations.map((location) => vectorDistance(location.position, center)).filter(Number.isFinite);
    region.regionCenterPosition = center;
    region.regionCenterUuid = centerObject?.anchorUuid || star?.anchorUuid || null;
    region.regionRadiusMeters = directRadii.length >= 3
      ? median(directRadii)
      : Number(region.distance) > 0 && Number.isFinite(orbitScale) && centerObject?.id === star?.id
        ? Number(region.distance) * orbitScale
        : null;
    region.coordinateQuality = directRadii.length >= 3 ? 'location-cluster-exact' : region.regionRadiusMeters ? 'orbit-derived' : 'unknown';
  }

  // QV 采矿站的一组精确坐标形成独立星区。该区域由 API 地点坐标归纳，不伪装成上游天体。
  const qvExtractionLocations = locations.filter((location) => /^QV Extraction Station$/i.test(location.name));
  const qvRadii = qvExtractionLocations.map((location) => vectorDistance(location.position, starAnchor)).filter(Number.isFinite);
  if (qvExtractionLocations.length >= 5 && Number.isFinite(median(qvRadii))) {
    const existing = celestialObjects.find((object) => object.derivedRegion === 'QV_EXTRACTION');
    const derivedRegion = existing || {
      id: `derived:${system.code}:qv-extraction`,
      code: 'QV_EXTRACTION',
      name: 'QV Extraction Station Area',
      nameZh: 'QV 采矿站区域',
      type: 'ASTEROID_FIELD',
      subType: null,
      subTypeZh: '采矿区',
      parentId: star?.id ?? null,
      distance: null,
      latitude: null,
      longitude: null,
      size: null,
      appearance: 'DEFAULT',
      anchorUuid: null,
      anchorPosition: null,
      derivedRegion: 'QV_EXTRACTION',
      source: 'derived-from-exact-location-coordinates',
    };
    derivedRegion.regionCenterPosition = starAnchor;
    derivedRegion.regionCenterUuid = star?.anchorUuid || null;
    derivedRegion.regionRadiusMeters = median(qvRadii);
    derivedRegion.coordinateQuality = 'location-cluster-exact';
    if (!existing) {
      celestialObjects.push(derivedRegion);
      objectById.set(String(derivedRegion.id), derivedRegion);
    }
    regions.push(derivedRegion);
  }

  const anchoredRegions = regions.filter((region) => finiteVector(region.regionCenterPosition) && Number.isFinite(region.regionRadiusMeters));
  for (const location of locations) {
    if (!star || location.bodyId !== star.id) continue;
    const radiusFromStar = vectorDistance(location.position, starAnchor);
    const namedRegion = anchoredRegions.find((region) => {
      if (region.derivedRegion === 'QV_EXTRACTION') return /^QV Extraction Station$/i.test(location.name);
      const baseName = region.name.replace(/\s+(?:Area|Field|区域)$/i, '').toLocaleLowerCase('en-US');
      return location.name.toLocaleLowerCase('en-US').includes(baseName);
    });
    const nearestRegion = namedRegion || anchoredRegions
      .filter((region) => String(region.regionCenterUuid) === String(star.anchorUuid) && Number.isFinite(radiusFromStar))
      .map((region) => ({ region, difference: Math.abs(radiusFromStar - region.regionRadiusMeters) }))
      .filter(({ region, difference }) => difference <= Math.max(250_000, region.regionRadiusMeters * 0.002))
      .sort((a, b) => a.difference - b.difference)[0]?.region;
    if (nearestRegion) {
      location.regionId = nearestRegion.id;
      location.regionNameZh = nearestRegion.nameZh;
      location.regionType = nearestRegion.type;
      location.regionMatch = namedRegion ? 'name' : 'coordinate-radius';
    }
  }
}

function makeSystemShard(system, exactLocations, translationIndex, locationSizesByUuid) {
  const systemNameZh = translate(system.name, translationIndex, LOCALE_SYSTEM_NAMES);
  const jumpPoints = (system.jumppoints || []).map(normalizeJumpPoint);
  const locationCounts = new Map();
  const locations = exactLocations.map((raw) => {
    const key = `${raw.uuid || ''}|${raw.x}|${raw.y}|${raw.z}`;
    const occurrence = locationCounts.get(key) || 0;
    locationCounts.set(key, occurrence + 1);
    return normalizeLocation(raw, translationIndex, occurrence);
  });
  const celestialObjects = (system.celestial_objects || []).map((object) => normalizeCelestialObject(object, translationIndex, system.name, systemNameZh, locations, locationSizesByUuid));
  linkLocationsAndRegions(system, celestialObjects, locations, translationIndex);
  return {
    schemaVersion: 1,
    system: {
      id: system.id,
      code: system.code,
      name: system.name,
      nameZh: systemNameZh,
      statusCode: system.status || null,
      type: system.type || null,
      position: finiteVector(system.position) ? system.position : null,
      affiliation: (system.affiliation || []).map((item) => typeof item === 'string' ? item : item?.name).filter(Boolean),
      description: LOCALE_SYSTEM_DESCRIPTIONS[system.code] || system.description?.zh_CN || null,
      sourceUrl: system.web_url || null,
      coordinateQuality: finiteVector(system.position) ? 'exact' : 'unknown',
    },
    celestialObjects,
    jumpPoints,
    locations,
  };
}

async function main() {
  if (process.argv.includes('--relocalize')) {
    await relocalizeExistingSnapshot();
    return;
  }
  const oldManifest = await readJson(path.join(DATA_DIR, 'manifest.json'));
  const versionsResponse = await fetchJson(`${API}/game-versions`);
  const versions = versionsResponse.data?.data || [];
  const current = versions.find((item) => item.is_default && String(item.channel).toLowerCase() === 'live')
    || versions.find((item) => item.is_default)
    || versions[0];
  if (!current?.code) throw new Error('版本接口没有返回当前 Live 版本');

  const gameRelease = releaseFromVersion(current.code);
  const savedRelease = oldManifest?.source?.gameRelease || releaseFromVersion(oldManifest?.source?.gameVersion);
  if (!FORCE && savedRelease === gameRelease) {
    console.log(`::notice::星图快照仍对应 Live 发布版本 ${gameRelease}，本次仅查询版本元数据，不拉取地图文件。`);
    return;
  }

  const version = encodeURIComponent(current.code);
  const systemUrl = `${API}/starsystems?include=celestialObjects,jumppoints,affiliation&page[size]=200&version=${version}`;
  const systemsResponse = await fetchJson(systemUrl);
  const positionsResponse = await fetchJson(`${API}/locations/positions`);
  const locationMetadata = await fetchLocationSizes(version);
  const upstreamSystems = systemsResponse.data?.data;
  const upstreamPositions = positionsResponse.data;
  if (!Array.isArray(upstreamSystems) || !Array.isArray(upstreamPositions?.data)) {
    throw new Error('API 返回未修改，但本地缺少可用的星图基础快照');
  }
  if (upstreamSystems.length < 50) throw new Error(`星系记录异常，仅收到 ${upstreamSystems.length} 条`);
  if (upstreamPositions.data.some((item) => !finiteVector({ x: item.x, y: item.y, z: item.z }))) {
    throw new Error('地点坐标包含无效的三维值，已取消写入');
  }

  const glossary = await readJson(GLOSSARY_PATH, { terms: [] });
  const translationIndex = makeTranslationIndex(glossary);
  const locationsBySystem = new Map();
  for (const location of upstreamPositions.data) {
    const code = String(location.system || '').toUpperCase();
    if (!code) continue;
    const list = locationsBySystem.get(code) || [];
    list.push(location);
    locationsBySystem.set(code, list);
  }

  const systems = upstreamSystems.filter((system) => OPEN_SYSTEM_CODES.has(systemCodeFromEndpoint({ system_api_url: system.web_url }, system.code).toUpperCase())).map((system) => {
    const nameZh = translate(system.name, translationIndex, LOCALE_SYSTEM_NAMES);
    return {
      id: system.id,
      code: system.code,
      name: system.name,
      nameZh,
      statusCode: system.status || null,
      type: system.type || null,
      position: finiteVector(system.position) ? system.position : null,
      affiliation: (system.affiliation || []).map((item) => typeof item === 'string' ? item : item?.name).filter(Boolean),
      celestialObjectCount: (system.celestial_objects || []).length,
      exactLocationCount: (locationsBySystem.get(system.code.toUpperCase()) || []).length,
      sourceUrl: system.web_url || null,
    };
  });
  const knownCodes = new Set(systems.map((system) => system.code.toUpperCase()));
  const details = new Map();
  for (const system of upstreamSystems.filter((item) => knownCodes.has(item.code.toUpperCase()))) {
    details.set(system.code.toUpperCase(), makeSystemShard(system, locationsBySystem.get(system.code.toUpperCase()) || [], translationIndex, locationMetadata.sizes));
  }

  if (systems.length !== OPEN_SYSTEM_CODES.size || [...OPEN_SYSTEM_CODES].some((code) => !knownCodes.has(code))) {
    throw new Error('星图快照缺少 Stanton、Pyro、Nyx 中的开放星系记录');
  }
  const activeLocations = upstreamPositions.data.filter((item) => OPEN_SYSTEM_CODES.has(String(item.system || '').toUpperCase()));
  const jumpPoints = upstreamSystems.filter((system) => knownCodes.has(system.code.toUpperCase())).flatMap((system) => (system.jumppoints || []).map(normalizeJumpPoint));
  const connections = (upstreamPositions.connections || []).filter((connection) => OPEN_SYSTEM_CODES.has(String(connection.entry_system || '').toUpperCase()) && OPEN_SYSTEM_CODES.has(String(connection.exit_system || '').toUpperCase())).map((connection) => ({
    entryUuid: connection.entry_uuid || null,
    exitUuid: connection.exit_uuid || null,
    from: String(connection.entry_system || '').toUpperCase(),
    to: String(connection.exit_system || '').toUpperCase(),
    fuelCost: Number.isFinite(connection.fuel_cost) ? connection.fuel_cost : null,
    source: 'locations/positions.connections',
  }));
  const galaxy = {
    schemaVersion: 1,
    sourceVersion: current.code,
    systems,
    jumpPoints,
    coordinateConnections: connections,
  };

  await mkdir(SYSTEM_DIR, { recursive: true });
  const shardNames = new Set();
  const systemHashes = {};
  for (const [code, shard] of details) {
    const filename = `${code.replace(/[^A-Z0-9_-]/g, '_')}.json`;
    shardNames.add(filename);
    const content = jsonText(shard);
    systemHashes[code] = sha256(content);
    await writeFile(path.join(SYSTEM_DIR, filename), content, 'utf8');
  }
  for (const filename of await readdir(SYSTEM_DIR)) {
    if (filename.endsWith('.json') && !shardNames.has(filename)) await rm(path.join(SYSTEM_DIR, filename), { force: true });
  }

  const searchIndex = [...details.values()].flatMap((shard) => shard.locations.map((location) => ({
    instanceId: location.instanceId,
    uuid: location.uuid,
    name: location.name,
    nameZh: location.nameZh,
    type: location.type,
    system: location.system,
    parentUuid: location.parentUuid,
    parentNameZh: location.parentNameZh || null,
    bodyUuid: location.bodyUuid || null,
    bodyId: location.bodyId || null,
    bodyNameZh: location.bodyNameZh || null,
    bodyMatch: location.bodyMatch || null,
    regionId: location.regionId || null,
    regionNameZh: location.regionNameZh || null,
    regionType: location.regionType || null,
    regionMatch: location.regionMatch || null,
    hidden: location.hidden,
    qtValid: location.qtValid,
    position: location.position,
  })));
  const indexDocument = { schemaVersion: 1, sourceVersion: current.code, locations: searchIndex };
  const indexContent = jsonText(indexDocument);
  const uuidCounts = new Map();
  for (const location of activeLocations) {
    if (location.uuid) uuidCounts.set(location.uuid, (uuidCounts.get(location.uuid) || 0) + 1);
  }
  const manifest = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    source: {
      name: 'Star Citizen Wiki community API',
      attribution: 'Community-maintained. Data sourced from game files, RSI website, and community contributions.',
      api: API,
      gameVersion: current.code,
      gameRelease,
      releasedAt: current.released_at || null,
      systemsLastModified: systemsResponse.lastModified || null,
      positionsLastModified: positionsResponse.lastModified || null,
      locationSizesLastModified: locationMetadata.lastModified || null,
      versionsCheckedAt: new Date().toISOString(),
    },
    counts: {
      systems: systems.length,
      jumpPoints: jumpPoints.length,
      coordinateConnections: connections.length,
      celestialObjects: upstreamSystems.reduce((sum, system) => sum + (system.celestial_objects || []).length, 0),
      derivedRegions: [...details.values()].reduce((sum, shard) => sum + shard.celestialObjects.filter((object) => object.derivedRegion).length, 0),
      exactLocationRows: activeLocations.length,
      uniqueLocationUuids: new Set(activeLocations.map((item) => item.uuid).filter(Boolean)).size,
      duplicateUuidGroups: [...uuidCounts.values()].filter((count) => count > 1).length,
      duplicateUuidRows: [...uuidCounts.values()].reduce((sum, count) => sum + Math.max(0, count - 1), 0),
      locationsMissingUuid: activeLocations.filter((item) => !item.uuid).length,
      systemShards: details.size,
    },
    files: {
      galaxy: sha256(jsonText(galaxy)),
      locationsIndex: sha256(indexContent),
      systems: systemHashes,
    },
  };
  await writeFile(path.join(DATA_DIR, 'galaxy.json'), jsonText(galaxy), 'utf8');
  await writeFile(path.join(DATA_DIR, 'locations-index.json'), indexContent, 'utf8');
  await writeFile(path.join(DATA_DIR, 'manifest.json'), jsonText(manifest), 'utf8');
  console.log(`::notice::星图快照已更新到 ${current.code}，仅保留 3 个开放星系、${jumpPoints.length} 个跳跃点、${activeLocations.length} 条地点记录。`);
}

main().catch((error) => {
  console.error(error?.stack || error);
  process.exitCode = 1;
});
