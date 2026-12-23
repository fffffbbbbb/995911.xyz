import { shipIdToNameMap } from '../数据/舰船数据.js';
import { fetchWithTimeout, finishToolLoading, readApiError, setToolMessage } from '../公共/接口请求.js?v=loading-animation-6';
import { formatSnapshotTime, readLocalSnapshot, startSnapshotRefreshLoop, writeLocalSnapshot } from '../公共/快照缓存.js?v=11';

const requestTimes = [];
const REQUEST_LIMIT = 10;
const REQUEST_WINDOW_MS = 60000;
const WBCCU_SNAPSHOT_CACHE_KEY = 'sc_wbccu_snapshot_v3';
let stopWbccuToolRefresh = null;

export function cancelWbccuToolRefresh() {
    stopWbccuToolRefresh?.();
    stopWbccuToolRefresh = null;
}

document.addEventListener('toolmodal:content-replaced', cancelWbccuToolRefresh);
document.addEventListener('toolmodal:closed', cancelWbccuToolRefresh);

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
    cancelWbccuToolRefresh();
    container.dataset.snapshotTool = 'wbccu';
    stopWbccuToolRefresh = startSnapshotRefreshLoop('wbccu', ({ initial, forceRefresh }) => refreshWbccu(container, false, { initial, forceRefresh }), {
        isActive: () => container.isConnected
            && container.dataset.snapshotTool === 'wbccu'
            && document.getElementById('modal-overlay')?.classList.contains('show')
            && document.getElementById('modal-body') === container,
    });
}

export function openWbccuHomeSummary(container, options = {}) {
    return refreshWbccu(container, true, options);
}

function renderWbccu(container, output) {
    container.innerHTML = '<pre class="tool-result-out"></pre>';
    container.querySelector('pre').textContent = output.join('\n');
}

function getWbccuRows(payload) {
    const ships = payload?.[0]?.data?.to?.ships || payload?.data?.to?.ships || payload?.ships;
    if (!Array.isArray(ships)) return null;
    return ships.filter((ship) => new Set((ship.skus || []).map((sku) => sku.price)).size >= 2)
        .map((ship) => {
            const prices = [...new Set(ship.skus.map((sku) => Math.floor(sku.price / 100)))];
            return { name: shipIdToNameMap[ship.id] || 'ID-' + ship.id, from: prices[0] || 0, to: prices[1] || 0 };
        }).sort((a, b) => a.to - b.to);
}

function renderWbccuSnapshot(container, compact, cached, { updateFailed = false } = {}) {
    const rows = Array.isArray(cached.data?.rows) ? cached.data.rows : [];
    if (compact) {
        renderWbccuHomeSummary(container, {
            rows,
            stale: cached.stale,
            checkedAt: cached.checkedAt,
            contentUpdatedAt: cached.contentUpdatedAt,
            expired: !cached.fresh,
            updateFailed,
        });
        return;
    }
    const output = ['======= WBCCU 价格查询结果 =======', ''];
    if (cached.stale || !cached.fresh) output.push('注意：以下为最近一次成功获取的快照数据。', '');
    if (!rows.length) output.push('当前没有 WBCCU 数据');
    else rows.forEach((row) => output.push(row.name + '  >  $' + row.to + ' -> $' + row.from + '  省 $' + (row.to - row.from)));
    output.push('', '共 ' + rows.length + ' 条 WBCCU 方案',
        '最近检查于 ' + formatSnapshotTime(cached.checkedAt),
        '数据变更于 ' + formatSnapshotTime(cached.contentUpdatedAt),
        '数据来源：RSI API 快照');
    renderWbccu(container, output);
}

function renderWbccuHomeSummary(container, snapshot) {
    const rows = Array.isArray(snapshot.rows) ? snapshot.rows : [];
    if (!rows.length) {
        const empty = document.createElement('div');
        empty.className = 'home-wbccu-empty';
        empty.textContent = '暂无 WBCCU';
        empty.title = `最近检查于 ${formatSnapshotTime(snapshot.checkedAt)}；数据变更于 ${formatSnapshotTime(snapshot.contentUpdatedAt)}`;
        container.replaceChildren(empty);
        container.dispatchEvent(new CustomEvent('wbccu:summary-rendered', { bubbles: true, detail: { rowCount: 0 } }));
        return;
    }

    const heading = document.createElement('div');
    heading.className = 'home-data-summary';
    const count = document.createElement('strong');
    count.textContent = `${rows.length} 组可用升级方案`;
    const freshness = document.createElement('span');
    freshness.textContent = `检查于 ${formatSnapshotTime(snapshot.checkedAt)}`;
    freshness.title = `数据内容最后变更于 ${formatSnapshotTime(snapshot.contentUpdatedAt)}`;
    heading.append(count, freshness);

    const viewport = document.createElement('div');
    viewport.className = 'home-wbccu-viewport';
    const list = document.createElement('div');
    list.className = 'home-wbccu-list';
    const appendRow = (row, clone = false) => {
        const item = document.createElement('div');
        item.className = 'home-wbccu-row';
        if (clone) {
            item.classList.add('is-wbccu-clone');
            item.setAttribute('aria-hidden', 'true');
        }
        const name = document.createElement('b');
        name.textContent = row.name;
        const price = document.createElement('span');
        price.textContent = `$${row.to} → $${row.from}`;
        const saving = document.createElement('strong');
        saving.textContent = `省 $${row.to - row.from}`;
        item.append(name, price, saving);
        list.appendChild(item);
    };
    rows.forEach((row) => appendRow(row));
    if (rows.length > 3) rows.slice(0, 3).forEach((row) => appendRow(row, true));
    viewport.appendChild(list);

    const note = document.createElement('small');
    note.className = 'home-data-note';
    note.textContent = '价格以 RSI 页面为准';
    container.replaceChildren(heading, viewport, note);
    container.dispatchEvent(new CustomEvent('wbccu:summary-rendered', { bubbles: true, detail: { rowCount: rows.length } }));
}

async function refreshWbccu(container, compact = false, { initial = false, forceRefresh = false } = {}) {
    const cached = readLocalSnapshot(WBCCU_SNAPSHOT_CACHE_KEY, 'wbccu');
    if (cached?.data) renderWbccuSnapshot(container, compact, cached);
    if (cached?.fresh && !forceRefresh) return cached.expiresAt;

    const limit = checkRequestLimit();
    if (!limit.ok) {
        if (cached?.data) return { retry: true };
        setToolMessage(container, 'tool-error', '频率限制，请 ' + limit.waitSec + ' 秒后再试');
        return { retry: true };
    }

    const loading = cached?.data ? null : setToolMessage(container, 'tool-loading', '查询中…');
    try {
        const response = await fetchWithTimeout('/api/wbccu', { method: 'POST' }, 25000);
        if (!response.ok) throw new Error(await readApiError(response, 'RSI 服务器暂时不可用'));
        const payload = await response.json();
        if (payload?.error) throw new Error(payload.error);
        const rows = getWbccuRows(payload);
        if (!rows) throw new Error('RSI 查询失败');
        const snapshot = writeLocalSnapshot(WBCCU_SNAPSHOT_CACHE_KEY, 'wbccu', { rows }, response);
        const render = () => renderWbccuSnapshot(container, compact, snapshot);
        if (loading) await finishToolLoading(container, loading, render);
        else render();
        return snapshot.stale ? { retry: true } : snapshot.expiresAt;
    } catch (error) {
        if (cached?.data) {
            renderWbccuSnapshot(container, compact, cached, { updateFailed: true });
            return { retry: true };
        }
        setToolMessage(container, 'tool-error', '[错误] ' + error.message, loading);
        return { retry: true };
    }
}
