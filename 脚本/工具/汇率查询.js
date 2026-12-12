import { fetchWithTimeout, finishToolLoading, setToolMessage } from '../公共/接口请求.js?v=loading-animation-6';
const exchangeCurrencies = ['美元','欧元','日元','港币','英镑','澳大利亚元','加拿大元','韩国元','新台币','澳门元'];
    const exchangeLabels = { '美元':'USD','欧元':'EUR','日元':'JPY','港币':'HKD','英镑':'GBP','澳大利亚元':'AUD','加拿大元':'CAD','韩国元':'KRW','新台币':'TWD','澳门元':'MOP' };

    // ===== 公民查询解析 & 渲染 =====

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
export function openExchangeRateTool(container) {
    refreshExchangeRates(container);
}

async function refreshExchangeRates(container) {
    if (!window._exchangeRateLimit) window._exchangeRateLimit = [];
    const now = Date.now();
    window._exchangeRateLimit = window._exchangeRateLimit.filter((time) => now - time < 60000);
    if (window._exchangeRateLimit.length >= 60) {
        setToolMessage(container, 'tool-error', '频率限制，请稍后再试');
        return;
    }
    window._exchangeRateLimit.push(now);
    const loading = setToolMessage(container, 'tool-loading', '查询中…');
    try {
        if (location.protocol === 'file:') throw new Error('请部署后使用');
        const response = await fetchWithTimeout('/api/boc-rates', {}, 20000);
        if (!response.ok) throw new Error('无法获取汇率数据');
        const isStale = response.headers.get('X-Data-Stale') === '1';
        const rawHtml = await response.text();
        const rates = {};
        for (const currency of exchangeCurrencies) {
            const sellRegex = new RegExp('<td>' + currency + '</td>\\s*<td>([\\d.]+)</td>\\s*<td>[\\d.]+</td>\\s*<td>([\\d.]+)</td>', 'i');
            const buyRegex = new RegExp('<td>' + currency + '</td>\\s*<td>([\\d.]+)</td>\\s*<td>[\\d.]+</td>\\s*<td>[\\d.]+</td>\\s*<td>([\\d.]+)</td>', 'i');
            const sell = rawHtml.match(sellRegex);
            const buy = rawHtml.match(buyRegex);
            if (sell && buy) rates[currency] = { buy: parseFloat(buy[1]), sell: parseFloat(sell[2]) };
        }
        await finishToolLoading(container, loading, () => showExchangeRates(rates, container, isStale));
    } catch (error) {
        setToolMessage(container, 'tool-error', '[错误] ' + error.message, loading);
    }
}
