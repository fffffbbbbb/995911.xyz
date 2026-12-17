import { calculatePricing, calculateTaxPrices, calculateWithdrawal, PRICING_MODES, validRate } from './奸商计算规则.js?v=merchant-2';

const RATE_SOURCE = 'https://www.bochk.com/whk/rates/exchangeRatesHKD/exchangeRatesHKD-input.action?lang=cn';
let rateRequest = null;

function loadStyles() {
  if (document.querySelector('link[data-merchant-calculator]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = '/样式/奸商计算器.css?v=merchant-1';
  link.dataset.merchantCalculator = '';
  document.head.append(link);
}

async function requestRates(refresh = false) {
  if (!rateRequest) {
    rateRequest = (async () => {
      const response = await fetch('/api/merchant-rates', { cache: refresh ? 'no-cache' : 'default' });
      if (!response.ok) throw new Error('牌价暂时不可用');
      const data = await response.json();
      const rates = {
        usdHkd: (data.usd?.sell + data.usd?.buy) / 2,
        cnyHkd: (data.cny?.sell + data.cny?.buy) / 2,
      };
      if (!validRate(rates.usdHkd) || !validRate(rates.cnyHkd)) throw new Error('牌价格式异常');
      return { ...rates, updated: data.sourceUpdatedAt, stale: response.headers.get('X-Data-Stale') === '1' };
    })().finally(() => { rateRequest = null; });
  }
  return rateRequest;
}

const money = (value, currency) => Number.isFinite(value)
  ? `${new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} ${currency}`
  : '—';
const rounded = (value, currency) => Number.isFinite(value)
  ? `${new Intl.NumberFormat('zh-CN').format(Math.ceil(value))} ${currency}` : '—';
const readNumber = (input) => input.value.trim() === '' ? NaN : Number(input.value);

export function openMerchantCalculator(container) {
  loadStyles();
  container.closest('.modal-content')?.classList.add('merchant-calc-modal');
  container.innerHTML = `
    <main class="merchant-calc">
      <header class="mc-heading">
        <div><span class="mc-kicker">TRADE · CALCULATOR</span><h2>奸商计算器</h2><p>成本定价与提现到账金额联动计算</p></div>
      </header>
      <section class="mc-rates" aria-label="汇率设置">
        <div class="mc-rates-top">
          <div><strong>结算汇率</strong> <a href="${RATE_SOURCE}" target="_blank" rel="noopener noreferrer">中银香港牌价 ↗</a></div>
          <button type="button" data-mc-refresh>刷新牌价</button>
        </div>
        <p class="mc-rate-status" data-mc-status role="status">正在读取牌价…</p>
        <label class="mc-check"><input type="checkbox" data-mc-manual> 手动输入汇率</label>
        <div class="mc-manual" data-mc-manual-fields hidden>
          <label>1 美元兑换港元<input type="number" min="0" step="any" inputmode="decimal" data-mc-usd placeholder="例如 7.80"></label>
          <label>1 人民币兑换港元<input type="number" min="0" step="any" inputmode="decimal" data-mc-cny placeholder="例如 1.08"></label>
        </div>
      </section>
      <div class="mc-columns">
        <section class="mc-panel">
          <h3><span>01</span> 成本定价</h3>
          <label>定价平台<select data-mc-mode></select></label>
          <label><span data-mc-cost-label>成本（USD）</span><input type="number" min="0" step="any" inputmode="decimal" value="100" data-mc-cost></label>
          <div class="mc-result">
            <div><span>普通最低定价</span><strong data-mc-base>—</strong></div>
            <div><span>建议定价</span><b data-mc-base-ceil>—</b></div>
          </div>
          <div class="mc-result mc-accent">
            <div><span>提现最低定价</span><strong data-mc-withdraw-price>—</strong></div>
            <div><span>建议定价</span><b data-mc-withdraw-ceil>—</b></div>
          </div>
          <p class="mc-note" data-mc-price-note></p>
        </section>
        <section class="mc-panel">
          <h3><span>02</span> 提现计算</h3>
          <label class="mc-check"><input type="checkbox" data-mc-follow checked> 使用上方建议提现定价</label>
          <label>提现金额（USD）<input type="number" min="0" step="any" inputmode="decimal" data-mc-amount placeholder="输入美元金额"></label>
          <div class="mc-result mc-accent">
            <div><span>预计到账 · 港元</span><strong data-mc-hkd>—</strong></div>
            <div><span>预计到账 · 人民币</span><b data-mc-cny-result>—</b></div>
          </div>
          <p class="mc-note" data-mc-fee>按 2.5% 扣减，换算港元不足 1,000 时另扣 3.5 港元。</p>
        </section>
      </div>
      <section class="mc-panel mc-tax">
        <div class="mc-tax-head"><h3><span>03</span> 含税定价参考</h3>
          <label>增值税场景<select data-mc-vat><option value="0">免增值税</option><option value="0.01">按 1% 计算</option></select></label>
        </div>
        <div class="mc-tax-table">
          <div class="mc-tax-row mc-tax-label"><span>收入档位</span><span>有效税率</span><span>最低定价</span><span>建议定价</span></div>
          <div data-mc-tax-rows></div>
        </div>
        <p class="mc-note">按机器人中的简化税率假设估算，实际税费以适用政策及结算情况为准。</p>
      </section>
    </main>`;

  const root = container.querySelector('.merchant-calc');
  const el = (name) => root.querySelector(`[data-mc-${name}]`);
  const mode = el('mode');
  for (const [key, rule] of Object.entries(PRICING_MODES)) {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = rule.label;
    mode.append(option);
  }
  let automaticRates = null;
  let automaticManualFallback = false;

  function activeRates() {
    if (!el('manual').checked) return automaticRates;
    const usdHkd = readNumber(el('usd'));
    const cnyHkd = readNumber(el('cny'));
    return validRate(usdHkd) && validRate(cnyHkd) ? { usdHkd, cnyHkd } : null;
  }

  function render() {
    const rule = PRICING_MODES[mode.value];
    const rates = activeRates();
    const price = calculatePricing(readNumber(el('cost')), mode.value, rates);
    el('cost-label').textContent = `成本（${rule.currency}）`;
    el('base').textContent = money(price?.base, rule.currency);
    el('base-ceil').textContent = rounded(price?.base, rule.currency);
    el('withdraw-price').textContent = money(price?.withdrawalPrice, 'USD');
    el('withdraw-ceil').textContent = rounded(price?.withdrawalPrice, 'USD');
    el('price-note').textContent = rule.currency === 'RMB'
      ? '人民币模式按成本 × 1.016 计算，提现可单独输入美元金额。'
      : !rates ? '填写有效汇率后可计算提现定价。' : '提现定价已计入 2.5% 系数及小额固定费用。';

    const follow = el('follow');
    follow.disabled = rule.currency === 'RMB';
    if (follow.disabled) follow.checked = false;
    const amount = el('amount');
    amount.readOnly = follow.checked;
    if (follow.checked) amount.value = Number.isFinite(price?.withdrawalPrice) ? Math.ceil(price.withdrawalPrice) : '';
    const withdrawal = calculateWithdrawal(readNumber(amount), rates);
    const usable = withdrawal && withdrawal.hkd > 0;
    el('hkd').textContent = usable ? money(withdrawal.hkd, 'HKD') : '—';
    el('cny-result').textContent = usable ? money(withdrawal.cny, 'RMB') : '—';
    el('fee').textContent = withdrawal && !usable
      ? '金额不足以覆盖手续费，请增加提现金额。'
      : usable ? `本次固定费用 ${money(withdrawal.feeHkd, 'HKD')}，另按 2.5% 扣减。`
        : '按 2.5% 扣减，换算港元不足 1,000 时另扣 3.5 港元。';

    const taxes = calculateTaxPrices(price?.taxBase, Number(el('vat').value));
    const rows = el('tax-rows');
    rows.replaceChildren();
    for (const tax of taxes) {
      const row = document.createElement('div');
      row.className = 'mc-tax-row';
      for (const value of [tax.label, `${Number((tax.effectiveRate * 100).toFixed(2))}%`, money(tax.price, rule.currency), rounded(tax.price, rule.currency)]) {
        const cell = document.createElement('span');
        cell.textContent = value;
        row.append(cell);
      }
      rows.append(row);
    }
    if (!taxes.length) {
      const empty = document.createElement('p');
      empty.className = 'mc-note';
      empty.textContent = '输入有效成本和汇率后显示含税定价。';
      rows.append(empty);
    }
  }

  function toggleManual() {
    const enabled = el('manual').checked;
    el('manual-fields').hidden = !enabled;
    if (enabled && automaticRates) {
      if (!el('usd').value) el('usd').value = Number(automaticRates.usdHkd.toFixed(6));
      if (!el('cny').value) el('cny').value = Number(automaticRates.cnyHkd.toFixed(6));
    }
    render();
  }

  async function refreshRates(force = false) {
    const status = el('status');
    const button = el('refresh');
    status.textContent = '正在读取中银香港牌价…';
    button.disabled = true;
    try {
      automaticRates = await requestRates(force);
      if (automaticManualFallback) {
        el('manual').checked = false;
        el('manual-fields').hidden = true;
        automaticManualFallback = false;
      }
      const { usdHkd, cnyHkd, updated, stale } = automaticRates;
      status.textContent = `1 USD = ${usdHkd.toFixed(4)} HKD · 1 RMB = ${cnyHkd.toFixed(4)} HKD${updated ? ` · ${updated}` : ''}${stale ? ' · 缓存牌价' : ''}`;
    } catch (error) {
      automaticRates = null;
      status.textContent = '牌价暂时不可用，请手动输入汇率或稍后刷新。';
      if (!el('manual').checked) automaticManualFallback = true;
      el('manual').checked = true;
      el('manual-fields').hidden = false;
    } finally {
      button.disabled = false;
      render();
    }
  }

  el('refresh').addEventListener('click', () => refreshRates(true));
  el('manual').addEventListener('change', () => {
    automaticManualFallback = false;
    toggleManual();
  });
  root.addEventListener('input', (event) => {
    if (event.target.matches('[data-mc-cost], [data-mc-amount], [data-mc-usd], [data-mc-cny]')) render();
  });
  mode.addEventListener('change', () => {
    if (mode.value !== 'x') el('follow').checked = true;
    render();
  });
  el('follow').addEventListener('change', render);
  el('vat').addEventListener('change', render);
  render();
  void refreshRates();
}
