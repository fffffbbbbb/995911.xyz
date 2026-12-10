const RSI_ORIGIN = 'https://robertsspaceindustries.com';
const PAGE_SIZE = 32;
const MAX_ORGS = 100;
const MAX_PAGE_CARDS = 50;

function listingPageUrl(page) {
    const url = new URL(`${RSI_ORIGIN}/en/community/orgs/listing`);
    url.searchParams.set('sort', 'size_desc');
    url.searchParams.set('search', '');
    url.searchParams.set('language[]', 'zh');
    url.searchParams.set('pagesize', String(PAGE_SIZE));
    url.searchParams.set('page', String(page));
    return url.href;
}

export const LISTING_URL = listingPageUrl(1);
// Store the complete top-100 directory as one value so each API read uses one KV key.
export const SNAPSHOT_KEY = 'snapshot-v1';
const ALLOWED_ORIGIN = 'https://995911.xyz';
const EDGE_CACHE_PATH = '/api/__fleet-cache/snapshot-v1';
const EDGE_STALE_CACHE_PATH = '/api/__fleet-cache/snapshot-v1/stale';
const EDGE_CACHE_TTL = 1800;
const EDGE_STALE_TTL = 86400;
const MAX_HTML_BYTES = 1_000_000;
let kvSnapshotRead;
let kvSnapshotMemory;

function decodeHtml(value) {
    return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (match, entity) => {
        const key = entity.toLowerCase();
        if (key === 'amp') return '&';
        if (key === 'quot') return '"';
        if (key === 'apos' || key === '#39') return "'";
        if (key === 'lt') return '<';
        if (key === 'gt') return '>';
        if (key === 'nbsp') return ' ';
        const codePoint = key.startsWith('#x')
            ? Number.parseInt(key.slice(2), 16)
            : Number.parseInt(key.slice(1), 10);
        try { return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : match; }
        catch { return match; }
    });
}

function htmlText(value) {
    return decodeHtml(value.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function extractText(markup, expression) {
    const match = markup.match(expression);
    return match ? htmlText(match[1]) : '';
}

function extractAttribute(markup, tag, attribute) {
    const tagMatch = markup.match(new RegExp(`<${tag}\\b[^>]*>`, 'i'));
    if (!tagMatch) return '';
    const attributeMatch = tagMatch[0].match(new RegExp(`\\b${attribute}\\s*=\\s*(["'])(.*?)\\1`, 'i'));
    return attributeMatch ? decodeHtml(attributeMatch[2].trim()) : '';
}

function extractInfo(markup, label) {
    const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const expression = new RegExp(
        `<span\\s+class=["'][^"']*\\blabel\\b[^"']*["']>\\s*${escapedLabel}\\s*:\\s*<\\/span>\\s*<span\\s+class=["'][^"']*\\bvalue\\b[^"']*["']>([\\s\\S]*?)<\\/span>`,
        'i'
    );
    return extractText(markup, expression);
}

function officialImageUrl(path) {
    if (!path) return '';
    try {
        const url = new URL(path, RSI_ORIGIN);
        return url.origin === RSI_ORIGIN && url.pathname.startsWith('/media/') ? url.href : '';
    } catch {
        return '';
    }
}

function parseOrgCard(markup) {
    const href = extractAttribute(markup, 'a', 'href');
    const idMatch = href.match(/^\/orgs\/([A-Za-z0-9_-]+)\/?$/);
    const name = extractText(markup, /<h3\b[^>]*class=["'][^"']*\bname\b[^"']*["'][^>]*>([\s\S]*?)<\/h3>/i);
    const symbol = extractText(markup, /<span\b[^>]*class=["'][^"']*\bsymbol\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    const language = extractInfo(markup, 'Lang');
    const membersText = extractInfo(markup, 'Members').replace(/,/g, '');
    const members = Number.parseInt(membersText, 10);
    if (!idMatch || !name || !symbol || language !== 'Chinese' || !Number.isSafeInteger(members) || members < 0) return null;

    return {
        id: idMatch[1],
        name,
        symbol,
        language,
        archetype: extractInfo(markup, 'Archetype') || '未注明',
        commitment: extractInfo(markup, 'Commitment') || '未注明',
        recruiting: extractInfo(markup, 'Recruiting') || '未注明',
        roleplay: extractInfo(markup, 'Role play') || '未注明',
        members,
        imageUrl: officialImageUrl(extractAttribute(markup, 'img', 'src')),
    };
}

/** Parse one RSI server-rendered page, retaining its exact card order. */
export function parseListingPage(html) {
    if (typeof html !== 'string' || html.length > MAX_HTML_BYTES) throw new Error('RSI 返回内容为空或超出大小限制');
    const matches = [...html.matchAll(/<div\s+class=["'][^"']*\borg-cell\b[^"']*["'][^>]*>([\s\S]*?)(?=<div\s+class=["'][^"']*\borg-cell\b|<\/ul\s*>)/gi)];
    if (matches.length > MAX_PAGE_CARDS) throw new Error(`RSI 单页组织卡片数量不符合预期（检测到 ${matches.length} 条）`);
    const seen = new Set();
    const orgs = [];
    for (const match of matches) {
        const org = parseOrgCard(match[1]);
        if (!org || seen.has(org.id)) continue;
        seen.add(org.id);
        orgs.push(org);
    }
    if (matches.length > 0 && orgs.length < Math.ceil(matches.length * 0.9)) throw new Error(`RSI 组织列表结构不符合预期（检测到 ${matches.length} 条卡片，只能解析 ${orgs.length} 条）`);
    for (let index = 1; index < orgs.length; index += 1) {
        if (orgs[index].members > orgs[index - 1].members) throw new Error('RSI 组织列表顺序与成员数降序不一致');
    }
    return orgs;
}

function isValidSnapshot(snapshot) {
    if (!snapshot || snapshot.schemaVersion !== 1 || typeof snapshot.updatedAt !== 'string' || !Array.isArray(snapshot.orgs)) return false;
    if (snapshot.orgs.length < 5 || snapshot.orgs.length > MAX_ORGS) return false;
    if (snapshot.source?.language !== 'Chinese' || snapshot.source?.sort !== 'size_desc' || snapshot.source?.count !== snapshot.orgs.length) return false;
    return snapshot.orgs.every((org) => org
        && /^[A-Za-z0-9_-]+$/.test(org.id)
        && typeof org.name === 'string' && org.name.length > 0 && org.name.length <= 120
        && typeof org.symbol === 'string' && org.symbol.length > 0 && org.symbol.length <= 40
        && org.language === 'Chinese'
        && Number.isSafeInteger(org.members) && org.members >= 0
        && ['archetype', 'commitment', 'recruiting', 'roleplay', 'language', 'imageUrl'].every((key) => typeof org[key] === 'string'));
}

async function readLimitedText(response, maxBytes) {
    const declaredSize = Number(response.headers.get('Content-Length'));
    if (Number.isFinite(declaredSize) && declaredSize > maxBytes) throw new Error('RSI 返回页面超过大小限制');
    if (!response.body) throw new Error('RSI 没有返回页面内容');

    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            total += value.byteLength;
            if (total > maxBytes) {
                await reader.cancel();
                throw new Error('RSI 返回页面超过大小限制');
            }
            chunks.push(value);
        }
    } finally {
        try { reader.releaseLock(); } catch {}
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return new TextDecoder('utf-8').decode(bytes);
}

export async function refreshSnapshot(env, now = new Date()) {
    if (!env?.FLEET_DIRECTORY) throw new Error('缺少 FLEET_DIRECTORY KV 绑定');
    const organizations = [];
    const seen = new Set();
    let pagesFetched = 0;
    const maxPages = Math.ceil(MAX_ORGS / PAGE_SIZE) + 1;

    for (let page = 1; page <= maxPages && organizations.length < MAX_ORGS; page += 1) {
        const pageUrl = listingPageUrl(page);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10_000);
        let pageOrgs;
        try {
            const response = await fetch(pageUrl, {
                headers: {
                    Accept: 'text/html,application/xhtml+xml',
                    'User-Agent': '995911.xyz fleet directory snapshot bot',
                },
                signal: controller.signal,
            });
            if (!response.ok) throw new Error(`RSI 第 ${page} 页返回 HTTP ${response.status}`);
            if (new URL(response.url || pageUrl).origin !== RSI_ORIGIN) throw new Error('RSI 列表跳转到了非官方域名');
            const contentType = response.headers.get('Content-Type') || '';
            if (!/text\/html/i.test(contentType)) throw new Error('RSI 返回的不是 HTML 页面');
            pageOrgs = parseListingPage(await readLimitedText(response, MAX_HTML_BYTES));
        } finally {
            clearTimeout(timeout);
        }

        if (page === 1 && pageOrgs.length === 0) throw new Error('RSI 中文舰队第一页没有返回组织');
        pagesFetched = page;
        for (const org of pageOrgs) {
            if (seen.has(org.id)) continue;
            seen.add(org.id);
            organizations.push(org);
        }
        if (pageOrgs.length < PAGE_SIZE) break;
    }

    const orgs = organizations.slice(0, MAX_ORGS);
    if (orgs.length < 5) throw new Error(`RSI 中文舰队数量不足（检测到 ${orgs.length} 条）`);
    for (let index = 1; index < orgs.length; index += 1) {
        if (orgs[index].members > orgs[index - 1].members) throw new Error('RSI 跨页组织顺序与成员数降序不一致');
    }

    const snapshot = {
        schemaVersion: 1,
        updatedAt: now.toISOString(),
        source: {
            url: LISTING_URL,
            language: 'Chinese',
            sort: 'size_desc',
            pages: pagesFetched,
            pageSize: PAGE_SIZE,
            limit: MAX_ORGS,
            count: orgs.length,
        },
        orgs,
    };
    if (!isValidSnapshot(snapshot)) throw new Error('RSI 组织快照未通过结构校验');
    await env.FLEET_DIRECTORY.put(SNAPSHOT_KEY, JSON.stringify(snapshot));
    return snapshot;
}

function jsonResponse(data, status, headers = {}) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'X-Content-Type-Options': 'nosniff',
            'Vary': 'Origin',
            'Cache-Control': status >= 400
                ? 'no-store'
                : 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400',
            ...headers,
        },
    });
}

function fleetCacheKey(origin, path) {
    return new Request(new URL(path, origin).href, { method: 'GET' });
}

async function readFleetCache(key) {
    try {
        if (!globalThis.caches?.default) return null;
        const response = await caches.default.match(key);
        if (!response) return null;
        const snapshot = await response.clone().json();
        return isValidSnapshot(snapshot) ? snapshot : null;
    } catch {
        return null;
    }
}

function readSnapshotFromKv(env) {
    if (!env?.FLEET_DIRECTORY) return Promise.resolve(null);
    if (kvSnapshotMemory && kvSnapshotMemory.expiresAt > Date.now()) {
        return Promise.resolve({ snapshot: kvSnapshotMemory.snapshot, source: 'MEMORY' });
    }
    if (!kvSnapshotRead) {
        const pending = (async () => {
            try {
                const value = await env.FLEET_DIRECTORY.get(SNAPSHOT_KEY);
                if (!value) return null;
                const snapshot = JSON.parse(value);
                if (!isValidSnapshot(snapshot)) return null;
                kvSnapshotMemory = { snapshot, expiresAt: Date.now() + EDGE_CACHE_TTL * 1000 };
                return { snapshot, source: 'KV' };
            } catch {
                return null;
            }
        })();
        kvSnapshotRead = pending;
        pending.finally(() => {
            if (kvSnapshotRead === pending) kvSnapshotRead = null;
        }).catch(() => {});
    }
    return kvSnapshotRead;
}

function scheduleFleetCache(context, key, snapshot, ttl) {
    try {
        if (!globalThis.caches?.default) return;
        const response = jsonResponse(snapshot, 200, {
            'Cache-Control': `public, max-age=${ttl}`,
            'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
        });
        const write = caches.default.put(key, response).catch(() => {});
        if (typeof context?.waitUntil === 'function') context.waitUntil(write);
        else void write;
    } catch {
        // The response and KV snapshot remain usable if edge caching is unavailable.
    }
}

function snapshotResponse(snapshot, cacheState, stale = false) {
    return jsonResponse(snapshot, 200, {
        'Vary': 'Origin',
        'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
        'Access-Control-Expose-Headers': 'X-Fleet-Cache, X-Data-Stale',
        'X-Fleet-Cache': cacheState,
        ...(stale ? {
            'Cache-Control': 'public, max-age=60',
            'X-Data-Stale': '1',
        } : {}),
    });
}

export async function handleRequest(request, env, context) {
    const url = new URL(request.url);
    if (url.pathname.replace(/\/+$/, '') !== '/api/fleets') return jsonResponse({ error: 'Not found' }, 404);

    if (!env?.FLEET_API_LIMITER) {
        return jsonResponse({ error: 'Fleet rate limiter is not configured' }, 503, { 'Cache-Control': 'no-store' });
    }
    const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
    const { success } = await env.FLEET_API_LIMITER.limit({ key: clientIp });
    if (!success) {
        const rateLimitHeaders = {
            'Cache-Control': 'no-store',
            'Retry-After': '60',
        };
        if (request.headers.get('Origin') === ALLOWED_ORIGIN) {
            rateLimitHeaders['Access-Control-Allow-Origin'] = ALLOWED_ORIGIN;
        }
        return jsonResponse({ error: '请求过于频繁，请一分钟后再试' }, 429, rateLimitHeaders);
    }

    const origin = request.headers.get('Origin');
    if (origin && origin !== ALLOWED_ORIGIN) return jsonResponse({ error: 'Origin not allowed' }, 403);
    if (request.method === 'OPTIONS') {
        return new Response(null, {
            status: 204,
            headers: {
                'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
                'Access-Control-Allow-Methods': 'GET, OPTIONS',
                'Access-Control-Allow-Headers': 'Accept',
                'Access-Control-Max-Age': '600',
                'Vary': 'Origin',
                'X-Content-Type-Options': 'nosniff',
                'Cache-Control': 'public, max-age=600, s-maxage=600',
            },
        });
    }
    if (request.method !== 'GET') return jsonResponse({ error: 'Method not allowed' }, 405, { Allow: 'GET, OPTIONS' });
    if (url.search) return jsonResponse({ error: 'Query parameters are not supported' }, 400);

    const freshKey = fleetCacheKey(url.origin, EDGE_CACHE_PATH);
    const staleKey = fleetCacheKey(url.origin, EDGE_STALE_CACHE_PATH);
    const freshSnapshot = await readFleetCache(freshKey);
    if (freshSnapshot) return snapshotResponse(freshSnapshot, 'HIT');

    const cachedSnapshot = await readSnapshotFromKv(env);

    if (cachedSnapshot) {
        if (cachedSnapshot.source === 'KV') {
            scheduleFleetCache(context, freshKey, cachedSnapshot.snapshot, EDGE_CACHE_TTL);
            scheduleFleetCache(context, staleKey, cachedSnapshot.snapshot, EDGE_STALE_TTL);
        }
        return snapshotResponse(cachedSnapshot.snapshot, cachedSnapshot.source);
    }

    const staleSnapshot = await readFleetCache(staleKey);
    if (staleSnapshot) return snapshotResponse(staleSnapshot, 'STALE', true);

    const message = env?.FLEET_DIRECTORY
        ? 'Fleet snapshot is unavailable or invalid'
        : 'Fleet snapshot is not configured';
    return jsonResponse({ error: message }, 503, { 'Cache-Control': 'no-store' });
}

export default {
    fetch: handleRequest,
    async scheduled(_controller, env) {
        try {
            const snapshot = await refreshSnapshot(env);
            kvSnapshotMemory = { snapshot, expiresAt: Date.now() + EDGE_CACHE_TTL * 1000 };
            console.log(`已更新 RSI 中文舰队前 ${snapshot.orgs.length} 名快照`);
        } catch (error) {
            // Deliberately leave the last valid KV value untouched on any upstream or parse failure.
            console.error('Fleet snapshot refresh failed; keeping the previous snapshot.', error);
        }
    },
};
