    // =====================================================================
    // SERVER STATUS
    // =====================================================================
    const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
    const RATE_LIMIT_MAX_CALLS = 50;
    const RATE_LIMIT_STORAGE_KEY = 'sc_api_rate_limit';

    function checkRateLimit() {
        const now = Date.now();
        let record;
        try { record = JSON.parse(localStorage.getItem(RATE_LIMIT_STORAGE_KEY) || 'null'); } catch(e) { record = null; }
        if (!record || !record.windowStart || (now - record.windowStart > RATE_LIMIT_WINDOW_MS)) {
            record = { windowStart: now, count: 0 };
        }
        if (record.count >= RATE_LIMIT_MAX_CALLS) return false;
        record.count++;
        localStorage.setItem(RATE_LIMIT_STORAGE_KEY, JSON.stringify(record));
        return true;
    }

    async function fetchWithTimeout(url, options, timeout) {
        timeout = timeout || 10000;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeout);
        const fetchOpts = { ...options, signal: controller.signal };
        if (!fetchOpts.headers) fetchOpts.headers = {};
        if (!fetchOpts.headers['Accept'] && typeof url === 'string' && !url.includes('graphql')) {
            fetchOpts.headers = { ...fetchOpts.headers, 'Accept': 'application/json' };
        }
        const response = await fetch(url, fetchOpts);
        clearTimeout(timeoutId);
        return response;
    }

    function getStatusLabel(status) {
        const labels = { 'operational':'正常运行', 'degraded':'性能下降', 'partial_outage':'部分中断', 'major_outage':'重大故障', 'maintenance':'维护中', 'under_maintenance':'维护中', 'offline':'离线' };
        return labels[status] || status;
    }

    async function updateServerStatus() {
        const platformEl = document.getElementById('status-platform');
        const puEl = document.getElementById('status-pu');
        const acEl = document.getElementById('status-ac');
        if (!checkRateLimit()) return;

        try {
            if (location.protocol === 'file:') throw new Error('请部署后使用');
            const response = await fetchWithTimeout('/api/server-status', {}, 8000);
            if (!response.ok) throw new Error('获取失败');
            const data = await response.json();
            const systems = data.systems || [];
            
            const indicators = {
                'platform': platformEl,
                'persistent universe': puEl,
                'arena commander': acEl
            };
            
            // Reset all to green
            Object.values(indicators).forEach(el => {
                if (el) { el.style.background = '#4CAF50'; el.style.boxShadow = '0 0 6px #4CAF50'; el.className = 'ss-indicator'; }
            });
            
            systems.forEach(sys => {
                const name = (sys.name || '').toLowerCase();
                const el = indicators[name];
                if (!el) return;
                if (sys.status === 'operational') {
                    el.style.background = '#4CAF50'; el.style.boxShadow = '0 0 6px #4CAF50'; el.className = 'ss-indicator';
                } else if (sys.status === 'degraded' || sys.status === 'partial_outage') {
                    el.style.background = '#a855f7'; el.style.boxShadow = '0 0 6px #a855f7'; el.className = 'ss-indicator degraded';
                } else if (sys.status === 'major_outage' || sys.status === 'offline') {
                    el.style.background = '#f44336'; el.style.boxShadow = '0 0 6px #f44336'; el.className = 'ss-indicator offline';
                } else if (sys.status === 'maintenance' || sys.status === 'under_maintenance') {
                    el.style.background = '#ffc107'; el.style.boxShadow = '0 0 6px #ffc107'; el.className = 'ss-indicator warn';
                } else {
                    el.style.background = '#888'; el.style.boxShadow = '0 0 6px #888'; el.className = 'ss-indicator unknown';
                }
                // Restore tooltip: set data-tooltip on the indicator's parent status item
                const label = getStatusLabel(sys.status);
                const statusItem = el.closest('.ss-status-item') || el.parentElement;
                statusItem.setAttribute('data-tooltip', sys.name + ': ' + label);
            });
        } catch (error) {
            console.error('Server status error:', error);
            [platformEl, puEl, acEl].forEach(el => {
                if (el) { el.style.background = '#666'; el.style.boxShadow = '0 0 6px #666'; el.className = 'ss-indicator unknown'; }
            });
        }
    }

    function scheduleServerUpdate() {
        updateServerStatus();
        setInterval(() => {
            const delay = Math.floor(Math.random() * 120000) + 300000;
            setTimeout(() => { updateServerStatus(); }, delay);
        }, 600000);
    }

    // =====================================================================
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

    function writeFundingCache(fundingText, backersText) {
        try {
            localStorage.setItem(FUNDING_CACHE_KEY, JSON.stringify({ funding: fundingText, backers: backersText, ts: Date.now() }));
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

        if (!checkRateLimit()) return;

        try {
            if (location.protocol === 'file:') throw new Error();
            const b = JSON.stringify({ chart: 'day', fans: true, funds: true, alpha_slots: true, fleet: true });
            const r = await fetchWithTimeout('/api/crowdfund-stats', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: b }, 15000);
            if (r.ok) {
                const j = await r.json();
                if (j?.data) {
                    const fundingText = formatFundingAmount(j.data.funds / 100);
                    const backersText = formatBackersCount(j.data.fans);
                    if (fundingEl) fundingEl.textContent = fundingText;
                    if (backersEl) backersEl.textContent = backersText;
                    writeFundingCache(fundingText, backersText);
                    return;
                }
            }
            throw new Error();
        } catch(e) {
            console.error('Funding stats error:', e);
            // 兜底 1：接口端回退的旧数据（服务端缓存 7 天）
            // 兜底 2：本机上次成功获取的值，避免显示「获取失败」
            const cached = readFundingCache();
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
    // FESTIVAL COUNTDOWN
    // =====================================================================
    async function updateFestivalCountdown() {
        const el = document.getElementById('festival-btn');
        if (!el) return;
        try {
            let data = null;
            try { const r = await fetch('/api/festivals'); if (r.ok) data = await r.json(); } catch(e) {}
            if (!data?.data?.length) { el.innerHTML = '🎉 暂无数据'; return; }
            const now = new Date();
            const festivalMap = {
                'Red Festival': '火红节', 'Coramor': '科拉爱人节', 'Stella Fortuna': '幸运星节',
                'Alien Week': '外星周', 'Foundation Festival': '奠基节', 'Pirate Week': '海盗周',
                'Intergalactic Aerospace Expo (IAE)': '周年庆IAE', 'Luminalia': '光灯节',
                'Invictus Launch Week (ILW)': '舰队周ILW'
            };
            let items = data.data.filter(e => festivalMap[e.en]).map(e => ({
                name: festivalMap[e.en], start: new Date(e.start), end: new Date(e.end),
                md: { m: new Date(e.start).getMonth() + 1, d: new Date(e.start).getDate() }
            }));
            let future = items.filter(e => e.end > now).sort((a, b) => a.start - b.start);
            let all = future.map(ev => ({ n: ev.name, d: Math.ceil((ev.start - now) / 86400000) }));
            let pastItems = items.filter(e => e.end <= now);
            const seen = new Set();
            pastItems.forEach(ev => {
                if (seen.has(ev.name)) return; seen.add(ev.name);
                let nd = new Date(now.getFullYear(), ev.md.m - 1, ev.md.d);
                if (nd <= now) nd = new Date(now.getFullYear() + 1, ev.md.m - 1, ev.md.d);
                all.push({ n: ev.name, d: Math.ceil((nd - now) / 86400000), p: true });
            });
            all.sort((a, b) => a.d - b.d);
            if (!all.length) { el.innerHTML = '🎉 暂无数据'; return; }
            const t = all[0];
            el.innerHTML = '🎉 ' + t.n + ': ' + (t.d <= 0 ? '今日' : t.d + '天');
            let tip = '';
            for (const item of all) { const s = item.d <= 0 ? '今日' : item.d + '天'; tip += item.n + (item.p ? '*' : '') + ': ' + s + '\n'; }
            el.setAttribute('data-tip', tip.trim());
        } catch(e) { console.error(e); }
    }

