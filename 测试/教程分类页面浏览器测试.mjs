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
  const send = async (result) => fetch('/__guide-test-result', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(result) });
  const waitFor = async (predicate, label) => {
    const deadline = Date.now() + 18000;
    while (Date.now() < deadline) {
      if (predicate()) return;
      await new Promise(resolve => setTimeout(resolve, 80));
    }
    throw new Error('等待页面就绪超时：' + label);
  };
  const routes = [
    { id: 'guide-preparation', tasks: ['注册账号','购买资格包','准备启动器','认识启动器','汉化','官网','官网购买','购物车入库','官网退款','官网功能','官网个人','个人主页','个人账号','账号设置','消费账单','个人机库'] },
    { id: 'guide-community', tasks: ['社区','市场','商品介绍','礼物发送','礼物领取','村规','舰队'] },
    { id: 'guide-star-citizen', tasks: ['星际公民'] },
    { id: 'guide-squadron-42', tasks: ['42中队'] },
  ];
  let routeId = new URLSearchParams(location.search).get('guide');
  let legacyTaskRoute = false;
  if (!routeId) {
    if (new URLSearchParams(location.search).has('task')) {
      try {
        await waitFor(() => document.body.classList.contains('guide-category-view')
          && new URLSearchParams(location.search).has('guide'), '旧单篇链接升级到分类阅读页');
        routeId = new URLSearchParams(location.search).get('guide');
        legacyTaskRoute = true;
      } catch (error) { await send({ ok: false, error: String(error) }); return; }
    }
  }
  if (!routeId) {
    try {
      await waitFor(() => document.querySelectorAll('#portal-guide-grid a.portal-guide-card').length === 4, '四个分类入口');
      const cards = [...document.querySelectorAll('#portal-guide-grid a.portal-guide-card')];
      if (cards.some(card => card.querySelector('a, .portal-guide-links'))) throw new Error('首页分类入口仍显示子类链接');
      if (cards.some((card, index) => !card.href.includes('guide=' + routes[index].id))) throw new Error('分类入口链接顺序或目标错误');
      sessionStorage.setItem('guide-page-test-routes', '[]');
      cards[0].click();
    } catch (error) { await send({ ok: false, error: String(error) }); }
    return;
  }
  try {
    const routeIndex = routes.findIndex(route => route.id === routeId);
    if (routeIndex < 0) throw new Error('进入了未知分类：' + routeId);
    const route = routes[routeIndex];
    await waitFor(() => document.body.classList.contains('guide-category-view')
      && document.body.classList.contains('guide-accordion-view')
      && document.querySelectorAll('#main-content .article-card').length === route.tasks.length + 1
      && document.querySelectorAll('#tree-container .tree-node-content').length === route.tasks.length - (routeId === 'guide-community' ? 1 : 0), routeId + ' 页面渲染');
    const visibleArticles = [...document.querySelectorAll('#main-content .article-card')].filter(card => getComputedStyle(card).display !== 'none');
    if (visibleArticles.length !== 1 || !visibleArticles[0]?.classList.contains('guide-landing-card')) throw new Error(routeId + ' 打开或刷新后没有默认显示分类导航');
    if (document.querySelectorAll('.guide-landing-card .section-overview-card').length !== (routeId === 'guide-community' ? 3 : routeId === 'guide-squadron-42' ? 3 : routeId === 'guide-star-citizen' ? 4 : 6)) throw new Error(routeId + ' 导航入口数量不正确');
    if (document.getElementById('guide-child-sidebar')) throw new Error(routeId + ' 仍保留独立子类面板');
    if (document.querySelector('#left-sidebar .tree-title') || document.body.innerText.includes('父级目录') || document.body.innerText.includes('子级目录')) throw new Error(routeId + ' 仍显示目录说明标题');
    const treeIds = [...document.querySelectorAll('#tree-container .tree-node-content')].map(node => node.dataset.taskId);
    const expectedTreeIds = route.tasks.filter(task => !(routeId === 'guide-community' && task === '社区'));
    if (treeIds.length !== expectedTreeIds.length || expectedTreeIds.some(task => !treeIds.includes(task))) throw new Error(routeId + ' 目录混入其他分类或缺少条目');
    const allTreeNodes = [...document.querySelectorAll('#tree-container .tree-node-content')];
    const fontSizes = new Set(allTreeNodes.map(node => getComputedStyle(node).fontSize));
    const leftOffsets = new Set(allTreeNodes.map(node => getComputedStyle(node).paddingLeft));
    if (fontSizes.size !== 1 || leftOffsets.size !== 1) throw new Error(routeId + ' 父类与子类字号或文字起点不一致：字号=' + [...fontSizes].join(',') + '，左边距=' + [...leftOffsets].join(','));
    const branches = [...document.querySelectorAll('#tree-container .tree-node.has-children')];
    if (!legacyTaskRoute && branches.some(wrapper => wrapper.querySelector(':scope > .tree-children')?.classList.contains('open')
      || wrapper.querySelector(':scope > .tree-node-content')?.getAttribute('aria-expanded') !== 'false')) {
      throw new Error(routeId + ' 可折叠分组没有默认收起');
    }
    const rootIds = [...document.querySelectorAll('#tree-container > .tree-node > .tree-node-content')].map(node => node.dataset.taskId);
    if (routeId === 'guide-preparation'
      && !['注册账号', '购买资格包', '准备启动器'].every(task => rootIds.includes(task))) {
      throw new Error('前置准备指南的账号、资格包和启动器入口没有提升为并列项');
    }
    if (routeId === 'guide-community'
      && !['市场', '村规', '舰队'].every(task => rootIds.includes(task))) {
      throw new Error('社区和市场入口没有提升为并列项');
    }
    if (routeId === 'guide-preparation' && !legacyTaskRoute) {
      const launcher = document.querySelector('#tree-container .tree-node-content[data-task-id="准备启动器"]');
      const launcherBranch = launcher?.parentElement?.querySelector(':scope > .tree-children');
      const website = launcherBranch && [...launcherBranch.querySelectorAll(':scope > .tree-node > .tree-node-content')]
        .find(node => node.dataset.taskId === '官网');
      const websiteBranch = website?.parentElement?.querySelector(':scope > .tree-children');
      if (!launcherBranch || !websiteBranch || websiteBranch.classList.contains('open')) {
        throw new Error('启动器与官网内部教程层级未保留折叠关系');
      }
    }
    const firstBranch = document.querySelector('#tree-container .tree-node.has-children');
    if (firstBranch && !legacyTaskRoute) {
      const branchContent = firstBranch.querySelector(':scope > .tree-node-content');
      const branchChildren = firstBranch.querySelector(':scope > .tree-children');
      const wasOpen = branchChildren.classList.contains('open');
      branchContent.click();
      if (branchChildren.classList.contains('open') === wasOpen) throw new Error(routeId + ' 点击父类没有展开或收起子类');
      branchContent.click();
      if (branchChildren.classList.contains('open') !== wasOpen) throw new Error(routeId + ' 再次点击没有恢复子类展开状态');
    }
    if (document.querySelectorAll('#main-content .site-footer').length) throw new Error('纯净教程页出现站点页脚');
    for (const selector of ['#portal-home', '#top-bar', '#right-sidebar']) {
      const element = document.querySelector(selector);
      if (element && getComputedStyle(element).display !== 'none') throw new Error('分类页仍显示外围界面：' + selector);
    }
    if (getComputedStyle(document.getElementById('guide-page-header')).display === 'none') throw new Error('分类页标题栏没有显示');

    if (routeId === 'guide-community' && !legacyTaskRoute) {
      const marketLandingCard = document.querySelector('.guide-landing-card .section-overview-card[data-task-id="市场"]');
      marketLandingCard?.click();
      await waitFor(() => [...document.querySelectorAll('#main-content .article-card')]
        .some(card => card.dataset.task === '市场' && getComputedStyle(card).display !== 'none'), '社区导航进入市场');
      const marketContent = document.querySelector('#tree-container .tree-node-content[data-task-id="市场"]');
      const marketChildren = marketContent?.parentElement?.querySelector(':scope > .tree-children');
      if (!marketContent || !marketChildren) throw new Error('社区指南没有保留市场父子层级');
      if (marketContent.parentElement.parentElement !== document.getElementById('tree-container')) throw new Error('市场入口没有提升为独立同级项');
      if (!marketChildren.classList.contains('open')) throw new Error('社区导航没有展开市场子类');
      marketContent.click();
      if (marketChildren.classList.contains('open')) throw new Error('点击市场没有收起商品与礼物子类');
      marketContent.click();
      if (!marketChildren.classList.contains('open')) throw new Error('再次点击市场没有恢复商品与礼物子类');
      document.querySelector('#main-content .article-card[data-task="市场"] .section-overview-card[data-task-id="商品介绍"]')?.click();
      await waitFor(() => [...document.querySelectorAll('#main-content .article-card')]
        .some(card => card.dataset.task === '商品介绍' && getComputedStyle(card).display !== 'none'), '教程正文');
    }

    if ((routeId === 'guide-star-citizen' || routeId === 'guide-squadron-42') && !legacyTaskRoute) {
      const anchorCard = document.querySelector('.guide-landing-card .section-overview-card[data-anchor-id]');
      const anchorId = anchorCard?.dataset.anchorId;
      if (!anchorId || !document.getElementById(anchorId)) throw new Error(routeId + ' 导航卡片没有对应的教程段落');
      anchorCard.click();
      await waitFor(() => [...document.querySelectorAll('#main-content .article-card')]
        .some(card => card.dataset.task === route.tasks[0] && getComputedStyle(card).display !== 'none'), '导航卡片进入教程内容');
      await waitFor(() => {
        const target = document.getElementById(anchorId);
        const main = document.getElementById('main-content').getBoundingClientRect();
        const rect = target?.getBoundingClientRect();
        return rect && rect.top >= main.top - 4 && rect.top < main.bottom;
      }, '定位到对应教程段落');
    }

    if (legacyTaskRoute) {
      const params = new URLSearchParams(location.search);
      if (params.get('guide') !== 'guide-community' || params.has('task')) throw new Error('旧教程链接没有重置到分类导航页');
      if (!document.querySelector('#main-content .guide-landing-card') || getComputedStyle(document.querySelector('#main-content .guide-landing-card')).display === 'none') throw new Error('刷新旧教程链接后没有回到社区导航');
      await send({
        ok: true,
        allFourAccordion: true,
        legacyTaskRoute: true,
        checked: JSON.parse(sessionStorage.getItem('guide-page-test-routes') || '[]'),
        viewport: { width: innerWidth, documentWidth: document.documentElement.scrollWidth, appWidth: document.getElementById('app-layout').scrollWidth },
      });
      return;
    }

    const completed = JSON.parse(sessionStorage.getItem('guide-page-test-routes') || '[]');
    completed.push(routeId);
    sessionStorage.setItem('guide-page-test-routes', JSON.stringify(completed));
    if (routeIndex + 1 < routes.length) {
      location.assign('/index.html?guide=' + routes[routeIndex + 1].id);
      return;
    }
    if (completed.length !== routes.length) throw new Error('四类入口未全部走完');
    sessionStorage.setItem('guide-page-test-legacy', '1');
    location.assign('/index.html?task=' + encodeURIComponent('商品介绍'));
  } catch (error) {
    await send({ ok: false, error: String(error), route: routeId });
  }
})();`;

test('四类教程入口进入独立目录页，分类内切换不跳回旧页面', {
  skip: process.platform !== 'win32' || !existsSync(edge), timeout: 60000,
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
        const html = body.toString('utf8').replace('</body>', `<script>${browserCheck}</script></body>`);
        body = Buffer.from(html);
      }
      const extension = path.extname(filePath).toLowerCase();
      const mime = extension === '.html' ? 'text/html; charset=utf-8'
        : extension === '.js' ? 'text/javascript; charset=utf-8'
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
  let timer;
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    browser = spawn(edge, ['--headless=new', '--disable-gpu', '--disable-background-networking', '--no-first-run', `--window-size=${process.env.GUIDE_TEST_WINDOW || '1440,900'}`,
      '--user-data-dir=' + profile, '--remote-debugging-port=0', `http://127.0.0.1:${server.address().port}/?guide-test=1`],
    { windowsHide: true, stdio: 'ignore' });
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Edge 分类页面测试超时')), 50000); });
    const outcome = await Promise.race([result, timeout]);
    assert.equal(outcome.ok, true, outcome.error);
    assert.equal(outcome.allFourAccordion, true);
    assert.equal(outcome.legacyTaskRoute, true);
    assert.deepEqual(outcome.checked, ['guide-preparation', 'guide-community', 'guide-star-citizen', 'guide-squadron-42']);
    assert.ok(outcome.viewport.documentWidth <= outcome.viewport.width, `目录预览有横向溢出：${JSON.stringify(outcome.viewport)}`);
  } finally {
    clearTimeout(timer);
    if (browser?.pid) {
      const cleanup = `$processes = Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($env:GUIDE_TEST_PROFILE, [StringComparison]::OrdinalIgnoreCase) -ge 0 -and $_.CommandLine -notmatch '--type=' }; foreach ($process in $processes) { taskkill.exe /PID $process.ProcessId /T /F | Out-Null }`;
      await runFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cleanup], {
        windowsHide: true, timeout: 10000, env: { ...process.env, GUIDE_TEST_PROFILE: profile },
      }).catch(() => {});
    }
    if (browser?.pid && browser.exitCode === null) {
      await new Promise(resolve => {
        const stop = spawn('taskkill.exe', ['/PID', String(browser.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
        stop.on('error', resolve);
        stop.on('exit', resolve);
      });
    }
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    const resolved = path.resolve(profile);
    if (path.dirname(resolved) === tempRoot && path.basename(resolved).startsWith('guide-page-test-')) {
      await rm(resolved, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }).catch(() => {});
    }
  }
});
