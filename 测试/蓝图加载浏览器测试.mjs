import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const edge = process.env.EDGE_TEST_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const root = fileURLToPath(new URL('../', import.meta.url));
const runFile = promisify(execFile);
const testPage = `<!doctype html><meta charset="utf-8">
<div id="modal-overlay" class="show"><div class="modal-content"><div id="body"></div></div></div>
<script type="module">
import { openBlueprintTool } from '/脚本/工具/蓝图查询.js?v=browser-test';
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const until = async (selector) => {
  for (let i = 0; i < 100; i++) { const node = document.querySelector(selector); if (node) return node; await wait(50); }
  throw Error('等待超时 ' + selector);
};
const check = (ok, message) => { if (!ok) throw Error(message); };
const calls = [];
const nativeFetch = window.fetch.bind(window);
window.fetch = async (...args) => {
  const url = new URL(args[0], location.href);
  const name = decodeURIComponent(url.pathname);
  if (name.includes('/静态快照/v1/蓝图/') && /latest\\.json|\\/pages\\/|\\/details\\//.test(name)) {
    calls.push(name);
    await wait(400);
  }
  return nativeFetch(...args);
};
let loaders = 0;
new MutationObserver(records => {
  for (const record of records) for (const node of record.addedNodes) {
    if (node.nodeType === 1 && (node.matches('.mission-loader') || node.querySelector('.mission-loader'))) loaders++;
  }
}).observe(document.body, { childList: true, subtree: true });
try {
  const reloaded = sessionStorage.getItem('blueprint-tested') === 'yes';
  const started = performance.now();
  const opening = openBlueprintTool(document.getElementById('body'));
  const intro = await until('.mission-loader');
  check(!intro.classList.contains('compact'), '每次打开应使用任务同款完整过场');
  await opening;
  check(performance.now() - started >= 4900, '打开过场不足 5 秒');
  const card = await until('.bp-list-card');
  const afterIntro = loaders;
  if (reloaded) {
    await wait(500);
    check(calls.length === 0, '刷新后目录应命中缓存');
  }
  card.click();
  if (!reloaded) {
    const loading = await until('.mission-loader');
    check(loading.classList.contains('compact'), '详情应显示简版加载动画');
  }
  await until('.bp-detail-footer');
  await wait(100);
  if (!reloaded) {
    check(calls.some(x => x.includes('/details/')), '首次详情未下载');
    sessionStorage.setItem('blueprint-tested', 'yes');
    location.reload();
  } else {
    check(calls.length === 0 && loaders === afterIntro, '刷新后详情应命中缓存且无动画');
    document.querySelector('.bp-detail-nav button').click();
    (await until('.bp-list-card')).click();
    await until('.bp-detail-footer');
    await wait(100);
    check(calls.length === 0 && loaders === afterIntro, '重复查看详情不应加载动画');
    await nativeFetch('/__result', { method: 'POST', body: JSON.stringify({ ok: true }) });
  }
} catch (error) {
  await nativeFetch('/__result', { method: 'POST', body: JSON.stringify({ error: String(error.stack || error) }) });
}
</script>`;

test('每次打开播放五秒过场，缓存详情不显示加载动画', {
  skip: process.platform !== 'win32' || !existsSync(edge), timeout: 40000,
}, async () => {
  const temp = path.resolve(os.tmpdir());
  const profile = await mkdtemp(path.join(temp, 'blueprint-feedback-test-'));
  let complete;
  const result = new Promise((resolve) => { complete = resolve; });
  const types = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.avif': 'image/avif' };
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (pathname === '/__test') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(testPage);
      } else if (pathname === '/__result' && request.method === 'POST') {
        let body = '';
        for await (const chunk of request) body += chunk;
        response.end('ok');
        complete(JSON.parse(body));
      } else {
        const file = path.resolve(root, '.' + pathname);
        if (!file.startsWith(path.resolve(root) + path.sep)) throw Error('路径无效');
        const data = await readFile(file);
        response.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
        response.end(data);
      }
    } catch { response.writeHead(404); response.end(); }
  });
  let browser;
  let timer;
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    browser = spawn(edge, ['--headless=new', '--disable-gpu', '--disable-background-networking', '--no-first-run',
      '--user-data-dir=' + profile, 'http://127.0.0.1:' + server.address().port + '/__test'],
    { windowsHide: true, stdio: 'ignore' });
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(Error('浏览器测试超时')), 30000); });
    const outcome = await Promise.race([result, timeout]);
    assert.equal(outcome.ok, true, outcome.error);
  } finally {
    clearTimeout(timer);
    // Edge 启动器可能先退出，按本次独立配置目录定位实际浏览器进程。
    if (browser?.pid) {
      const cleanup = `$processes = Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($env:BLUEPRINT_TEST_PROFILE, [StringComparison]::OrdinalIgnoreCase) -ge 0 -and $_.CommandLine -notmatch '--type=' }; foreach ($process in $processes) { taskkill.exe /PID $process.ProcessId /T /F | Out-Null }`;
      await runFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cleanup], {
        windowsHide: true, timeout: 10000, env: { ...process.env, BLUEPRINT_TEST_PROFILE: profile },
      }).catch(() => {});
    }
    if (browser?.pid && browser.exitCode === null) {
      await new Promise((resolve) => {
        const stop = spawn('taskkill.exe', ['/PID', String(browser.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
        stop.on('error', resolve);
        stop.on('exit', resolve);
      });
    }
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    if (path.dirname(profile) === temp && path.basename(profile).startsWith('blueprint-feedback-test-')) {
      await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {});
    }
  }
});
