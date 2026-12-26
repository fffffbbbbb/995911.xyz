import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEFAULT_OUTPUT = join(ROOT, '脚本', '数据', '静态快照', 'v1', '物品');
const DEFAULT_SOURCE = join(ROOT, '.scunpacked-data', 'items.json');
const IMAGE_INDEX = join(ROOT, '图片', '蓝图成品', '索引.json');
const GLOSSARY_PATH = join(ROOT, '脚本', '数据', '游戏术语表.json');
const SHIP_TRANSLATIONS_PATH = join(ROOT, '脚本', '数据', '舰船本地翻译.json');
const ITEM_TRANSLATIONS_PATH = join(ROOT, '脚本', '数据', '物品本地Edge翻译.json');
const PAGE_SIZE = 100;
const UUID_PATTERN = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export const ITEM_CATEGORIES = [
  { id: 'armor', label: '防具' },
  { id: 'ship', label: '船舶设备' },
  { id: 'weapons', label: '工具与武器' },
  { id: 'clothing', label: '服饰' },
  { id: 'other', label: '物品与杂物' },
];

export function mergeVisibleDuplicateItems(items) {
  const groups = new Map();
  let excludedVehicleRecordCount = 0;
  let eligibleRecordCount = 0;
  for (const item of items) {
    const recordCount = Math.max(1, Number(item.sourceRecordCount) || 1);
    if (item.type === 'NOITEM_Vehicle') {
      excludedVehicleRecordCount += recordCount;
      continue;
    }
    eligibleRecordCount += recordCount;
    const visibleFields = Object.fromEntries(Object.entries(item)
      .filter(([key]) => !['id', 'className', 'detailPage', 'sourceRecordCount'].includes(key)));
    const signature = JSON.stringify(visibleFields);
    const existing = groups.get(signature);
    if (!existing) {
      groups.set(signature, { ...item, sourceRecordCount: Math.max(1, Number(item.sourceRecordCount) || 1) });
      continue;
    }
    existing.sourceRecordCount += Math.max(1, Number(item.sourceRecordCount) || 1);
    if (item.id.localeCompare(existing.id) < 0) {
      groups.set(signature, { ...item, sourceRecordCount: existing.sourceRecordCount });
    }
  }
  const merged = [...groups.values()];
  return {
    items: merged,
    excludedVehicleRecordCount,
    mergedDuplicateCount: eligibleRecordCount - merged.length,
  };
}

const ARMOR_TYPES = new Set([
  'Armor', 'Char_Armor_Arms', 'Char_Armor_Backpack', 'Char_Armor_Helmet',
  'Char_Armor_Legs', 'Char_Armor_Torso', 'Char_Armor_Undersuit', 'Suit', 'Visor',
]);
const CLOTHING_PREFIXES = ['Char_Clothing_', 'Char_Head_', 'Char_Accessory_', 'Char_Flair'];
const PERSONAL_WEAPON_TYPES = new Set([
  'WeaponPersonal', 'WeaponAttachment', 'WeaponMining', 'FPS_Consumable',
  'FPS_Deployable', 'FPS_Radar', 'Grenade', 'AmmoBox', 'Bomb', 'SpaceMine',
]);
const SHIP_EQUIPMENT_TYPES = new Set([
  'AIModule', 'Battery', 'BombLauncher', 'CargoGrid', 'CapacitorAssignmentController',
  'CommsController', 'ControlPanel', 'Cooler', 'CoolerController', 'Door',
  'DoorController', 'DockingAnimator', 'DockingCollar', 'EMP', 'EnergyController',
  'ExternalFuelTank', 'FlightController', 'FuelController', 'FuelIntake', 'FuelTank',
  'GroundVehicleMissileLauncher', 'JumpDrive', 'LandingGear', 'LandingSystem',
  'LifeSupportGenerator', 'LifeSupportVent', 'Light', 'LightController', 'Lightgroup',
  'MainThruster', 'ManneuverThruster', 'MiningController', 'MiningModifier', 'Missile',
  'MissileController', 'MissileLauncher', 'PowerPlant', 'QuantumDrive',
  'QuantumFuelTank', 'QuantumInterdictionGenerator', 'Radar', 'Relay', 'SalvageController',
  'SalvageFillerStation', 'SalvageHead', 'SalvageInternalStorage', 'SalvageModifier',
  'SalvageFieldEmitter', 'SalvageFieldSupporter', 'Scanner', 'Seat', 'SeatAccess',
  'SeatDashboard', 'SelfDestruct', 'Sensor', 'Shield', 'ShieldController', 'TargetSelector',
  'ToolArm', 'TractorBeam', 'Transponder', 'Turret', 'TurretBase', 'TowingBeam',
  'UtilityTurret', 'WeaponController', 'WeaponDefensive', 'WeaponGun', 'WeaponMount',
  'WheeledController',
]);

const TYPE_LABELS = {
  Armor: '护甲', Char_Armor_Arms: '护甲 · 手臂', Char_Armor_Backpack: '护甲 · 背包',
  Char_Armor_Helmet: '护甲 · 头盔', Char_Armor_Legs: '护甲 · 腿部',
  Char_Armor_Torso: '护甲 · 躯干', Char_Armor_Undersuit: '护甲 · 内衬服',
  Char_Clothing_Feet: '鞋靴', Char_Clothing_Hands: '手套', Char_Clothing_Hat: '帽饰',
  Char_Clothing_Legs: '裤装', Char_Clothing_Torso_0: '上衣', Char_Clothing_Torso_1: '外套',
  Char_Clothing_Torso_2: '服饰', Char_Clothing_Backpack: '服饰 · 背包', Suit: '防护服', Visor: '面罩',
  WeaponPersonal: '个人武器', WeaponAttachment: '武器配件', WeaponMining: '采矿武器',
  FPS_Consumable: 'FPS 消耗品', FPS_Deployable: '可部署装备', FPS_Radar: '个人雷达',
  Grenade: '手雷', AmmoBox: '弹药箱', PowerPlant: '发电机', Cooler: '冷却器',
  Shield: '护盾发生器', QuantumDrive: '量子引擎', QuantumFuelTank: '量子燃料箱',
  FuelTank: '燃料箱', ExternalFuelTank: '外置燃料箱', FuelIntake: '燃料进气器',
  MainThruster: '主推进器', ManneuverThruster: '机动推进器', FlightController: '飞行控制器',
  Radar: '雷达', Sensor: '传感器', WeaponGun: '舰载武器', WeaponDefensive: '防御武器',
  Turret: '炮塔', TurretBase: '炮塔基座', Missile: '导弹', MissileLauncher: '导弹发射器',
  BombLauncher: '炸弹发射器', TractorBeam: '牵引光束', SalvageHead: '打捞头',
  SalvageController: '打捞控制器', MiningController: '采矿控制器', CargoGrid: '货舱网格',
  Cargo: '货物', Paints: '涂装', Food: '食物', Drink: '饮料', Misc: '杂物',
};

const PROPERTY_LABELS = {
  AtmosphereCapacity: '供氧时长', DamageResistance: '伤害抗性', DamageReduction: '伤害减免',
  Durability: '耐久度', FuelConsumptionSCUPerGM: '量子燃料消耗', FuelEfficiencyGMPerSCU: '量子燃料效率',
  FuelRate: '燃料消耗率', GForceResistance: '过载抗性', Grade: '等级', Health: '耐久值',
  JumpRange: '跳跃距离', Mass: '质量', MaxShieldHealth: '护盾最大值', MaxShieldRegen: '护盾恢复速率',
  MaximumRadiationCapacity: '最大辐射耐受', Minimum: '最低值', Maximum: '最高值',
  Name: '名称', QuantumFuelRequirement: '量子燃料需求', RadiationDissipationRate: '辐射消散率',
  RegenerationTime: '护盾恢复时间', Repairable: '可维修', Salvageable: '可回收',
  Size: '尺寸', TemperatureResistance: '温度耐受范围', TravelTime10GMSeconds: '10 Gm 航行时间',
  Width: '宽度', Height: '高度', Length: '长度', Volume: '体积',
};
const PROPERTY_UNITS = {
  Health: 'HP', MaxShieldHealth: 'HP', MaxShieldRegen: 'HP/s', Mass: 'kg',
  Width: 'm', Height: 'm', Length: 'm', Volume: 'm³', RegenerationTime: '秒',
  TravelTime10GMSeconds: '秒', FuelConsumptionSCUPerGM: 'SCU/Gm',
  FuelEfficiencyGMPerSCU: 'Gm/SCU', RadiationDissipationRate: 'REM/s',
};
const OMIT_ROOTS = new Set([
  'UUID', 'ClassName', 'Name', 'Type', 'Manufacturer', 'Description', 'DescriptionText',
  'DescriptionData', 'Interactions', 'Tags', 'Ports', 'DimensionOverrides', 'ResourceNetwork',
  'Temperature', 'Emission', 'InventoryOccupancy', 'InventoryContainer', 'ResourceContainer',
]);
const SPEC_ROOTS = new Set([
  'Armor', 'AmmoContainer', 'Ammunition', 'Bomb', 'Durability', 'Food', 'GForceResistance',
  'Helmet', 'Missile', 'Mining', 'QuantumDrive', 'RadiationResistance', 'Salvage', 'Shield',
  'SuitArmor', 'TemperatureResistance', 'Thruster', 'Turret', 'Weapon', 'WeaponAttachment',
  'WeaponModifier',
]);

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function usable(value) {
  const valueText = text(value);
  return Boolean(valueText && !/^\s*(?:<=\s*PLACEHOLDER\s*=>|<\s*=.*?=\s*>|unknown manufacturer|n\/a|none|ph|test string name)\s*$/i.test(valueText));
}

function canonical(value) {
  return String(value || '').trim().toLocaleLowerCase('en-US');
}

function buildTranslationIndex(glossary, shipTranslations) {
  const exact = new Map();
  const preferred = new Map();
  const candidates = new Map();
  const add = (source, translated) => {
    const from = text(source);
    const to = text(translated);
    if (!from || !to || canonical(from) === canonical(to)) return;
    const key = canonical(from);
    if (!candidates.has(key)) candidates.set(key, { source: from, values: new Set() });
    candidates.get(key).values.add(to);
  };
  for (const [from, to] of Object.entries(shipTranslations || {})) {
    add(from, to);
    if (text(from) && text(to) && canonical(from) !== canonical(to)) preferred.set(canonical(from), text(to));
  }
  for (const term of glossary?.terms || []) {
    add(term.english, term.chinese);
    for (const alias of term.aliases || []) add(alias, term.chinese);
  }
  for (const entry of candidates.values()) {
    if (entry.values.size === 1) exact.set(canonical(entry.source), [...entry.values][0]);
  }
  for (const [key, value] of preferred) exact.set(key, value);
  const phrases = [...candidates.values()]
    .filter((entry) => (entry.values.size === 1 || preferred.has(canonical(entry.source))) && entry.source.length >= 3
      && ((entry.source.match(/[\p{L}\p{N}]+/gu) || []).length >= 2 || /\d/.test(entry.source)))
    .map((entry) => ({ source: entry.source, translated: preferred.get(canonical(entry.source)) || [...entry.values][0] }))
    .sort((a, b) => b.source.length - a.source.length);
  return { exact, phrases };
}

function translateText(source, translationIndex) {
  const value = text(source);
  if (!value) return '';
  const exact = translationIndex.exact.get(canonical(value));
  if (exact) return exact;
  let output = value;
  const upper = output.toLocaleUpperCase('en-US');
  const matches = [];
  for (const term of translationIndex.phrases) {
    const needle = term.source.toLocaleUpperCase('en-US');
    let position = 0;
    while ((position = upper.indexOf(needle, position)) !== -1) {
      const end = position + needle.length;
      if ((position === 0 || !/[A-Z0-9]/.test(upper[position - 1]))
        && (end === upper.length || !/[A-Z0-9]/.test(upper[end]))) {
        matches.push({ start: position, end, translated: term.translated, length: needle.length });
      }
      position = end;
    }
  }
  matches.sort((a, b) => a.start - b.start || b.length - a.length);
  const chosen = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start < cursor) continue;
    chosen.push(match);
    cursor = match.end;
  }
  if (!chosen.length) return value;
  output = '';
  cursor = 0;
  for (const match of chosen) {
    output += value.slice(cursor, match.start) + match.translated;
    cursor = match.end;
  }
  return (output + value.slice(cursor)).replace(/\s+/g, ' ').trim();
}

export function categoryForItem(item) {
  const typeName = text(item?.type || item?.stdItem?.Type).split('.')[0];
  if (ARMOR_TYPES.has(typeName) || typeName.startsWith('Char_Armor_')) return 'armor';
  if (CLOTHING_PREFIXES.some((prefix) => typeName.startsWith(prefix))) return 'clothing';
  if (PERSONAL_WEAPON_TYPES.has(typeName)) return 'weapons';
  if (SHIP_EQUIPMENT_TYPES.has(typeName)) return 'ship';
  return 'other';
}

function typeLabel(typeName, translatedType, localTranslations = {}) {
  return TYPE_LABELS[typeName] || localTranslations.typeLabels?.[typeName] || translatedType
    || typeName.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
}

function numberOrNull(value) {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isTechnicalMeasurement(value) {
  const source = text(value);
  return /^[+-]?(?:\d+(?:[,.]\d+)*|\.\d+)\s*(?:[a-zµμ%°/²³-]+|\b(?:SCU|HP|REM)\b)/i.test(source)
    || /^[\da-f]{8}-[\da-f-]{27,}$/i.test(source);
}

function cleanDescription(value) {
  const description = text(value).replace(/\u0000/g, '').trim();
  if (!usable(description)) return '';
  return description.slice(0, 2400);
}

function humanizeProperty(key, translationIndex, localTranslations = {}) {
  if (localTranslations.propertyLabels?.[key]) return localTranslations.propertyLabels[key];
  if (PROPERTY_LABELS[key]) return PROPERTY_LABELS[key];
  const spaced = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim();
  return localTranslations.propertyLabels?.[spaced] || translateText(spaced, translationIndex) || spaced;
}

function addProperty(properties, group, key, value, translationIndex, localTranslations = {}) {
  if (value === null || value === undefined || value === '') return;
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') return;
  if (typeof value === 'number' && !Number.isFinite(value)) return;
  if (typeof value === 'string' && (value.length > 140 || /\n.{80}/s.test(value))) return;
  properties.push({
    group,
    key,
    label: localTranslations.propertyLabels?.[key]
      || humanizeProperty(key, translationIndex, localTranslations),
    value,
    ...(typeof value === 'string' && !isTechnicalMeasurement(value) && localTranslations.propertyValues?.[value]
      ? { valueZh: localTranslations.propertyValues[value] } : {}),
    unit: PROPERTY_UNITS[key] || '',
  });
}

function collectProperties(stdItem, translationIndex, localTranslations = {}) {
  const properties = [];
  const descriptionData = stdItem.DescriptionData;
  if (descriptionData && typeof descriptionData === 'object' && !Array.isArray(descriptionData)) {
    for (const [key, value] of Object.entries(descriptionData)) {
      addProperty(properties, '物品参数', key, value, translationIndex, localTranslations);
    }
  }
  for (const [rootKey, value] of Object.entries(stdItem)) {
    if (OMIT_ROOTS.has(rootKey) || !SPEC_ROOTS.has(rootKey) || !value || typeof value !== 'object' || Array.isArray(value)) continue;
    const groupLabel = rootKey.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim();
    const group = localTranslations.propertyGroups?.[rootKey] || localTranslations.propertyGroups?.[groupLabel]
      || humanizeProperty(rootKey, translationIndex, localTranslations);
    for (const [key, child] of Object.entries(value)) {
      if (child && typeof child === 'object' && !Array.isArray(child)) {
        for (const [leafKey, leafValue] of Object.entries(child)) {
          addProperty(properties, group, leafKey, leafValue, translationIndex, localTranslations);
        }
      } else addProperty(properties, group, key, child, translationIndex, localTranslations);
    }
  }
  const seen = new Set();
  return properties.filter((property) => {
    const key = `${property.group}\0${property.key}\0${String(property.value)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 48);
}

function compactItem(item, category, context) {
  const std = item?.stdItem && typeof item.stdItem === 'object' ? item.stdItem : item;
  const id = text(std?.UUID || item?.reference || item?.uuid).toLowerCase();
  const originalName = text(std?.Name || item?.name);
  if (!UUID_PATTERN.test(id) || !usable(originalName)) return null;
  const type = text(item?.type || std?.Type).split('.')[0];
  const rawSubType = text(item?.subType || (text(std?.Type).split('.')[1] || ''));
  const subType = rawSubType.toUpperCase() === 'UNDEFINED' ? '' : rawSubType;
  const subTypeLabel = subType.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim();
  const manufacturerCandidate = text(std?.Manufacturer?.Name || item?.manufacturer?.Name || item?.manufacturer);
  const manufacturerName = usable(manufacturerCandidate) ? manufacturerCandidate : '';
  const manufacturerCode = text(std?.Manufacturer?.Code || item?.manufacturer?.Code);
  const imageFile = context.images[id];
  const imagePath = typeof imageFile === 'string' && /^[\da-f]{24}\.avif$/i.test(imageFile)
    && existsSync(join(ROOT, '图片', '蓝图成品', imageFile))
    ? `/图片/蓝图成品/${imageFile}` : '';
  const size = numberOrNull(std?.Size ?? item?.size);
  const grade = numberOrNull(std?.Grade ?? item?.grade);
  const mass = numberOrNull(std?.Mass);
  const dimensions = {
    width: numberOrNull(std?.Width),
    height: numberOrNull(std?.Height),
    length: numberOrNull(std?.Length),
  };
  const occupancyScu = numberOrNull(std?.InventoryOccupancy?.Volume?.SCU
    ?? std?.InventoryContainer?.SCU ?? std?.ResourceContainer?.SCU);
  const description = cleanDescription(std?.DescriptionText || std?.Description || item?.description);
  const typeZh = typeLabel(type, translateText(type.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' '), context.translationIndex), context.localTranslations);
  const manufacturerZh = context.localTranslations.manufacturers?.[manufacturerName]
    ?.replace(/有限公司有限公司/g, '有限公司').replace(/公司公司/g, '公司')
    || translateText(manufacturerName, context.translationIndex);
  const record = {
    id,
    name: originalName,
    nameZh: context.localTranslations.names?.[originalName] || translateText(originalName, context.translationIndex),
    category,
    type,
    typeZh,
    subType,
    subTypeZh: context.localTranslations.subTypes?.[subType] || translateText(subTypeLabel, context.translationIndex),
    className: text(std?.ClassName || item?.className),
    size: size !== null && size > 0 ? size : null,
    grade: grade !== null && grade >= 1 && grade <= 4 ? ['A', 'B', 'C', 'D'][grade - 1] : (grade === null ? '' : String(grade)),
    manufacturer: manufacturerName,
    manufacturerZh,
    manufacturerCode,
    image: imagePath,
    mass: mass !== null && mass > 0 ? mass : null,
    dimensions: Object.values(dimensions).some((value) => value !== null) ? dimensions : null,
    occupancyScu: occupancyScu !== null && occupancyScu > 0 ? occupancyScu : null,
    description,
    descriptionZh: context.localTranslations.descriptions?.[description] || translateText(description, context.translationIndex),
    properties: collectProperties(std, context.translationIndex, context.localTranslations),
    sourceRecordCount: 1,
    detailPage: 0,
  };
  return record;
}

async function readOptionalJson(path, fallback) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch { return fallback; }
}

async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, JSON.stringify(value), 'utf8');
  await rename(temporary, path);
}

export async function buildItemSnapshot(items, {
  sourceSha,
  updatedAt = new Date().toISOString(),
  outputRoot = DEFAULT_OUTPUT,
  imageIndex,
  glossary,
  shipTranslations,
  itemTranslations,
} = {}) {
  if (!Array.isArray(items) || items.length < 1000 || items.length > 100000) {
    throw new Error('SCUnpacked items.json 数量异常，拒绝生成物品快照。');
  }
  if (!/^[\da-f]{40}$/i.test(sourceSha || '')) throw new Error('物品快照缺少有效的 SCUnpacked sourceSha。');
  const images = imageIndex?.items && typeof imageIndex.items === 'object' ? imageIndex.items : {};
  const translationIndex = buildTranslationIndex(glossary || { terms: [] }, shipTranslations || {});
  const baseTranslations = itemTranslations?.translations && typeof itemTranslations.translations === 'object'
    ? itemTranslations.translations : (itemTranslations || {});
  const localTranslations = structuredClone(baseTranslations);
  for (const [bucket, entries] of Object.entries(itemTranslations?.overrides || {})) {
    localTranslations[bucket] = { ...(localTranslations[bucket] || {}), ...entries };
  }
  const context = { images, translationIndex, localTranslations };
  const unique = new Map();
  for (const item of items) {
    const source = item?.stdItem && typeof item.stdItem === 'object' ? item.stdItem : item;
    const id = text(source?.UUID || item?.reference || item?.uuid).toLowerCase();
    if (!UUID_PATTERN.test(id) || unique.has(id)) continue;
    const name = text(source?.Name || item?.name);
    if (!usable(name)) continue;
    const category = categoryForItem(item);
    const normalized = compactItem(item, category, context);
    if (normalized) unique.set(id, normalized);
  }
  const { items: filteredItems, excludedVehicleRecordCount, mergedDuplicateCount } = mergeVisibleDuplicateItems([...unique.values()]);
  const categoryItems = new Map(ITEM_CATEGORIES.map(({ id }) => [id, []]));
  for (const item of filteredItems) categoryItems.get(item.category).push(item);
  const compare = new Intl.Collator('zh-CN', { sensitivity: 'base', numeric: true });
  for (const list of categoryItems.values()) list.sort((a, b) => compare.compare(a.nameZh || a.name, b.nameZh || b.name) || compare.compare(a.name, b.name) || a.id.localeCompare(b.id));

  const indexItems = [];
  const pageCounts = {};
  for (const { id: category } of ITEM_CATEGORIES) {
    const list = categoryItems.get(category);
    pageCounts[category] = Math.ceil(list.length / PAGE_SIZE);
    const pagesRoot = join(outputRoot, 'details', category);
    for (let page = 1; page <= pageCounts[category]; page += 1) {
      const start = (page - 1) * PAGE_SIZE;
      const details = list.slice(start, start + PAGE_SIZE);
      for (const item of details) item.detailPage = page;
      await writeJson(join(pagesRoot, `page-${page}.json`), {
        schemaVersion: 1, sourceSha, updatedAt, category, page, pageSize: PAGE_SIZE,
        total: list.length, items: details,
      });
    }
    for (const item of list) {
      indexItems.push({
        id: item.id,
        name: item.name,
        nameZh: item.nameZh,
        category: item.category,
        type: item.type,
        typeZh: item.typeZh,
        className: item.className,
        subType: item.subType,
        subTypeZh: item.subTypeZh,
        size: item.size,
        grade: item.grade,
        manufacturer: item.manufacturer,
        manufacturerZh: item.manufacturerZh,
        manufacturerCode: item.manufacturerCode,
        image: item.image,
        detailPage: item.detailPage,
        sourceRecordCount: item.sourceRecordCount,
      });
    }
  }

  const translationCount = indexItems.filter((item) => item.nameZh && item.nameZh !== item.name).length;
  const translatedDescriptionCount = filteredItems.filter((item) => item.descriptionZh && item.descriptionZh !== item.description).length;
  const manifest = {
    schemaVersion: 1,
    sourceSha,
    contentVersion: `${sourceSha}-${itemTranslations?.updatedAt || 'base'}`,
    updatedAt,
    total: indexItems.length,
    sourceItemCount: items.length,
    excludedVehicleRecordCount,
    mergedDuplicateCount,
    representedSourceRecordCount: indexItems.reduce((sum, item) => sum + item.sourceRecordCount, 0),
    imageCount: indexItems.filter((item) => item.image).length,
    translatedNameCount: translationCount,
    translatedDescriptionCount,
    pageSize: PAGE_SIZE,
    pageCounts,
    categories: Object.fromEntries(ITEM_CATEGORIES.map(({ id, label }) => [id, {
      label, total: categoryItems.get(id).length, pages: pageCounts[id],
    }])),
    source: `https://github.com/StarCitizenWiki/scunpacked-data/blob/${sourceSha}/items.json`,
    indexPath: 'index.json',
  };
  await writeJson(join(outputRoot, 'index.json'), {
    schemaVersion: 1, sourceSha, updatedAt, total: indexItems.length, items: indexItems,
  });
  await writeJson(join(outputRoot, 'latest.json'), manifest);
  return manifest;
}

export async function writeItemSnapshot(items, options = {}) {
  const [imageIndex, glossary, shipTranslations, itemTranslations] = await Promise.all([
    options.imageIndex ? Promise.resolve(options.imageIndex) : readOptionalJson(IMAGE_INDEX, { items: {} }),
    options.glossary ? Promise.resolve(options.glossary) : readOptionalJson(GLOSSARY_PATH, { terms: [] }),
    options.shipTranslations ? Promise.resolve(options.shipTranslations) : readOptionalJson(SHIP_TRANSLATIONS_PATH, { translations: {} }),
    options.itemTranslations ? Promise.resolve(options.itemTranslations) : readOptionalJson(ITEM_TRANSLATIONS_PATH, { translations: {} }),
  ]);
  return buildItemSnapshot(items, {
    ...options,
    imageIndex,
    glossary,
    shipTranslations: shipTranslations.translations || shipTranslations,
    itemTranslations,
  });
}

const argv = globalThis.process?.argv || [];
if (argv[1] && resolve(argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const sourcePath = resolve(globalThis.process?.env?.SCUNPACKED_ITEMS_FILE || DEFAULT_SOURCE);
  const sourceSha = String(globalThis.process?.env?.SCUNPACKED_SOURCE_SHA || '').toLowerCase();
  const outputRoot = resolve(globalThis.process?.env?.ITEM_SNAPSHOT_OUTPUT || DEFAULT_OUTPUT);
  if (!existsSync(sourcePath)) throw new Error(`找不到 SCUnpacked items.json：${sourcePath}`);
  const items = JSON.parse(await readFile(sourcePath, 'utf8'));
  const result = await writeItemSnapshot(items, { sourceSha, outputRoot });
  console.log(`物品快照生成完成：${result.total} 条可查询物品，${result.imageCount} 条复用蓝图图片，译名覆盖 ${result.translatedNameCount} 条。`);
  console.log(JSON.stringify(result.categories, null, 2));
}
