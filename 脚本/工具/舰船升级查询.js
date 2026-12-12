import { shipIdToNameMap } from '../数据/舰船数据.js';
import { fetchWithTimeout, finishToolLoading, readApiError, setToolMessage } from '../公共/接口请求.js?v=loading-animation-6';

const requestTimes = [];
const REQUEST_LIMIT = 10;
const REQUEST_WINDOW_MS = 60000;

function checkRequestLimit() {
    const now = Date.now();
    while (requestTimes.length && now - requestTimes[0] >= REQUEST_WINDOW_MS) requestTimes.shift();
    if (requestTimes.length >= REQUEST_LIMIT) {
        return { ok: false, waitSec: Math.ceil((REQUEST_WINDOW_MS - (now - requestTimes[0])) / 1000) };
    }
    requestTimes.push(now);
    return { ok: true };
}

export function openWbccuTool(container) {
    refreshWbccu(container);
}

function renderWbccu(container, output) {
    container.innerHTML = '<pre class="tool-result-out"></pre>';
    container.querySelector('pre').textContent = output.join('\n');
}

async function refreshWbccu(container) {
    const limit = checkRequestLimit();
    if (!limit.ok) {
        setToolMessage(container, 'tool-error', '频率限制，请 ' + limit.waitSec + ' 秒后再试');
        return;
    }

    const loading = setToolMessage(container, 'tool-loading', '查询中…');
    try {
        const response = await fetchWithTimeout('/api/wbccu', { method: 'POST' }, 25000);
        if (!response.ok) throw new Error(await readApiError(response, 'RSI 服务器暂时不可用'));
        const payload = await response.json();
        if (payload?.error) throw new Error(payload.error);
        const dataIsStale = response.headers.get('X-Data-Stale') === '1';
        const ships = payload?.[0]?.data?.to?.ships || payload?.data?.to?.ships || payload?.ships;
        if (!Array.isArray(ships)) throw new Error('RSI 查询失败');

        const candidates = ships.filter((ship) => new Set(ship.skus.map((sku) => sku.price)).size >= 2);
        const rows = candidates.map((ship) => {
            const prices = [...new Set(ship.skus.map((sku) => Math.floor(sku.price / 100)))];
            return { name: shipIdToNameMap[ship.id] || 'ID-' + ship.id, from: prices[0] || 0, to: prices[1] || 0 };
        }).sort((a, b) => a.to - b.to);

        const output = ['======= WBCCU 价格查询结果 =======', ''];
        if (dataIsStale) output.push('注意：RSI 数据源暂时不可用，以下为边缘缓存的旧数据。', '');
        if (!rows.length) output.push('当前没有 WBCCU 数据');
        else rows.forEach((row) => output.push(row.name + '  >  $' + row.to + ' -> $' + row.from + '  省 $' + (row.to - row.from)));
        output.push('', '共 ' + rows.length + ' 条 WBCCU 方案', '数据来源: RSI API');

        await finishToolLoading(container, loading, () => renderWbccu(container, output));
    } catch (error) {
        setToolMessage(container, 'tool-error', '[错误] ' + error.message, loading);
    }
}
