// 从同一版本的 SCUnpacked 物品数据提取可对应的基础属性。
const finite = (value) => Number.isFinite(value) ? value : null;

function baseValue(item, key) {
  const weapon = item?.Weapon;
  const armor = item?.SuitArmor?.DamageResistance?.Physical?.Multiplier;
  const values = {
    armor_damagemitigation: [Number.isFinite(armor) && armor >= 0 && armor <= 1 ? (1 - armor) * 100 : null, '%', '物理减伤'],
    armor_temperaturemin: [item?.TemperatureResistance?.Minimum, '°C'],
    armor_temperaturemax: [item?.TemperatureResistance?.Maximum, '°C'],
    armor_radiationdissipation: [item?.RadiationResistance?.RadiationDissipationRate, 'REM/s'],
    health_maxhealth: [item?.Durability?.Health, ''],
    shield_maxhealth: [item?.Shield?.MaxShieldHealth, ''],
    itemresource_coolantgeneration: [item?.ResourceNetwork?.Generation?.Coolant, ''],
    itemresource_powergeneration: [item?.ResourceNetwork?.Generation?.Power, '点'],
    quantum_speed: [item?.QuantumDrive?.StandardJump?.DriveSpeed, 'm/s'],
    quantum_fuelrequirement: [item?.QuantumDrive?.QuantumFuelRequirement, ''],
    radar_minaimassistdistance: [item?.Radar?.AimAssist?.DistanceMinAssignment, 'm'],
    radar_maxaimassistdistance: [item?.Radar?.AimAssist?.DistanceMaxAssignment, 'm'],
    weapon_damage: [item?.MiningLaser?.PowerTransfer ?? weapon?.Damage?.AlphaTotal, item?.MiningLaser ? '' : ''],
    weapon_firerate: [weapon?.RateOfFire, 'rpm'],
    weapon_hullscraping_efficiency: [item?.SalvageModifier?.ExtractionEfficiency != null
      ? item.SalvageModifier.ExtractionEfficiency * 100 : null, '%'],
    weapon_hullscraping_radius: [item?.SalvageModifier?.RadiusMultiplier, '×'],
    weapon_hullscraping_speed: [item?.SalvageModifier?.SalvageSpeedMultiplier, '×'],
    weapon_tractor_force: [item?.TractorBeam?.MaxForce, ''],
    weapon_tractor_fullstrengthdist: [item?.TractorBeam?.FullStrengthDistance, 'm'],
    weapon_tractor_maxdist: [item?.TractorBeam?.MaxDistance, 'm'],
    weapon_tractor_maxvolume: [item?.TractorBeam?.MaxVolume, ''],
  };
  const entry = values[key];
  if (!entry || finite(entry[0]) === null) return null;
  const [value, unit, label] = entry;
  return label ? [value, unit, label] : [value, unit];
}

export function buildBlueprintBaseStats(blueprints, items, sourceSha) {
  if (!Array.isArray(blueprints) || !Array.isArray(items) || !/^[\da-f]{40}$/i.test(sourceSha)) {
    throw new Error('蓝图基础属性来源格式不正确');
  }
  const byId = new Map(items.filter((row) => row?.reference && row?.stdItem)
    .map((row) => [String(row.reference).toLowerCase(), row.stdItem]));
  const result = {};
  for (const blueprint of blueprints) {
    const id = String(blueprint?.Output?.UUID || '').toLowerCase();
    const item = byId.get(id);
    if (!item) continue;
    const keys = new Set();
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      for (const modifier of node.Modifiers || []) if (modifier?.Key) keys.add(modifier.Key);
      for (const child of node.Children || []) visit(child);
    };
    for (const tier of blueprint.Tiers || []) visit(tier.Requirements);
    const stats = {};
    for (const key of keys) {
      const value = baseValue(item, key);
      if (value) stats[key] = value;
    }
    if (Object.keys(stats).length) result[id] = { ...result[id], ...stats };
  }
  return { schemaVersion: 1, sourceSha, items: result };
}
