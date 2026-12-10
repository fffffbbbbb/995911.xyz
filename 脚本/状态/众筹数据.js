// 众筹金额和支持者数量更新与本地兜底
import { checkRateLimit, fetchWithTimeout } from '../公共/接口请求.js';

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

    function writeFundingCache(fundingText, backersText, stale = false) {
        try {
            localStorage.setItem(FUNDING_CACHE_KEY, JSON.stringify({ funding: fundingText, backers: backersText, ts: Date.now(), stale }));
        } catch (e) {}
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

    async function updateFundingStats() {
        const fundingEl = document.getElementById('funding-amount');
        const backersEl = document.getElementById('backers-count');

        const localCache = readFundingCache();
        if (localCache && Date.now() - localCache.ts < 30 * 60 * 1000) {
            const cacheTitle = localCache.stale ? 'RSI 接口暂时不可用，当前为缓存数据' : '使用本机 30 分钟内的缓存数据';
            if (fundingEl) { fundingEl.textContent = localCache.funding; fundingEl.title = cacheTitle; }
            if (backersEl) { backersEl.textContent = localCache.backers; backersEl.title = cacheTitle; }
            return;
        }

        if (!checkRateLimit()) return;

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
                        if (fundingEl) fundingEl.title = 'RSI 接口暂时不可用，当前显示缓存数据';
                        if (backersEl) backersEl.title = 'RSI 接口暂时不可用，当前显示缓存数据';
                        writeFundingCache(fundingText, backersText, true);
                    } else {
                        if (fundingEl) fundingEl.removeAttribute('title');
                        if (backersEl) backersEl.removeAttribute('title');
                        writeFundingCache(fundingText, backersText);
                    }
                    return;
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
                return;
            }
            if (fundingEl && fundingEl.textContent === '加载中...') fundingEl.textContent = '获取失败';
            if (backersEl && backersEl.textContent === '加载中...') backersEl.textContent = '获取失败';
        }
    }

    // =====================================================================

export function initFunding() {
    updateFundingStats();
    setInterval(() => {
        const delay = Math.floor(Math.random() * 120000) + 600000;
        setTimeout(updateFundingStats, delay);
    }, 600000);
}
