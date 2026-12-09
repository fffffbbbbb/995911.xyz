const RSI_ORIGIN = 'https://robertsspaceindustries.com';
export const LISTING_URL = `${RSI_ORIGIN}/en/community/orgs/listing?sort=size_desc&search=&language%5B%5D=zh&pagesize=12&page=1`;
export const SNAPSHOT_KEY = 'snapshot-v1';
const ALLOWED_ORIGIN = 'https://995911.xyz';
const MAX_HTML_BYTES = 1_000_000;
const MAX_ORGS = 50;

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

/** Parse RSI's server-rendered first page, retaining its exact card order. */
export function parseListingHtml(html, updatedAt = new Date().toISOString()) {
    if (typeof html !== 'string' || html.length > MAX_HTML_BYTES) throw new Error('RSI 返回内容为空或超出大小限制');
    const matches = [...html.matchAll(/<div\s+class=["'][^"']*\borg-cell\b[^"']*["'][^>]*>([\s\S]*?)(?=<div\s+class=["'][^"']*\borg-cell\b|<\/ul\s*>)/gi)];
    if (matches.length < 5 || matches.length > MAX_ORGS) throw new Error(`RSI 组织卡片数量不符合预期（检测到 ${matches.length} 条）`);
    const seen = new Set();
    const orgs = [];
    for (const match of matches) {
        const org = parseOrgCard(match[1]);
        if (!org || seen.has(org.id)) continue;
        seen.add(org.id);
        orgs.push(org);
    }
    if (orgs.length < Math.ceil(matches.length * 0.9)) throw new Error(`RSI 组织列表结构不符合预期（检测到 ${matches.length} 条卡片，只能解析 ${orgs.length} 条）`);
    for (let index = 1; index < orgs.length; index += 1) {
        if (orgs[index].members > orgs[index - 1].members) throw new Error('RSI 组织列表顺序与成员数降序不一致');
    }

    return {
        schemaVersion: 1,
        updatedAt,
        source: {
            url: LISTING_URL,
            language: 'Chinese',
            sort: 'size_desc',
            page: 1,
            count: orgs.length,
        },
        orgs,
    };
}

function isValidSnapshot(snapshot) {
    if (!snapshot || snapshot.schemaVersion !== 1 || typeof snapshot.updatedAt !== 'string' || !Array.isArray(snapshot.orgs)) return false;
    if (snapshot.orgs.length < 5 || snapshot.orgs.length > MAX_ORGS) return false;
    return snapshot.orgs.every((org) => org
        && /^[A-Za-z0-9_-]+$/.test(org.id)
        && typeof org.name === 'string' && org.name.length > 0 && org.name.length <= 120
        && typeof org.symbol === 'string' && org.symbol.length > 0 && org.symbol.length <= 40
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
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
        const response = await fetch(LISTING_URL, {
            headers: {
                Accept: 'text/html,application/xhtml+xml',
                'User-Agent': '995911.xyz fleet directory snapshot bot',
            },
            signal: controller.signal,
        });
        if (!response.ok) throw new Error(`RSI 返回 HTTP ${response.status}`);
        if (new URL(response.url || LISTING_URL).origin !== RSI_ORIGIN) throw new Error('RSI 列表跳转到了非官方域名');
        const contentType = response.headers.get('Content-Type') || '';
        if (!/text\/html/i.test(contentType)) throw new Error('RSI 返回的不是 HTML 页面');
        const html = await readLimitedText(response, MAX_HTML_BYTES);
        const snapshot = parseListingHtml(html, now.toISOString());
        if (!isValidSnapshot(snapshot)) throw new Error('RSI 组织快照未通过结构校验');
        await env.FLEET_DIRECTORY.put(SNAPSHOT_KEY, JSON.stringify(snapshot));
        return snapshot;
    } finally {
        clearTimeout(timeout);
    }
}

function jsonResponse(data, status, headers = {}) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'X-Content-Type-Options': 'nosniff',
            'Vary': 'Origin',
            'Cache-Control': 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400',
            ...headers,
        },
    });
}

export async function handleRequest(request, env) {
    const url = new URL(request.url);
    if (url.pathname.replace(/\/+$/, '') !== '/api/fleets') return jsonResponse({ error: 'Not found' }, 404);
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
            },
        });
    }
    if (request.method !== 'GET') return jsonResponse({ error: 'Method not allowed' }, 405, { Allow: 'GET, OPTIONS' });
    if (!env?.FLEET_DIRECTORY) return jsonResponse({ error: 'Fleet snapshot is not configured' }, 503, { 'Cache-Control': 'no-store' });

    const value = await env.FLEET_DIRECTORY.get(SNAPSHOT_KEY);
    if (!value) return jsonResponse({ error: 'Fleet snapshot is not initialized' }, 503, { 'Cache-Control': 'no-store' });
    let snapshot;
    try { snapshot = JSON.parse(value); }
    catch { return jsonResponse({ error: 'Fleet snapshot is invalid' }, 503, { 'Cache-Control': 'no-store' }); }
    if (!isValidSnapshot(snapshot)) return jsonResponse({ error: 'Fleet snapshot failed validation' }, 503, { 'Cache-Control': 'no-store' });
    return jsonResponse(snapshot, 200, { 'Vary': 'Origin', 'Access-Control-Allow-Origin': ALLOWED_ORIGIN });
}

export default {
    fetch: handleRequest,
    async scheduled(_controller, env) {
        try {
            const snapshot = await refreshSnapshot(env);
            console.log(`Updated Chinese fleet snapshot: ${snapshot.orgs.length} organizations`);
        } catch (error) {
            // Deliberately leave the last valid KV value untouched on any upstream or parse failure.
            console.error('Fleet snapshot refresh failed; keeping the previous snapshot.', error);
        }
    },
};
