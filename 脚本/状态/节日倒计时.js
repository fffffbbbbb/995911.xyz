// 活动节日倒计时
// FESTIVAL COUNTDOWN
    // =====================================================================
import { nextSnapshotRefreshAt, readLocalSnapshot, writeLocalSnapshot } from '../公共/快照缓存.js?v=7';

const FESTIVAL_CACHE_KEY = 'sc_festival_snapshot_v2';

    async function updateFestivalCountdown() {
        const el = document.getElementById('festival-btn');
        if (!el) return;
        const cached = readLocalSnapshot(FESTIVAL_CACHE_KEY, 'festivals');
        let data = cached?.data || null;
        let nextAt = cached?.expiresAt || nextSnapshotRefreshAt('festivals');
        let dataIsStale = Boolean(cached && (cached.stale || !cached.fresh));
        try {
            if (!cached?.fresh) {
                try {
                    const r = await fetch('/api/festivals');
                    if (!r.ok) throw new Error('节日快照读取失败');
                    data = await r.json();
                    const snapshot = writeLocalSnapshot(FESTIVAL_CACHE_KEY, 'festivals', data, r);
                    dataIsStale = snapshot.stale;
                    nextAt = snapshot.expiresAt;
                } catch (error) {
                    console.error(error);
                    if (!data) {
                        el.innerHTML = '🎉 暂无数据';
                        return Date.now() + 60_000;
                    }
                    dataIsStale = true;
                    nextAt = Date.now() + 60_000;
                }
            }
            if (!data?.data?.length) { el.innerHTML = '🎉 暂无数据'; return nextAt; }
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
            if (!all.length) { el.innerHTML = '🎉 暂无数据'; return nextAt; }
            const t = all[0];
            el.innerHTML = '🎉 ' + t.n + ': ' + (t.d <= 0 ? '今日' : t.d + '天');
            let tip = '';
            for (const item of all) { const s = item.d <= 0 ? '今日' : item.d + '天'; tip += item.n + (item.p ? '*' : '') + ': ' + s + '\n'; }
            if (dataIsStale) tip = '数据源暂不可用，以下为缓存数据。\n' + tip;
            el.setAttribute('data-tip', tip.trim());
            return nextAt;
        } catch(e) {
            console.error(e);
            if (!data?.data?.length) return Date.now() + 60_000;
            el.setAttribute('data-tip', '节日服务暂时不可用，正在显示本机保存的数据。');
            return Date.now() + 60_000;
        }
    }

export function initFestivalCountdown() {
    if (!document.getElementById('festival-btn')) return;
    const run = async () => {
        const nextAt = await updateFestivalCountdown();
        setTimeout(run, Math.max(250, (nextAt || nextSnapshotRefreshAt('festivals')) - Date.now()));
    };
    setTimeout(run, 500);
}
