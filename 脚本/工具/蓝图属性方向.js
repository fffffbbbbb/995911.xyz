// 修正值按原始符号着色，属性名称不影响颜色。
export function blueprintEffectStyle(change) {
  if (!Number.isFinite(change) || Math.abs(change) < 1e-9) return 'neutral';
  return change > 0 ? 'positive' : 'negative';
}
