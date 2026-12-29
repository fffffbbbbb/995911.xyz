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
const until = async (fn, label = '页面更新') => {
  for (let i = 0; i < 600; i++) { const value = fn(); if (value) return value; await wait(50); }
  throw Error('等待页面更新超时：' + label);
};
const check = (ok, message) => { if (!ok) throw Error(message); };
try {
  await openMissionTool(document.getElementById('body'));
  const form = document.querySelector('.mission-search');
  const category = document.querySelector('.mission-category-select');
  const type = document.querySelector('.mission-type-select');
  await until(() => type?.options.length > 20, '完整任务类型下拉选项');
  const categoryOption = value => [...category.options].find(option => option.value === value);
  const typeOption = value => [...type.options].find(option => option.value === value);
  check(categoryOption('group:work')?.textContent.includes('采矿、打捞与调查'), '主分类未汉化');
  check(typeOption('scope:ship mining')?.textContent.includes('舰船采矿'), '任务类型未汉化');
  check(typeOption('scope:ship mining')?.textContent.includes('120'), '类型选项没有数量');
  check(!typeOption('scope:dark ops'), '显示了空类型');
  check(typeOption('family:mining')?.textContent.includes('采矿'), '采矿分类没有作为类型父级选项');
  check(typeOption('scope:hauling - local')?.textContent.includes('本地货运') && typeOption('family:hauling'),
    '本地货运没有归入货运子类');
  check(typeOption('scope:hauling')?.textContent.includes('常规货运'), '一般货运分类名称仍然含糊');
  check(typeOption('scope:local')?.textContent.includes('监狱任务'), '本地任务没有改为监狱任务');
  check(categoryOption('group:transport')?.textContent.includes('运输与货运'), '缺少运输与货运主分类');
  check(categoryOption('group:special')?.textContent.includes('阵营与特殊任务') &&
    categoryOption('group:special')?.textContent.includes('251'), '阵营与特殊任务父级分类被移除或仍含维洛克、巴塔利亚任务');
  check(category.getBoundingClientRect().height >= 40 && type.getBoundingClientRect().height >= 40,
    '双级分类下拉没有使用可见的蓝图式控件');
  check(category.compareDocumentPosition(type) & Node.DOCUMENT_POSITION_FOLLOWING, '主分类下拉没有放在类型下拉之前');
  category.value = 'group:work';
  category.dispatchEvent(new Event('change', { bubbles: true }));
  await until(() => category.value === 'group:work' && typeOption('scope:ship mining'),
    '选择主分类后更新类型列表（主类=' + category.value + '；类型=' +
      [...type.options].map(option => option.value).slice(0, 12).join(',') + '）');
  check(!typeOption('scope:hauling - local'), '更换主分类后类型列表没有联动收窄');
  check(categoryOption('giver:wikelo')?.textContent.includes('89') &&
    categoryOption('giver:battaglia')?.textContent.includes('45'), '维洛克和巴塔利亚父级没有放在左侧主分类下拉');
  category.value = 'group:special';
  category.dispatchEvent(new Event('change', { bubbles: true }));
  await until(() => type.options.length > 1, '阵营与特殊任务子级');
  check(!typeOption('scope:wikelo - other items') && !typeOption('scope:wikelo - vehicles') &&
    !typeOption('scope:battaglia'), '维洛克、巴塔利亚子级仍留在阵营与特殊任务父级下面');
  category.value = 'giver:wikelo';
  category.dispatchEvent(new Event('change', { bubbles: true }));
  await until(() => typeOption('scope:wikelo - other items') && typeOption('scope:wikelo - vehicles'), '维洛克子级');
  check(typeOption('scope:wikelo - other items').textContent.includes('物品') &&
    typeOption('scope:wikelo - other items').textContent.includes('45') &&
    typeOption('scope:wikelo - vehicles').textContent.includes('载具') &&
    typeOption('scope:wikelo - vehicles').textContent.includes('42') &&
    typeOption('giver-other:wikelo')?.textContent.includes('其他') &&
    typeOption('giver-other:wikelo')?.textContent.includes('2'), '维洛克子级名称或计数不正确');
  type.value = 'scope:wikelo - other items';
  type.dispatchEvent(new Event('change', { bubbles: true }));
  await until(() => document.querySelector('.mission-status')?.textContent.startsWith('共 45 项'), '维洛克子级筛选');
  check(type.value === 'scope:wikelo - other items' && category.value === 'giver:wikelo', '维洛克子级筛选没有保留父级关系');
  category.value = 'giver:battaglia';
  category.dispatchEvent(new Event('change', { bubbles: true }));
  await until(() => typeOption('scope:battaglia'), '巴塔利亚子级');
  check(typeOption('scope:battaglia').textContent.includes('35') &&
    typeOption('giver-other:battaglia')?.textContent.includes('10'), '巴塔利亚子级或剩余任务计数不正确');
  category.value = 'group:work';
  category.dispatchEvent(new Event('change', { bubbles: true }));
  await until(() => category.value === 'group:work' && typeOption('scope:ship mining'), '恢复主分类筛选');
  type.value = 'scope:ship mining';
  type.dispatchEvent(new Event('change', { bubbles: true }));
  await until(() => type.value === 'scope:ship mining' &&
    document.querySelector('.mission-results .mission-tag.category')?.textContent === '舰船采矿');
  const tags = [...document.querySelectorAll('.mission-results .mission-tag.category')];
  check(tags.length > 0 && tags.every(tag => tag.textContent === '舰船采矿'), '分类筛选结果不一致');

  for (const name of ['legality', 'combat', 'standing', 'maxStanding', 'timeLimit', 'maxDuration']) {
    check(!document.querySelector('[name="' + name + '"]'), '已移除的条件筛选仍然显示：' + name);
  }
  const illegalToggle = document.querySelector('[name="onlyIllegal"]');
  const blueprintToggle = document.querySelector('[name="onlyBlueprint"]');
  check(illegalToggle.closest('.mission-search') && blueprintToggle.closest('.mission-search')
    && category.closest('.mission-search') && type.closest('.mission-search'), '搜索、两级分类和筛选控件没有放进同一工具栏');
  check(form.querySelector('[type="submit"]') && form.querySelector('[data-action="clear"]'), '搜索和清除按钮没有放进工具栏');
  check(getComputedStyle(form).display === 'flex' && getComputedStyle(form).flexWrap === 'nowrap',
    '桌面任务工具栏没有保持一排');
  check(illegalToggle.closest('label').querySelector('.mission-search-mode-label')?.textContent.trim() === '非法任务',
    '非法任务开关文字仍带“仅”');
  check(illegalToggle && blueprintToggle && illegalToggle.compareDocumentPosition(blueprintToggle) & Node.DOCUMENT_POSITION_FOLLOWING,
    '非法开关没有放在蓝图开关前面');
  check(document.querySelector('[name="maxAuec"]'), '奖励范围筛选被意外移除');
  check(document.querySelector('[name="minReputation"]'), '声望奖励筛选被意外移除');
  document.querySelector('[data-action="clear"]').click();
  await until(() => document.querySelector('.mission-status')?.textContent.startsWith('共 ')
    && !document.querySelector('.mission-status')?.textContent.includes('筛选：'), '清除分类筛选');
  illegalToggle.checked = true;
  illegalToggle.dispatchEvent(new Event('change', { bubbles: true }));
  await until(() => document.querySelector('.mission-status')?.textContent.includes('非法任务') &&
    document.querySelector('.mission-results .mission-card'), '非法任务筛选结果');
  const illegalTags = [...document.querySelectorAll('.mission-results .mission-tag')]
    .filter(tag => ['非法', '合法', '未知', '合法性冲突'].includes(tag.textContent.trim()));
  check(illegalTags.length > 0 && illegalTags.every(tag => tag.textContent.trim() === '非法'), '非法任务开关包含了其他合法性状态');
  document.querySelector('[data-action="clear"]').click();
  const firstCard = await until(() => document.querySelector('.mission-status')?.textContent.startsWith('共 ') &&
    !document.querySelector('.mission-status')?.textContent.includes('筛选：') &&
    document.querySelector('.mission-results .mission-card'), '初始任务卡片');
  firstCard.querySelector('.mission-card-head').click();
  await until(() => firstCard.classList.contains('is-expanded'), '任务卡片展开');
  check(!firstCard.querySelector('.mission-stage-list') && !firstCard.textContent.includes('目标阶段参考'), '已删除的目标阶段参考仍然显示');
  check(!firstCard.querySelector('.mission-hauling-locations'), '货运详情仍然重复展示地点');
  check(!firstCard.textContent.includes('当前快照的订单记录没有独立箱型'), '已删除的货运说明仍然显示');
  check(!firstCard.textContent.includes('源数据提供多个随机说明文本'), '随机说明文本提示仍然显示');
  check(!firstCard.querySelector('[data-mission-map-link], .mission-map-overlay'), '任务地点仍可跳转星图');
  check(firstCard.querySelector('.mission-location-term'), '任务地点文本没有显示');
  check(!firstCard.querySelector('.mission-location-list button'), '任务地点不应是跳转按钮');
  const prerequisite = [...firstCard.querySelectorAll('.mission-fact')]
    .find(fact => fact.querySelector('.mission-label')?.textContent === '声望前置条件')?.querySelector('.mission-value')?.textContent || '';
  check(prerequisite.includes('通缉等级') && !/[{}"]/.test(prerequisite), '声望前置条件没有转成可读中文');
  const cooldown = [...firstCard.querySelectorAll('.mission-fact')]
    .find(fact => fact.querySelector('.mission-label')?.textContent === '冷却说明')?.querySelector('.mission-value')?.textContent || '';
  check(/秒|分钟|小时|天|无冷却/.test(cooldown) && !/seconds?|minutes?|hours?|days?/i.test(cooldown), '冷却单位仍显示英文');

  document.querySelector('[name="q"]').value = '打捞';
  form.requestSubmit();
  const salvageFirstPage = await until(() => document.querySelector('.mission-status')?.textContent.includes('关键词“打捞”') &&
    document.querySelectorAll('.mission-results .mission-card').length > 0
    ? [...document.querySelectorAll('.mission-results .mission-card')] : null, '打捞相关度排序');
  check(!salvageFirstPage.slice(0, 10).some(card =>
    card.querySelector('.mission-title-source')?.textContent.includes('A Batch from Scratch')),
  '候选地点池导致的配送任务误出现在打捞搜索结果前列');
  check(salvageFirstPage[0].querySelector('.mission-tag.category')?.textContent.trim() === '打捞',
    '打捞搜索结果没有优先显示分类或文本直接命中的任务');

  document.querySelector('[name="q"]').value = 'Setting a Trap';
  form.requestSubmit();
  const prerequisiteCard = await until(() => [...document.querySelectorAll('.mission-results .mission-card')]
    .find(card => card.querySelector('.mission-title-source')?.textContent.includes('Setting a Trap')),
  '带标签前置条件的任务');
  prerequisiteCard.querySelector('.mission-card-head').click();
  await until(() => prerequisiteCard.classList.contains('is-expanded'), '前置条件任务详情展开');
  const tagPrerequisite = [...prerequisiteCard.querySelectorAll('.mission-fact')]
    .find(fact => fact.querySelector('.mission-label')?.textContent === '声望前置条件')?.querySelector('.mission-value')?.textContent || '';
  check(tagPrerequisite.includes('排除标签：引导任务') && !/[{}"]/.test(tagPrerequisite) &&
    !/InitialInvite|RequiredTags|ExcludedTags/i.test(tagPrerequisite), '标签型声望前置条件没有完整转成中文');

  document.querySelector('[name="q"]').value = 'Luminalia Present Delivery';
  form.requestSubmit();
  const haulingCard = await until(() => [...document.querySelectorAll('.mission-results .mission-card')]
    .find(card => card.querySelector('.mission-title-source')?.textContent.includes('Luminalia Present Delivery')),
  '带匹配物品的货运任务');
  haulingCard.querySelector('.mission-card-head').click();
  await until(() => haulingCard.classList.contains('is-expanded'), '货运任务详情展开');
  const matchDetails = haulingCard.querySelector('.mission-hauling-matches');
  check(matchDetails?.open, '可匹配物品应默认展开');
  check(!haulingCard.querySelector('.mission-hauling-locations'), '货运订单中仍重复列出任务涉及地点');
  const haulingLabels = [...haulingCard.querySelectorAll('.mission-label')].map(label => label.textContent);
  check(!haulingLabels.includes('箱型 / 尺寸限制') && !haulingLabels.includes('订单取货 / 交付点'),
    '货运订单仍显示快照没有提供的箱型或取货点占位行');

  document.querySelector('[name="q"]').value = 'Destroy Items KeypadLocked DistributionCentre Stanton';
  form.requestSubmit();
  const translationCard = await until(() => [...document.querySelectorAll('.mission-results .mission-card')]
    .find(card => card.querySelector('.mission-title-source')?.textContent.includes('Destroy Items KeypadLocked DistributionCentre Stanton')),
  '任务地点中文译名结果');
  const locationText = translationCard.querySelector('.mission-location-list')?.textContent || '';
  check(locationText.includes('货运区') && locationText.includes('安保区') && locationText.includes('大厅'),
    '任务地点补充译名未显示在界面');
  check(!/Shipping Area|Security Compound|Inventory Center/.test(locationText), '任务地点仍残留英文自然语言');

  cancelMissionTool();
  await fetch('/__result', { method: 'POST', body: JSON.stringify({ ok: true }) });
} catch (error) {
  await fetch('/__result', { method: 'POST', body: JSON.stringify({ error: String(error.stack || error) }) });
}
</script>`;

test('浏览器中显示中文分类与地点、简化任务筛选并本地化详情', {
  skip: process.platform !== 'win32' || !existsSync(edge), timeout: 140000,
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
    browser = spawn(edge, ['--headless=new', '--window-size=1440,1000', '--disable-gpu', '--disable-background-networking', '--no-first-run',
      '--user-data-dir=' + profile, 'http://127.0.0.1:' + server.address().port + '/__test'],
    { windowsHide: true, stdio: 'ignore' });
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(Error('浏览器测试超时')), 130000); });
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
