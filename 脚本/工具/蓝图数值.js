// 保留来源中的修正方向。线性倍率与整数加法分别计算。
export function blueprintModifierAt(modifier, quality) {
  if (!Number.isFinite(quality)) return null;
  if (modifier?.value_range_type === 'fixed') return { kind: 'fixed', value: 0 };
  if (!['linear', 'linear_integer_additive'].includes(modifier?.value_range_type)) return null;
  const segments = Array.isArray(modifier?.value_segments) ? modifier.value_segments : [];
  const segment = segments.find((part) => quality >= part.quality_min && quality <= part.quality_max);
  let min, max, start, end, kind;
  if (segment) {
    min = segment.quality_min; max = segment.quality_max;
    const additive = modifier.value_range_type === 'linear_integer_additive';
    kind = additive ? 'additive' : 'multiplier';
    start = additive ? segment.additive_at_start : segment.modifier_at_start;
    end = additive ? segment.additive_at_end : segment.modifier_at_end;
  } else {
    if (segments.length || modifier?.value_range_type !== 'linear') return null;
    min = modifier.quality_range?.min; max = modifier.quality_range?.max;
    start = modifier.modifier_range?.at_min_quality; end = modifier.modifier_range?.at_max_quality;
    kind = 'multiplier';
  }
  if (![min, max, start, end].every(Number.isFinite) || max < min) return null;
  const fraction = max === min ? 0 : Math.max(0, Math.min(1, (quality - min) / (max - min)));
  const value = start + (end - start) * fraction;
  return { kind, value: kind === 'additive' ? Math.round(value) : value };
}

// 子项有时只重复属性标识，曲线定义在所属材料组上。
export function resolveBlueprintModifiers(modifiers, inherited = []) {
  return modifiers.map((modifier) => {
    if (modifier.value_range_type !== 'fixed') return modifier;
    const parent = inherited.find((entry) => {
      const same = modifier.property_uuid && entry.property_uuid
        ? modifier.property_uuid === entry.property_uuid
        : modifier.property_key && modifier.property_key === entry.property_key;
      return same && ['linear', 'linear_integer_additive'].includes(entry.value_range_type);
    });
    return parent ? { ...parent, label: modifier.label || parent.label } : modifier;
  });
}

export function combineBlueprintChanges(changes) {
  if (!changes.length || changes.some((entry) => !entry || !Number.isFinite(entry.value))) return null;
  const varying = changes.filter((entry) => entry.kind !== 'fixed');
  if (!varying.length) return { kind: 'fixed', value: 0 };
  const kind = varying[0].kind;
  if (!['multiplier', 'additive'].includes(kind) || varying.some((entry) => entry.kind !== kind)) return null;
  const sum = varying.reduce((total, entry) => total + (kind === 'multiplier' ? entry.value - 1 : entry.value), 0);
  return { kind, value: Number((kind === 'multiplier' ? sum * 100 : sum).toFixed(2)) };
}

export function blueprintModifierEndpoints(modifier) {
  const segments = Array.isArray(modifier?.value_segments) ? modifier.value_segments : [];
  const ranges = segments.length ? segments.map((part) => [part.quality_min, part.quality_max])
    : [[modifier?.quality_range?.min, modifier?.quality_range?.max]];
  if (ranges.some(([min, max]) => !Number.isFinite(min) || !Number.isFinite(max) || max < min)) return null;
  const first = blueprintModifierAt(modifier, Math.min(...ranges.map(([min]) => min)));
  const last = blueprintModifierAt(modifier, Math.max(...ranges.map(([, max]) => max)));
  return first && last && first.kind === last.kind ? [first, last] : null;
}

export function blueprintBaseChange(base, change) {
  if (!Array.isArray(base) || !Number.isFinite(base[0]) || !Number.isFinite(change?.value)
      || !['multiplier', 'additive', 'fixed'].includes(change.kind)) return null;
  const delta = change.kind === 'fixed' ? 0 : change.kind === 'multiplier' ? base[0] * change.value / 100 : change.value;
  const result = base[0] + delta;
  if (![delta, result].every(Number.isFinite)) return null;
  return { base: base[0], result, delta, unit: typeof base[1] === 'string' ? base[1] : '',
    label: typeof base[2] === 'string' ? base[2] : '' };
}

export function formatBlueprintNumber(value) {
  if (!Number.isFinite(value)) return '';
  const magnitude = Math.abs(value);
  const digits = magnitude > 0 && magnitude < 0.01 ? 10 : 2;
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: digits }).format(value);
}

export function formatBlueprintAmount(value, unit = '') {
  const number = formatBlueprintNumber(value);
  return number + (unit === '%' ? '%' : unit ? ' ' + unit : '');
}

export function formatBlueprintSigned(value, unit = '') {
  const sign = value > 1e-9 ? '+' : value < -1e-9 ? '−' : '';
  return sign + formatBlueprintAmount(Math.abs(value) < 1e-9 ? 0 : Math.abs(value), unit);
}
