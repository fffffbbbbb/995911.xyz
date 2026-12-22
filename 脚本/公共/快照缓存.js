const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const HALF_HOUR_MS = 30 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const TEN_MINUTES_MS = 10 * MINUTE_MS;

export const SNAPSHOT_CACHE_VERSION = 8;

function beijingParts(timestamp) {
    const shifted = new Date(timestamp + BEIJING_OFFSET_MS);
    return {
        year: shifted.getUTCFullYear(),
        month: shifted.getUTCMonth(),
        day: shifted.getUTCDate(),
        hour: shifted.getUTCHours(),
        minute: shifted.getUTCMinutes(),
    };
}

function beijingTimestamp(year, month, day, hour, minute) {
    return Date.UTC(year, month, day, hour, minute) - BEIJING_OFFSET_MS;
}

function beijingDayStart(timestamp, dayOffset = 0) {
    const { year, month, day } = beijingParts(timestamp);
    const shifted = new Date(Date.UTC(year, month, day + dayOffset));
    return beijingTimestamp(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), 0, 0);
}

export function snapshotScheduleForDay(kind, dayStart) {
    const bases = [];
    if (kind === 'status') {
        for (let slot = 0; slot < 144; slot += 1) bases.push(dayStart + slot * TEN_MINUTES_MS);
    } else if (kind === 'wbccu') {
        for (let hour = 0; hour < 24; hour += 4) bases.push(dayStart + hour * 60 * MINUTE_MS);
        for (let hour = 0; hour < 4; hour += 1) bases.push(dayStart + hour * 60 * MINUTE_MS + HALF_HOUR_MS);
        bases.push(dayStart + 5 * MINUTE_MS, dayStart + 10 * MINUTE_MS);
    } else if (kind === 'funding') {
        for (let hour = 0; hour < 24; hour += 4) bases.push(dayStart + hour * 60 * MINUTE_MS);
    } else if (kind === 'rates') {
        for (let hour = 0; hour < 24; hour += 4) bases.push(dayStart + hour * 60 * MINUTE_MS);
    } else if (kind === 'festivals') {
        bases.push(dayStart, dayStart + 12 * 60 * MINUTE_MS);
    } else {
        throw new Error(`未知快照类型：${kind}`);
    }
    return bases.sort((left, right) => left - right);
}

function getNearbyScheduleTimes(kind, timestamp) {
    return [-1, 0, 1, 2].flatMap((offset) =>
        snapshotScheduleForDay(kind, beijingDayStart(timestamp, offset)));
}

export function nextSnapshotRefreshAt(kind, now = Date.now()) {
    const next = getNearbyScheduleTimes(kind, now)
        .filter((plannedAt) => plannedAt > now)
        .sort((left, right) => left - right)[0];
    if (!Number.isFinite(next)) throw new Error(`无法计算 ${kind} 下次刷新时间`);
    return next;
}

export function nextSnapshotCheckAt(kind, _preferredAt, now = Date.now()) {
    // 客户端只在计划刷新时段检查边缘快照，不因本地缓存的旧过期时间提前请求。
    return nextSnapshotRefreshAt(kind, now);
}

export function isSnapshotRefreshDueNow(kind, now = Date.now()) {
    const currentMinute = Math.floor(now / MINUTE_MS) * MINUTE_MS;
    return getNearbyScheduleTimes(kind, currentMinute).includes(currentMinute);
}

export function readLocalSnapshot(key, kind) {
    try {
        const entry = JSON.parse(localStorage.getItem(key) || 'null');
        if (!entry || !Number.isFinite(entry.savedAt) || !('data' in entry)) return null;
        const scheduleChanged = entry.scheduleVersion !== SNAPSHOT_CACHE_VERSION;
        const expiresAt = !scheduleChanged && Number.isFinite(entry.expiresAt)
            ? entry.expiresAt
            : nextSnapshotRefreshAt(kind, entry.savedAt);
        return { ...entry, expiresAt, fresh: !scheduleChanged && Date.now() < expiresAt };
    } catch {
        return null;
    }
}

export function writeLocalSnapshot(key, kind, data, response = null) {
    const headerUpdatedAt = Number(response?.headers?.get('X-Snapshot-Updated-At'));
    const headerRefreshAt = Number(response?.headers?.get('X-Snapshot-Refresh-At'));
    const entry = {
        data,
        scheduleVersion: SNAPSHOT_CACHE_VERSION,
        savedAt: Number.isFinite(headerUpdatedAt) && headerUpdatedAt > 0 ? headerUpdatedAt : Date.now(),
        expiresAt: Number.isFinite(headerRefreshAt) && headerRefreshAt > Date.now()
            ? headerRefreshAt
            : nextSnapshotRefreshAt(kind),
        stale: response?.headers?.get('X-Data-Stale') === '1',
    };
    try { localStorage.setItem(key, JSON.stringify(entry)); } catch {}
    return { ...entry, fresh: true };
}

export function startSnapshotRefreshLoop(kind, refresh, { immediate = true, isActive = () => true } = {}) {
    const loopStartedAt = Date.now();
    const initialScheduledAt = nextSnapshotRefreshAt(kind, loopStartedAt);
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
            const forceRefresh = !initial
                || isSnapshotRefreshDueNow(kind)
                || (initial && Date.now() >= initialScheduledAt);
            const result = await refresh({ initial, forceRefresh });
            if (result?.retry === true) {
                const retryDelays = [MINUTE_MS, 3 * MINUTE_MS, 10 * MINUTE_MS];
                targetAt = retryAttempt < retryDelays.length
                    ? Date.now() + retryDelays[retryAttempt]
                    : nextSnapshotRefreshAt(kind);
                if (retryAttempt < retryDelays.length) {
                    retryAttempt += 1;
                    retryPending = true;
                } else {
                    retryAttempt = 0;
                    retryPending = false;
                }
            } else {
                targetAt = result;
                retryAttempt = 0;
                retryPending = false;
            }
            initialRun = false;
        } catch (error) {
            console.error(`${kind} snapshot refresh failed`, error);
            const retryDelays = [MINUTE_MS, 3 * MINUTE_MS, 10 * MINUTE_MS];
            targetAt = retryAttempt < retryDelays.length
                ? Date.now() + retryDelays[retryAttempt]
                : nextSnapshotRefreshAt(kind);
            if (retryAttempt < retryDelays.length) {
                retryAttempt += 1;
                retryPending = true;
            } else {
                retryAttempt = 0;
                retryPending = false;
            }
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
    if (immediate) void run();
    else schedule(nextAt);
    return stop;
}
