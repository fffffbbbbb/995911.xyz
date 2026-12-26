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
const browserScript = `
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const until = async fn => { for(let i=0;i<700;i++){const value=fn();if(value)return value;await wait(50)} throw Error('等待舰船查询界面超时') };
const check = (ok,message) => { if(!ok) throw Error(message) };
try {
  await until(() => document.querySelector('.page:not([hidden])') && document.querySelector('#filter-category option[value="ground"]'));
  const category = document.querySelector('#filter-category');
  category.value = 'ground';
  category.dispatchEvent(new Event('change',{bubbles:true}));
  document.querySelector('#ship-search').focus();
  await until(() => [...document.querySelectorAll('.ship-picker-option')].some(button => button.textContent.includes('地面载具')));
  check(document.querySelectorAll('.ship-picker-option').length >= 40,'地面载具筛选结果不足');
  const search = document.querySelector('#ship-search');
  search.value = 'Ranger CV';
  search.dispatchEvent(new Event('input',{bubbles:true}));
  const ranger = await until(() => [...document.querySelectorAll('.ship-picker-option')].find(button => button.textContent.includes('Ranger CV')));
  ranger.click();
  await until(() => document.querySelector('#ship-title').textContent.includes('游骑兵 CV') && document.querySelector('#ship-source-note').textContent.includes('Star Citizen Wiki'));
  check(document.querySelector('#ship-subtitle').textContent.includes('地面载具'),'选中条目未标注为地面载具');
  check(document.querySelector('#ship-source-note').querySelectorAll('a').length >= 2,'外部来源或官方资料链接缺失');
  check(document.querySelector('#ship-summary').textContent.includes('0.375'),'补充 SCU 数据未显示');
  await fetch('/__result',{method:'POST',body:JSON.stringify({ok:true})});
} catch(error) {
  await fetch('/__result',{method:'POST',body:JSON.stringify({error:String(error.stack||error)})});
}
`;

test('浏览器可筛选地面载具并显示外部补充资料与来源', {
  skip: process.platform !== 'win32' || !existsSync(edge), timeout: 60000,
}, async () => {
  const profile = await mkdtemp(path.join(os.tmpdir(), 'ship-ground-test-'));
  let complete, timer, browser;
  const result = new Promise((resolve) => { complete = resolve; });
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (pathname === '/__result' && request.method === 'POST') {
        let body = '';
        for await (const chunk of request) body += chunk;
        response.end('ok');
        complete(JSON.parse(body));
      } else {
        const file = path.resolve(root, '.' + pathname);
        if (!file.startsWith(path.resolve(root) + path.sep)) throw Error('路径无效');
        let data = await readFile(file);
        if (pathname === '/舰船查询/index.html') {
          data = Buffer.from(data.toString('utf8').replace('</body>', `<script type="module">${browserScript}</script></body>`));
        }
        response.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
        response.end(data);
      }
    } catch { response.writeHead(404); response.end(); }
  });
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    browser = spawn(edge, ['--headless=new', '--disable-gpu', '--disable-background-networking', '--no-first-run',
      `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/舰船查询/index.html`],
    { windowsHide: true, stdio: 'ignore' });
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(Error('浏览器测试超时')), 55000); });
    const outcome = await Promise.race([result, timeout]);
    assert.equal(outcome.ok, true, outcome.error);
  } finally {
    clearTimeout(timer);
    if (browser?.pid) {
      const cleanup = `$processes = Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($env:SHIP_TEST_PROFILE, [StringComparison]::OrdinalIgnoreCase) -ge 0 -and $_.CommandLine -notmatch '--type=' }; foreach ($process in $processes) { taskkill.exe /PID $process.ProcessId /T /F | Out-Null }`;
      await runFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cleanup], {
        windowsHide: true, timeout: 10000, env: { ...process.env, SHIP_TEST_PROFILE: profile },
      }).catch(() => {});
    }
    await new Promise((resolve) => server.close(resolve));
    if (path.dirname(profile) === path.resolve(os.tmpdir()) && path.basename(profile).startsWith('ship-ground-test-')) {
      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
});
