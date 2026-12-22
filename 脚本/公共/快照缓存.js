const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const HALF_HOUR_MS = 30 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export const SNAPSHOT_CACHE_VERSION = 3;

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

function hashScheduleSeed(seed) {
    let hash = 2166136261;
    for (let index = 0; index < seed.length; index += 1) {
        hash ^= seed.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function jitteredTime(kind, baseTime) {
    const offsets = kind === 'status' ? [-3, -2, -1, 1, 2, 3] : [-3, -2, -1, 0, 1, 2, 3];
    const offset = offsets[hashScheduleSeed(`${kind}:${baseTime}`) % offsets.length];
    return baseTime + offset * MINUTE_MS;
}

export function snapshotScheduleForDay(kind, dayStart) {
    const bases = [];
    if (kind === 'status') {
        for (let slot = 0; slot < 48; slot += 1) bases.push(dayStart + slot * HALF_HOUR_MS);
    } else if (kind === 'wbccu') {
        for (let hour = 0; hour < 24; hour += 1) bases.push(dayStart + hour * 60 * MINUTE_MS);
        for (let hour = 0; hour < 4; hour += 1) bases.push(dayStart + hour * 60 * MINUTE_MS + HALF_HOUR_MS);
    } else if (kind === 'funding') {
        for (let hour = 0; hour < 24; hour += 1) bases.push(dayStart + hour * 60 * MINUTE_MS + 20 * MINUTE_MS);
    } else if (kind === 'rates') {
        for (let hour = 0; hour < 24; hour += 4) bases.push(dayStart + hour * 60 * MINUTE_MS + 10 * MINUTE_MS);
    } else if (kind === 'festivals') {
        bases.push(dayStart + 40 * MINUTE_MS);
    } else {
        throw new Error(`未知快照类型：${kind}`);
    }
    return kind === 'wbccu' ? bases : bases.map((base) => jitteredTime(kind, base));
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
