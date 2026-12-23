import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';

const edge = process.env.EDGE_TEST_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const runFile = promisify(execFile);

const browserCheck = String.raw`
(async () => {
  const send = async result => fetch('/__guide-test-result', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(result) });
  const waitFor = async (predicate, label) => {
    const deadline = Date.now() + 18000;
    while (Date.now() < deadline) {
      if (predicate()) return;
      await new Promise(resolve => setTimeout(resolve, 80));
    }
    throw new Error('等待页面就绪超时：' + label);
  };
  const routes = [
    { id: 'guide-getting-started', entries: 5, tasks: 5, sections: 2 },
    { id: 'guide-rsi-website', entries: 5, tasks: 5, sections: 2 },
    { id: 'guide-rsi-account', entries: 6, tasks: 6, sections: 2 },
    { id: 'guide-community', entries: 7, tasks: 7, sections: 3 },
    { id: 'guide-star-citizen', entries: 4, tasks: 1, sections: 4 },
    { id: 'guide-squadron-42', entries: 3, tasks: 1, sections: 3 },
  ];
  const params = new URLSearchParams(location.search);
  const routeId = params.get('guide');
  if (params.get('mobile-test') === '1') {
    try {
      await waitFor(() => document.body.classList.contains('guide-category-view')
        && document.querySelector('.guide-reader-catalog')
        && document.querySelector('#tree-container .tree-node-content[data-node-type="category"]'), '手机端分类页');
      if (innerWidth > 760 || !matchMedia('(max-width: 760px)').matches) throw new Error('手机端测试视口宽度不正确：' + innerWidth);
      document.querySelector('.guide-reader-catalog').click();
      if (!document.body.classList.contains('guide-directory-open') || document.querySelector('.guide-directory-backdrop').hidden) throw new Error('手机端目录抽屉无法打开');
      const category = document.querySelector('#tree-container .tree-node-content[data-node-type="category"]');
      const branch = category?.parentElement?.querySelector(':scope > .tree-children');
      category?.click();
      const entry = branch?.querySelector('.tree-node-content[data-node-type="task"]');
      entry?.click();
      await waitFor(() => !document.body.classList.contains('guide-directory-open')
        && [...document.querySelectorAll('#main-content .article-card')].some(article => article.dataset.task === entry?.dataset.taskId && getComputedStyle(article).display !== 'none'), '手机端目录选中教程');
      const main = document.getElementById('main-content');
      await waitFor(() => main.scrollHeight > main.clientHeight + 20, '手机端正文可纵向滚动');
      main.scrollTop = 140;
      await waitFor(() => main.scrollTop > 0, '手机端正文响应纵向滚动');
      document.querySelector('.guide-reader-catalog').click();
      const sidebar = document.getElementById('left-sidebar');
      await waitFor(() => sidebar.scrollHeight > sidebar.clientHeight + 20, '手机端目录可纵向滚动');
      sidebar.scrollTop = 140;
      await waitFor(() => sidebar.scrollTop > 0, '手机端目录响应纵向滚动');
      document.querySelector('.guide-directory-backdrop').click();
      await send({ ok: true, route: 'mobile', viewport: { width: innerWidth, documentWidth: document.documentElement.scrollWidth } });
    } catch (error) { await send({ ok: false, error: String(error), route: 'mobile' }); }
    return;
  }
  if (routeId === 'guide-preparation' && params.get('task') === '官网购买') {
    try {
      await waitFor(() => document.body.classList.contains('guide-category-view')
        && new URLSearchParams(location.search).get('guide') === 'guide-rsi-website'
        && [...document.querySelectorAll('#main-content .article-card')].some(article => article.dataset.task === '官网购买' && getComputedStyle(article).display !== 'none'), '旧官网教程链接迁移');
      await send({ ok: true, route: 'legacy', viewport: { width: innerWidth, documentWidth: document.documentElement.scrollWidth } });
    } catch (error) { await send({ ok: false, error: String(error), route: routeId }); }
    return;
  }
  if (!routeId) {
    try {
      const wbccuCard = document.querySelector('.portal-wbccu-card');
      await waitFor(() => wbccuCard?.classList.contains('is-wbccu-expandable')
        && document.querySelectorAll('.home-wbccu-row').length === 9, 'WBCCU 轮播数据');
      const wbccuTrack = document.querySelector('.home-wbccu-list');
      const firstPosition = wbccuTrack.style.transform;
      const rotationStartedAt = performance.now();
      await waitFor(() => wbccuTrack.style.transform !== firstPosition, 'WBCCU 自动轮播');
      const rotationElapsed = performance.now() - rotationStartedAt;
      const transition = getComputedStyle(wbccuTrack).transitionDuration.split(',')[0].trim();
      const transitionSeconds = transition.endsWith('ms') ? Number.parseFloat(transition) / 1000 : Number.parseFloat(transition);
      if (rotationElapsed < 1700 || rotationElapsed > 4500) throw new Error('WBCCU 轮播间隔应为 2 秒，实际 ' + Math.round(rotationElapsed) + ' 毫秒');
      if (transitionSeconds < 0.5) throw new Error('WBCCU 滑动动画没有恢复：' + transition);

      await waitFor(() => document.querySelectorAll('#portal-guide-grid a.portal-guide-card').length === 6, '六个指南入口');
      const cards = [...document.querySelectorAll('#portal-guide-grid a.portal-guide-card')];
      if (cards.some((card, index) => !card.href.includes('guide=' + routes[index].id))) throw new Error('六类入口顺序或链接不正确');
      if (cards.some((card, index) => !card.innerText.includes(routes[index].entries + ' 个入口'))) throw new Error('首页分类入口数量不正确');
      cards[0].click();
    } catch (error) { await send({ ok: false, error: String(error) }); }
    return;
  }

  try {
    const routeIndex = routes.findIndex(route => route.id === routeId);
    if (routeIndex < 0) throw new Error('进入了未知分类：' + routeId);
    const route = routes[routeIndex];
    await waitFor(() => document.body.classList.contains('guide-category-view')
      && document.querySelectorAll('#main-content .article-card').length === route.tasks + 1
      && document.querySelectorAll('.guide-directory-section').length === route.sections, routeId + ' 分类页');
    const visibleArticles = [...document.querySelectorAll('#main-content .article-card')].filter(article => getComputedStyle(article).display !== 'none');
    if (visibleArticles.length !== 1 || !visibleArticles[0].classList.contains('guide-landing-card')) throw new Error(routeId + ' 没有默认显示分类概览');
    const entries = [...document.querySelectorAll('.guide-landing-card .section-overview-card')];
    if (entries.length !== route.entries) throw new Error(routeId + ' 概览入口数量错误：' + entries.length);
    const treeNodes = [...document.querySelectorAll('#tree-container .tree-node-content')];
    if (treeNodes.filter(node => node.dataset.nodeType === 'category').length !== route.sections) throw new Error(routeId + ' 侧栏分组数不正确');
    if (treeNodes.filter(node => node.dataset.nodeType !== 'category').length !== route.entries) throw new Error(routeId + ' 侧栏入口数不正确');
    if (document.querySelector('#left-sidebar .tree-title') || document.getElementById('guide-child-sidebar')) throw new Error(routeId + ' 存在旧目录或重复分类面板');
    if (document.querySelectorAll('#main-content .site-footer').length) throw new Error('纯净教程页出现站点页脚');
    for (const selector of ['#portal-home', '#top-bar', '#right-sidebar']) {
      const element = document.querySelector(selector);
      if (element && getComputedStyle(element).display !== 'none') throw new Error('分类页仍显示外围界面：' + selector);
    }

    const category = document.querySelector('#tree-container .tree-node-content[data-node-type="category"]');
    const sectionBranch = category?.parentElement?.querySelector(':scope > .tree-children');
    if (!category || !sectionBranch) throw new Error(routeId + ' 没有生成可折叠目录分组');
    category.click();
    if (!sectionBranch.classList.contains('open')) throw new Error(routeId + ' 侧栏分组无法展开');
    if (document.querySelector('.guide-landing-card').style.display === 'none') throw new Error('点击侧栏分组错误地打开了文章');
    category.click();
    if (sectionBranch.classList.contains('open')) throw new Error(routeId + ' 侧栏分组无法收起');

    const entry = entries[0];
    const taskId = entry.dataset.taskId;
    const anchorId = entry.dataset.anchorId || '';
    entry.click();
    await waitFor(() => [...document.querySelectorAll('#main-content .article-card')]
      .some(article => article.dataset.task === taskId && getComputedStyle(article).display !== 'none'), '进入教程正文');
    const routeAfterClick = new URLSearchParams(location.search);
    if (routeAfterClick.get('task') !== taskId || (anchorId && routeAfterClick.get('anchor') !== anchorId)) throw new Error('教程入口没有写入对应深链接');
    if (anchorId && !document.getElementById(anchorId)) throw new Error('专题卡片对应正文锚点不存在');

    document.querySelector('.guide-reader-catalog').click();
    if ([...document.querySelectorAll('#main-content .article-card')].filter(article => getComputedStyle(article).display !== 'none').length !== 1
      || getComputedStyle(document.querySelector('.guide-landing-card')).display === 'none') throw new Error('目录按钮无法返回分类概览');

    const completed = JSON.parse(sessionStorage.getItem('guide-page-test-routes') || '[]');
    completed.push(routeId);
    sessionStorage.setItem('guide-page-test-routes', JSON.stringify(completed));
    if (routeIndex + 1 < routes.length) {
      location.assign('/index.html?guide=' + routes[routeIndex + 1].id);
      return;
    }
    if (completed.length !== routes.length) throw new Error('六类目录没有全部通过');
    location.assign('/index.html?guide=guide-preparation&task=' + encodeURIComponent('官网购买'));
  } catch (error) { await send({ ok: false, error: String(error), route: routeId }); }
})();`;

test('六类教程目录、深链接、分类概览和移动端抽屉正常', {
  skip: process.platform !== 'win32' || !existsSync(edge), timeout: 80000,
}, async () => {
  const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  const tempRoot = path.resolve(os.tmpdir());
  const profile = await mkdtemp(path.join(tempRoot, 'guide-page-test-'));
  let complete;
  const result = new Promise(resolve => { complete = resolve; });
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (url.pathname === '/__guide-test-result' && request.method === 'POST') {
      let body = '';
      request.on('data', chunk => { body += chunk; });
      request.on('end', () => { response.end('ok'); complete(JSON.parse(body)); });
      return;
    }
    const relativePath = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const filePath = path.resolve(root, '.' + relativePath);
    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    try {
      let body = await readFile(filePath);
      if (path.basename(filePath) === 'index.html') {
        const seededRows = Array.from({ length: 6 }, (_, index) => ({ name: `测试蓝图 ${index + 1}`, from: 100 + index * 10, to: 300 + index * 10 }));
        const seed = { data: { rows: seededRows }, cacheVersion: 9, checkedAt: Date.now(), contentUpdatedAt: Date.now(), expiresAt: Date.now() + 60 * 60 * 1000, stale: false };
        const html = body.toString('utf8')
          .replace('</head>', `<script>localStorage.setItem('sc_wbccu_snapshot_v3', ${JSON.stringify(JSON.stringify(seed))})</script></head>`)
          .replace('</body>', `<script>${browserCheck}</script></body>`);
        body = Buffer.from(html);
      }
      const extension = path.extname(filePath).toLowerCase();
      const mime = extension === '.html' ? 'text/html; charset=utf-8'
        : extension === '.js' || extension === '.mjs' ? 'text/javascript; charset=utf-8'
        : extension === '.css' ? 'text/css; charset=utf-8'
        : extension === '.json' ? 'application/json; charset=utf-8'
        : extension === '.svg' ? 'image/svg+xml'
        : extension === '.avif' ? 'image/avif'
        : extension === '.png' ? 'image/png'
        : extension === '.jpg' || extension === '.jpeg' ? 'image/jpeg'
        : 'application/octet-stream';
      response.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' });
      response.end(body);
    } catch {
      response.writeHead(404).end('Not found');
    }
  });
  let browser;
  let mobileBrowser;
  let mobileProfile;
  let timer;
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    browser = spawn(edge, ['--headless=new', '--disable-gpu', '--disable-background-networking', '--force-prefers-reduced-motion=no-preference', '--no-first-run', `--window-size=${process.env.GUIDE_TEST_WINDOW || '1440,900'}`,
      '--user-data-dir=' + profile, '--remote-debugging-port=0', `http://127.0.0.1:${server.address().port}/?guide-test=1`],
    { windowsHide: true, stdio: 'ignore' });
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Edge 教程目录测试超时')), 70000); });
    const outcome = await Promise.race([result, timeout]);
    assert.equal(outcome.ok, true, outcome.error);
    assert.equal(outcome.route, 'legacy');
    assert.ok(outcome.viewport.documentWidth <= outcome.viewport.width, `目录页面出现横向溢出：${JSON.stringify(outcome.viewport)}`);

    mobileProfile = await mkdtemp(path.join(tempRoot, 'guide-mobile-test-'));
    const mobileResult = new Promise(resolve => { complete = resolve; });
    mobileBrowser = spawn(edge, ['--headless=new', '--disable-gpu', '--disable-background-networking', '--force-prefers-reduced-motion=no-preference', '--no-first-run', '--window-size=390,420',
      '--user-data-dir=' + mobileProfile, '--remote-debugging-port=0', `http://127.0.0.1:${server.address().port}/index.html?guide=guide-getting-started&mobile-test=1`],
    { windowsHide: true, stdio: 'ignore' });
    const mobileOutcome = await Promise.race([mobileResult, timeout]);
    assert.equal(mobileOutcome.ok, true, mobileOutcome.error);
    assert.equal(mobileOutcome.route, 'mobile');
    assert.ok(mobileOutcome.viewport.width <= 760, `移动端测试视口错误：${JSON.stringify(mobileOutcome.viewport)}`);
    assert.ok(mobileOutcome.viewport.documentWidth <= mobileOutcome.viewport.width, `移动端目录出现横向溢出：${JSON.stringify(mobileOutcome.viewport)}`);
  } finally {
    clearTimeout(timer);
    for (const [activeBrowser, activeProfile] of [[browser, profile], [mobileBrowser, mobileProfile]]) {
      if (activeBrowser?.pid) {
        const cleanup = `$processes = Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($env:GUIDE_TEST_PROFILE, [StringComparison]::OrdinalIgnoreCase) -ge 0 -and $_.CommandLine -notmatch '--type=' }; foreach ($process in $processes) { taskkill.exe /PID $process.ProcessId /T /F | Out-Null }`;
        await runFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cleanup], {
          windowsHide: true, timeout: 10000, env: { ...process.env, GUIDE_TEST_PROFILE: activeProfile },
        }).catch(() => {});
      }
      if (activeBrowser?.pid && activeBrowser.exitCode === null) {
        await new Promise(resolve => {
          const stop = spawn('taskkill.exe', ['/PID', String(activeBrowser.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
          stop.on('error', resolve);
          stop.on('exit', resolve);
        });
      }
    }
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    const resolved = path.resolve(profile);
    if (path.dirname(resolved) === tempRoot && path.basename(resolved).startsWith('guide-page-test-')) {
      await rm(resolved, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {});
    }
    if (mobileProfile) {
      const resolvedMobile = path.resolve(mobileProfile);
      if (path.dirname(resolvedMobile) === tempRoot && path.basename(resolvedMobile).startsWith('guide-mobile-test-')) {
        await rm(resolvedMobile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {});
      }
    }
  }
});
