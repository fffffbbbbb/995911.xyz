import { createMissionLoader } from './任务查询.js?v=mission-query-47';
import { readLocalResource, writeLocalResource } from '../公共/本地资源缓存.js?v=cargo-cache-1';

const $ = (selector, root = document) => root.querySelector(selector);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const numberValue = (value) => value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
const fmt = (value, digits = 2) => {
  const number = numberValue(value);
  if (number === null) return '';
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: digits }).format(number);
};
const hasValue = (value) => value !== null && value !== undefined && value !== '';
const compactZh = (value) => String(value || '').replace(/(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/gu, '');

const typeIcons = {
  '发电机': '◈', '冷却器': '❄', '护盾': '⬡', '量子驱动器': '✧', '武器': '⌁',
  '炮塔': '⌖', '雷达': '⌕', '燃料箱': '◉', '量子燃料箱': '◉', '推进器': '➤',
};
const vectorLabels = {
  Main: '主推进器', Retro: '反推推进器', Vtol: '垂直起降推进器', Maneuver: '机动推进器',
  Maneuvering: '机动推进器', MainBoosted: '主推进器（加力）', RetroBoosted: '反推推进器（加力）',
  VtolBoosted: '垂直起降推进器（加力）', ManeuverBoosted: '机动推进器（加力）',
};
const damageLabels = {
  Physical: '物理', Energy: '能量', Distortion: '畸变', Thermal: '热能', Biochemical: '生化', Stun: '电击',
};

function metric(label, value, unit = '', options = {}) {
  if (!hasValue(value)) return '';
  const formatted = typeof value === 'number' ? fmt(value, options.digits ?? 2) : String(value);
  return `<div class="data-metric"><span>${esc(label)}</span><strong>${esc(formatted)}${unit ? ` <em>${esc(unit)}</em>` : ''}</strong></div>`;
}

function metrics(items, columns = 2) {
  const html = items.map(([label, value, unit, options]) => metric(label, value, unit, options)).join('');
  return html ? `<div class="data-metrics" style="--metric-columns:${columns}">${html}</div>` : '';
}

function dataRow(label, value) {
  if (!hasValue(value)) return '';
  return `<div class="data-row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;
}

function dataRows(items) {
  const html = items.map(([label, value]) => dataRow(label, value)).join('');
  return html ? `<div class="data-rows">${html}</div>` : '';
}

function group(title, content, extraClass = '') {
  if (!content) return '';
  return `<section class="console-group ${extraClass}"><h3>${esc(title)}</h3>${content}</section>`;
}

function subhead(text) {
  return `<div class="data-subhead">${esc(text)}</div>`;
}

function dataSection(title, content) {
  if (!content) return '';
  return `<section class="merged-data-section"><h4>${esc(title)}</h4>${content}</section>`;
}

function objectRows(object, labels = {}, { multiplier = false, unit = '' } = {}) {
  if (!object || typeof object !== 'object') return '';
  const items = Object.entries(object)
    .filter(([, value]) => typeof value === 'number' && Number.isFinite(value))
    .map(([key, value]) => {
      const label = labels[key] || key.replace(/([a-z])([A-Z])/g, '$1 $2');
      const shown = multiplier ? `${fmt(value, 3)}×` : `${fmt(value)}${unit ? ` ${unit}` : ''}`;
      return [label, shown];
    });
  return dataRows(items);
}

function shieldResistanceRows(resistance) {
  if (!resistance || typeof resistance !== 'object') return '';
  const rows = Object.entries(resistance).flatMap(([key, value]) => {
    if (!value || typeof value !== 'object') return [];
    const min = numberValue(value.Minimum);
    const max = numberValue(value.Maximum);
    if (min === null && max === null) return [];
    const label = damageLabels[key] || key;
    return [[`${label} 抗性范围`, `${min === null ? '—' : `${fmt(min * 100, 1)}%`} 至 ${max === null ? '—' : `${fmt(max * 100, 1)}%`}`]];
  });
  return dataRows(rows);
}

function armorRows(armor) {
  const multipliers = armor?.damageMultipliers;
  if (!multipliers || typeof multipliers !== 'object') return '';
  const rows = Object.entries(damageLabels).flatMap(([key, label]) => {
    const multiplier = numberValue(multipliers[key]);
    const change = numberValue(multipliers[`${key}Change`]);
    if (multiplier === null && change === null) return [];
    const pieces = [];
    if (multiplier !== null) pieces.push(`${fmt(multiplier, 3)}×`);
    if (change !== null) pieces.push(`修正 ${change > 0 ? '+' : ''}${fmt(change * 100, 1)}%`);
    return [[`${label}伤害倍率`, pieces.join(' · ')]];
  });
  return dataRows(rows);
}

function summary(ship) {
  const crewRange = ship.crewRange || {};
  const crewLabel = hasValue(ship.crew) ? fmt(ship.crew, 0)
    : hasValue(crewRange.min) && hasValue(crewRange.max)
      ? `${fmt(crewRange.min, 0)}–${fmt(crewRange.max, 0)}`
      : hasValue(crewRange.max) ? `≤${fmt(crewRange.max, 0)}`
        : hasValue(crewRange.min) ? `≥${fmt(crewRange.min, 0)}` : null;
  const items = [
    ['尺寸', hasValue(ship.size) ? `S${fmt(ship.size, 0)}` : (ship.sizeClassZh || ship.sizeClass || null), ''],
    ['货舱', ship.cargoScu, 'SCU'],
    ['船员', crewLabel, '人'],
    ['长度', ship.dimensions?.length, 'm'],
    ['宽度', ship.dimensions?.width, 'm'],
    ['高度', ship.dimensions?.height, 'm'],
    ['载客量', ship.passengerCapacity, '人'],
    ['质量', ship.externalSpecs?.massKg, 'kg'],
  ].filter(([, value]) => hasValue(value));
  return items.map(([label, value, unit]) => `<div class="summary-item"><span>${esc(label)}</span><b>${esc(value)}${unit ? ` <small>${esc(unit)}</small>` : ''}</b></div>`).join('');
}

function defenseContent(ship) {
  const shield = ship.shields || {};
  const armor = ship.armor || {};
  let html = metrics([
    ['船体耐久', ship.health, 'HP'],
    ['护盾总量', shield.hp, 'HP'],
    ['护盾回复', shield.regen, 'HP/s'],
    ['护盾回复时间', shield.regenerationTime, '秒'],
    ['装甲耐久', armor.hp, 'HP'],
  ], 2);
  const armorDetails = armorRows(armor);
  if (armorDetails) html += subhead('装甲伤害倍率') + armorDetails;
  const resistance = shieldResistanceRows(shield.resistance);
  if (resistance) html += subhead('护盾抗性范围') + resistance;
  const resistanceMultipliers = objectRows(armor.resistanceMultipliers, damageLabels, { multiplier: true });
  if (resistanceMultipliers) html += subhead('装甲抗性倍率') + resistanceMultipliers;
  return html;
}

function flightContent(ship) {
  const flight = ship.flight || {};
  let html = metrics([
    ['SCM 速度', flight.scmSpeed, 'm/s'],
    ['最大速度', flight.maxSpeed, 'm/s'],
    ['前向加力', flight.boostForward, 'm/s'],
    ['后向加力', flight.boostBackward, 'm/s'],
  ], 2);
  const turns = [
    ['俯仰速率', flight.pitch], ['偏航速率', flight.yaw], ['滚转速率', flight.roll],
  ].filter(([, value]) => hasValue(value)).map(([label, value]) => `<span>${esc(label)} <b>${esc(fmt(value))} °/s</b></span>`).join('');
  if (turns) html += `<div class="turn-row">${turns}</div>`;
  const acceleration = objectRows(flight.acceleration, vectorLabels, { unit: 'm/s²' });
  if (acceleration) html += subhead('推进加速度') + acceleration;
  return html;
}

function propulsionContent(ship) {
  const propulsion = ship.propulsion || {};
  const quantum = ship.quantum || {};
  let html = subhead('氢燃料与推进');
  html += metrics([
    ['氢燃料容量', numberValue(propulsion.fuelCapacity) === null ? null : propulsion.fuelCapacity / 1000, 'SCU'],
    ['进气补充率', propulsion.fuelIntakeRate, 'L/s'],
    ['机动推进续航', propulsion.maneuveringTimeTillEmpty, '秒'],
  ], 2);
  const consumption = objectRows(propulsion.fuelUsage, vectorLabels, { unit: 'L/s' });
  if (consumption) html += subhead('燃料消耗') + consumption;
  const thrustValues = Object.fromEntries(Object.entries(propulsion.thrustCapacity || {}).map(([key, value]) => [key, numberValue(value) === null ? value : value / 1_000_000]));
  const thrust = objectRows(thrustValues, vectorLabels, { unit: 'MN' });
  if (thrust) html += subhead('推力') + thrust;
  html += subhead('量子旅行');
  html += metrics([
    ['量子燃料容量', numberValue(quantum.fuelCapacity) === null ? null : quantum.fuelCapacity / 1000, 'SCU'],
    ['量子航程', numberValue(quantum.range) === null ? null : quantum.range / 1_000_000_000, 'Gm'],
    ['量子速度', numberValue(quantum.speed) === null ? null : quantum.speed / 1_000_000, 'Mm/s'],
    ['预热时间', quantum.spoolTime, '秒'],
    ['标准航线时间', quantum.routeTime, '秒'],
    ['标准航线耗油', numberValue(quantum.routeFuel) === null ? null : quantum.routeFuel / 1000, 'SCU'],
  ], 2);
  return html;
}

function equipmentContent(ship) {
  const rows = ship.equipment || [];
  const profiles = ship._profiles || [];
  const profileSelect = profiles.length > 1
    ? `<label class="ship-profile-picker"><span>数据配置</span><select id="ship-profile-select" aria-label="切换舰船数据配置">${profiles.map((profile) => `<option value="${esc(profile.id)}"${profile.id === ship._activeProfileId ? ' selected' : ''}>${esc(profile._profileLabel)}</option>`).join('')}</select></label>`
    : '';
  if (!rows.length) return `${profileSelect}<div class="ship-no-data">数据库未提供默认装配数据</div>`;
  const categories = [
    { title: '舰船系统', types: ['Power Plant', 'Cooler', 'Cooler Controller', 'Flight Controller', 'Main Thruster', 'Manneuver Thruster', 'Fuel Tank', 'External Fuel Tank', 'Fuel Intake', 'Quantum Drive', 'Quantum Fuel Tank', 'Radar', 'Comms Controller', 'Life Support Generator', 'Light Controller', 'Energy Controller'] },
    { title: '防护系统', types: ['Armor', 'Shield', 'Shield Controller', 'Weapon Defensive'] },
    { title: '武器与挂载', types: ['Bomb Launcher', 'EMP', 'Missile Controller', 'Missile Launcher', 'Quantum Interdiction Generator', 'Salvage Filler Station', 'Tool Arm', 'Tractor Beam', 'Turret', 'Turret Base', 'Utility Turret', 'Weapon Controller', 'Weapon Gun', 'Weapon Mount'] },
    { title: '舱体与功能', types: ['Attached Part', 'Cargo', 'Container', 'Control Panel', 'Display', 'Docking Animator', 'Docking Collar', 'Door', 'Door Controller', 'Flair_Floor', 'Misc', 'Module', 'Paints', 'Relay', 'Seat', 'Seat Access', 'Seat Dashboard', 'Self Destruct', 'Target Selector', 'Usable'] },
  ];
  const categoryByType = new Map(categories.flatMap((category) => category.types.map((type) => [type, category.title])));
  const grouped = new Map(categories.map((category) => [category.title, []]));
  rows.forEach((item) => {
    const category = categoryByType.get(item.type) || '舱体与功能';
    grouped.get(category).push(item);
  });
  const equipmentRow = (item) => {
    const type = item.typeZh || item.type || '部件';
    const name = item.nameZh && item.nameZh !== item.name ? item.nameZh : (/^[A-Z0-9._/-]+$/.test(item.name || '') ? '' : item.name);
    const maker = item.makerZh || item.maker;
    const detail = [name, maker].filter(Boolean).join(' · ');
    const size = hasValue(item.size) ? `S${fmt(item.size, 0)}` : '';
    return `<div class="equipment-row"><span class="equipment-icon">${esc(typeIcons[type] || '◇')}</span><span><b>${esc(type)}${size ? ` · ${esc(size)}` : ''}</b>${detail ? `<small>${esc(detail)}</small>` : ''}</span><em>×${esc(fmt(item.count || 1, 0))}</em></div>`;
  };
  const categoryHtml = categories.map(({ title }) => {
    const items = grouped.get(title);
    if (!items.length) return '';
    items.sort((a, b) => {
      const typeOrder = String(a.typeZh || a.type || '').localeCompare(String(b.typeZh || b.type || ''), 'zh-CN');
      if (typeOrder) return typeOrder;
      const sizeOrder = (numberValue(a.size) ?? 0) - (numberValue(b.size) ?? 0);
      return sizeOrder || String(a.nameZh || a.name || '').localeCompare(String(b.nameZh || b.name || ''), 'zh-CN');
    });
    return `<section class="equipment-category"><h4>${esc(title)}<span>${items.length} 项</span></h4><div class="equipment-list">${items.map(equipmentRow).join('')}</div></section>`;
  }).join('');
  return `${profileSelect}<div class="equipment-categories">${categoryHtml}</div>`;
}

function weaponContent(ship) {
  const weaponry = ship.weaponry || {};
  let html = metrics([
    ['总爆发伤害', weaponry.alpha, '伤害'],
    ['总持续伤害', weaponry.sustainedDps, 'DPS'],
    ['总 DPS', weaponry.dps, 'DPS'],
    ['导弹数量', weaponry.missiles, '枚'],
    ['导弹总伤害', weaponry.missileDamage, '伤害'],
  ], 4);
  const weapons = weaponry.weapons || [];
  if (weapons.length) {
    const groups = new Map();
    for (const weapon of weapons) {
      const key = weapon.name || weapon.nameZh || '未命名武器';
      const row = groups.get(key) || { ...weapon, count: 0 };
      row.count++;
      groups.set(key, row);
    }
    html += `<div class="data-rows weapon-list">${[...groups.values()].map((weapon) => {
      const localizedName = weapon.nameZh || weapon.name;
      const details = [localizedName, hasValue(weapon.dps) ? `DPS ${fmt(weapon.dps)}` : '', hasValue(weapon.alpha) ? `单发 ${fmt(weapon.alpha)}` : ''].filter(Boolean).join(' · ');
      return `<div class="data-row"><span>${esc(details || '武器')}</span><strong>×${fmt(weapon.count, 0)}</strong></div>`;
    }).join('')}</div>`;
  }
  return html || '<div class="ship-no-data">数据库未提供武器数据</div>';
}

function insuranceContent(ship) {
  const insurance = ship.insurance || {};
  const html = metrics([
    ['标准索赔', insurance.standardClaimTime, '分钟'],
    ['加急索赔', insurance.expeditedClaimTime, '分钟'],
    ['加急费用', insurance.expeditedCost, 'aUEC'],
  ], 3);
  return html || '<div class="ship-no-data">数据库未提供保险索赔数据</div>';
}

function renderShip(hull) {
  const profiles = hull._profiles || [hull];
  const ship = profiles.find((profile) => profile.id === hull._activeProfileId) || hull;
  ship._profiles = profiles;
  ship._activeProfileId = ship.id;
  $('#ship-title').innerHTML = `${esc(compactZh(ship.nameZh || ship.displayName || ship.name))} <span>${esc(ship.displayName || ship.name)}</span>`;
  const vehicleType = ship.vehicleCategory === 'ground' ? '地面载具' : '星际舰船';
  $('#ship-subtitle').textContent = [vehicleType, ship.careerZh, ship.roleZh].filter(Boolean).join(' · ') || '舰船性能与默认装配';
  const tags = [];
  tags.push(`<span>类别 <b>${vehicleType}</b></span>`);
  if (ship.manufacturerCode) tags.push(`<span>制造商 <b>${esc(ship.manufacturerCode)}</b></span>`);
  if (hasValue(ship.size)) tags.push(`<span>尺寸 <b>S${esc(fmt(ship.size, 0))}</b></span>`);
  else if (ship.sizeClassZh || ship.sizeClass) tags.push(`<span>尺寸 <b>${esc(ship.sizeClassZh || ship.sizeClass)}</b></span>`);
  if (hasValue(ship.cargoScu)) tags.push(`<span>货舱 <b>${esc(fmt(ship.cargoScu, 0))} SCU</b></span>`);
  $('#ship-tags').innerHTML = tags.join('');
  $('#ship-summary').innerHTML = summary(ship);

  const externalSpecs = ship.dataSource?.kind === 'supplemental'
    ? dataSection('外部补充资料', metrics([
      ['生产状态', ship.externalSpecs?.productionStateZh || ship.externalSpecs?.productionState || null, ''],
    ], 1) + (ship.externalSpecs?.productionStateNoteZh || ship.externalSpecs?.productionStateNote
      ? `<p class="ship-source-detail">${esc(ship.externalSpecs.productionStateNoteZh || ship.externalSpecs.productionStateNote)}</p>` : ''))
    : '';
  $('#ship-left').innerHTML = group('船体与作战', [
    externalSpecs,
    dataSection('船体与防护', defenseContent(ship)),
    dataSection('武器效能', weaponContent(ship)),
  ].join(''), 'ship-combat-group');
  $('#ship-right').innerHTML = group('推进与航行', [
    propulsionContent(ship),
    dataSection('航行与机动', flightContent(ship)),
  ].join(''), 'ship-mobility-group');
  $('#ship-bottom').innerHTML = group(profiles.length > 1 ? '默认装配与数据配置' : '默认装配', equipmentContent(ship), 'equipment-group');
  $('#ship-footer-data').innerHTML = group('保险索赔', insuranceContent(ship), 'insurance-group');
  const status = $('#model-triangles');
  status.hidden = !ship.model;
  status.textContent = ship.model ? `${fmt(ship.model.triangles, 0)} 面` : '';
  if (ship.dataSource?.kind === 'supplemental') {
    const official = (ship.dataSource.official || []).map((url, index) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">官方资料${index + 1}</a>`).join(' · ');
    $('#ship-source-note').innerHTML = `补充资料：<a href="${esc(ship.dataSource.url)}" target="_blank" rel="noopener noreferrer">Star Citizen Wiki</a>${official ? ` · ${official}` : ''}。只展示来源明确列出的字段，未提供的性能数据不推算。模型关联采用项目本地官方 CTM。`;
  } else {
    $('#ship-source-note').innerHTML = `数据：<a href="https://github.com/StarCitizenWiki/scunpacked-data/blob/master/ships.json" target="_blank" rel="noopener noreferrer">SCUnpacked</a> 静态舰船库 · ${fmt(hull._totalCount, 0)} 个条目　|　单位：耐久 HP、伤害值、燃料容量 SCU、消耗 L/s、速度 m/s、推力 MN、加速度 m/s²、索赔分钟。模型为项目本地官方 CTM 灰模；缺失数据不推算，数据库未提供游戏内售价与租赁价。`;
  }
  loadShipModel(ship);
}

function stableSerialize(value) {
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
  if (!value || typeof value !== 'object') return JSON.stringify(value);
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableSerialize(value[key])}`).join(',')}}`;
}

function sourceVariantPenalty(ship) {
  return (String(ship.className || '').match(/_(?:Tier_\d+|Display|TEMP(?:_|$)|Boarded(?:_|$)|TSG(?:_|$)|FW_\d+|BIS\d*|GS(?:_|$)|Collector(?:_|$)|Plat(?:_|$))/gi) || []).length;
}

function recordCompleteness(ship) {
  let count = 0;
  const visit = (value) => {
    if (value === null || value === undefined || value === '') return;
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (typeof value === 'object') { Object.values(value).forEach(visit); return; }
    count++;
  };
  for (const [key, value] of Object.entries(ship)) {
    if (!['_profiles', '_activeProfileId', '_profileLabel', 'id', 'className', 'model'].includes(key)) visit(value);
  }
  return count;
}

function profileLabel(ship, index, canonical) {
  const className = String(ship.className || '');
  const tier = className.match(/_Tier_(\d+)$/i);
  if (tier) return `医疗模块 Tier ${tier[1]}`;
  if (/_TEMP_Cargo$/i.test(className)) return '货运模块配置';
  if (/_TEMP_Medical$/i.test(className)) return '医疗模块配置';
  if (/_TEMP_LaserRepeater$/i.test(className)) return '激光速射炮配置';
  if (/_TEMP_Cos([A-Z])$/i.test(className)) return `涂装配置 ${className.match(/_TEMP_Cos([A-Z])$/i)[1]}`;
  if (/_BIS(\d+)$/i.test(className)) return `BIS ${className.match(/_BIS(\d+)$/i)[1]} 特别版`;
  if (/_GS$/i.test(className)) return 'Gold Standard 数据';
  if (/_Collector_Military$/i.test(className)) return 'Collector 军用配置';
  if (/_Collector_Indust(?:rial)?$/i.test(className)) return 'Collector 工业配置';
  if (/_Exec_Military$/i.test(className)) return '行政版 · 军用配置';
  if (/_Exec_StealthIndustrial$/i.test(className)) return '行政版 · 隐身工业配置';
  if (/_Exec_Stealth$/i.test(className)) return '行政版 · 隐身配置';
  if (/_Boarded_ShatteredBlade$/i.test(className)) return '任务状态 · Shattered Blade';
  if (/_Boarded$/i.test(className)) return '任务状态 · 已登舰';
  if (/_TSG$/i.test(className)) return 'TSG 数据配置';
  if (/_FW_(\d+)$/i.test(className)) return `活动数据配置 · ${className.match(/_FW_(\d+)$/i)[1]}`;
  if (/_Plat$/i.test(className)) return '白金版配置';
  if (/_BALLISTIC$/i.test(className)) return '弹道配置';
  if (/_Display$/i.test(className)) return '展示数据配置';
  if (ship.id === canonical.id) return '标准配置';
  return `其他配置 ${index + 1}`;
}

function groupShipRecords(records) {
  const groups = new Map();
  for (const ship of records) {
    const modelIdentity = ship.model?.key || ship.model?.url
      || `no-model:${ship.size ?? ''}:${ship.dimensions?.length ?? ''}:${ship.dimensions?.width ?? ''}:${ship.dimensions?.height ?? ''}`;
    const key = [ship.vehicleCategory || 'ship', ship.manufacturerCode || ship.manufacturer || '', ship.displayName || ship.nameZh || ship.name, modelIdentity]
      .map((value) => String(value || '').trim().toLocaleLowerCase('en-US')).join('|');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(ship);
  }
  const hulls = [];
  for (const entries of groups.values()) {
    const ranked = [...entries].sort((a, b) => sourceVariantPenalty(a) - sourceVariantPenalty(b)
      || recordCompleteness(b) - recordCompleteness(a)
      || (Number(b.className.match(/_Tier_(\d+)$/i)?.[1]) || 0) - (Number(a.className.match(/_Tier_(\d+)$/i)?.[1]) || 0)
      || String(a.className || '').localeCompare(String(b.className || '')));
    const profileMap = new Map();
    for (const entry of ranked) {
      const profile = { ...entry };
      for (const key of ['id', 'className', 'model', 'name', 'displayName', 'nameZh', 'manufacturer', 'manufacturerZh', 'manufacturerCode']) delete profile[key];
      const signature = stableSerialize(profile);
      if (!profileMap.has(signature)) profileMap.set(signature, entry);
    }
    const profiles = [...profileMap.values()];
    const canonical = ranked[0];
    profiles.sort((a, b) => a.id === canonical.id ? -1 : b.id === canonical.id ? 1
      : String(a.className || '').localeCompare(String(b.className || '')));
    profiles.forEach((profile) => { profile.model = canonical.model; });
    const hull = { ...canonical, _profiles: profiles, _activeProfileId: canonical.id };
    profiles.forEach((profile, index) => { profile._profileLabel = profileLabel(profile, index, canonical); });
    hull._profiles = profiles;
    hull._totalCount = 0;
    hulls.push(hull);
  }
  return hulls;
}

function readGlb(buffer, T) {
  const view = new DataView(buffer);
  if (buffer.byteLength < 28 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== buffer.byteLength) {
    throw new Error('GLB 文件校验失败');
  }
  let json;
  let binaryOffset;
  let offset = 12;
  while (offset + 8 <= buffer.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    offset += 8;
    if (offset + length > buffer.byteLength) throw new Error('GLB 数据不完整');
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, offset, length)));
    if (type === 0x004e4942) binaryOffset = offset;
    offset += length;
  }
  const primitive = json?.meshes?.[0]?.primitives?.[0];
  const positions = json?.accessors?.[primitive?.attributes?.POSITION];
  const indices = json?.accessors?.[primitive?.indices];
  if (binaryOffset === undefined || positions?.componentType !== 5126 || positions.type !== 'VEC3' || !indices || indices.type !== 'SCALAR') {
    throw new Error('此模型网格格式暂不支持');
  }
  function readAccessor(accessor, components, float) {
    const bufferView = json.bufferViews[accessor.bufferView];
    const start = binaryOffset + (bufferView.byteOffset || 0) + (accessor.byteOffset || 0);
    const count = accessor.count * components;
    const bytes = accessor.componentType === 5123 ? 2 : 4;
    if (!Number.isSafeInteger(count) || count > 2_000_000 || start + count * bytes > buffer.byteLength) throw new Error('网格数据超出范围');
    const output = float ? new Float32Array(count) : new Uint32Array(count);
    for (let i = 0; i < count; i++) {
      const address = start + i * bytes;
      output[i] = float ? view.getFloat32(address, true) : bytes === 2 ? view.getUint16(address, true) : view.getUint32(address, true);
    }
    return output;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(readAccessor(positions, 3, true), 3));
  geometry.setIndex(new T.BufferAttribute(readAccessor(indices, 1, false), 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

let modelToken = 0;
let modelView = null;
let modelController = null;
let canvas = $('#ship-canvas');

function replaceCanvas() {
  const next = canvas.cloneNode(false);
  canvas.replaceWith(next);
  canvas = next;
  return canvas;
}

function destroyModelView() {
  modelToken++;
  modelController?.abort();
  modelController = null;
  modelView?.dispose();
  modelView = null;
  const freshCanvas = replaceCanvas();
  freshCanvas.hidden = true;
}

function setModelControls(visible) {
  $('#stage-controls').hidden = !visible;
  $('#model-state').hidden = !visible;
  $('#ship-empty-model').hidden = visible;
  $('#model-triangles').hidden = !visible;
}

async function loadShipModel(ship) {
  if (ship.model?.url && modelView?.url === ship.model.url) {
    $('#ship-canvas').hidden = false;
    $('#stage-controls').hidden = false;
    $('#model-state').hidden = true;
    $('#ship-empty-model').hidden = true;
    $('#model-triangles').hidden = false;
    return;
  }
  destroyModelView();
  if (!ship.model?.url) {
    setModelControls(false);
    $('#ship-empty-model').textContent = '';
    return;
  }
  const token = modelToken;
  const controller = new AbortController();
  modelController = controller;
  const canvasElement = canvas;
  canvasElement.hidden = false;
  setModelControls(true);
  $('#model-state').innerHTML = '<i></i>正在载入本地模型';
  $('#model-state').classList.remove('error');
  try {
    if (!window.THREE) throw new Error('3D 引擎未载入');
    const url = new URL(ship.model.url, location.origin);
    if (url.origin !== location.origin || !/^\/货舱数据\/models\/[a-f0-9]{24}\.glb$/.test(decodeURIComponent(url.pathname))) {
      throw new Error('模型地址无效');
    }
    if (ship.model.revision) url.searchParams.set('v', ship.model.revision);
    const cacheKey = `model:${url.pathname}${url.search}`;
    let buffer = await readLocalResource(cacheKey);
    const fromLocalCache = buffer instanceof ArrayBuffer && buffer.byteLength >= 28;
    if (!fromLocalCache) {
      $('#model-state').innerHTML = '<i></i>正在载入模型并写入本机缓存';
      const response = await fetch(url.href, { cache: 'force-cache', signal: controller.signal });
      if (!response.ok) throw new Error(`模型读取失败（HTTP ${response.status}）`);
      buffer = await response.arrayBuffer();
    } else {
      $('#model-state').innerHTML = '<i></i>正在读取本机缓存模型';
    }
    const geometry = readGlb(buffer, window.THREE);
    if (token !== modelToken) { geometry.dispose(); return; }
    if (!fromLocalCache) await writeLocalResource(cacheKey, buffer);

    const T = window.THREE;
    const renderer = new T.WebGLRenderer({ canvas: canvasElement, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);
    const scene = new T.Scene();
    scene.add(new T.AmbientLight(0xffffff, 0.82));
    const keyLight = new T.DirectionalLight(0xe8f5ff, 1.5);
    keyLight.position.set(-4, 6, 7);
    scene.add(keyLight);
    const fillLight = new T.DirectionalLight(0x5bb9d0, 0.72);
    fillLight.position.set(5, 1, -5);
    scene.add(fillLight);
    const camera = new T.PerspectiveCamera(40, 1, 0.01, 1_000_000);
    const root = new T.Group();
    scene.add(root);
    const calibration = ship.model.calibration;
    const calibrated = new T.Group();
    if (calibration && Number.isFinite(calibration.scale) && Array.isArray(calibration.rotation) && Array.isArray(calibration.position)) {
      calibrated.position.set(...calibration.position);
      calibrated.rotation.set(...calibration.rotation.map((value) => value * Math.PI / 180), 'XYZ');
      calibrated.scale.setScalar(calibration.scale);
    }
    const material = new T.MeshPhongMaterial({ color: 0x9aabb1, specular: 0x536b73, shininess: 26, flatShading: true, side: T.DoubleSide });
    calibrated.add(new T.Mesh(geometry, material));
    const edges = new T.EdgesGeometry(geometry, 37);
    calibrated.add(new T.LineSegments(edges, new T.LineBasicMaterial({ color: 0x69c6d6, transparent: true, opacity: 0.15, depthWrite: false })));
    const orientation = new T.Group();
    orientation.add(calibrated);
    const calibratedBounds = new T.Box3().setFromObject(calibrated);
    const calibratedSize = calibratedBounds.getSize(new T.Vector3());
    const longAxis = ['x', 'y', 'z'].reduce((best, axis) =>
      calibratedSize[axis] > calibratedSize[best] ? axis : best, 'x');
    const isGroundVehicle = ship.vehicleCategory === 'ground';
    // Align the hull's longest axis to the horizontal viewing plane. CTM meshes
    // use different local forward axes, while the standard root transform
    // turns local Y into the horizontal Z axis used by the reference view.
    // Ground CTMs already use an upright vehicle frame. Applying the spacecraft
    // Z-up conversion (and the ship-axis heuristic) tips them onto their side.
    if (!isGroundVehicle && longAxis === 'x') orientation.rotation.z = Math.PI / 2;
    else if (!isGroundVehicle && longAxis === 'z') orientation.rotation.x = -Math.PI / 2;
    root.add(orientation);
    root.rotation.x = isGroundVehicle ? 0 : -Math.PI / 2;

    const bounds = new T.Box3().setFromObject(root);
    const center = bounds.getCenter(new T.Vector3());
    const size = bounds.getSize(new T.Vector3());
    const target = center.clone();
    let yaw = 1.45;
    let pitch = 0.2;
    let zoom = 1;
    let frame = 0;
    let fitDistance = 7;
    let drag = null;
    const homeYaw = yaw;
    const homePitch = pitch;
    const homeTarget = target.clone();
    function schedule() { if (!frame) frame = requestAnimationFrame(draw); }
    function draw() {
      frame = 0;
      const width = $('#model-stage').clientWidth;
      const height = $('#model-stage').clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const distance = fitDistance / zoom;
      const horizontal = Math.cos(pitch) * distance;
      camera.position.set(target.x + Math.sin(yaw) * horizontal, target.y + Math.sin(pitch) * distance, target.z + Math.cos(yaw) * horizontal);
      camera.up.set(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch));
      camera.lookAt(target);
      renderer.render(scene, camera);
    }
    function setZoom(value) {
      zoom = Math.max(0.55, Math.min(3.2, value));
      $('#zoom-label').textContent = `${Math.round(zoom * 100)}%`;
      schedule();
    }
    function pan(dx, dy) {
      camera.updateMatrixWorld();
      const distance = camera.position.distanceTo(target);
      const scale = 2 * distance * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, $('#model-stage').clientHeight);
      target.addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), -dx * scale);
      target.addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), dy * scale);
    }
    function resizeFit() {
      const halfVertical = camera.fov * Math.PI / 360;
      const halfHorizontal = Math.atan(Math.tan(halfVertical) * ($('#model-stage').clientWidth / Math.max(1, $('#model-stage').clientHeight)));
      fitDistance = (size.length() / 2) / Math.sin(Math.min(halfVertical, halfHorizontal)) * 0.82;
      schedule();
    }
    const onPointerDown = (event) => {
      if (event.button !== 0 && event.button !== 2) return;
      event.preventDefault();
      canvasElement.setPointerCapture(event.pointerId);
      drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, pan: event.button === 2 || event.shiftKey };
    };
    const onPointerMove = (event) => {
      if (!drag || drag.pointerId !== event.pointerId) return;
      event.preventDefault();
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      drag.x = event.clientX;
      drag.y = event.clientY;
      if (drag.pan) pan(dx, dy);
      else {
        yaw -= dx * 0.008;
        pitch += dy * 0.006;
      }
      schedule();
    };
    const clearDrag = () => { drag = null; };
    const onWheel = (event) => { event.preventDefault(); setZoom(zoom * Math.exp(-event.deltaY * 0.0012)); };
    const prevent = (event) => event.preventDefault();
    canvasElement.addEventListener('pointerdown', onPointerDown);
    canvasElement.addEventListener('pointermove', onPointerMove);
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvasElement.addEventListener(name, clearDrag);
    canvasElement.addEventListener('wheel', onWheel, { passive: false });
    for (const name of ['contextmenu', 'auxclick', 'dragstart', 'gesturestart', 'gesturechange', 'gestureend']) canvasElement.addEventListener(name, prevent, { passive: false });
    const resizeObserver = new ResizeObserver(resizeFit);
    resizeObserver.observe($('#model-stage'));
    resizeFit();
    $('#zoom-in').onclick = () => setZoom(zoom * 1.15);
    $('#zoom-out').onclick = () => setZoom(zoom / 1.15);
    $('#reset-view').onclick = () => { yaw = homeYaw; pitch = homePitch; target.copy(homeTarget); setZoom(1); };
    modelView = {
      url: ship.model.url,
      dispose() {
        if (frame) cancelAnimationFrame(frame);
        resizeObserver.disconnect();
        canvasElement.removeEventListener('pointerdown', onPointerDown);
        canvasElement.removeEventListener('pointermove', onPointerMove);
        canvasElement.removeEventListener('wheel', onWheel);
        for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvasElement.removeEventListener(name, clearDrag);
        for (const name of ['contextmenu', 'auxclick', 'dragstart', 'gesturestart', 'gesturechange', 'gestureend']) canvasElement.removeEventListener(name, prevent);
        geometry.dispose();
        edges.dispose();
        material.dispose();
        renderer.dispose();
      },
    };
    $('#model-state').hidden = true;
  } catch (error) {
    if (token !== modelToken) return;
    if (error?.name === 'AbortError') return;
    console.error('舰船模型载入失败', error);
    $('#model-state').textContent = `模型载入失败 · ${error.message}`;
    $('#model-state').classList.add('error');
  } finally {
    if (modelController === controller) modelController = null;
  }
}

async function init() {
  const page = $('.page');
  const loadingHost = $('#ship-entry-loading');
  const introLoader = createMissionLoader('正在建立舰船数据库连接', '正在读取舰船档案并准备查询界面…', false, {
    minDurationMs: 5000,
    minimumDurationMs: 5000,
  });
  loadingHost.replaceChildren(introLoader.element);
  let introFinished = false;
  async function finishIntro(success = true) {
    if (introFinished) return;
    introFinished = true;
    introLoader.update(
      success ? '舰船数据已就绪 · 正在完成扫描' : '舰船档案连接未完成',
      success ? '即将打开舰船查询与三维预览…' : '正在整理错误信息…',
    );
    await introLoader.finish();
    introLoader.cancel();
    loadingHost.hidden = true;
    page.hidden = false;
  }

  const input = $('#ship-search');
  const results = $('#ship-picker-results');
  const empty = $('#empty-search');
  const content = $('#ship-content');
  const status = $('#ship-data-status');
  const filterStatus = $('#ship-filter-status');
  const listToggle = $('#toggle-ship-list');
  const filters = {
    category: $('#filter-category'),
    manufacturer: $('#filter-manufacturer'),
    size: $('#filter-size'),
    career: $('#filter-career'),
    role: $('#filter-role'),
  };
  const sortSelect = $('#sort-ships');
  let ships = [];
  let filtered = [];
  let activeIndex = -1;
  let listOpen = false;
  let selectedHull = null;

  function sizeFilterKey(ship) {
    if (hasValue(ship.size)) return `size:${ship.size}`;
    if (ship.sizeClass) return `class:${ship.sizeClass}`;
    return '';
  }

  function searchableValues(ship) {
    return [ship.nameZh, ship.displayName, ship.name, ship.manufacturerZh, ship.manufacturer,
      ship.manufacturerCode, ship.careerZh, ship.roleZh, ship.sizeClassZh, ship.sizeClass,
      ship.externalSpecs?.productionStateZh, ship.externalSpecs?.productionState,
      ship.vehicleCategory === 'ground' ? '地面载具' : '星际舰船'];
  }

  function fillFilter(select, values, labelForValue = (value) => value) {
    const options = [...new Set(values.filter((value) => value !== null && value !== undefined && value !== ''))]
      .sort((a, b) => String(a).localeCompare(String(b), 'zh-CN', { numeric: true }));
    select.insertAdjacentHTML('beforeend', options.map((value) => `<option value="${esc(value)}">${esc(labelForValue(value))}</option>`).join(''));
  }

  function matchesFilters(ship) {
    return (!filters.category.value || (ship.vehicleCategory || 'ship') === filters.category.value)
      && (!filters.manufacturer.value || ship.manufacturer === filters.manufacturer.value)
      && (!filters.size.value || sizeFilterKey(ship) === filters.size.value)
      && (!filters.career.value || ship.careerZh === filters.career.value)
      && (!filters.role.value || ship.roleZh === filters.role.value);
  }

  const compareName = (a, b) => String(a.nameZh || a.displayName || a.name || '').localeCompare(
    String(b.nameZh || b.displayName || b.name || ''), 'zh-CN', { numeric: true, sensitivity: 'base' },
  );

  function sortShips(items) {
    const sorted = [...items];
    switch (sortSelect.value) {
      case 'manufacturer':
        sorted.sort((a, b) => String(a.manufacturerZh || a.manufacturer || '').localeCompare(
          String(b.manufacturerZh || b.manufacturer || ''), 'zh-CN', { numeric: true, sensitivity: 'base' },
        ) || compareName(a, b));
        break;
      case 'size':
        sorted.sort((a, b) => (numberValue(a.size) ?? Number.MAX_SAFE_INTEGER)
          - (numberValue(b.size) ?? Number.MAX_SAFE_INTEGER) || compareName(a, b));
        break;
      case 'cargo':
        sorted.sort((a, b) => (numberValue(b.cargoScu) ?? -1) - (numberValue(a.cargoScu) ?? -1) || compareName(a, b));
        break;
      case 'model':
        sorted.sort((a, b) => Number(Boolean(b.model)) - Number(Boolean(a.model)) || compareName(a, b));
        break;
      default:
        sorted.sort(compareName);
    }
    return sorted;
  }

  function updatePickerState() {
    const activeFilters = Object.values(filters).some((select) => select.value);
    const query = input.value.trim().toLocaleLowerCase('zh-CN');
    const count = ships.filter((ship) => {
      if (!matchesFilters(ship)) return false;
      if (!query) return true;
      return searchableValues(ship)
        .some((value) => String(value || '').toLocaleLowerCase('zh-CN').includes(query));
    }).length;
    filterStatus.textContent = activeFilters || query
      ? `符合筛选条件 ${fmt(count, 0)} / ${fmt(ships.length, 0)} 项`
      : `共 ${fmt(ships.length, 0)} 项 · 点击选择舰船或载具查看完整列表`;
    return { activeFilters, query, count };
  }

  function showResults() {
    const { query } = updatePickerState();
    if (!query && !listOpen && document.activeElement !== input) {
      results.hidden = true;
      results.replaceChildren();
      listToggle.setAttribute('aria-expanded', 'false');
      return;
    }
    filtered = sortShips(ships.filter((ship) => {
      if (!matchesFilters(ship)) return false;
      return !query || searchableValues(ship)
        .some((value) => String(value || '').toLocaleLowerCase('zh-CN').includes(query));
    }));
    activeIndex = filtered.length ? 0 : -1;
    results.innerHTML = filtered.length ? filtered.map((ship, index) => {
      const categoryLabel = ship.vehicleCategory === 'ground' ? '地面载具' : '星际舰船';
      const details = [categoryLabel, ship.manufacturerZh || ship.manufacturer].filter(Boolean).join(' · ');
      return `<button type="button" class="ship-picker-option${index === activeIndex ? ' active' : ''}" role="option" aria-selected="${index === activeIndex}" data-index="${index}"><b>${esc(ship.nameZh || ship.displayName || ship.name)}</b><small>${esc(ship.displayName || ship.name)}${details ? ` · ${esc(details)}` : ''}</small><em>${ship._profiles?.length > 1 ? `${ship._profiles.length} 项配置` : ship.model ? '有模型' : '暂无模型'}</em></button>`;
    }).join('')
      + `<div class="ship-picker-status">${fmt(filtered.length, 0)} 个条目 · 同型号数据配置收在详情内</div>`
      : '<div class="ship-picker-status">没有匹配的舰船或载具</div>';
    results.hidden = false;
    listToggle.setAttribute('aria-expanded', 'true');
  }

  function selectShip(ship) {
    if (!ship) return;
    selectedHull = ship;
    if (!ship._activeProfileId) ship._activeProfileId = ship.id;
    results.hidden = true;
    results.replaceChildren();
    listOpen = false;
    listToggle.setAttribute('aria-expanded', 'false');
    input.value = '';
    input.placeholder = `${ship.nameZh || ship.displayName || ship.name} · 搜索其他条目`;
    empty.classList.remove('show');
    content.classList.remove('hidden');
    renderShip(ship);
  }

  input.addEventListener('input', showResults);
  input.addEventListener('focus', showResults);
  listToggle.addEventListener('click', () => {
    listOpen = !listOpen;
    if (listOpen) input.focus();
    else input.blur();
    showResults();
  });
  Object.values(filters).forEach((select) => select.addEventListener('change', () => {
    listOpen = true;
    showResults();
  }));
  sortSelect.addEventListener('change', () => {
    listOpen = true;
    showResults();
  });
  input.addEventListener('keydown', (event) => {
    if (results.hidden) return;
    const shownCount = filtered.length;
    if (!shownCount && event.key !== 'Escape') return;
    if (event.key === 'Escape') { results.hidden = true; listOpen = false; listToggle.setAttribute('aria-expanded', 'false'); return; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      activeIndex = (activeIndex + delta + shownCount) % shownCount;
      results.querySelectorAll('.ship-picker-option').forEach((button, index) => {
        button.classList.toggle('active', index === activeIndex);
        button.setAttribute('aria-selected', index === activeIndex ? 'true' : 'false');
      });
      results.querySelector('.ship-picker-option.active')?.scrollIntoView({ block: 'nearest' });
    }
    if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault();
      selectShip(filtered[activeIndex]);
    }
  });
  results.addEventListener('click', (event) => {
    const button = event.target.closest('.ship-picker-option');
    if (button) selectShip(filtered[Number(button.dataset.index)]);
  });
  $('#ship-bottom').addEventListener('change', (event) => {
    if (event.target.id !== 'ship-profile-select' || !selectedHull) return;
    selectedHull._activeProfileId = event.target.value;
    renderShip(selectedHull);
  });
  $('#clear-search').addEventListener('click', () => { input.value = ''; listOpen = true; input.focus(); showResults(); });
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.ship-picker')) {
      results.hidden = true;
      listOpen = false;
      listToggle.setAttribute('aria-expanded', 'false');
    }
  });

  try {
    const catalogUrl = '/脚本/数据/舰船查询.json?v=ship-query-5';
    const catalogCacheKey = `catalog:${catalogUrl}`;
    let data = await readLocalResource(catalogCacheKey);
    if (!Array.isArray(data?.ships)) {
      const response = await fetch(catalogUrl, { cache: 'force-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      data = await response.json();
      if (!Array.isArray(data?.ships)) throw new Error('舰船数据格式无效');
      await writeLocalResource(catalogCacheKey, data);
    }
    const sourceShips = data.ships || [];
    ships = groupShipRecords(sourceShips);
    ships.forEach((ship) => { ship._totalCount = ships.length; });
    if (!ships.length) throw new Error('舰船数据为空');
    fillFilter(filters.manufacturer, ships.map((ship) => ship.manufacturer), (value) => {
      const ship = ships.find((entry) => entry.manufacturer === value);
      return ship?.manufacturerZh ? `${ship.manufacturerZh} · ${ship.manufacturerCode || value}` : value;
    });
    fillFilter(filters.size, ships.map(sizeFilterKey).filter(Boolean), (value) => {
      if (value.startsWith('size:')) return `S${fmt(value.slice(5), 0)}`;
      const sizeClass = value.slice(6);
      const ship = ships.find((entry) => entry.sizeClass === sizeClass);
      return ship?.sizeClassZh || sizeClass;
    });
    fillFilter(filters.career, ships.map((ship) => ship.careerZh));
    fillFilter(filters.role, ships.map((ship) => ship.roleZh));
    status.textContent = '';
    status.hidden = true;
    status.classList.remove('error');
    const initial = ships.find((ship) => /Avenger Titan/i.test(ship.displayName || ship.name))
      || ships.find((ship) => ship.model)
      || ships[0];
    await finishIntro();
    selectShip(initial);
  } catch (error) {
    await finishIntro(false);
    status.textContent = `舰船数据读取失败 · ${error.message}`;
    status.hidden = false;
    status.classList.add('error');
    empty.textContent = '舰船数据暂时无法读取，请刷新页面重试。';
    empty.classList.add('show');
    content.classList.add('hidden');
  }
}

init();
