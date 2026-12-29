import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, '星图数据');
const SYSTEM_DIR = path.join(DATA_DIR, '系统');
const SOURCE_REPO = 'StarCitizenWiki/scunpacked-data';
const SOURCE_URL = `https://github.com/${SOURCE_REPO}`;
const SOURCE_DIR = path.resolve(process.env.SCUNPACKED_SOURCE_DIR || path.join(ROOT, '.scunpacked-data'));
const STATIC_STATE_PATH = path.join(ROOT, '脚本', '数据', '静态同步状态.json');
const GLOSSARY_PATH = path.join(ROOT, '脚本', '数据', '游戏术语表.json');
const FORCE = process.argv.includes('--force') || process.env.STAR_MAP_FORCE === 'true';
const OPEN_SYSTEM_CODES = new Set(['STANTON', 'PYRO', 'NYX']);
const SYSTEM_NAMES_BY_CODE = new Map([
  ['STANTON', 'Stanton'],
  ['PYRO', 'Pyro'],
  ['NYX', 'Nyx'],
]);
const SYSTEM_CODES_BY_NAME = new Map([...SYSTEM_NAMES_BY_CODE].map(([code, name]) => [name.toLocaleLowerCase('en-US'), code]));
const ASTRONOMICAL_UNIT_METERS = 149_597_870_700;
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
  'MIC L1': 'MIC-L1 拉格朗日点',
  'Pyro Jump Point Wreck Site': '派罗跳跃点残骸地点',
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

function translate(value, index, overrides = {}, preferOverride = false) {
  if (typeof value !== 'string' || !value.trim()) return '';
  const text = value.trim();
  const override = Object.entries(overrides).find(([source]) => source.toLocaleUpperCase('en-US') === text.toLocaleUpperCase('en-US'))?.[1];
  if (preferOverride && override) return override;
  const lagrangeCode = text.match(/^((?:ARC|CRU|HUR|MIC)-L[1-5])\b\s*/i);
  if (lagrangeCode) {
    const exactLagrange = index.get(text.toLocaleLowerCase('en-US'));
    if (exactLagrange) return exactLagrange;
    const suffix = text.slice(lagrangeCode[0].length);
    const translatedSuffix = translate(suffix, index, overrides, preferOverride);
    return `${lagrangeCode[1]}${translatedSuffix ? ` ${translatedSuffix}` : ''}`;
  }
  const exact = index.get(text.toLocaleLowerCase('en-US'));
  if (exact) return exact;
  if (override) return override;
  if (CELESTIAL_NAME_TRANSLATIONS[text]) return CELESTIAL_NAME_TRANSLATIONS[text];
  // 用项目已有地点词条翻译复合名称，保留编号和字母代码。
  let output = text;
  const protectedCodes = [];
  output = output.replace(/\b(?:ARC|CRU|HUR|MIC)-L[1-5]\b/gi, (code) => {
    const token = `\uE000${protectedCodes.length}\uE001`;
    protectedCodes.push([token, code]);
    return token;
  });
  for (const [source, target] of index.phrases || []) {
    if (source.length < 3) continue;
    const escaped = source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    output = output.replace(new RegExp(`(^|[^A-Za-z0-9])${escaped}(?=$|[^A-Za-z0-9])`, 'ig'), (_match, prefix) => `${prefix}${target}`);
  }
  for (const [token, code] of protectedCodes) output = output.replace(token, code);
  return output;
}

function translateCelestialName(value, systemName, systemNameZh, translationIndex) {
  const text = String(value || '');
  if (STAR_NAME_TRANSLATIONS[text]) return STAR_NAME_TRANSLATIONS[text];
  const exact = translationIndex.get(text.toLocaleLowerCase('en-US'));
  if (exact) return exact;
  const prefix = `${systemName} - `;
  if (text.startsWith(prefix)) {
    const suffix = text.slice(prefix.length);
    return `${systemNameZh} · ${translate(suffix, translationIndex, LOCATION_NAME_TRANSLATIONS)}`;
  }
  return translate(text, translationIndex, { ...CELESTIAL_NAME_TRANSLATIONS, ...LOCATION_NAME_TRANSLATIONS });
}

function isInternalJumpPointHelper(location) {
  if (location?.uuid || String(location?.type || '').toLowerCase() !== 'unknown') return false;
  return /^jumppoint(?:locationsecurity-\d+|turrets)$/i.test(String(location?.name || '').trim());
}

function isInternalMissionLocation(location) {
  if (String(location?.type || '').toLowerCase() !== 'unknown') return false;
  return /^a18_munwrk_(?:chapter[1-3]|prologue)$/i.test(String(location?.name || '').trim());
}

async function loadScunpackedSource() {
  const starmapPath = path.join(SOURCE_DIR, 'starmap.json');
  const positionsPath = path.join(SOURCE_DIR, 'starmap_positions.json');
  let starmapText;
  let positionsText;
  try {
    [starmapText, positionsText] = await Promise.all([
      readFile(starmapPath, 'utf8'),
      readFile(positionsPath, 'utf8'),
    ]);
  } catch (error) {
    throw new Error(`读取 SCUnpacked 星图源失败。请将 ${SOURCE_REPO} 的 starmap.json 与 starmap_positions.json 放入 ${SOURCE_DIR}。\n${error.message}`);
  }
  let starmap;
  let positions;
  try {
    [starmap, positions] = [JSON.parse(starmapText), JSON.parse(positionsText)];
  } catch (error) {
    throw new Error(`SCUnpacked 星图源 JSON 无法解析：${error.message}`);
  }
  if (!Array.isArray(starmap) || starmap.length < 1000 || !Array.isArray(positions?.entities) || positions.entities.length < 500) {
    throw new Error(`SCUnpacked 星图源结构或记录数异常（实体 ${Array.isArray(starmap) ? starmap.length : '无效'}，坐标 ${Array.isArray(positions?.entities) ? positions.entities.length : '无效'}），已停止写入。`);
  }
  const sourceSha = String(process.env.SCUNPACKED_SOURCE_SHA || '').trim();
  const revision = /^[\da-f]{40}$/i.test(sourceSha)
    ? sourceSha.toLowerCase()
    : `content-${sha256(`${starmapText}\n${positionsText}`)}`;
  return { starmap, positions, starmapText, positionsText, revision };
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
    const systemNameZh = translate(shard.system.name, translationIndex, LOCALE_SYSTEM_NAMES, true);
    shard.system.nameZh = systemNameZh;
    shard.system.description = LOCALE_SYSTEM_DESCRIPTIONS[code] || shard.system.description || null;

    for (const object of shard.celestialObjects) {
      object.nameZh = translateCelestialName(object.name, shard.system.name, systemNameZh, translationIndex);
      object.subTypeZh = object.subType ? translate(object.subType, translationIndex, LOCATION_NAME_TRANSLATIONS) : null;
      if (object.name === 'Delamar') {
        const levski = shard.locations.find((location) => location.name.toLocaleLowerCase('en-US') === 'levski');
        if (levski?.uuid && (!object.anchorUuid || String(object.anchorUuid) === String(levski.uuid))) {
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
    system.nameZh = translate(system.name, translationIndex, LOCALE_SYSTEM_NAMES, true);
    const shard = details.get(system.code);
    if (shard) {
      system.exactLocationCount = shard.locations.length;
      system.displayLocationCount = shard.locations.filter((location) => !isInternalJumpPointHelper(location)).length;
    }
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

function sourceCelestialType(entry) {
  const type = String(entry?.Type?.Name || '').toLowerCase();
  const name = String(entry?.Name || '');
  if (type === 'star') return 'STAR';
  if (type === 'planet') return 'PLANET';
  if (type === 'moon') return 'SATELLITE';
  if (type === 'jumppoint' || (type === 'anomaly' && (/^jump\s*point\b/i.test(name) || /\bjump\s*point$/i.test(name)) && !/wreck\s*site/i.test(name))) return 'JUMPPOINT';
  if (/^manmade/.test(type) && ['station', 'landingzone'].includes(String(entry.NavIcon || '').toLowerCase())) return 'MANMADE';
  if (/^asteroid/.test(type) && /\b(?:ring|belt|halo)\b/i.test(name)) return 'ASTEROID_BELT';
  if (/^asteroid/.test(type) && /^Akiro Cluster$/i.test(name)) return 'ASTEROID_FIELD';
  return '';
}

function sourceCelestialName(entry, type) {
  const name = String(entry?.Name || entry?.UUID || 'Unknown object');
  return type === 'JUMPPOINT' ? name.replace(/\s+Jump\s*Point$/i, '').replace(/\s*-\s*/g, ' - ').trim() : name;
}

function comparableCatalogName(value) {
  return String(value || '')
    .toLocaleLowerCase('en-US')
    .replace(/\b(?:jump\s*point|space\s*station|station|shipping|service|hub|landing\s*zone)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function matchesCatalogName(left, right) {
  const a = comparableCatalogName(left);
  const b = comparableCatalogName(right);
  return Boolean(a && b && (a === b || (Math.min(a.length, b.length) >= 7 && (a.includes(b) || b.includes(a)))));
}

function normalizeSourceCelestialObject(entry, translationIndex, systemName, systemNameZh, locationsByUuid, legacyByUuid, idByUuid) {
  const sourceType = sourceCelestialType(entry);
  const sourceName = sourceCelestialName(entry, sourceType);
  const legacy = legacyByUuid.get(String(entry.UUID || '').toLowerCase())
    || [...legacyByUuid.values()].find((item) => item.name?.toLocaleLowerCase('en-US') === sourceName.toLocaleLowerCase('en-US'))
    || {};
  const type = legacy.type || sourceType;
  const englishName = legacy.name || sourceName;
  const localLabel = translateCelestialName(englishName, systemName, systemNameZh, translationIndex);
  let nameZh = localLabel === englishName ? englishName : localLabel;
  const prefix = systemName + ' - ';
  const localizedPrefix = systemNameZh + ' · ';
  if (nameZh === englishName && systemNameZh !== systemName && englishName.startsWith(prefix)) {
    nameZh = localizedPrefix + englishName.slice(prefix.length);
  }
  const anchor = locationsByUuid.get(String(entry.UUID || '').toLowerCase()) || null;
  const sourceSize = Number(entry.Size);
  const size = Number.isFinite(sourceSize) && sourceSize > 0 ? sourceSize : Number(legacy.size);
  const sourceRadius = Number.isFinite(size) && size > 0 ? size : Number(legacy.radiusMeters);
  const radiusMeters = Number.isFinite(sourceRadius) && sourceRadius > 0 ? sourceRadius : null;
  const parentUuid = entry.ParentUUID ? String(entry.ParentUUID).toLowerCase() : '';
  const parentLocation = locationsByUuid.get(parentUuid);
  const distanceMeters = anchor && parentLocation ? vectorDistance(anchor.position, parentLocation.position) : null;
  const isLevskiProxy = englishName === 'Delamar' && String(anchor?.name || '').toLocaleLowerCase('en-US') === 'levski';
  const affiliation = entry.Affiliation
    ? (Array.isArray(entry.Affiliation) ? entry.Affiliation : [entry.Affiliation])
      .map((item) => typeof item === 'string' ? item : item?.Name || item?.name)
      .filter(Boolean)
    : entry.Jurisdiction?.Name ? [entry.Jurisdiction.Name] : legacy.affiliation || [];
  return {
    id: idByUuid.get(String(entry.UUID || '').toLowerCase()) || null,
    code: entry.UUID || null,
    sourceUuid: entry.UUID || null,
    name: englishName,
    nameZh,
    type,
    subType: legacy.subType || entry.Type?.Classification || entry.Type?.Name || null,
    subTypeZh: legacy.subTypeZh || translate(entry.Type?.Classification || entry.Type?.Name, translationIndex) || null,
    parentId: idByUuid.get(parentUuid) ?? null,
    designation: legacy.designation || null,
    distance: Number.isFinite(distanceMeters) ? distanceMeters / ASTRONOMICAL_UNIT_METERS : legacy.distance ?? null,
    latitude: legacy.latitude ?? null,
    longitude: legacy.longitude ?? null,
    orbitPeriod: legacy.orbitPeriod ?? null,
    size: Number.isFinite(size) ? size : null,
    radiusMeters: Number.isFinite(radiusMeters) && radiusMeters > 0 ? radiusMeters : null,
    radiusSource: radiusMeters ? (sourceSize > 0 ? 'location-m' : legacy.radiusSource || null) : null,
    habitable: typeof legacy.habitable === 'boolean' ? legacy.habitable : null,
    appearance: legacy.appearance || null,
    affiliation,
    anchorUuid: anchor?.uuid || null,
    anchorSourceName: isLevskiProxy ? anchor.name : englishName,
    anchorPosition: null,
    coordinateQuality: anchor ? (isLevskiProxy ? 'location-proxy' : 'exact') : 'schematic',
  };
}

function normalizeSourceJumpPoint(entry, fromCode, idByUuid, sourceSystemNames, connectionByUuid) {
  const id = idByUuid.get(String(entry.UUID || '').toLowerCase()) || null;
  const name = sourceCelestialName(entry, 'JUMPPOINT');
  const connection = connectionByUuid.get(String(entry.UUID || '').toLowerCase());
  const fromName = SYSTEM_NAMES_BY_CODE.get(fromCode) || fromCode;
  const withoutFrom = name.replace(new RegExp(`^${fromName}\\s*[-–]\\s*`, 'i'), '').trim();
  const targetName = withoutFrom || name;
  const targetKey = targetName.toLocaleLowerCase('en-US').replace(/\s+system$/i, '');
  const toCode = connection?.to
    || sourceSystemNames.get(targetKey)
    || (targetKey && /^[a-z0-9_-]+$/i.test(targetKey) ? targetKey.toUpperCase() : null);
  return {
    id,
    size: Number.isFinite(Number(entry.Size)) ? Number(entry.Size) : null,
    direction: null,
    from: connection?.from || fromCode,
    to: toCode,
    fromCode: connection?.from || fromCode,
    toCode,
    fromName: SYSTEM_NAMES_BY_CODE.get(fromCode) || fromCode,
    toName: targetName || null,
    fromStatus: null,
    toStatus: null,
    source: 'scunpacked-data.starmap.json',
    sourceUuid: entry.UUID || null,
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
  const star = celestialObjects.find((object) => String(object.type).toUpperCase() === 'STAR');
  const objectByName = new Map(celestialObjects.map((object) => [String(object.name || '').toLocaleLowerCase('en-US'), object]));

  // 星图树把 Lagrange 站点挂在恒星下；在地点导航中改挂到名称对应的行星。
  // 其他直接挂恒星的设施改为星系太空根节点，保留原始坐标，不制造恒星父子连线。
  const lagrangePlanets = { ARC: 'ArcCorp', CRU: 'Crusader', HUR: 'Hurston', MIC: 'microTech' };
  const stationByAnchorUuid = new Map();
  for (const object of celestialObjects) {
    const kind = String(object.type).toUpperCase();
    const lagrange = kind === 'MANMADE' && String(object.name).match(/^(ARC|CRU|HUR|MIC)-L[1-5]\b/i);
    if (lagrange) {
      const planetName = lagrangePlanets[lagrange[1].toUpperCase()];
      const planet = objectByName.get(planetName.toLocaleLowerCase('en-US'));
      if (planet) {
        object.parentId = planet.id;
        if (object.anchorUuid) stationByAnchorUuid.set(object.anchorUuid, planet.anchorUuid);
      }
    } else if (['MANMADE', 'JUMPPOINT'].includes(kind) && String(object.parentId) === String(star?.id)) {
      object.parentId = null;
    }
  }
  for (const location of locations) {
    const semanticParentUuid = stationByAnchorUuid.get(location.uuid);
    if (semanticParentUuid) {
      location.parentUuid = semanticParentUuid;
    } else if (star?.anchorUuid && location.parentUuid === star.anchorUuid && location.uuid !== star.anchorUuid) {
      location.parentUuid = null;
    }
  }

  const bodyObjectByUuid = new Map();
  for (const object of celestialObjects) {
    const anchor = locationByUuid.get(object.anchorUuid);
    if (!anchor) continue;
    object.anchorPosition = anchor.position;
    object.coordinateQuality = object.anchorSourceName && object.anchorSourceName !== object.name ? 'location-proxy' : 'exact';
    if (['STAR', 'PLANET', 'SATELLITE', 'MOON', 'ASTEROID', 'ASTEROID_BELT', 'ASTEROID_FIELD'].includes(String(object.type).toUpperCase())) {
      bodyObjectByUuid.set(anchor.uuid, object);
    }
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
  for (const location of locations) {
    if (location.bodyId) continue;
    const nearest = physicalBodies.map((body) => ({
      body,
      distance: vectorDistance(location.position, body.anchorPosition),
    })).filter((item) => Number.isFinite(item.distance)).sort((a, b) => a.distance - b.distance)[0];
    if (nearest && nearest.distance <= 2_000_000) {
      location.bodyUuid = nearest.body.anchorUuid;
      location.bodyId = nearest.body.id;
      location.bodyNameZh = nearest.body.nameZh;
      location.bodyMatch = 'coordinate-nearest';
    } else {
      location.bodyUuid = null;
      location.bodyId = null;
      location.bodyNameZh = '星系太空地点';
      location.bodyMatch = 'system-space-root';
      if (/jumppoint|jump point/i.test(location.type + ' ' + location.name)) {
        location.regionNameZh = '星系太空跳跃点';
        location.regionType = 'JUMP_POINT_SPACE';
        location.regionMatch = 'location-kind';
      }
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

  // QV 采矿站的一组精确坐标形成独立星区。该区域由 SCUnpacked 地点坐标归纳，不伪装成上游天体。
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
    if (!star || (location.bodyId && location.bodyId !== star.id)) continue;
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

function makeSystemShard(system, exactLocations, sourceCelestials, jumpPoints, translationIndex, legacyByUuid, idByUuid, previousLocations = [], previousObjects = []) {
  const systemNameZh = translate(system.name, translationIndex, LOCALE_SYSTEM_NAMES, true);
  const locationCounts = new Map();
  const locations = exactLocations.map((raw) => {
    const key = `${raw.uuid || ''}|${raw.x}|${raw.y}|${raw.z}`;
    const occurrence = locationCounts.get(key) || 0;
    locationCounts.set(key, occurrence + 1);
    return normalizeLocation(raw, translationIndex, occurrence);
  });
  const locationsByUuid = new Map(locations.filter((location) => location.uuid).map((location) => [location.uuid.toLowerCase(), location]));
  for (const entry of sourceCelestials) {
    const uuid = String(entry.UUID || '').toLowerCase();
    const exactNameLocation = locations.find((location) => location.uuid?.toLowerCase() === uuid
      && location.name.toLocaleLowerCase('en-US') === String(entry.Name || '').toLocaleLowerCase('en-US'));
    if (exactNameLocation) locationsByUuid.set(uuid, exactNameLocation);
  }
  const celestialObjects = sourceCelestials.map((entry) => normalizeSourceCelestialObject(
    entry,
    translationIndex,
    system.name,
    systemNameZh,
    locationsByUuid,
    legacyByUuid,
    idByUuid,
  ));
  const celestialIds = new Set(celestialObjects.map((object) => String(object.id)));
  const locationByObjectId = new Map([...idByUuid].map(([uuid, id]) => [String(id), locationsByUuid.get(uuid)]));
  for (const object of celestialObjects) {
    if (!object.parentId || celestialIds.has(String(object.parentId))) continue;
    const parentLocation = locationByObjectId.get(String(object.parentId));
    if (!parentLocation) continue;
    object.parentName = parentLocation.name;
    object.parentNameZh = translate(parentLocation.name, translationIndex, LOCATION_NAME_TRANSLATIONS);
  }
  linkLocationsAndRegions(system, celestialObjects, locations, translationIndex);
  const previousObjectOrder = new Map();
  previousObjects.forEach((object, index) => {
    for (const key of [object.anchorUuid, object.sourceUuid].filter(Boolean).map((value) => String(value).toLowerCase())) {
      previousObjectOrder.set(`uuid:${key}`, index);
    }
    const nameKey = comparableCatalogName(object.name);
    if (nameKey) previousObjectOrder.set(`name:${nameKey}`, index);
  });
  celestialObjects.sort((a, b) => {
    const orderOf = (object) => [
      ...[object.anchorUuid, object.sourceUuid].filter(Boolean).map((value) => previousObjectOrder.get(`uuid:${String(value).toLowerCase()}`)),
      previousObjectOrder.get(`name:${comparableCatalogName(object.name)}`),
    ].filter(Number.isFinite).sort((left, right) => left - right)[0] ?? Number.MAX_SAFE_INTEGER;
    return orderOf(a) - orderOf(b)
      || comparableCatalogName(a.name).localeCompare(comparableCatalogName(b.name));
  });
  const previousOrder = new Map(previousLocations.map((location, index) => [location.instanceId, index]));
  locations.sort((a, b) => (previousOrder.get(a.instanceId) ?? Number.MAX_SAFE_INTEGER) - (previousOrder.get(b.instanceId) ?? Number.MAX_SAFE_INTEGER)
    || a.instanceId.localeCompare(b.instanceId));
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
  const source = await loadScunpackedSource();
  const previousRevision = oldManifest?.source?.revision || '';
  if (!FORCE && previousRevision === source.revision) {
    console.log(`::notice::SCUnpacked 星图源未变化（${source.revision.slice(0, 12)}），保留现有静态快照。`);
    return;
  }

  const staticState = await readJson(STATIC_STATE_PATH, {});
  const gameVersion = staticState.gameVersion || oldManifest?.source?.gameVersion || 'unknown';
  const gameRelease = releaseFromVersion(gameVersion);
  const sourceEntries = source.starmap.filter((entry) => /^[\da-f-]{36}$/i.test(String(entry?.UUID || '')));
  const sourceByUuid = new Map(sourceEntries.map((entry) => [String(entry.UUID).toLowerCase(), entry]));
  const positionsByUuid = new Map();
  for (const entity of source.positions.entities) {
    if (!finiteVector({ x: entity.x, y: entity.y, z: entity.z })) {
      throw new Error('SCUnpacked 地点坐标包含无效的三维值，已取消写入');
    }
    const uuid = String(entity.uuid || '').toLowerCase();
    if (!uuid) continue;
    const matches = positionsByUuid.get(uuid) || [];
    matches.push(entity);
    positionsByUuid.set(uuid, matches);
  }
  const glossary = await readJson(GLOSSARY_PATH, { terms: [] });
  const translationIndex = makeTranslationIndex(glossary);
  const oldGalaxy = await readJson(path.join(DATA_DIR, 'galaxy.json'), { systems: [] });
  const oldLocationIndex = await readJson(path.join(DATA_DIR, 'locations-index.json'), { locations: [] });
  const oldSystemOrder = (oldGalaxy.systems || []).map((item) => String(item.code || '').toUpperCase());
  const oldSystemLayouts = new Map((oldGalaxy.systems || []).map((item) => [String(item.code || '').toUpperCase(), item.position || null]));
  const legacyByUuid = new Map();
  const legacyByName = new Map();
  const previousShards = new Map();
  for (const code of OPEN_SYSTEM_CODES) {
    const previous = await readJson(path.join(SYSTEM_DIR, `${code}.json`));
    if (previous) previousShards.set(code, previous);
    for (const item of previous?.celestialObjects || []) {
      for (const uuid of [item.anchorUuid, item.sourceUuid]) {
        if (uuid) legacyByUuid.set(String(uuid).toLowerCase(), item);
      }
      const nameKey = comparableCatalogName(item.name);
      if (nameKey && !legacyByName.has(nameKey)) legacyByName.set(nameKey, item);
    }
  }

  // 沿用现有对象的数字 ID；新增对象再使用 UUID 派生 ID，避免源切换后内部引用整体重排。
  const idByUuid = new Map();
  const usedIds = new Map();
  const reserveLegacyId = (uuid, legacy) => {
    const key = String(uuid || '').toLowerCase();
    const id = Number(legacy?.id);
    if (!key || !Number.isSafeInteger(id) || id < 1) return false;
    const owner = usedIds.get(id);
    if (owner && owner !== key) return false;
    idByUuid.set(key, id);
    usedIds.set(id, key);
    return true;
  };
  for (const entry of sourceEntries) {
    const uuid = String(entry.UUID).toLowerCase();
    const sourceName = sourceCelestialName(entry, sourceCelestialType(entry));
    const legacy = legacyByUuid.get(uuid) || legacyByName.get(comparableCatalogName(sourceName));
    if (legacy) {
      legacyByUuid.set(uuid, legacy);
      reserveLegacyId(uuid, legacy);
    }
  }
  for (const entry of sourceEntries.filter((item) => item.Type?.Name === 'SolarSystem')) {
    const name = String(entry.Name || '').replace(/\s+System$/i, '').trim();
    const code = SYSTEM_CODES_BY_NAME.get(name.toLocaleLowerCase('en-US'));
    const oldSystem = (oldGalaxy.systems || []).find((item) => String(item.code || '').toUpperCase() === code);
    if (oldSystem) reserveLegacyId(entry.UUID, oldSystem);
  }
  for (const uuid of [...sourceByUuid.keys()].sort()) {
    if (idByUuid.has(uuid)) continue;
    let id = Number.parseInt(uuid.replaceAll('-', '').slice(0, 8), 16) || 1;
    while (usedIds.has(id) && usedIds.get(id) !== uuid) id = id >= 0xffff_ffff ? 1 : id + 1;
    usedIds.set(id, uuid);
    idByUuid.set(uuid, id);
  }

  const sourceSystemNames = new Map(SYSTEM_CODES_BY_NAME);
  const sourceSystems = sourceEntries.filter((entry) => entry.Type?.Name === 'SolarSystem');
  for (const system of sourceSystems) {
    const name = String(system.Name || '').replace(/\s+System$/i, '').trim();
    if (name) sourceSystemNames.set(name.toLocaleLowerCase('en-US'), SYSTEM_CODES_BY_NAME.get(name.toLocaleLowerCase('en-US')) || name.toUpperCase());
  }
  const starCodeByUuid = new Map(sourceEntries
    .filter((entry) => entry.Type?.Name === 'Star')
    .map((entry) => [String(entry.UUID).toLowerCase(), SYSTEM_CODES_BY_NAME.get(String(entry.Name || '').toLocaleLowerCase('en-US')) || '']));
  const sourceSystemCodeForEntry = (entry) => {
    let current = entry;
    const visited = new Set();
    while (current && !visited.has(String(current.UUID).toLowerCase())) {
      const uuid = String(current.UUID || '').toLowerCase();
      visited.add(uuid);
      const positioned = (positionsByUuid.get(uuid) || []).find((item) => item.system);
      if (positioned?.system) return String(positioned.system).toUpperCase();
      const starCode = starCodeByUuid.get(uuid);
      if (starCode) return starCode;
      const parentUuid = String(current.ParentUUID || '').toLowerCase();
      current = sourceByUuid.get(parentUuid) || null;
    }
    return '';
  };

  const locationsBySystem = new Map();
  for (const location of source.positions.entities) {
    const code = String(location.system || '').toUpperCase();
    if (!OPEN_SYSTEM_CODES.has(code) || isInternalMissionLocation(location)) continue;
    const list = locationsBySystem.get(code) || [];
    list.push(location);
    locationsBySystem.set(code, list);
  }

  const activeLocations = source.positions.entities.filter((item) =>
    OPEN_SYSTEM_CODES.has(String(item.system || '').toUpperCase()) && !isInternalMissionLocation(item));
  if (!activeLocations.length) throw new Error('SCUnpacked 坐标文件没有 Stanton、Pyro、Nyx 的地点记录');
  const sourceEntriesBySystem = new Map();
  for (const entry of sourceEntries) {
    const code = sourceSystemCodeForEntry(entry);
    const type = sourceCelestialType(entry);
    const uuid = String(entry.UUID || '').toLowerCase();
    const hasPosition = (positionsByUuid.get(uuid) || []).some((item) => String(item.system || '').toUpperCase() === code);
    if (!OPEN_SYSTEM_CODES.has(code) || !type || (entry.HideInStarmap === true && type !== 'JUMPPOINT')) continue;
    if (['STAR', 'PLANET', 'SATELLITE'].includes(type) && !hasPosition) continue;
    const list = sourceEntriesBySystem.get(code) || [];
    list.push(entry);
    sourceEntriesBySystem.set(code, list);
  }
  const solarSystemsByCode = new Map();
  for (const system of sourceSystems) {
    const name = String(system.Name || '').replace(/\s+System$/i, '').trim();
    const code = SYSTEM_CODES_BY_NAME.get(name.toLocaleLowerCase('en-US'));
    if (code) solarSystemsByCode.set(code, system);
  }
  const starByCode = new Map(sourceEntries
    .filter((entry) => entry.Type?.Name === 'Star')
    .map((entry) => [SYSTEM_CODES_BY_NAME.get(String(entry.Name || '').toLocaleLowerCase('en-US')), entry])
    .filter(([code]) => code));
  if ([...OPEN_SYSTEM_CODES].some((code) => !solarSystemsByCode.has(code) || !starByCode.has(code))) {
    throw new Error('SCUnpacked 星图源缺少 Stanton、Pyro、Nyx 的系统或恒星记录');
  }
  const knownCodes = new Set(solarSystemsByCode.keys());

  const connections = (source.positions.connections || [])
    .map((connection) => ({
      entryUuid: connection.entry_uuid || null,
      exitUuid: connection.exit_uuid || null,
      from: String(connection.entry_system || '').toUpperCase(),
      to: String(connection.exit_system || '').toUpperCase(),
      fuelCost: Number.isFinite(Number(connection.fuel_cost)) ? Number(connection.fuel_cost) : null,
      source: 'scunpacked-data/starmap_positions.json',
    }))
    .filter((connection) => OPEN_SYSTEM_CODES.has(connection.from) && OPEN_SYSTEM_CODES.has(connection.to) && connection.from !== connection.to);
  const connectionByUuid = new Map();
  for (const connection of connections) {
    if (connection.entryUuid) connectionByUuid.set(connection.entryUuid.toLowerCase(), { from: connection.from, to: connection.to });
    if (connection.exitUuid) connectionByUuid.set(connection.exitUuid.toLowerCase(), { from: connection.to, to: connection.from });
  }

  const details = new Map();
  const codeOrder = [...new Set([...oldSystemOrder.filter((code) => knownCodes.has(code)), ...knownCodes])];
  for (const code of codeOrder) {
    const solarSystem = solarSystemsByCode.get(code);
    const star = starByCode.get(code);
    const previous = previousShards.get(code);
    const previousByUuid = new Map((previous?.celestialObjects || [])
      .filter((item) => item.anchorUuid)
      .map((item) => [String(item.anchorUuid).toLowerCase(), item]));
    const previousByName = new Map((previous?.celestialObjects || [])
      .map((item) => [String(item.name || '').toLocaleLowerCase('en-US'), item]));
    for (const [uuid, item] of previousByName) if (!legacyByUuid.has(`name:${uuid}`)) legacyByUuid.set(`name:${uuid}`, item);
    for (const [uuid, item] of previousByUuid) legacyByUuid.set(uuid, item);
    const systemName = SYSTEM_NAMES_BY_CODE.get(code);
    const sourceUrl = `${SOURCE_URL}/blob/${source.revision}/${'starmap.json'}`;
    const system = {
      id: idByUuid.get(String(solarSystem.UUID).toLowerCase()),
      code,
      name: systemName,
      status: null,
      type: solarSystem.Type?.Name || 'SolarSystem',
      position: oldSystemLayouts.get(code),
      affiliation: star.Affiliation
        ? (Array.isArray(star.Affiliation) ? star.Affiliation : [star.Affiliation]).map((item) => typeof item === 'string' ? item : item?.Name || item?.name).filter(Boolean)
        : star.Jurisdiction?.Name ? [star.Jurisdiction.Name] : [],
      description: LOCALE_SYSTEM_DESCRIPTIONS[code] || solarSystem.Description || null,
      web_url: sourceUrl,
    };
    const rawLocations = locationsBySystem.get(code) || [];
    const locationsByUuid = new Map();
    for (const raw of rawLocations) {
      if (!raw.uuid) continue;
      const uuid = String(raw.uuid).toLowerCase();
      const existing = locationsByUuid.get(uuid);
      const sourceEntry = sourceByUuid.get(uuid);
      if (!existing || (sourceEntry && String(raw.name || '').toLocaleLowerCase('en-US') === String(sourceEntry.Name || '').toLocaleLowerCase('en-US'))) {
        locationsByUuid.set(uuid, raw);
      }
    }
    const sourceCelestials = sourceEntriesBySystem.get(code) || [];
    const jumpPoints = sourceCelestials
      .filter((entry) => sourceCelestialType(entry) === 'JUMPPOINT')
      .map((entry) => normalizeSourceJumpPoint(entry, code, idByUuid, sourceSystemNames, connectionByUuid));
    const shard = makeSystemShard(
      system,
      rawLocations,
      sourceCelestials,
      jumpPoints,
      translationIndex,
      legacyByUuid,
      idByUuid,
      previous?.locations || [],
      previous?.celestialObjects || [],
    );
    details.set(code, shard);
  }

  if (details.size !== OPEN_SYSTEM_CODES.size || [...OPEN_SYSTEM_CODES].some((code) => !knownCodes.has(code))) {
    throw new Error('星图快照缺少 Stanton、Pyro、Nyx 中的开放星系记录');
  }
  const systems = codeOrder.map((code) => {
    const shard = details.get(code);
    return {
      ...shard.system,
      celestialObjectCount: shard.celestialObjects.length,
      exactLocationCount: shard.locations.length,
      displayLocationCount: shard.locations.filter((location) => !isInternalJumpPointHelper(location)).length,
    };
  });
  const jumpPoints = connections.map((connection) => ({
    id: `${connection.entryUuid || connection.from}:${connection.exitUuid || connection.to}`,
    from: connection.from,
    to: connection.to,
    fromCode: connection.from,
    toCode: connection.to,
    entryUuid: connection.entryUuid,
    exitUuid: connection.exitUuid,
    fuelCost: connection.fuelCost,
    source: connection.source,
  }));
  const galaxy = {
    schemaVersion: 1,
    sourceVersion: gameVersion,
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

  const oldLocationOrder = new Map((oldLocationIndex.locations || []).map((location, index) => [location.instanceId, index]));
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
  }))).sort((a, b) => (oldLocationOrder.get(a.instanceId) ?? Number.MAX_SAFE_INTEGER)
    - (oldLocationOrder.get(b.instanceId) ?? Number.MAX_SAFE_INTEGER)
    || a.instanceId.localeCompare(b.instanceId));
  const indexDocument = { schemaVersion: 1, sourceVersion: gameVersion, locations: searchIndex };
  const indexContent = jsonText(indexDocument);
  const uuidCounts = new Map();
  for (const location of activeLocations) {
    if (location.uuid) uuidCounts.set(location.uuid, (uuidCounts.get(location.uuid) || 0) + 1);
  }
  const manifest = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    source: {
      name: 'StarCitizenWiki/scunpacked-data',
      repository: SOURCE_URL,
      branch: 'master',
      revision: source.revision,
      sourceFiles: ['starmap.json', 'starmap_positions.json'],
      sourceFilesSha256: {
        starmap: sha256(source.starmapText),
        positions: sha256(source.positionsText),
      },
      sourceCommitUrl: /^[\da-f]{40}$/i.test(source.revision) ? `${SOURCE_URL}/commit/${source.revision}` : null,
      attribution: 'Star map data from SCUnpacked, extracted from Star Citizen game data and maintained by the community.',
      gameVersion,
      gameRelease,
      systemLayout: 'Existing project display coordinates retained because SCUnpacked does not publish galaxy-scale system coordinates.',
    },
    counts: {
      systems: systems.length,
      jumpPoints: jumpPoints.length,
      coordinateConnections: connections.length,
      celestialObjects: systems.reduce((sum, system) => sum + system.celestialObjectCount, 0),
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
  console.log(`::notice::星图快照已从 ${SOURCE_REPO}@${source.revision.slice(0, 12)} 重建，保留 ${systems.length} 个开放星系、${jumpPoints.length} 条可用星系连接、${activeLocations.length} 条地点记录。`);
}

main().catch((error) => {
  console.error(error?.stack || error);
  process.exitCode = 1;
});
