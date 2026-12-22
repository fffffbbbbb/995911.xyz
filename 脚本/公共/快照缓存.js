const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const HALF_HOUR_MS = 30 * 60 * 1000;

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

export function nextSnapshotRefreshAt(kind, now = Date.now()) {
    if (kind === 'wbccu') {
        const currentBeijing = now + BEIJING_OFFSET_MS;
        let candidate = Math.floor(currentBeijing / HALF_HOUR_MS) * HALF_HOUR_MS + HALF_HOUR_MS;
        for (let index = 0; index < 60; index += 1, candidate += HALF_HOUR_MS) {
            const date = new Date(candidate);
            const hour = date.getUTCHours();
            const minute = date.getUTCMinutes();
            if (minute === 0 || (minute === 30 && hour < 4)) {
                return candidate - BEIJING_OFFSET_MS;
            }
        }
    }

    const { year, month, day, hour, minute } = beijingParts(now);
    if (kind === 'status') {
        const nextMinute = (Math.floor(minute / 10) + 1) * 10;
        return beijingTimestamp(year, month, day, hour, nextMinute);
    }
    if (kind === 'rates') {
        let candidateHour = hour;
        let candidateMinute = 10;
        if (minute >= candidateMinute || candidateHour % 4 !== 0) {
            candidateHour += 4 - (candidateHour % 4 || 4);
            if (candidateHour <= hour) candidateHour += 4;
        }
        if (candidateHour > 23) {
            const nextDay = new Date(Date.UTC(year, month, day + 1));
            return beijingTimestamp(nextDay.getUTCFullYear(), nextDay.getUTCMonth(), nextDay.getUTCDate(), 0, 10);
        }
        return beijingTimestamp(year, month, day, candidateHour, candidateMinute);
    }
    if (kind === 'funding') {
        return beijingTimestamp(year, month, day, hour + (minute >= 20 ? 1 : 0), 20);
    }
    if (kind === 'festivals') {
        const todayRefresh = beijingTimestamp(year, month, day, 0, 40);
        return todayRefresh > now
            ? todayRefresh
            : beijingTimestamp(year, month, day + 1, 0, 40);
    }
    throw new Error(`未知快照类型：${kind}`);
}

export function readLocalSnapshot(key, kind) {
    try {
        const entry = JSON.parse(localStorage.getItem(key) || 'null');
        if (!entry || !Number.isFinite(entry.savedAt) || !('data' in entry)) return null;
        const expiresAt = Number.isFinite(entry.expiresAt)
            ? entry.expiresAt
            : nextSnapshotRefreshAt(kind, entry.savedAt);
        return { ...entry, expiresAt, fresh: Date.now() < expiresAt };
    } catch {
        return null;
    }
}

export function writeLocalSnapshot(key, kind, data, response = null) {
    const headerUpdatedAt = Number(response?.headers?.get('X-Snapshot-Updated-At'));
    const headerRefreshAt = Number(response?.headers?.get('X-Snapshot-Refresh-At'));
    const entry = {
        data,
        savedAt: Number.isFinite(headerUpdatedAt) && headerUpdatedAt > 0 ? headerUpdatedAt : Date.now(),
        expiresAt: Number.isFinite(headerRefreshAt) && headerRefreshAt > Date.now()
            ? headerRefreshAt
            : nextSnapshotRefreshAt(kind),
        stale: response?.headers?.get('X-Data-Stale') === '1',
    };
    try { localStorage.setItem(key, JSON.stringify(entry)); } catch {}
    return { ...entry, fresh: true };
}
