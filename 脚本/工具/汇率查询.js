import { fetchWithTimeout, finishToolLoading, setToolMessage } from '../公共/接口请求.js?v=loading-animation-6';
import { isSnapshotRefreshDueNow, nextSnapshotCheckAt, nextSnapshotRefreshAt, readLocalSnapshot, startSnapshotRefreshLoop, writeLocalSnapshot } from '../公共/快照缓存.js?v=10';
const exchangeCurrencies = ['美元','欧元','日元','港币','英镑','澳大利亚元','加拿大元','韩国元','新台币','澳门元'];
const exchangeLabels = { '美元':'USD','欧元':'EUR','日元':'JPY','港币':'HKD','英镑':'GBP','澳大利亚元':'AUD','加拿大元':'CAD','韩国元':'KRW','新台币':'TWD','澳门元':'MOP' };
const USD_CNY_HOME_CACHE_KEY = 'sc_usd_cny_home_cache_v1';
const EXCHANGE_SNAPSHOT_CACHE_KEY = 'sc_exchange_rates_snapshot_v2';
let stopExchangeToolRefresh = null;

export function cancelExchangeRateToolRefresh() {
    stopExchangeToolRefresh?.();
    stopExchangeToolRefresh = null;
}

document.addEventListener('toolmodal:content-replaced', cancelExchangeRateToolRefresh);
document.addEventListener('toolmodal:closed', cancelExchangeRateToolRefresh);

function showExchangeRates(rates, resultEl, isStale = false) {
    const ccyList = Object.keys(rates);
    if (!ccyList.length) {
        resultEl.innerHTML = '<span class="error-msg">未获取到汇率数据</span>';
        resultEl.className = 'error';
        return;
    }
    let html = '<div class="exchange-result">';
    html += '<div class="er-title">中国银行外汇牌价</div>';
    html += '<table class="er-table"><tr><th>货币</th><th>1 货币 → 人民币</th><th>人民币 → 1货币</th></tr>';
    for (const ccy of ccyList) {
        const r = rates[ccy];
        html += '<tr><td>' + ccy + ' (' + (exchangeLabels[ccy]||ccy) + ')</td><td class="er-rate">' + (r.buy/100).toFixed(4) + '</td><td class="er-inverse">' + (r.sell/100).toFixed(4) + '</td></tr>';
    }
    html += '</table>';
    const firstCcy = ccyList[0];
    html += '<div class="er-converter"><div class="er-subtitle">兑换计算器</div><div class="er-conv-row">';
    html += '<input type="number" id="er-amount" value="1" min="0" step="any">';
    html += '<select id="er-currency">';
    for (const ccy of ccyList) {
        html += '<option value="' + ccy + '" ' + (ccy === firstCcy ? 'selected' : '') + '>' + ccy + ' (' + (exchangeLabels[ccy]||ccy) + ')</option>';
    }
    html += '</select>';
    html += '<span id="er-result">= ' + (rates[firstCcy].buy/100).toFixed(4) + ' 人民币</span>';
    html += '</div><div class="er-note">按现汇买入价计算，仅供参考' + (isStale ? '；上游暂时不可用，当前显示缓存数据' : '') + '</div>';
    html += '<div class="er-source">数据来源: 中国银行</div></div>';
    html += '</div>';
    resultEl.innerHTML = html;
    resultEl.className = '';

    const amt = document.getElementById('er-amount');
    const sel = document.getElementById('er-currency');
    const res = document.getElementById('er-result');
    function updateCalc() {
        const ccy = sel.value;
        const a = parseFloat(amt.value) || 0;
        const rate = rates[ccy] ? rates[ccy].buy / 100 : 0;
        res.textContent = '= ' + (a * rate).toFixed(4) + ' 人民币';
    }
    amt.addEventListener('input', updateCalc);
    sel.addEventListener('change', updateCalc);
    amt.addEventListener('wheel', (e) => {
        e.preventDefault(); e.stopPropagation();
        const step = e.deltaY > 0 ? -1 : 1;
        const cur = parseFloat(amt.value) || 0;
        amt.value = Math.max(0, cur + step);
        updateCalc();
    }, { passive: false });
}

function parseExchangeRates(rawHtml) {
    const rates = {};
    for (const currency of exchangeCurrencies) {
        const sellRegex = new RegExp('<td>' + currency + '</td>\\s*<td>([\\d.]+)</td>\\s*<td>[\\d.]+</td>\\s*<td>([\\d.]+)</td>', 'i');
        const buyRegex = new RegExp('<td>' + currency + '</td>\\s*<td>([\\d.]+)</td>\\s*<td>[\\d.]+</td>\\s*<td>[\\d.]+</td>\\s*<td>([\\d.]+)</td>', 'i');
        const sell = rawHtml.match(sellRegex);
        const buy = rawHtml.match(buyRegex);
        if (sell && buy) rates[currency] = { buy: parseFloat(buy[1]), sell: parseFloat(sell[2]) };
    }
    return rates;
}

function readUsdCnyHomeCache() {
    try {
        const cache = JSON.parse(localStorage.getItem(USD_CNY_HOME_CACHE_KEY) || 'null');
        if (!cache || !cache.rate || !Number.isFinite(cache.savedAt)) return null;
        return { ...cache, expired: Date.now() >= (cache.expiresAt || cache.savedAt + 4 * 60 * 60 * 1000) };
    } catch {
        return null;
    }
}

function renderUsdCnySummary(container, cache) {
    const main = document.createElement('div');
    main.className = 'home-rate-main';
    const label = document.createElement('span');
    label.textContent = '1 美元约';
    const value = document.createElement('strong');
    value.textContent = `¥${(cache.rate.buy / 100).toFixed(4)}`;
    main.append(label, value);

    const secondary = document.createElement('div');
    secondary.className = 'home-rate-secondary';
    secondary.textContent = `人民币 1 元约 $${(100 / cache.rate.buy).toFixed(4)}（按美元兑人民币反算）`;
    const source = document.createElement('small');
    source.className = 'home-data-note';
    const freshness = cache.updateFailed ? '本机缓存 · 更新失败' : cache.expired ? '本机缓存 · 后台更新中' : cache.stale ? '上游暂不可用，显示缓存' : `更新于 ${new Date(cache.savedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`;
    source.textContent = `中国银行外汇牌价 · ${freshness} · 本机缓存随 4 小时更新节奏刷新`;
    container.replaceChildren(main, secondary, source);
}

export async function openUsdCnySummary(container, { force = false, initial = false, forceRefresh = false } = {}) {
    const shared = readLocalSnapshot(EXCHANGE_SNAPSHOT_CACHE_KEY, 'rates');
    const refreshDue = forceRefresh || isSnapshotRefreshDueNow('rates');
    const cached = shared?.data?.rates?.['美元']
        ? { rate: shared.data.rates['美元'], savedAt: shared.savedAt, expiresAt: shared.expiresAt, expired: !shared.fresh, stale: shared.stale }
        : readUsdCnyHomeCache();
    if (cached) renderUsdCnySummary(container, cached);
    if (initial && cached && !force && !refreshDue) {
        return nextSnapshotCheckAt('rates', shared?.expiresAt || cached.expiresAt);
    }
    if (shared?.fresh && !force && !refreshDue) return nextSnapshotRefreshAt('rates');
    if (!window._exchangeRateLimit) window._exchangeRateLimit = [];
    const now = Date.now();
    window._exchangeRateLimit = window._exchangeRateLimit.filter((time) => now - time < 60000);
    if (window._exchangeRateLimit.length >= 60) {
        if (cached) return nextSnapshotRefreshAt('rates');
        setToolMessage(container, 'tool-error', '汇率查询频率限制，请稍后再试');
        return { retry: true };
    }
    window._exchangeRateLimit.push(now);
    const loading = cached ? null : setToolMessage(container, 'tool-loading', '读取美元兑人民币牌价…');
    try {
        if (location.protocol === 'file:') throw new Error('请部署后使用');
        const response = await fetchWithTimeout('/api/boc-rates', {}, 20000);
        if (!response.ok) throw new Error('无法获取中国银行汇率数据');
        const rates = parseExchangeRates(await response.text());
        if (!rates['美元']) throw new Error('暂未找到美元牌价');
        const snapshot = writeLocalSnapshot(EXCHANGE_SNAPSHOT_CACHE_KEY, 'rates', {
            rates,
            stale: response.headers.get('X-Data-Stale') === '1',
        }, response);
        const summary = { rate: rates['美元'], stale: snapshot.stale, savedAt: snapshot.savedAt, expired: !snapshot.fresh };
        try { localStorage.setItem(USD_CNY_HOME_CACHE_KEY, JSON.stringify({ ...summary, expiresAt: snapshot.expiresAt })); } catch {}
        if (loading) await finishToolLoading(container, loading, () => renderUsdCnySummary(container, summary));
        else renderUsdCnySummary(container, summary);
        return snapshot.stale ? { retry: true } : nextSnapshotRefreshAt('rates');
    } catch (error) {
        if (cached) {
            renderUsdCnySummary(container, { ...cached, stale: true, expired: true, updateFailed: true });
            return { retry: true };
        }
        setToolMessage(container, 'tool-error', error.message || '汇率暂时无法载入', loading);
        return { retry: true };
    }
}

export function openExchangeRateTool(container) {
    cancelExchangeRateToolRefresh();
    container.dataset.snapshotTool = 'rates';
    stopExchangeToolRefresh = startSnapshotRefreshLoop('rates', ({ initial, forceRefresh }) => refreshExchangeRates(container, { initial, forceRefresh }), {
        isActive: () => container.isConnected
            && container.dataset.snapshotTool === 'rates'
            && document.getElementById('modal-overlay')?.classList.contains('show')
            && document.getElementById('modal-body') === container,
    });
}

async function refreshExchangeRates(container, { initial = false, forceRefresh = false } = {}) {
    const cached = readLocalSnapshot(EXCHANGE_SNAPSHOT_CACHE_KEY, 'rates');
    const refreshDue = forceRefresh || isSnapshotRefreshDueNow('rates');
    if (cached?.data?.rates) showExchangeRates(cached.data.rates, container, cached.stale || !cached.fresh);
    if (initial && cached?.data?.rates && !refreshDue) return nextSnapshotCheckAt('rates', cached.expiresAt);
    if (cached?.fresh && cached.data?.rates && !refreshDue) return nextSnapshotRefreshAt('rates');
    if (!window._exchangeRateLimit) window._exchangeRateLimit = [];
    const now = Date.now();
    window._exchangeRateLimit = window._exchangeRateLimit.filter((time) => now - time < 60000);
    if (window._exchangeRateLimit.length >= 60) {
        if (!cached?.data?.rates) setToolMessage(container, 'tool-error', '频率限制，请稍后再试');
        return { retry: true };
    }
    window._exchangeRateLimit.push(now);
    const loading = cached?.data?.rates ? null : setToolMessage(container, 'tool-loading', '查询中…');
    try {
        if (location.protocol === 'file:') throw new Error('请部署后使用');
        const response = await fetchWithTimeout('/api/boc-rates', {}, 20000);
        if (!response.ok) throw new Error('无法获取汇率数据');
        const rates = parseExchangeRates(await response.text());
        const snapshot = writeLocalSnapshot(EXCHANGE_SNAPSHOT_CACHE_KEY, 'rates', {
            rates,
            stale: response.headers.get('X-Data-Stale') === '1',
        }, response);
        if (loading) await finishToolLoading(container, loading, () => showExchangeRates(rates, container, snapshot.stale));
        else showExchangeRates(rates, container, snapshot.stale);
        return snapshot.stale ? { retry: true } : nextSnapshotRefreshAt('rates');
    } catch (error) {
        if (cached?.data?.rates) return { retry: true };
        setToolMessage(container, 'tool-error', '[错误] ' + error.message, loading);
        return { retry: true };
    }
}
