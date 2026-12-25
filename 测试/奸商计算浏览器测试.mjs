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
const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const runFile = promisify(execFile);
const testPage = `<!doctype html><meta charset="utf-8"><body><script type="module">
import { initToolModal } from '/脚本/工具/弹窗.js?v=4b362bf-111';
import { initToolMenu } from '/脚本/工具/工具菜单.js';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const check = (ok, message) => { if (!ok) throw Error(message); };
const nativeFetch = window.fetch.bind(window);
let fail = false;
window.fetch = (input, ...args) => String(input).includes('/api/merchant-rates')
  ? Promise.resolve(fail ? new Response('{}', { status: 502 }) : Response.json({
      usd: { sell: 8, buy: 8 }, cny: { sell: 1.1, buy: 1.1 }, sourceUpdatedAt: '测试',
    })) : nativeFetch(input, ...args);
try {
  const source = new DOMParser().parseFromString(await (await nativeFetch('/index.html')).text(), 'text/html');
  for (const selector of ['#right-sidebar', '#modal-overlay']) {
    document.body.append(document.importNode(source.querySelector(selector), true));
  }
  initToolModal();
  initToolMenu();
  const button = document.querySelector('#right-sidebar [data-tool="merchant-calculator"]');
  check(button && document.querySelector('.modal-tool-list [data-tool="merchant-calculator"]'), '缺少工具入口');
  button.click();
  await wait(100);
  const el = name => document.querySelector('[data-mc-' + name + ']');
  check(el('status').textContent.includes('8.0000'), '未显示自动牌价');
  check(!el('refresh'), '牌价刷新按钮应已移除');
  check([...el('mode').options].map(option => option.textContent).join('|') === 'Reddit|Facebook|Star Hangar|咸鱼', '平台选项错误');
  check(el('base').textContent.includes('104.70'), '普通定价错误');
  check(el('amount').value === '100', '提现金额应默认跟随美元成本，而非建议售价');
  el('cost').value = '120';
  el('cost').dispatchEvent(new Event('input', { bubbles: true }));
  check(el('amount').value === '120', '成本变化后提现金额没有同步');
  el('cost').value = '100';
  el('cost').dispatchEvent(new Event('input', { bubbles: true }));
  el('follow').checked = false;
  el('follow').dispatchEvent(new Event('change'));
  el('amount').value = '125';
  el('amount').dispatchEvent(new Event('input', { bubbles: true }));
  check(el('hkd').textContent.includes('975.00'), '提现到账错误');
  el('mode').value = 'x';
  el('mode').dispatchEvent(new Event('change'));
  check(el('base').textContent.includes('101.60'), '人民币模式错误');
  check(el('cost-label').textContent.includes('RMB') && el('base').textContent.includes('RMB'), '咸鱼单位错误');
  check(el('tax-rows').textContent.includes('RMB'), '含税单位错误');
  check(el('tax-rows').children.length === 5, '税费档位错误');
  fail = true;
  button.click();
  await wait(100);
  check(el('manual').checked && !el('manual-fields').hidden, '失败后没有手动汇率入口');
  el('usd').value = '8';
  el('cny').value = '1.1';
  el('cny').dispatchEvent(new Event('input', { bubbles: true }));
  check(el('status').textContent.includes('不可用'), '应显示自动牌价状态');
  await nativeFetch('/__result', { method: 'POST', body: JSON.stringify({ ok: true }) });
} catch (error) {
  await nativeFetch('/__result', { method: 'POST', body: JSON.stringify({ error: String(error.stack || error) }) });
}
</script>`;

test('工具入口、联动定价、提现与手动汇率', {
  skip: process.platform !== 'win32' || !existsSync(edge), timeout: 35000,
}, async () => {
  const temp = path.resolve(os.tmpdir());
  const profile = await mkdtemp(path.join(temp, 'merchant-browser-test-'));
  let complete;
  const result = new Promise(resolve => { complete = resolve; });
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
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
        if (!file.startsWith(root + path.sep)) throw Error('路径无效');
        const data = await readFile(file);
        response.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
        response.end(data);
      }
    } catch { response.writeHead(404); response.end(); }
  });
  let browser;
  let timer;
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    browser = spawn(edge, ['--headless=new', '--disable-gpu', '--disable-background-networking', '--no-first-run',
      '--user-data-dir=' + profile, 'http://127.0.0.1:' + server.address().port + '/__test'],
    { windowsHide: true, stdio: 'ignore' });
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(Error('浏览器测试超时')), 25000); });
    const outcome = await Promise.race([result, timeout]);
    assert.equal(outcome.ok, true, outcome.error);
  } finally {
    clearTimeout(timer);
    const cleanup = `$processes = Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($env:MERCHANT_TEST_PROFILE, [StringComparison]::OrdinalIgnoreCase) -ge 0 -and $_.CommandLine -notmatch '--type=' }; foreach ($process in $processes) { taskkill.exe /PID $process.ProcessId /T /F | Out-Null }`;
    await runFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cleanup], {
      windowsHide: true, timeout: 10000, env: { ...process.env, MERCHANT_TEST_PROFILE: profile },
    }).catch(() => {});
    if (browser?.pid && browser.exitCode === null) browser.kill();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    if (path.dirname(profile) === temp && path.basename(profile).startsWith('merchant-browser-test-')) {
      await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {});
    }
  }
});
