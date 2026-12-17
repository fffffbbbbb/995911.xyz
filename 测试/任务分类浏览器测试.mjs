import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const edge = process.env.EDGE_TEST_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const root = fileURLToPath(new URL('../', import.meta.url));
const runFile = promisify(execFile);
const page = `<!doctype html><meta charset="utf-8">
<div id="modal-overlay"><div class="modal-content"><div id="body"></div></div></div>
<script type="module">
import { openMissionTool, cancelMissionTool } from '/脚本/工具/任务查询.js?test=categories';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const until = async fn => {
  for (let i = 0; i < 600; i++) { const value = fn(); if (value) return value; await wait(50); }
  throw Error('等待页面更新超时');
};
const check = (ok, message) => { if (!ok) throw Error(message); };
try {
  await openMissionTool(document.getElementById('body'));
  const chip = await until(() => document.querySelector('[data-category-value="scope:ship mining"]'));
  check(chip.textContent.includes('舰船采矿'), '分类未汉化');
  check(chip.querySelector('.mission-category-count'), '缺少分类数量');
  check(!document.querySelector('[data-category-value="scope:dark ops"]'), '显示了空分类');
  chip.click();
  await until(() => chip.getAttribute('aria-pressed') === 'true' &&
    document.querySelector('.mission-results .mission-tag.category')?.textContent === '舰船采矿');
  const tags = [...document.querySelectorAll('.mission-results .mission-tag.category')];
  check(tags.length > 0 && tags.every(tag => tag.textContent === '舰船采矿'), '分类筛选结果不一致');
  cancelMissionTool();
  await fetch('/__result', { method: 'POST', body: JSON.stringify({ ok: true }) });
} catch (error) {
  await fetch('/__result', { method: 'POST', body: JSON.stringify({ error: String(error.stack || error) }) });
}
</script>`;

test('浏览器中显示中文分类、隐藏空分类并筛选任务', {
  skip: process.platform !== 'win32' || !existsSync(edge), timeout: 50000,
}, async () => {
  const profile = await mkdtemp(path.join(os.tmpdir(), 'mission-category-test-'));
  let complete, timer, browser;
  const result = new Promise(resolve => { complete = resolve; });
  const types = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (pathname === '/__test') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(page);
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
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    browser = spawn(edge, ['--headless=new', '--disable-gpu', '--disable-background-networking', '--no-first-run',
      '--user-data-dir=' + profile, 'http://127.0.0.1:' + server.address().port + '/__test'],
    { windowsHide: true, stdio: 'ignore' });
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(Error('浏览器测试超时')), 40000); });
    const outcome = await Promise.race([result, timeout]);
    assert.equal(outcome.ok, true, outcome.error);
  } finally {
    clearTimeout(timer);
    if (browser?.pid) {
      const cleanup = `$processes = Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($env:MISSION_TEST_PROFILE, [StringComparison]::OrdinalIgnoreCase) -ge 0 -and $_.CommandLine -notmatch '--type=' }; foreach ($process in $processes) { taskkill.exe /PID $process.ProcessId /T /F | Out-Null }`;
      await runFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cleanup], {
        windowsHide: true, timeout: 10000, env: { ...process.env, MISSION_TEST_PROFILE: profile },
      }).catch(() => {});
    }
    await new Promise(resolve => server.close(resolve));
    if (path.dirname(profile) === path.resolve(os.tmpdir()) && path.basename(profile).startsWith('mission-category-test-')) {
      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
});
