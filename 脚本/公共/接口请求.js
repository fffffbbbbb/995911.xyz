// 页面内部请求超时和共享频率控制
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
    const RATE_LIMIT_MAX_CALLS = 50;
    const RATE_LIMIT_STORAGE_KEY = 'sc_api_rate_limit';

    export function checkRateLimit() {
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

    export async function fetchWithTimeout(url, options, timeout) {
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

    export function setToolMessage(container, className, message) {
        const messageEl = document.createElement('div');
        messageEl.className = className;
        messageEl.textContent = message;
        container.replaceChildren(messageEl);
    }

    export async function readApiError(response, fallback) {
        try {
            const data = await response.json();
            if (data && data.error) return data.error;
        } catch (error) {}
        return fallback + '（HTTP ' + response.status + '）';
    }
