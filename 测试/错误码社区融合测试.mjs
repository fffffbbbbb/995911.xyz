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
import { taskContent } from '../脚本/数据/教程数据.js';
import { records, snapshotDate } from '../脚本/数据/错误码社区补充.js';
const problemBank = JSON.parse(await readFile(new URL('../脚本/数据/错误码问题库.json', import.meta.url), 'utf8'));

const EDGE = process.env.EDGE_TEST_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const runFile = promisify(execFile);

test('补充记录只关联现有错误码，并保留来源与限定说明', () => {
  const errors = taskContent['常见错误码'].slides.filter((slide) => slide.type === 'error');
  const knownCodes = new Set(errors.flatMap((error) => String(error.code).match(/\d{3,10}/g) || []));
  assert.equal(errors.length, 17);
  assert.equal(snapshotDate, '2026-12-20');
  assert.equal(records.length, 6);
  assert.equal(new Set(records.map((record) => record.id)).size, records.length, '记录 ID 不应重复');
  for (const record of records) {
    assert.ok(record.codes.length > 0, `${record.id} 缺少错误码映射`);
    assert.ok(record.codes.every((code) => knownCodes.has(code)), `${record.id} 映射到了当前目录外的错误码`);
    assert.ok(record.title && record.symptom && record.cause && record.resolution && record.url, `${record.id} 字段不完整`);
    assert.match(record.url, /^https:\/\//);
  }
});

test('问题库完整纳入错误分类与其他分类中的明确错误码记录', () => {
  assert.equal(problemBank.snapshotDate, '2026-12-20');
  assert.equal(problemBank.sourceTotal, 12537);
  assert.equal(problemBank.recordCount, 1101);
  assert.equal(problemBank.records.length, problemBank.recordCount);
  assert.equal(new Set(problemBank.records.map((record) => record.id)).size, problemBank.recordCount);
  assert.equal(new Set(problemBank.records.map((record) => record.url.toLowerCase())).size, problemBank.recordCount);
  assert.equal(problemBank.records.filter((record) => record.topic === '崩溃闪退与报错').length, 867);
  assert.equal(problemBank.records.filter((record) => record.topic !== '崩溃闪退与报错' && record.codes.length > 0).length, 234);
  assert.ok(problemBank.records.every((record) => record.title && record.url.startsWith('https://')));
  assert.ok(problemBank.translationNote.includes('不自行推断'));
});

const browserPage = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/样式/全站样式.css"></head><body>
<div id="modal-overlay" class="show"><div class="modal-content"><div class="modal-header"><h2>常见错误码</h2></div><div id="modal-body"></div></div></div>
<script type="module">
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const until = async (predicate, label) => { for (let i = 0; i < 200; i++) { const value = predicate(); if (value) return value; await wait(25); } throw Error('等待超时：' + label); };
const check = (ok, message) => { if (!ok) throw Error(message); };
try {
  const { openErrorCodeLookup } = await import('/脚本/工具/内容查询.js?v=browser-test');
  await openErrorCodeLookup(document.getElementById('modal-body'));
  await until(() => document.querySelectorAll('.tool-query-card').length === 17, '现有错误码卡片');
  check(document.querySelector('.tool-query-status').textContent.includes('问题库 1101 条已接入'), '全量问题库记录没有载入');
  check(document.querySelectorAll('.tool-query-related').length > 0, '没有将问题库记录关联到已有错误码');

  const search = document.querySelector('.tool-query-input');
  search.value = 'Data.p4k';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  await until(() => [...document.querySelectorAll('.tool-query-card')]
    .some(card => card.querySelector('.tool-query-code')?.textContent.includes('5010')), '5010 问题库搜索结果');
  check([...document.querySelectorAll('.tool-query-report-card h4')].some(heading => heading.textContent.includes('Data.p4k')), '5010 没有显示关联问题记录');
  check([...document.querySelectorAll('.tool-query-report-caution')]
    .some(caution => caution.textContent.includes('不把这些高影响做法列为默认方案')), '风险操作说明缺失');

  search.value = '65000';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  await until(() => document.querySelectorAll('.tool-query-report-card').length > 0, '问题库独立错误码搜索结果');
  check([...document.querySelectorAll('.tool-query-report-card h4')].some((heading) => heading.textContent.includes('65000')), '没有搜索到现有错误码目录之外的问题记录');

  search.value = '奥里森';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  await until(() => document.querySelectorAll('.tool-query-report-card').length > 0, 'Issue Council 历史记录搜索结果');
  check([...document.querySelectorAll('.tool-query-report-card h4')].some((heading) => heading.textContent.includes('奥里森出生场景')), 'Issue Council 历史记录未显示');

  search.value = '崩溃';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  await until(() => document.querySelector('.tool-query-more'), '大结果集分页');
  const beforeMore = document.querySelectorAll('.tool-query-report-card').length;
  document.querySelector('.tool-query-more').click();
  await until(() => document.querySelectorAll('.tool-query-report-card').length > beforeMore, '继续显示更多问题记录');

  search.value = '3221225477';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  await until(() => document.querySelectorAll('.tool-query-card').length === 1, '崩溃码搜索结果');
  check(document.querySelectorAll('.tool-query-report-card').length > 0, '崩溃码关联记录没有显示');

  search.value = 'no-such-error-zz';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  await until(() => document.querySelector('.tool-query-empty'), '无结果状态');
  check(document.querySelector('.tool-query-empty').textContent.includes('没有找到匹配'), '无结果说明不正确');
  const externalRequests = performance.getEntriesByType('resource').filter((entry) => new URL(entry.name).origin !== location.origin);
  check(externalRequests.length === 0, '错误码查询意外请求了外部数据源');
  await fetch('/__result', { method: 'POST', body: JSON.stringify({ ok: true }) });
} catch (error) {
  await fetch('/__result', { method: 'POST', body: JSON.stringify({ error: String(error.stack || error) }) });
}
</script></body></html>`;

test('错误码查询浏览器融合、分组搜索和来源提示', {
  skip: process.platform !== 'win32' || !existsSync(EDGE), timeout: 30000,
}, async () => {
  const temp = path.resolve(os.tmpdir());
  const profile = await mkdtemp(path.join(temp, 'error-code-browser-test-'));
  let complete;
  const result = new Promise((resolve) => { complete = resolve; });
  const types = { '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css' };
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
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(Error('浏览器测试超时')), 25000); });
    const outcome = await Promise.race([result, timeout]);
    assert.equal(outcome.ok, true, outcome.error);
  } finally {
    clearTimeout(timer);
    if (browser?.pid) {
      const cleanup = `$processes = Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($env:ERROR_TEST_PROFILE, [StringComparison]::OrdinalIgnoreCase) -ge 0 -and $_.CommandLine -notmatch '--type=' }; foreach ($process in $processes) { taskkill.exe /PID $process.ProcessId /T /F | Out-Null }`;
      await runFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cleanup], {
        windowsHide: true, timeout: 10000, env: { ...process.env, ERROR_TEST_PROFILE: profile },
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
    if (path.dirname(profile) === temp && path.basename(profile).startsWith('error-code-browser-test-')) {
      await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {});
    }
  }
});
