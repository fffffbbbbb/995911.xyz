// 页面内部请求超时和共享频率控制
import { createMissionLoader } from '../工具/任务查询.js?v=mission-query-12';

const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
    const RATE_LIMIT_MAX_CALLS = 50;
    const RATE_LIMIT_STORAGE_KEY = 'sc_api_rate_limit';
    const activeToolLoaders = new WeakMap();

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

    export function setToolMessage(container, className, message, operation = null) {
        if (className === 'tool-loading') {
            activeToolLoaders.get(container)?.cancel();
            const loading = document.createElement('div');
            loading.className = 'tool-loading has-mission-loader';
            const animation = createMissionLoader(message, '正在连接数据源并整理结果…', true);
            activeToolLoaders.set(container, animation);
            loading.append(animation.element);
            container.replaceChildren(loading);
            return animation;
        }
        const messageEl = document.createElement('div');
        messageEl.className = className;
        messageEl.textContent = message;
        if (operation) {
            if (activeToolLoaders.get(container) !== operation || !container.contains(operation.element)) {
                operation.cancel();
                return;
            }
            void operation.finish().then(() => {
                if (activeToolLoaders.get(container) !== operation || !container.contains(operation.element)) return;
                activeToolLoaders.delete(container);
                container.replaceChildren(messageEl);
            });
            return operation;
        }
        activeToolLoaders.get(container)?.cancel();
        activeToolLoaders.delete(container);
        container.replaceChildren(messageEl);
    }

    export async function finishToolLoading(container, operation, renderResult) {
        if (!operation) return false;
        if (activeToolLoaders.get(container) !== operation || !container.contains(operation.element)) {
            operation.cancel();
            if (activeToolLoaders.get(container) === operation) activeToolLoaders.delete(container);
            return false;
        }
        await operation.finish();
        if (activeToolLoaders.get(container) !== operation || !container.contains(operation.element)) return false;
        activeToolLoaders.delete(container);
        renderResult();
        return true;
    }

    export function setInlineLoading(container, message) {
        if (!container) return;
        const loading = createMissionLoader(message, '', true, { inline: true });
        container.replaceChildren(loading.element);
        return loading;
    }

    export async function readApiError(response, fallback) {
        try {
            const data = await response.json();
            if (data && data.error) return data.error;
        } catch (error) {}
        return fallback + '（HTTP ' + response.status + '）';
    }
