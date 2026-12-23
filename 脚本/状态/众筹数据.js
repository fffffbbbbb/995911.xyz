// 众筹金额和支持者数量更新与本地兜底
import { checkRateLimit, fetchWithTimeout } from '../公共/接口请求.js';
import { formatSnapshotTime, nextSnapshotRefreshAt, readLocalSnapshot, SNAPSHOT_CACHE_VERSION, startSnapshotRefreshLoop } from '../公共/快照缓存.js?v=12';

// FUNDING STATS
    // =====================================================================
    function formatFundingAmount(amount) {
        if (!amount) return '获取失败';
        if (amount >= 100000000) return '$' + (amount / 100000000).toFixed(2) + '亿';
        if (amount >= 10000) return '$' + (amount / 10000).toFixed(2) + '万';
        return '$' + Number(amount).toLocaleString();
    }

    function formatBackersCount(count) {
        if (!count) return '获取失败';
        if (count >= 100000000) return (count / 100000000).toFixed(2) + '亿';
        if (count >= 10000) return (count / 10000).toFixed(2) + '万';
        return Number(count).toLocaleString();
    }

    // 资金/人次的本地兜底缓存：接口暂时不可用时显示上次成功获取的数据，避免出现「获取失败」
    const FUNDING_CACHE_KEY = 'sc_funding_cache';

    function writeFundingCache(fundingText, backersText, stale = false, response = null) {
        try {
            const ts = Date.now();
            const refreshAt = Number(response?.headers?.get('X-Snapshot-Refresh-At'));
            const checkedAt = Number(response?.headers?.get('X-Snapshot-Checked-At')) || ts;
            const contentUpdatedAt = Number(response?.headers?.get('X-Snapshot-Updated-At')) || checkedAt;
            const snapshot = {
                funding: fundingText,
                backers: backersText,
                ts: checkedAt,
                checkedAt,
                contentUpdatedAt,
                cacheVersion: SNAPSHOT_CACHE_VERSION,
                expiresAt: Number.isFinite(refreshAt) && refreshAt > ts ? refreshAt : nextSnapshotRefreshAt('funding', ts),
                stale,
            };
            localStorage.setItem(FUNDING_CACHE_KEY, JSON.stringify(snapshot));
            return snapshot;
        } catch (e) {}
        return null;
    }

    function readFundingCache() {
        try {
            const raw = localStorage.getItem(FUNDING_CACHE_KEY);
            if (!raw) return null;
            const data = JSON.parse(raw);
            if (!data || !data.funding || !data.backers) return null;
            return data;
        } catch (e) { return null; }
    }

    async function updateFundingStats({ initial = false, forceRefresh = false } = {}) {
        const fundingEl = document.getElementById('funding-amount');
        const backersEl = document.getElementById('backers-count');
        if (!fundingEl && !backersEl) return;

        const localCache = readFundingCache();
        const refreshDue = forceRefresh;
        if (localCache) {
            const cacheTitle = localCache.stale
                ? '上游暂不可用，正在显示本机旧快照'
                : refreshDue ? '正在检查更新，暂时显示本机快照' : '本机缓存 · 最近检查于 ' + formatSnapshotTime(localCache.checkedAt || localCache.ts);
            if (fundingEl) { fundingEl.textContent = localCache.funding; fundingEl.title = cacheTitle; }
            if (backersEl) { backersEl.textContent = localCache.backers; backersEl.title = cacheTitle; }
        }
        const localCacheFresh = localCache
            && (localCache.cacheVersion ?? localCache.scheduleVersion) === SNAPSHOT_CACHE_VERSION
            && Date.now() < (localCache.expiresAt || nextSnapshotRefreshAt('funding', localCache.ts));
        if (localCacheFresh && !refreshDue) {
            const cacheTitle = localCache.stale ? 'RSI 接口暂时不可用，当前为缓存数据' : '本机缓存 · 最近检查于 ' + formatSnapshotTime(localCache.checkedAt || localCache.ts);
            if (fundingEl) { fundingEl.textContent = localCache.funding; fundingEl.title = cacheTitle; }
            if (backersEl) { backersEl.textContent = localCache.backers; backersEl.title = cacheTitle; }
            return localCache.expiresAt;
        }

        if (!checkRateLimit()) return { retry: true };

        try {
            if (location.protocol === 'file:') throw new Error();
            const b = JSON.stringify({ chart: 'day', fans: true, funds: true, alpha_slots: true, fleet: true });
            const r = await fetchWithTimeout('/api/crowdfund-stats', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: b }, 15000);
            if (r.ok) {
                const dataIsStale = r.headers.get('X-Data-Stale') === '1';
                const j = await r.json();
                if (j?.data) {
                    const fundingText = formatFundingAmount(j.data.funds / 100);
                    const backersText = formatBackersCount(j.data.fans);
                    if (fundingEl) fundingEl.textContent = fundingText;
                    if (backersEl) backersEl.textContent = backersText;
                    if (dataIsStale) {
                        const snapshot = writeFundingCache(fundingText, backersText, true, r);
                        const title = 'RSI 接口暂时不可用，当前显示缓存数据 · 最近检查于 ' + formatSnapshotTime(snapshot?.checkedAt) + ' · 数据变更于 ' + formatSnapshotTime(snapshot?.contentUpdatedAt);
                        if (fundingEl) fundingEl.title = title;
                        if (backersEl) backersEl.title = title;
                        return snapshot ? { retry: true } : nextSnapshotRefreshAt('funding');
                    } else {
                        const snapshot = writeFundingCache(fundingText, backersText, false, r);
                        const title = '最近检查于 ' + formatSnapshotTime(snapshot?.checkedAt) + ' · 数据变更于 ' + formatSnapshotTime(snapshot?.contentUpdatedAt);
                        if (fundingEl) fundingEl.title = title;
                        if (backersEl) backersEl.title = title;
                        return snapshot?.expiresAt || nextSnapshotRefreshAt('funding');
                    }
                }
            }
            throw new Error();
        } catch(e) {
            console.error('Funding stats error:', e);
            // 兜底 1：接口端回退的旧数据（服务端缓存 7 天）
            // 兜底 2：本机上次成功获取的值，避免显示「获取失败」
            const cached = localCache || readFundingCache();
            if (cached) {
                if (fundingEl) { fundingEl.textContent = cached.funding; fundingEl.title = '接口暂时不可用，显示上次获取的数据'; }
                if (backersEl) { backersEl.textContent = cached.backers; backersEl.title = '接口暂时不可用，显示上次获取的数据'; }
                return { retry: true };
            }
            if (fundingEl && fundingEl.textContent === '加载中...') fundingEl.textContent = '获取失败';
            if (backersEl && backersEl.textContent === '加载中...') backersEl.textContent = '获取失败';
            return { retry: true };
        }
    }

    // =====================================================================

export function initFunding() {
    if (!document.getElementById('funding-amount') && !document.getElementById('backers-count')) return;
    startSnapshotRefreshLoop('funding', updateFundingStats);
}
