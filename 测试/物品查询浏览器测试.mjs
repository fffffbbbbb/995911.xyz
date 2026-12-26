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

const EDGE = process.env.EDGE_TEST_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const runFile = promisify(execFile);
const browserPage = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/样式/全站样式.css"></head><body>
<div id="modal-overlay" class="show"><div class="modal-content"><div class="modal-header"><h2>物品查询</h2></div><div id="modal-body"></div></div></div>
<script type="module">
import { openItemLookupTool, cancelItemLookupTool } from '/脚本/工具/物品查询.js?v=browser-test';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const until = async (predicate, label) => { for (let i = 0; i < 500; i++) { const value = predicate(); if (value) return value; await wait(50); } throw Error('等待超时：' + label); };
const check = (ok, message) => { if (!ok) throw Error(message); };
const calls = [];
const nativeFetch = window.fetch.bind(window);
window.fetch = async (...args) => { const url = new URL(args[0], location.href); calls.push(url.pathname); return nativeFetch(...args); };
try {
  const started = performance.now();
  openItemLookupTool(document.getElementById('modal-body'));
  await until(() => document.querySelector('.item-query'), '物品查询主界面');
  check(performance.now() - started >= 4900, '初次打开动画短于 5 秒');
  check(document.querySelector('.item-query-summary').textContent.includes('9,999'), '索引总数不正确');
  const armorTab = document.querySelector('.item-category-button[data-category="armor"]');
  check(armorTab?.querySelector('.item-category-count')?.textContent === '2,545', '防具分类数量不正确');
  check(!document.querySelector('.item-category-button[data-category="other"]'), '旧的“其他”主分类仍显示');
  check(document.querySelectorAll('.item-subcategory-section').length === 3, '物品细分类应按三组直接展示');
  const miscGroup = [...document.querySelectorAll('.item-subcategory-section')]
    .find(section => section.querySelector('.item-subcategory-heading')?.textContent.includes('杂物'));
  check(miscGroup?.querySelector('.item-subcategory-group-count')?.textContent === '440', '杂物应显示合并后的 440 条');
  const usableGroup = [...document.querySelectorAll('.item-subcategory-section')]
    .find(section => section.querySelector('.item-subcategory-heading')?.textContent.includes('可用物品'));
  check(usableGroup?.querySelector('.item-subcategory-group-count')?.textContent === '75', '可用物品细分应覆盖全部 75 条');
  armorTab.click();
  const search = document.querySelector('.item-search-input');
  search.value = 'Artimex Arms';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  const targetId = '08e03240-d9e7-4242-b76e-2b85296ba2d9';
  const row = await until(() => document.querySelector('.item-result[data-item-id="' + targetId + '"]'), '复用图片物品');
  const listImage = row.querySelector('img');
  check(listImage && decodeURIComponent(new URL(listImage.src).pathname).includes('/图片/蓝图成品/'), '列表没有复用蓝图成品图片');
  check(Math.round(listImage.getBoundingClientRect().width) >= 70, '列表图片没有放大显示');
  row.click();
  await until(() => document.querySelector('.item-detail-original')?.textContent === 'Artimex Arms', '物品详情');
  const detailImage = document.querySelector('.item-detail-image');
  check(detailImage && decodeURIComponent(new URL(detailImage.src).pathname).includes('/图片/蓝图成品/'), '详情没有复用蓝图成品图片');
  check(Math.round(detailImage.getBoundingClientRect().width) >= 210, '详情图片没有放大显示');
  await until(() => document.querySelector('.item-description'), '物品说明');
  check(!document.querySelector('.item-detail-footer, .item-query-note'), '物品详情仍显示了来源或说明脚注');
  const translatedDescription = document.querySelector('.item-description');
  check(translatedDescription && /[\u3400-\u9fff]/.test(translatedDescription.textContent), '物品详情没有优先显示本机模型中文说明');
  check(document.querySelector('.item-description-original summary')?.textContent === '查看英文原文', '英文原文没有收进展开区');
  const propertyLabel = document.querySelector('.item-property-row dt');
  if (propertyLabel) {
    const style = getComputedStyle(propertyLabel);
    check(parseFloat(style.fontSize) >= 15 && Number(style.fontWeight) >= 800, '物品参数文字字号或字重偏小');
  }
  const detailRequests = calls.filter(url => decodeURIComponent(url).includes('/物品/details/')).length;
  check(detailRequests === 1, '选择物品时未按需请求单个详情页');
  row.click();
  await wait(150);
  check(calls.filter(url => decodeURIComponent(url).includes('/物品/details/')).length === detailRequests, '重复查看详情没有命中本机缓存');
  check(document.querySelector('.item-detail-section')?.textContent.includes('基本信息'), '详情没有显示基础信息');
  const subcategoryButtons = await until(() => {
    const buttons = [...document.querySelectorAll('.item-subcategory-button')];
    return buttons.length === 18 ? buttons : null;
  }, '直显细分类');
  check(!subcategoryButtons.some(button => button.dataset.subcategory === 'all'), '仍显示“全部其他”入口');
  const subcategoryTotal = subcategoryButtons
    .filter(button => button.dataset.subcategory)
    .reduce((sum, button) => sum + Number(button.querySelector('.item-subcategory-count').textContent.replaceAll(',', '')), 0);
  check(subcategoryTotal === 3406, '物品直显细分类没有覆盖全部条目');
  const searchInput = document.querySelector('.item-search-input');
  searchInput.value = '';
  searchInput.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(150);
  subcategoryButtons.find(button => button.dataset.subcategory === 'paints').click();
  check(document.querySelector('.item-list-count').textContent.includes('1,041'), '涂装细分类数量不正确');
  subcategoryButtons.find(button => button.dataset.subcategory === 'misc-daily').click();
  await until(() => document.querySelector('.item-result .item-chip')?.textContent === '杂物', '杂物中文标签');
  cancelItemLookupTool();
  await nativeFetch('/__result', { method: 'POST', body: JSON.stringify({ ok: true }) });
} catch (error) {
  cancelItemLookupTool();
  await nativeFetch('/__result', { method: 'POST', body: JSON.stringify({ error: String(error.stack || error) }) });
}
</script></body></html>`;

test('物品查询 5 秒入口、图片复用、详情按需读取与本机缓存', {
  skip: process.platform !== 'win32' || !existsSync(EDGE), timeout: 40000,
}, async () => {
  const temp = path.resolve(os.tmpdir());
  const profile = await mkdtemp(path.join(temp, 'item-query-browser-test-'));
  let complete;
  const result = new Promise((resolve) => { complete = resolve; });
  const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.avif': 'image/avif' };
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (pathname === '/__test') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(browserPage);
      } else if (pathname === '/__result' && request.method === 'POST') {
        let body = '';
        for await (const chunk of request) body += chunk;
        response.end('ok');
        complete(JSON.parse(body));
      } else {
        const file = path.resolve(ROOT, '.' + pathname);
        if (!file.startsWith(path.resolve(ROOT) + path.sep)) throw Error('路径无效');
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
    browser = spawn(EDGE, ['--headless=new', '--disable-gpu', '--disable-background-networking', '--no-first-run',
      '--window-size=1440,1000', '--user-data-dir=' + profile, 'http://127.0.0.1:' + server.address().port + '/__test'],
    { windowsHide: true, stdio: 'ignore' });
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(Error('浏览器测试超时')), 35000); });
    const outcome = await Promise.race([result, timeout]);
    assert.equal(outcome.ok, true, outcome.error);
  } finally {
    clearTimeout(timer);
    if (browser?.pid) {
      const cleanup = `$processes = Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($env:ITEM_TEST_PROFILE, [StringComparison]::OrdinalIgnoreCase) -ge 0 -and $_.CommandLine -notmatch '--type=' }; foreach ($process in $processes) { taskkill.exe /PID $process.ProcessId /T /F | Out-Null }`;
      await runFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cleanup], {
        windowsHide: true, timeout: 10000, env: { ...process.env, ITEM_TEST_PROFILE: profile },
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
    if (path.dirname(profile) === temp && path.basename(profile).startsWith('item-query-browser-test-')) {
      await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {});
    }
  }
});
