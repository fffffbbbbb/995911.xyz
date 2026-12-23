// 星际公民平台、PU 和竞技指挥官状态
import { checkRateLimit, fetchWithTimeout } from '../公共/接口请求.js';
import { formatSnapshotTime, readLocalSnapshot, startSnapshotRefreshLoop, writeLocalSnapshot } from '../公共/快照缓存.js?v=12';

const SERVER_STATUS_CACHE_KEY = 'sc_server_status_snapshot_v2';

function getStatusLabel(status) {
        const labels = { 'operational':'正常运行', 'degraded':'性能下降', 'partial_outage':'部分中断', 'major_outage':'重大故障', 'maintenance':'维护中', 'under_maintenance':'维护中', 'offline':'离线' };
        return labels[status] || status;
    }

    function applyServerStatus(data, dataIsStale = false, checkedAt = 0, contentUpdatedAt = 0) {
        const platformEl = document.getElementById('status-platform');
        const puEl = document.getElementById('status-pu');
        const acEl = document.getElementById('status-ac');
        const systems = data.systems || [];

        const indicators = {
            'platform': platformEl,
            'persistent universe': puEl,
            'arena commander': acEl
        };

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
            const label = getStatusLabel(sys.status);
            const statusItem = el.closest('.ss-status-item') || el.parentElement;
            const freshness = checkedAt ? ' · 最近检查于 ' + formatSnapshotTime(checkedAt) : '';
            const changed = contentUpdatedAt ? ' · 数据变更于 ' + formatSnapshotTime(contentUpdatedAt) : '';
            statusItem.setAttribute('data-tooltip', sys.name + ': ' + label + (dataIsStale ? '（缓存数据）' : '') + freshness + changed);
        });
    }

    async function updateServerStatus({ initial = false, forceRefresh = false } = {}) {
        const platformEl = document.getElementById('status-platform');
        const puEl = document.getElementById('status-pu');
        const acEl = document.getElementById('status-ac');
        if (!platformEl && !puEl && !acEl) return;
        const cached = readLocalSnapshot(SERVER_STATUS_CACHE_KEY, 'status');
        if (cached?.data?.systems) applyServerStatus(cached.data, cached.stale || !cached.fresh, cached.checkedAt, cached.contentUpdatedAt);
        if (cached?.fresh && !forceRefresh) return cached.expiresAt;
        if (!checkRateLimit()) return { retry: true };

        try {
            if (location.protocol === 'file:') throw new Error('请部署后使用');
            const response = await fetchWithTimeout('/api/server-status', {}, 8000);
            if (!response.ok) throw new Error('获取失败');
            const data = await response.json();
            const snapshot = writeLocalSnapshot(SERVER_STATUS_CACHE_KEY, 'status', data, response);
            applyServerStatus(data, snapshot.stale, snapshot.checkedAt, snapshot.contentUpdatedAt);
            return snapshot.stale ? { retry: true } : snapshot.expiresAt;
        } catch (error) {
            console.error('Server status error:', error);
            if (cached?.data?.systems) applyServerStatus(cached.data, true, cached.checkedAt, cached.contentUpdatedAt);
            else [platformEl, puEl, acEl].forEach(el => {
                if (el) { el.style.background = '#666'; el.style.boxShadow = '0 0 6px #666'; el.className = 'ss-indicator unknown'; }
            });
            return { retry: true };
        }
    }

    // =====================================================================

export function initServerStatus() {
    if (!document.getElementById('status-platform')
        && !document.getElementById('status-pu')
        && !document.getElementById('status-ac')) return;
    startSnapshotRefreshLoop('status', updateServerStatus);
}
