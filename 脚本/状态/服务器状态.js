// 星际公民平台、PU 和竞技指挥官状态
import { checkRateLimit, fetchWithTimeout } from '../公共/接口请求.js';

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
            const dataIsStale = response.headers.get('X-Data-Stale') === '1';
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
                statusItem.setAttribute('data-tooltip', sys.name + ': ' + label + (dataIsStale ? '（缓存数据）' : ''));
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

export function initServerStatus() {
    scheduleServerUpdate();
}
