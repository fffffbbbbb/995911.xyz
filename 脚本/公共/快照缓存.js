
const CLIENT_RETRY_DELAYS_MS = [1, 3, 10, 30, 60].map((minutes) => minutes * 60 * 1000);

export const SNAPSHOT_CACHE_VERSION = 9;
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const MIDNIGHT_REFRESH_KINDS = new Set(['wbccu', 'festivals']);
const WBCCU_INVALIDATION_MINUTES = [0, 3, 10, 30, 60, 120, 180, 240];

const SNAPSHOT_MAX_AGE_MS = {
    wbccu: 4 * 60 * 60 * 1000,
    status: 10 * 60 * 1000,
    funding: 4 * 60 * 60 * 1000,
    rates: 4 * 60 * 60 * 1000,
    festivals: 12 * 60 * 60 * 1000,
};

export function snapshotMaxAgeMs(kind) {
    const maxAge = SNAPSHOT_MAX_AGE_MS[kind];
    if (!Number.isFinite(maxAge)) throw new Error('未知快照类型：' + kind);
    return maxAge;
}

function nextBeijingMidnight(timestamp = Date.now()) {
    const beijingNow = new Date(timestamp + BEIJING_OFFSET_MS);
    return Date.UTC(
        beijingNow.getUTCFullYear(),
        beijingNow.getUTCMonth(),
        beijingNow.getUTCDate() + 1,
    ) - BEIJING_OFFSET_MS;
}

function nextWbccuInvalidationAt(timestamp = Date.now()) {
    const beijingNow = new Date(timestamp + BEIJING_OFFSET_MS);
    const dayStart = Date.UTC(
        beijingNow.getUTCFullYear(),
        beijingNow.getUTCMonth(),
        beijingNow.getUTCDate(),
    ) - BEIJING_OFFSET_MS;
    for (const minute of WBCCU_INVALIDATION_MINUTES) {
        const scheduledAt = dayStart + minute * 60_000;
        if (scheduledAt > timestamp) return scheduledAt;
    }
    return dayStart + 24 * 60 * 60 * 1000;
}

export function nextSnapshotRefreshAt(kind, now = Date.now()) {
    const maxAgeAt = now + snapshotMaxAgeMs(kind);
    if (kind === 'wbccu') return Math.min(maxAgeAt, nextWbccuInvalidationAt(now));
    return kind === 'festivals' ? Math.min(maxAgeAt, nextBeijingMidnight(now)) : maxAgeAt;
}

export function formatSnapshotTime(timestamp) {
    const value = Number(timestamp);
    if (!Number.isFinite(value) || value <= 0) return '未知';
    const parts = new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(new Date(value));
    const fields = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return fields.year + '-' + fields.month + '-' + fields.day + ' ' + fields.hour + ':' + fields.minute;
}

export function readLocalSnapshot(key, kind) {
    try {
        const entry = JSON.parse(localStorage.getItem(key) || 'null');
        if (!entry || !('data' in entry)) return null;

        const version = entry.cacheVersion ?? entry.scheduleVersion;
        const checkedAt = Number(entry.checkedAt) || Number(entry.savedAt) || 0;
        const contentUpdatedAt = Number(entry.contentUpdatedAt) || Number(entry.updatedAt) || Number(entry.savedAt) || 0;
        const versionValid = version === SNAPSHOT_CACHE_VERSION;
        let expiresAt = versionValid && Number.isFinite(Number(entry.expiresAt))
            ? Number(entry.expiresAt)
            : 0;
        if (versionValid && MIDNIGHT_REFRESH_KINDS.has(kind) && checkedAt > 0) {
            const scheduledExpiry = kind === 'wbccu'
                ? nextWbccuInvalidationAt(checkedAt)
                : nextBeijingMidnight(checkedAt);
            expiresAt = Math.min(expiresAt, scheduledExpiry);
        }
        const fresh = versionValid && expiresAt > Date.now() && entry.stale !== true;

        return {
            ...entry,
            cacheVersion: SNAPSHOT_CACHE_VERSION,
            checkedAt,
            contentUpdatedAt,
            savedAt: checkedAt,
            expiresAt,
            fresh,
            stale: entry.stale === true || !fresh,
        };
    } catch {
        return null;
    }
}

export function writeLocalSnapshot(key, kind, data, response = null) {
    const now = Date.now();
    const headerUpdatedAt = Number(response?.headers?.get('X-Snapshot-Updated-At'));
    const headerCheckedAt = Number(response?.headers?.get('X-Snapshot-Checked-At'));
    const headerRefreshAt = Number(response?.headers?.get('X-Snapshot-Refresh-At'));
    const stale = response?.headers?.get('X-Data-Stale') === '1';
    const checkedAt = Number.isFinite(headerCheckedAt) && headerCheckedAt > 0 ? headerCheckedAt : now;
    const fallbackExpiresAt = nextSnapshotRefreshAt(kind, checkedAt);
    let expiresAt = Number.isFinite(headerRefreshAt) && headerRefreshAt > now
        ? headerRefreshAt
        : fallbackExpiresAt;
    if (MIDNIGHT_REFRESH_KINDS.has(kind)) {
        const scheduledExpiry = kind === 'wbccu'
            ? nextWbccuInvalidationAt(checkedAt)
            : nextBeijingMidnight(checkedAt);
        expiresAt = Math.min(expiresAt, scheduledExpiry);
    }
    const entry = {
        data,
        cacheVersion: SNAPSHOT_CACHE_VERSION,
        contentUpdatedAt: Number.isFinite(headerUpdatedAt) && headerUpdatedAt > 0 ? headerUpdatedAt : now,
        checkedAt,
        expiresAt,
        stale,
    };
    entry.savedAt = entry.checkedAt;
    try { localStorage.setItem(key, JSON.stringify(entry)); } catch {}
    return { ...entry, fresh: !stale && entry.expiresAt > now };
}

export function startSnapshotRefreshLoop(kind, refresh, { immediate = true, isActive = () => true } = {}) {
    let timer = null;
    let running = false;
    let stopped = false;
    let initialRun = immediate;
    let retryAttempt = 0;
    let retryPending = false;
    let nextAt = immediate ? Date.now() : nextSnapshotRefreshAt(kind);

    const stop = () => {
        if (stopped) return;
        stopped = true;
        if (timer !== null) clearTimeout(timer);
        timer = null;
        document.removeEventListener('visibilitychange', onWake);
        window.removeEventListener('focus', onWake);
        window.removeEventListener('online', onWake);
        window.removeEventListener('pageshow', onWake);
    };

    const schedule = (targetAt) => {
        if (stopped) return;
        if (!isActive()) { stop(); return; }
        nextAt = Number.isFinite(targetAt) && targetAt > Date.now()
            ? targetAt
            : nextSnapshotRefreshAt(kind);
        if (timer !== null) clearTimeout(timer);
        timer = null;
        if (document.visibilityState === 'hidden') return;
        timer = setTimeout(() => {
            timer = null;
            void run();
        }, Math.max(250, nextAt - Date.now()));
    };

    const run = async () => {
        if (stopped || running) return;
        if (!isActive()) { stop(); return; }
        if (document.visibilityState === 'hidden') return;
        running = true;
        let targetAt;
        if (!retryPending) retryAttempt = 0;
        try {
            const initial = initialRun;
            const forceRefresh = !initial;
            const result = await refresh({ initial, forceRefresh });
            if (result?.retry === true) {
                const delay = CLIENT_RETRY_DELAYS_MS[Math.min(retryAttempt, CLIENT_RETRY_DELAYS_MS.length - 1)];
                targetAt = Date.now() + delay;
                retryAttempt = Math.min(retryAttempt + 1, CLIENT_RETRY_DELAYS_MS.length - 1);
                retryPending = true;
            } else {
                targetAt = Number.isFinite(result) ? result : nextSnapshotRefreshAt(kind);
                retryAttempt = 0;
                retryPending = false;
            }
            initialRun = false;
        } catch (error) {
            console.error(kind + ' snapshot refresh failed', error);
            const delay = CLIENT_RETRY_DELAYS_MS[Math.min(retryAttempt, CLIENT_RETRY_DELAYS_MS.length - 1)];
            targetAt = Date.now() + delay;
            retryAttempt = Math.min(retryAttempt + 1, CLIENT_RETRY_DELAYS_MS.length - 1);
            retryPending = true;
            initialRun = false;
        }
        running = false;
        if (stopped) return;
        if (!isActive()) { stop(); return; }
        schedule(targetAt);
    };

    function onWake() {
        if (stopped) return;
        if (!isActive()) { stop(); return; }
        if (document.visibilityState !== 'visible') return;
        if (Date.now() >= nextAt) {
            if (timer !== null) clearTimeout(timer);
            timer = null;
            void run();
        } else {
            schedule(nextAt);
        }
    }

    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', onWake);
    window.addEventListener('online', onWake);
    window.addEventListener('pageshow', onWake);
    if (immediate) void run();
    else schedule(nextAt);
    return stop;
}
