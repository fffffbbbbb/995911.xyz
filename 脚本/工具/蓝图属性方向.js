// 方向针对蓝图中的相对修正倍率，不能仅凭倍率随品质变化的方向推断。
const HIGHER = new Set([
  'armor_damagemitigation', 'armor_radiationdissipation', 'armor_temperaturemax',
  'health_maxhealth', 'itemresource_coolantgeneration', 'quantum_speed',
  'radar_maxaimassistdistance', 'shield_maxhealth', 'weapon_damage', 'weapon_firerate',
  'weapon_hullscraping_efficiency', 'weapon_hullscraping_radius', 'weapon_hullscraping_speed',
  'weapon_tractor_force', 'weapon_tractor_fullstrengthdist', 'weapon_tractor_maxdist', 'weapon_tractor_maxvolume',
]);

const LOWER = new Set([
  'quantum_fuelrequirement', 'weapon_recoil_kick',
  'weapon_recoil_handling', 'weapon_recoil_smoothness',
]);

export function blueprintEffectDirection(key) {
  if (HIGHER.has(key)) return 'higher';
  if (LOWER.has(key)) return 'lower';
  // 最低温度的基数可能为负，辅助距离的效果取决于区间，能量点为加法修正。
  return 'unknown';
}

export function blueprintEffectTone(key, change) {
  if (!Number.isFinite(change) || Math.abs(change) < 1e-9) return 'neutral';
  const direction = blueprintEffectDirection(key);
  if (direction === 'unknown') return 'neutral';
  return (direction === 'higher' ? change > 0 : change < 0) ? 'positive' : 'negative';
}

export function blueprintEffectHint(key) {
  const direction = blueprintEffectDirection(key);
  if (direction === 'higher') return '修正数值越高越有利';
  if (direction === 'lower') return '修正数值越低越有利';
  return '增益方向尚未确认';
}
