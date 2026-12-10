// 活动节日倒计时
// FESTIVAL COUNTDOWN
    // =====================================================================
    async function updateFestivalCountdown() {
        const el = document.getElementById('festival-btn');
        if (!el) return;
        try {
            let data = null;
            let dataIsStale = false;
            try {
                const r = await fetch('/api/festivals');
                if (r.ok) {
                    dataIsStale = r.headers.get('X-Data-Stale') === '1';
                    data = await r.json();
                }
            } catch(e) {}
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
            if (dataIsStale) tip = '数据源暂不可用，以下为缓存数据。\n' + tip;
            el.setAttribute('data-tip', tip.trim());
        } catch(e) { console.error(e); }
    }

export function initFestivalCountdown() {
    setTimeout(updateFestivalCountdown, 500);
}
