// 本地预览用服务器：提供项目静态文件和本地 API 数据。
// 运行: node 本地预览服务器.mjs
// 访问: http://localhost:3000

import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { makeBlueprintPage, serveBlueprintDetail } from './云端任务/任务快照/蓝图目录.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const previewCodeFingerprint = ['本地预览服务器.mjs', '云端任务/任务快照/蓝图目录.mjs']
  .map((file) => createHash('sha256').update(fs.readFileSync(path.join(__dirname, file))).digest('hex'))
  .join(':');
const PORT = Number(process.env.TREE_LOCAL_PREVIEW_PORT || 3000);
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

function proxyGet(url, res, contentType) {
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
      res.writeHead(proxyRes.statusCode, { 'Content-Type': contentType || 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(Buffer.concat(chunks));
    });
  });
  const timeout = setTimeout(() => request.destroy(new Error('Upstream request timed out')), 8000);
  request.on('error', error => {
    clearTimeout(timeout);
    if (res.headersSent) { res.destroy(); return; }
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: error.message }));
  });
}

function proxyPost(host, pathname, body, headers, res) {
  const opts = { hostname: host, port: 443, path: pathname, method: 'POST', headers: { 'Content-Type': 'application/json', ...headers } };
  const req = https.request(opts, (proxyRes) => {
    let data = '';
    proxyRes.on('data', chunk => data += chunk);
    proxyRes.on('end', () => {
      res.writeHead(proxyRes.statusCode, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(data);
    });
  });
  req.on('error', e => { res.writeHead(500); res.end(JSON.stringify({ error: e.message })); });
  if (body) req.write(body);
  req.end();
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
    res.end(JSON.stringify({ version: 10, codeFingerprint: previewCodeFingerprint }));
    return;
  }

  if (url.pathname.startsWith('/api/preview/missions/v1/')) {
    return serveMissionPreviewSnapshot(url, res);
  }

  if (url.pathname === '/blueprints/v1/catalog.json' && !url.search && req.method === 'GET') {
    return serveFile(res, path.join(__dirname, '脚本', '数据', '蓝图目录.json'));
  }
  const blueprintPage = url.pathname.match(/^\/blueprints\/v1\/pages\/([1-9]\d{0,2})\.json$/);
  if (blueprintPage && !url.search && req.method === 'GET') {
    try {
      const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '脚本', '数据', '蓝图目录.json'), 'utf8'));
      const page = makeBlueprintPage(catalog, Number(blueprintPage[1]));
      res.writeHead(page ? 200 : 404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(page || { error: '蓝图页码不存在' }));
    } catch {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: '蓝图目录暂时无法载入' }));
    }
    return;
  }
  if (url.pathname.startsWith('/api/blueprint-details/')) {
    const request = new Request(url, { method: req.method, headers: req.headers });
    serveBlueprintDetail(request).then(async (response) => {
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    }).catch(() => {
      if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: '蓝图详情暂时无法载入' }));
    });
    return;
  }

  if (url.pathname === '/api/server-status') {
    return proxyGet('https://status.robertsspaceindustries.com/index.json', res);
  }

  if (url.pathname === '/api/festivals') {
    return proxyGet('https://eahi.org/api/eventsTracker/zh/', res);
  }

  if (url.pathname === '/api/boc-rates') {
    return proxyGet('https://www.boc.cn/sourcedb/whpj/', res, 'text/html; charset=utf-8');
  }

  if (url.pathname === '/api/crowdfund-stats') {
    return proxyPost('robertsspaceindustries.com', '/api/stats/getCrowdfundStats',
      JSON.stringify({ chart: 'day', fans: true, funds: true, alpha_slots: true, fleet: true }), {}, res);
  }

  if (url.pathname === '/api/fleets') {
    return serveFile(res, path.join(__dirname, '脚本', '数据', '舰队目录.json'));
  }

  if (url.pathname === '/api/wbccu') {
    // Step 1: 获取令牌
    const tokenOpts = { hostname: 'robertsspaceindustries.com', port: 443, path: '/api/account/v2/setAuthToken', method: 'POST', headers: { 'Content-Type': 'application/json' } };
    const tokenReq = https.request(tokenOpts, (tokenRes) => {
      let tdata = '';
      tokenRes.on('data', c => tdata += c);
      tokenRes.on('end', () => {
        let token;
        try { token = JSON.parse(tdata).data; } catch(e) { res.writeHead(500); res.end(JSON.stringify({ error: 'Token parse failed' })); return; }
        if (!token) { res.writeHead(500); res.end(JSON.stringify({ error: 'No token' })); return; }
        // Step 2: GraphQL
        proxyPost('robertsspaceindustries.com', '/pledge-store/api/upgrade/graphql',
          JSON.stringify([{ operationName: 'filterShips', variables: { fromFilters: [], toFilters: [] },
            query: 'query filterShips($fromId: Int, $toId: Int, $fromFilters: [FilterConstraintValues], $toFilters: [FilterConstraintValues]) { from(to: $toId, filters: $fromFilters) { ships { id } } to(from: $fromId, filters: $toFilters) { featured { reason style tagLabel tagStyle footNotes shipId } ships { id skus { id price upgradePrice unlimitedStock showStock available availableStock } } } }'
          }]),
          { 'Cookie': 'Rsi-Account-Auth=' + token }, res);
      });
    });
    tokenReq.on('error', e => { res.writeHead(500); res.end(JSON.stringify({ error: e.message })); });
    tokenReq.end();
    return;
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
