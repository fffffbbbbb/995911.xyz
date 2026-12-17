import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const edge = process.env.EDGE_TEST_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const runFile = promisify(execFile);

test('浏览器刷新后仍能读取蓝图缓存，过期后忽略旧数据', {
  skip: process.platform !== 'win32' || !existsSync(edge), timeout: 40000,
}, async () => {
  const moduleSource = await readFile(new URL('../脚本/工具/蓝图本地缓存.js', import.meta.url));
  const tempRoot = path.resolve(os.tmpdir());
  const profile = await mkdtemp(path.join(tempRoot, 'blueprint-cache-test-'));
  let complete;
  const result = new Promise((resolve) => { complete = resolve; });
  const server = createServer((request, response) => {
    if (request.url === '/cache.js') {
      response.writeHead(200, { 'Content-Type': 'text/javascript' });
      response.end(moduleSource);
    } else if (request.url === '/result' && request.method === 'POST') {
      let body = '';
      request.on('data', (chunk) => { body += chunk; });
      request.on('end', () => { response.end('ok'); complete(JSON.parse(body)); });
    } else {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(`<!doctype html><meta charset="utf-8"><script type="module">
        import { readBlueprintCache, writeBlueprintCache, BLUEPRINT_CACHE_TTL } from '/cache.js';
        try {
          if (!sessionStorage.getItem('reloaded')) {
            await writeBlueprintCache('detail:test', { data: { uuid: 'test' } });
            sessionStorage.setItem('reloaded', '1');
            location.reload();
          } else {
            const saved = await readBlueprintCache('detail:test');
            if (saved?.value?.data?.uuid !== 'test') throw Error('刷新后未保留数据');
            await new Promise((resolve, reject) => {
              const open = indexedDB.open('sc-blueprint-cache-v1', 1);
              open.onerror = reject;
              open.onsuccess = () => {
                const db = open.result;
                const tx = db.transaction('entries', 'readwrite');
                tx.objectStore('entries').put({ key: 'detail:test', cachedAt: Date.now() - BLUEPRINT_CACHE_TTL, value: {} });
                tx.oncomplete = () => { db.close(); resolve(); };
                tx.onerror = reject;
              };
            });
            if (await readBlueprintCache('detail:test')) throw Error('过期记录仍被使用');
            await fetch('/result', { method: 'POST', body: JSON.stringify({ ok: true }) });
          }
        } catch (error) {
          await fetch('/result', { method: 'POST', body: JSON.stringify({ error: String(error) }) });
        }
      </script>`);
    }
  });
  let browser;
  let timer;
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    browser = spawn(edge, ['--headless=new', '--disable-gpu', '--disable-background-networking',
      '--no-first-run', '--user-data-dir=' + profile, '--remote-debugging-port=0',
      'http://127.0.0.1:' + server.address().port + '/'], { windowsHide: true, stdio: 'ignore' });
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Edge 测试超时')), 30000); });
    const outcome = await Promise.race([result, timeout]);
    assert.equal(outcome.ok, true, outcome.error);
  } finally {
    clearTimeout(timer);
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
    const resolved = path.resolve(profile);
    if (path.dirname(resolved) === tempRoot && path.basename(resolved).startsWith('blueprint-cache-test-')) {
      await rm(resolved, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {});
    }
  }
});
