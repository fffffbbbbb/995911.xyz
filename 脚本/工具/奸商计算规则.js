export const TAX_BRACKETS = Object.freeze([
  { label: '≤ 3 万', rate: 0.05 },
  { label: '3–9 万', rate: 0.10 },
  { label: '9–30 万', rate: 0.20 },
  { label: '30–50 万', rate: 0.30 },
  { label: '> 50 万', rate: 0.35 },
]);

export const PRICING_MODES = Object.freeze({
  r: { currency: 'USD', multiplier: 1, label: 'Reddit' },
  f: { currency: 'USD', multiplier: 1, label: 'Facebook' },
  s: { currency: 'USD', multiplier: 1.19, label: 'Star Hangar' },
  x: { currency: 'RMB', multiplier: 1, label: '咸鱼' },
});

export function validRate(value) {
  return Number.isFinite(value) && value > 0;
}

export function calculatePricing(cost, mode, rates) {
  const rule = PRICING_MODES[mode];
  if (!rule || !Number.isFinite(cost) || cost <= 0) return null;
  if (rule.currency === 'RMB') {
    const base = cost * 1.016;
    return { currency: 'RMB', base, withdrawalPrice: null, taxBase: base };
  }
  const rawBase = cost * 1.044 + 0.3;
  const base = rawBase * rule.multiplier;
  let withdrawalPrice = null;
  if (validRate(rates?.usdHkd)) {
    const thresholdUsd = 1000 / rates.usdHkd;
    // 与机器人保持相同的两次向上取整规则。
    const fixedFeeUsd = Math.ceil(Number((3.5 / rates.usdHkd).toFixed(3)) * 100) / 100;
    withdrawalPrice = (rawBase * 1.025 + (cost < thresholdUsd ? fixedFeeUsd : 0)) * rule.multiplier;
  }
  return { currency: 'USD', base, withdrawalPrice, taxBase: withdrawalPrice };
}

export function calculateWithdrawal(amountUsd, rates) {
  if (!Number.isFinite(amountUsd) || amountUsd <= 0
      || !validRate(rates?.usdHkd) || !validRate(rates?.cnyHkd)) return null;
  const grossHkd = amountUsd * rates.usdHkd;
  const feeHkd = grossHkd < 1000 ? 3.5 : 0;
  const hkd = grossHkd * 0.975 - feeHkd;
  return { hkd, cny: hkd / rates.cnyHkd, feeHkd };
}

export function calculateTaxPrices(base, vatRate = 0) {
  if (!Number.isFinite(base) || base <= 0 || ![0, 0.01].includes(vatRate)) return [];
  return TAX_BRACKETS.map(({ label, rate }) => ({
    label, rate, effectiveRate: rate / 2, price: base / (1 - rate / 2) / (1 - vatRate),
  }));
}
