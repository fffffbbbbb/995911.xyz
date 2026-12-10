// 本地预览用服务器：提供项目静态文件和本地 API 数据。
// 运行: node 本地预览服务器.mjs
// 访问: http://localhost:3000

import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript',
  '.css': 'text/css', '.png': 'image/png', '.avif': 'image/avif',
  '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.json': 'application/json',
};

function serveFile(res, filePath) {
  const ext = path.extname(filePath);
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not Found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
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

http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  if (url.pathname === '/__preview-health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ version: 3, missionCatalog: true }));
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

  if (url.pathname === '/api/missions/catalog') {
    return serveFile(res, path.join(__dirname, '脚本', '数据', '任务目录.json'));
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
