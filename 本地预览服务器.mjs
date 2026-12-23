// 本地预览用服务器：提供项目静态文件和本地 API 数据。
// 运行: node 本地预览服务器.mjs
// 访问: http://localhost:3000

import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { loadMerchantRates } from './functions/api/_商家汇率.js';
import { snapshotMaxAgeMs } from './脚本/公共/快照缓存.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const previewCodeFingerprint = ['本地预览服务器.mjs']
  .map((file) => createHash('sha256').update(fs.readFileSync(path.join(__dirname, file))).digest('hex'))
  .join(':');
const PORT = Number(process.env.TREE_LOCAL_PREVIEW_PORT || 3000);
let merchantRateCache = null;
let merchantRateRequest = null;
const liveApiSnapshots = new Map();
const liveApiPending = new Map();

async function serveMerchantRates(req, res) {
  if (req.method !== 'GET') {
    res.writeHead(405);
    res.end();
    return;
  }
  if (!merchantRateCache || Date.now() - merchantRateCache.time >= 900_000) {
    if (!merchantRateRequest) {
      merchantRateRequest = (async () => {
        const response = await loadMerchantRates();
        const body = await response.text();
        if (response.ok) merchantRateCache = { body, time: Date.now() };
        return { status: response.status, body };
      })().finally(() => { merchantRateRequest = null; });
    }
    const result = await merchantRateRequest;
    res.writeHead(result.status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': result.status === 200 ? 'public, max-age=300' : 'no-store',
    });
    res.end(result.body);
    return;
  }
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
  res.end(merchantRateCache.body);
}
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript',
  '.css': 'text/css', '.png': 'image/png', '.avif': 'image/avif',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.json': 'application/json',
};

function serveFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const sendFile = (err, data, actualExt) => {
    if (err) { res.writeHead(404); res.end('Not Found'); return; }
    res.writeHead(200, {
      'Content-Type': MIME[actualExt] || 'application/octet-stream',
      'Cache-Control': actualExt === '.avif' ? 'public, max-age=86400' : 'no-store',
    });
    res.end(data);
  };
  fs.readFile(filePath, (err, data) => {
    // 已打开的旧预览页可能仍请求转码前的图片地址。
    if (err?.code === 'ENOENT' && ['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
      const avifPath = filePath.slice(0, -ext.length) + '.avif';
      fs.readFile(avifPath, (avifError, avifData) => sendFile(avifError, avifData, '.avif'));
      return;
    }
    sendFile(err, data, ext);
  });
}

function fetchProxyGet(url, contentType) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, (proxyRes) => {
    const chunks = [];
    let totalBytes = 0;
    proxyRes.on('data', chunk => {
      totalBytes += chunk.byteLength;
      if (totalBytes > 1_500_000) {
          request.destroy(new Error('Upstream response too large'));
        return;
      }
      chunks.push(chunk);
    });
    proxyRes.on('end', () => {
      clearTimeout(timeout);
        resolve({ status: proxyRes.statusCode, body: Buffer.concat(chunks), contentType: contentType || 'application/json' });
    });
  });
    const timeout = setTimeout(() => request.destroy(new Error('Upstream request timed out')), 8000);
    request.on('error', error => {
      clearTimeout(timeout);
      reject(error);
    });
  });
}

function fetchProxyPost(host, pathname, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const opts = { hostname: host, port: 443, path: pathname, method: 'POST', headers: { 'Content-Type': 'application/json', ...headers } };
    const req = https.request(opts, (proxyRes) => {
      const chunks = [];
      let totalBytes = 0;
      proxyRes.on('data', chunk => {
        totalBytes += chunk.byteLength;
        if (totalBytes > 1_500_000) {
          req.destroy(new Error('Upstream response too large'));
          return;
        }
        chunks.push(chunk);
      });
      proxyRes.on('end', () => resolve({ status: proxyRes.statusCode, body: Buffer.concat(chunks), contentType: 'application/json' }));
    });
    req.setTimeout(12000, () => req.destroy(new Error('Upstream request timed out')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function sendProxyResult(res, result, extraHeaders = {}) {
  if (res.headersSent) return;
  res.writeHead(result.status || 200, {
    'Content-Type': result.contentType || 'application/json',
    'Access-Control-Allow-Origin': '*',
    ...extraHeaders,
  });
  res.end(result.body);
}

function serveLocalSnapshot(kind, loader, res) {
  const now = Date.now();
  const cached = liveApiSnapshots.get(kind);
  if (cached && now < cached.refreshAt) {
    sendProxyResult(res, cached, {
      'Cache-Control': 'no-store',
      'X-Snapshot-Updated-At': String(cached.updatedAt),
      'X-Snapshot-Checked-At': String(cached.checkedAt),
      'X-Snapshot-Refresh-At': String(cached.refreshAt),
      'X-Snapshot-Source': 'local-memory',
      'X-Data-Stale': '0',
    });
    return;
  }

  let pending = liveApiPending.get(kind);
  if (!pending) {
    pending = Promise.resolve().then(loader).then((result) => {
      if (result.status >= 200 && result.status < 300) {
        const checkedAt = Date.now();
        const previousBody = cached?.body ? Buffer.from(cached.body) : null;
        const nextBody = Buffer.from(result.body);
        const contentChanged = !previousBody || !previousBody.equals(nextBody);
        const updatedAt = contentChanged ? checkedAt : cached.updatedAt;
        const snapshot = { ...result, updatedAt, checkedAt, refreshAt: checkedAt + snapshotMaxAgeMs(kind) };
        liveApiSnapshots.set(kind, snapshot);
        return snapshot;
      }
      throw new Error(`上游 HTTP ${result.status}`);
    }).finally(() => liveApiPending.delete(kind));
    liveApiPending.set(kind, pending);
  }

  pending.then((snapshot) => sendProxyResult(res, snapshot, {
    'Cache-Control': 'no-store',
    'X-Snapshot-Updated-At': String(snapshot.updatedAt),
    'X-Snapshot-Checked-At': String(snapshot.checkedAt),
    'X-Snapshot-Refresh-At': String(snapshot.refreshAt),
    'X-Snapshot-Source': 'local-memory',
    'X-Data-Stale': '0',
  })).catch((error) => {
    const fallback = liveApiSnapshots.get(kind);
    if (fallback) {
      const retryAt = Date.now() + 30_000;
      sendProxyResult(res, fallback, {
        'Cache-Control': 'no-store',
        'X-Snapshot-Updated-At': String(fallback.updatedAt),
        'X-Snapshot-Checked-At': String(fallback.checkedAt),
        'X-Snapshot-Refresh-At': String(retryAt),
        'X-Snapshot-Source': 'local-memory-stale',
        'X-Data-Stale': '1',
      });
      return;
    }
    sendProxyResult(res, { status: 502, body: Buffer.from(JSON.stringify({ error: error.message })), contentType: 'application/json; charset=utf-8' });
  });
}

function proxyGet(url, res, contentType, cacheKind = null) {
  const loader = () => fetchProxyGet(url, contentType);
  if (cacheKind) return serveLocalSnapshot(cacheKind, loader, res);
  loader().then((result) => sendProxyResult(res, result)).catch((error) => {
    sendProxyResult(res, { status: 502, body: Buffer.from(JSON.stringify({ error: error.message })), contentType: 'application/json; charset=utf-8' });
  });
}

function proxyPost(host, pathname, body, headers, res, cacheKind = null) {
  const loader = () => fetchProxyPost(host, pathname, body, headers);
  if (cacheKind) return serveLocalSnapshot(cacheKind, loader, res);
  loader().then((result) => sendProxyResult(res, result)).catch((error) => {
    sendProxyResult(res, { status: 502, body: Buffer.from(JSON.stringify({ error: error.message })), contentType: 'application/json; charset=utf-8' });
  });
}

const MISSION_UPSTREAM = 'https://api.star-citizen.wiki/api/missions';
const MISSION_PAGE_SIZE = 30;
const MISSION_MAX_PAGE_COUNT = Math.ceil(5000 / MISSION_PAGE_SIZE);
const MISSION_PREVIEW_TTL = 24 * 60 * 60 * 1000;
const MISSION_MAX_PAGE_BYTES = 3_000_000;
let missionPreviewSnapshot = null;
let missionPreviewPending = null;

function readMissionApiPage(page) {
  const upstream = new URL(MISSION_UPSTREAM);
  upstream.searchParams.set('page[number]', String(page));
  upstream.searchParams.set('page[size]', String(MISSION_PAGE_SIZE));

  return new Promise((resolve, reject) => {
    const request = https.get(upstream, {
      headers: { Accept: 'application/json', 'User-Agent': '995911.xyz local mission preview' },
    }, (proxyRes) => {
      const chunks = [];
      let totalBytes = 0;
      proxyRes.on('data', (chunk) => {
        totalBytes += chunk.byteLength;
        if (totalBytes > MISSION_MAX_PAGE_BYTES) {
          request.destroy(new Error('任务预览数据超过大小限制'));
          return;
        }
        chunks.push(chunk);
      });
      proxyRes.on('end', () => {
        if (proxyRes.statusCode < 200 || proxyRes.statusCode >= 300) {
          reject(new Error(`任务 API 第 ${page} 页返回 HTTP ${proxyRes.statusCode}`));
          return;
        }
        try {
          const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          const meta = payload?.meta;
          const valid = Array.isArray(payload?.data) && payload.data.length <= MISSION_PAGE_SIZE
            && payload.data.every((mission) => mission && typeof mission.uuid === 'string' && typeof mission.title === 'string')
            && Number.isInteger(meta?.current_page) && meta.current_page === page
            && Number.isInteger(meta?.last_page) && meta.last_page > 0 && meta.last_page <= MISSION_MAX_PAGE_COUNT
            && Number.isInteger(meta?.total) && meta.total > 0 && meta.total <= 5000
            && meta.per_page === MISSION_PAGE_SIZE
            && meta.last_page === Math.ceil(meta.total / MISSION_PAGE_SIZE);
          if (!valid) throw new Error('任务 API 数据格式不正确');
          resolve(payload);
        } catch (error) {
          reject(error);
        }
      });
    });
    request.setTimeout(15000, () => request.destroy(new Error('任务 API 请求超时')));
    request.on('error', reject);
  });
}

async function buildMissionPreviewSnapshot() {
  const first = await readMissionApiPage(1);
  const now = new Date();
  const snapshotId = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return {
    manifest: {
      schemaVersion: 1,
      snapshotId,
      updatedAt: now.toISOString(),
      pageSize: MISSION_PAGE_SIZE,
      pageCount: first.meta.last_page,
      total: first.meta.total,
      source: MISSION_UPSTREAM,
    },
    pages: new Map([[1, first]]),
    pendingPages: new Map(),
    expiresAt: Date.now() + MISSION_PREVIEW_TTL,
  };
}

async function getMissionPreviewSnapshot() {
  if (missionPreviewSnapshot && missionPreviewSnapshot.expiresAt > Date.now()) return missionPreviewSnapshot;
  if (!missionPreviewPending) {
    missionPreviewPending = buildMissionPreviewSnapshot()
      .then((snapshot) => { missionPreviewSnapshot = snapshot; return snapshot; })
      .finally(() => { missionPreviewPending = null; });
  }
  try {
    return await missionPreviewPending;
  } catch (error) {
    if (missionPreviewSnapshot) return missionPreviewSnapshot;
    throw error;
  }
}

async function getMissionPreviewPage(snapshot, page) {
  if (snapshot.pages.has(page)) return snapshot.pages.get(page);
  if (snapshot.pendingPages.has(page)) return snapshot.pendingPages.get(page);
  const pending = readMissionApiPage(page).then((payload) => {
    if (payload.meta.last_page !== snapshot.manifest.pageCount || payload.meta.total !== snapshot.manifest.total) {
      throw new Error('任务 API 分页信息在读取期间发生变化');
    }
    snapshot.pages.set(page, payload);
    return payload;
  });
  snapshot.pendingPages.set(page, pending);
  try {
    return await pending;
  } finally {
    if (snapshot.pendingPages.get(page) === pending) snapshot.pendingPages.delete(page);
  }
}

async function serveMissionPreviewSnapshot(url, res) {
  try {
    const snapshot = await getMissionPreviewSnapshot();
    const pathname = url.pathname;
    let payload;
    if (pathname === '/api/preview/missions/v1/latest.json') {
      payload = snapshot.manifest;
    } else {
      const match = pathname.match(/^\/api\/preview\/missions\/v1\/snapshots\/([0-9]{8}T[0-9]{6}Z)\/page-(\d+)\.json$/);
      const page = Number(match?.[2]);
      if (!match || match[1] !== snapshot.manifest.snapshotId || !Number.isInteger(page)
          || page < 1 || page > snapshot.manifest.pageCount) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ error: '本地任务快照页面不存在。' }));
        return;
      }
      payload = await getMissionPreviewPage(snapshot, page);
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(payload));
  } catch (error) {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ error: error.message || '无法读取任务预览数据。' }));
  }
}

http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  if (url.pathname === '/__preview-health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ version: 11, codeFingerprint: previewCodeFingerprint }));
    return;
  }

  if (url.pathname.startsWith('/api/preview/missions/v1/')) {
    return serveMissionPreviewSnapshot(url, res);
  }

  if (url.pathname === '/api/server-status') {
    return proxyGet('https://status.robertsspaceindustries.com/index.json', res, undefined, 'status');
  }

  if (url.pathname === '/api/festivals') {
    return proxyGet('https://eahi.org/api/eventsTracker/zh/', res, undefined, 'festivals');
  }

  if (url.pathname === '/api/boc-rates') {
    return proxyGet('https://www.boc.cn/sourcedb/whpj/', res, 'text/html; charset=utf-8', 'rates');
  }

  if (url.pathname === '/api/merchant-rates') {
    void serveMerchantRates(req, res);
    return;
  }

  if (url.pathname === '/api/crowdfund-stats') {
    return proxyPost('robertsspaceindustries.com', '/api/stats/getCrowdfundStats',
      JSON.stringify({ chart: 'day', fans: true, funds: true, alpha_slots: true, fleet: true }), {}, res, 'funding');
  }

  if (url.pathname === '/api/fleets') {
    return serveFile(res, path.join(__dirname, '脚本', '数据', '舰队目录.json'));
  }

  if (url.pathname === '/api/wbccu') {
    return serveLocalSnapshot('wbccu', async () => {
      const tokenResult = await fetchProxyPost('robertsspaceindustries.com', '/api/account/v2/setAuthToken', null, {});
      if (tokenResult.status < 200 || tokenResult.status >= 300) throw new Error(`RSI token HTTP ${tokenResult.status}`);
      let token;
      try { token = JSON.parse(tokenResult.body.toString('utf8')).data; } catch { throw new Error('RSI token 响应无法解析'); }
      if (!token) throw new Error('RSI token 缺失');
      return fetchProxyPost('robertsspaceindustries.com', '/pledge-store/api/upgrade/graphql',
        JSON.stringify([{
          operationName: 'filterShips',
          variables: { fromFilters: [], toFilters: [] },
          query: 'query filterShips($fromId: Int, $toId: Int, $fromFilters: [FilterConstraintValues], $toFilters: [FilterConstraintValues]) { from(to: $toId, filters: $fromFilters) { ships { id } } to(from: $fromId, filters: $toFilters) { featured { reason style tagLabel tagStyle footNotes shipId } ships { id skus { id price upgradePrice unlimitedStock showStock available availableStock } } } }',
        }]),
        { 'Cookie': 'Rsi-Account-Auth=' + token });
    }, res);
  }

  if (url.pathname === '/api/citizen') {
    const handle = url.searchParams.get('handle');
    if (!handle) { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: '缺少参数 handle' })); return; }
    // 代理获取 HTML 后前端自行解析（本地开发用）
    return proxyGet(`https://robertsspaceindustries.com/en/citizens/${encodeURIComponent(handle)}`, res, 'text/html; charset=utf-8');
  }

  // 静态文件（需要 decodeURIComponent 处理中文文件名）
  let filePath = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  serveFile(res, path.join(__dirname, filePath));
}).listen(PORT, () => {
  console.log(`✓ 本地开发服务器: http://localhost:${PORT}`);
  console.log('  按 Ctrl+C 停止');
});
