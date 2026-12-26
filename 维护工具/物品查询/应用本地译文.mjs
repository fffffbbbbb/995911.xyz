import { readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SNAPSHOT = join(ROOT, '脚本', '数据', '静态快照', 'v1', '物品');
const TRANSLATIONS = join(ROOT, '脚本', '数据', '物品本地Edge翻译.json');
const MANUAL_OVERRIDES = {
  typeLabels: {
    GroundVehicleMissileLauncher: '地面载具导弹发射器', AIModule: 'AI 模块',
    Char_Accessory_Eyes: '角色配饰 · 眼部', Char_Head_Piercings: '头部穿刺饰品',
    Flair_Cockpit: '驾驶舱装饰', NOITEM_Vehicle: '载具',
  },
  subTypes: {
    LightArmor: '轻型护甲', SalvageModifier_TractorBeam: '打捞修正器 · 牵引光束',
    GroundVehicleMissileRack: '地面载具导弹架', PDCTurret: '点防御炮塔',
    Flair_Surface_DisplayCase: '表面装饰 · 展示柜', Vehicle_PowerSuit: '动力服',
    Vehicle_Spaceship: '飞船', Flair_Static: '静态装饰', Vehicle_GroundVehicle: '地面载具',
    Flair_Floor_WallAligned: '地面 / 墙面贴附装饰', Flair_Wall_Picture: '墙面装饰画',
    Flair_Surface_Clutter: '表面装饰杂物', Flair_Wall_Interaction: '墙面互动装饰',
    ThrusterPack: '推进背包', TopTurret: '顶部炮塔', CountermeasureLauncher: '干扰弹发射器',
    BallTurret: '球形炮塔', CanardTurret: '鸭翼炮塔', IronSight: '机械瞄准具',
    Can: '罐装物', NoseMounted: '机鼻安装',
  },
  manufacturers: {
    'United Empire of Earth Navy': '地球联合帝国海军',
    'Verified Offworld Laser Technologies': '外域激光科技',
    'FireStorm Kinetics': '烈焰风暴动力学',
    'CC\'s Conversions': 'CC 改装',
  },
  propertyGroups: {
    'Suit Armor': '防护服装甲', 'Weapon Modifier': '武器修正器', 'Weapon Attachment': '武器附件',
    'Radiation Resistance': '辐射抗性',
  },
  propertyLabels: {
    'Item Type': '物品类型', 'Damage Reduction': '伤害减免', 'Radiation Scrub Rate': '辐射净化速率',
    Impact: '冲击伤害', Physical: '物理伤害', Energy: '能量伤害', Distortion: '畸变伤害',
    Thermal: '热能伤害', Biochemical: '生化伤害', Stun: '眩晕伤害',
    PhysicalChange: '物理伤害变化', EnergyChange: '能量伤害变化', DistortionChange: '畸变伤害变化',
    ThermalChange: '热能伤害变化', BiochemicalChange: '生化伤害变化', StunChange: '眩晕伤害变化',
    CrossSection: '雷达截面', CrossSectionChange: '雷达截面变化', Infrared: '红外特征',
    InfraredChange: '红外特征变化', Electromagnetic: '电磁特征', ElectromagneticChange: '电磁特征变化',
    Base: '基础值', IsDumbMissile: '是否为无制导导弹', AllowDumbFiring: '允许无锁定发射',
    'Boost Phase Duration': '助推阶段持续时间', TerminalPhaseEngagementTime: '末端制导持续时间',
    TerminalPhaseEngagementAngle: '末端制导角度', BoostRotationAcceleration: '助推转向加速度',
    ProjectileProximity: '近炸距离', FuelTankSize: '燃料箱容量', LockSignalAmplifier: '锁定信号增益',
    SignalResilienceMin: '信号抗干扰下限', SignalResilienceMax: '信号抗干扰上限',
    IsCluster: '是否为集束弹药', TrackingSignalType: '跟踪信号类型', ImpulseScale: '冲量倍率',
    'Damage Type': '伤害类型', DamageType: '伤害类型', WeaponType: '武器类型', WeaponClass: '武器类别',
    'DamageFalloffLevel3': '伤害衰减等级 3', 'ConversionRateMicroScu': '微 SCU 转换率',
    'FuelRequirement10GM': '10 Gm 燃料需求', 'TravelTime10GMSeconds': '10 Gm 航行时间',
    'TravelTime10GM': '10 Gm 航行时间', 'ForceAlignSubgimbalsDuringPipAiming': 'PIP 瞄准时强制对齐副万向节',
    'DpsTotal': '总 DPS', 'ToggleThrusterBackwash': '推进器尾流切换',
    'BurnRatePerMNStandardResourceUnits': '每 MN 标准资源单位燃烧率',
    'BurnRatePerMNMicroUnits': '每 MN 微单位燃烧率', 'DropFalloff': '投射物伤害衰减',
    'MaxFalloff': '最大伤害衰减', 'Extraction Laser Power': '采集激光功率',
    'Optimal Charge Window Size': '最佳充能窗口大小', 'Attachment Point': '附件挂点',
    AttachmentPoint: '附件挂点', ItemType: '物品类型', 'RecoilSmoothnessChange': '后坐力平滑度变化',
    ColorCss: '颜色 CSS', 'Module Slots': '模块槽位', 'Cluster Modifier': '集束修正器',
    ShotsToOverheat: '过热所需射击次数', HeatPerShot: '单发热量', ScopeType: '瞄具类型',
    'MinAlphaDamageRatio': '单发伤害下限比例', 'MaxAlphaDamageRatio': '单发伤害上限比例',
    'HEI': '高爆燃烧弹', 'CanBeReclosed': '可重新闭合', 'Carrying Capacity': '携带容量',
  },
};

async function readJson(path) { return JSON.parse(await readFile(path, 'utf8')); }
async function writeJson(path, value) {
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify(value), 'utf8');
  await rename(temporary, path);
}

const [manifest, index, local] = await Promise.all([
  readJson(join(SNAPSHOT, 'latest.json')),
  readJson(join(SNAPSHOT, 'index.json')),
  readJson(TRANSLATIONS),
]);
local.overrides = { ...(local.overrides || {}) };
for (const [bucket, entries] of Object.entries(MANUAL_OVERRIDES)) {
  local.overrides[bucket] = { ...(local.overrides[bucket] || {}), ...entries };
}
await writeJson(TRANSLATIONS, local);
const translations = structuredClone(local.translations || {});
for (const [bucket, entries] of Object.entries(local.overrides || {})) {
  translations[bucket] = { ...(translations[bucket] || {}), ...entries };
}
const counts = { names: 0, manufacturers: 0, typeLabels: 0, subTypes: 0, descriptions: 0, propertyLabels: 0, propertyGroups: 0, propertyValues: 0 };
const coverage = { translatedDescriptions: 0, translatedNames: 0 };
const updatedAt = new Date().toISOString();
function safeTranslation(bucket, key) {
  let value = translations[bucket]?.[key] || '';
  if (bucket === 'propertyValues' && (/^[+-]?(?:\d+(?:[,.]\d+)*|\.\d+)\s*(?:[a-zµμ%°/²³-]+|\b(?:SCU|HP|REM)\b)/i.test(String(key).trim())
    || /^[\da-f]{8}-[\da-f-]{27,}$/i.test(String(key).trim()))) return '';
  if (bucket === 'manufacturers') value = value.replace(/有限公司有限公司/g, '有限公司').replace(/公司公司/g, '公司');
  return value;
}

for (const category of Object.keys(manifest.pageCounts)) for (let page = 1; page <= manifest.pageCounts[category]; page++) {
  const path = join(SNAPSHOT, 'details', category, `page-${page}.json`);
  const data = await readJson(path);
  for (const item of data.items) {
    if (String(item.subType || '').toUpperCase() === 'UNDEFINED') {
      item.subType = '';
      item.subTypeZh = '';
    }
    for (const [bucket, key, field] of [
      ['names', item.name, 'nameZh'], ['manufacturers', item.manufacturer, 'manufacturerZh'],
      ['typeLabels', item.type, 'typeZh'], ['subTypes', item.subType, 'subTypeZh'],
      ['descriptions', item.description, 'descriptionZh'],
    ]) {
      const translated = safeTranslation(bucket, key);
      if (translated && translated !== item[field]) { item[field] = translated; counts[bucket] += 1; }
    }
    if (item.nameZh && item.nameZh !== item.name) coverage.translatedNames += 1;
    if (item.descriptionZh && item.descriptionZh !== item.description) coverage.translatedDescriptions += 1;
    for (const property of item.properties || []) {
      const translatedLabel = safeTranslation('propertyLabels', property.key);
      const translatedGroup = safeTranslation('propertyGroups', property.group);
      const translatedValue = typeof property.value === 'string' ? safeTranslation('propertyValues', property.value) : '';
      if (translatedLabel && translatedLabel !== property.label) { property.label = translatedLabel; counts.propertyLabels += 1; }
      if (translatedGroup && translatedGroup !== property.group) { property.group = translatedGroup; counts.propertyGroups += 1; }
      if (translatedValue && translatedValue !== property.valueZh) { property.valueZh = translatedValue; counts.propertyValues += 1; }
    }
  }
  data.updatedAt = updatedAt;
  await writeJson(path, data);
}

for (const item of index.items) {
  if (String(item.subType || '').toUpperCase() === 'UNDEFINED') {
    item.subType = '';
    item.subTypeZh = '';
  }
  for (const [bucket, key, field] of [
    ['names', item.name, 'nameZh'], ['manufacturers', item.manufacturer, 'manufacturerZh'],
    ['typeLabels', item.type, 'typeZh'], ['subTypes', item.subType, 'subTypeZh'],
  ]) {
    const translated = translations[bucket]?.[key];
    if (translated && translated !== item[field]) item[field] = translated;
  }
}
index.updatedAt = updatedAt;
await writeJson(join(SNAPSHOT, 'index.json'), index);
manifest.updatedAt = updatedAt;
manifest.contentVersion = `${manifest.sourceSha}-${local.updatedAt || updatedAt}`;
manifest.translatedNameCount = index.items.filter((item) => item.nameZh && item.nameZh !== item.name).length;
manifest.translatedDescriptionCount = coverage.translatedDescriptions;
manifest.translatedPropertyLabelCount = Object.keys(translations.propertyLabels || {}).length;
manifest.translatedPropertyValueCount = Object.keys(translations.propertyValues || {}).length;
manifest.translationEngine = local.engine;
await writeJson(join(SNAPSHOT, 'latest.json'), manifest);

console.log('物品本地译文已写回快照。');
console.log(JSON.stringify({ ...counts, translatedNameCount: manifest.translatedNameCount, translatedDescriptionCount: coverage.translatedDescriptions }, null, 2));
