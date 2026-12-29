import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (relativePath) => readFile(new URL(relativePath, import.meta.url), 'utf8');

test('舰船查询入口使用共用五秒加载动画并缓存目录数据', async () => {
  const [html, page, sharedLoader] = await Promise.all([
    read('../舰船查询/index.html'),
    read('../脚本/工具/舰船查询页面.js'),
    read('../脚本/工具/任务查询.js'),
  ]);
  assert.match(html, /id="ship-entry-loading"/);
  assert.match(html, /舰船查询页面\.js\?v=ship-query-7/);
  assert.match(page, /createMissionLoader\([^]*?minimumDurationMs:\s*5000/);
  assert.ok(sharedLoader.includes('const minimumDurationMs = Math.max(0, Number(options.minimumDurationMs) || 0);'));
  assert.match(sharedLoader, /elapsed < 3000/);
  assert.match(sharedLoader, /elapsed < 4000/);
  assert.match(sharedLoader, /\.mission-impact-active \.mission-loader-impact-flash \{ animation: mission-impact-flare/);
  assert.match(sharedLoader, /const createRandomSpeedCurve = \(\) => \{/);
  assert.doesNotMatch(sharedLoader, /mission-loader-timed|flightName|mission-torpedo-hide/);
  assert.match(sharedLoader, /await wait\(Math\.max\(0, minimumDurationMs - 1000 - elapsed\), signal\)/);
  assert.match(page, /readLocalResource\(catalogCacheKey\)/);
  assert.match(page, /writeLocalResource\(catalogCacheKey,\s*data\)/);
  assert.doesNotMatch(page, /statusParts|合并 \$\{fmt\(mergedDuplicates/);
});

test('物品、蓝图、货舱、任务与星图入口统一保留五秒加载时长', async () => {
  const [items, blueprints, cargo, tasks, map] = await Promise.all([
    read('../脚本/工具/物品查询.js'),
    read('../脚本/工具/蓝图查询.js'),
    read('../脚本/工具/货舱网格.js'),
    read('../脚本/工具/任务查询.js'),
    read('../星图重建/构建-v2/运行时/starmap.js'),
  ]);
  assert.ok(items.includes('minimumDurationMs: 5000'));
  assert.ok(blueprints.includes('initial ? { minimumDurationMs: 5000 } : {}'));
  assert.ok(cargo.includes('minimumDurationMs:5000'));
  assert.ok(tasks.includes('minimumDurationMs: 5000'));
  assert.ok(map.includes('minimumDurationMs:5000'));
});
test('舰船模型按选中项加载并与货物网格共享本机模型缓存键', async () => {
  const [page, cargo, cache] = await Promise.all([
    read('../脚本/工具/舰船查询页面.js'),
    read('../脚本/工具/货舱网格.js'),
    read('../脚本/公共/本地资源缓存.js'),
  ]);
  assert.match(page, /function renderShip\(hull\)[^]*?loadShipModel\(ship\)/);
  assert.match(page, /function selectShip\(ship\)[^]*?renderShip\(ship\)/);
  assert.match(page, /const cacheKey = `model:\$\{url\.pathname\}\$\{url\.search\}`/);
  assert.match(cargo, /const cacheKey='model:'\+url\.pathname\+url\.search/);
  assert.match(page, /readLocalResource\(cacheKey\)/);
  assert.match(page, /writeLocalResource\(cacheKey,\s*buffer\)/);
  assert.match(cache, /const CACHE_TTL = 24 \* 60 \* 60 \* 1000/);
});
