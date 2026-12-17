// 仅控制百分比颜色，保留来源数值及正负号。
const REVERSED_PERCENT_COLORS = new Set(['weapon_recoil_kick', 'quantum_fuelrequirement']);

export function blueprintEffectStyle(change, propertyKey = '') {
  if (!Number.isFinite(change) || Math.abs(change) < 1e-9) return 'neutral';
  const positive = REVERSED_PERCENT_COLORS.has(propertyKey) ? change < 0 : change > 0;
  return positive ? 'positive' : 'negative';
}
