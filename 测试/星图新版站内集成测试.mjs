import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFile(path.join(root, relative), 'utf8');

const [menu, startup, index, entry, entryCss, runtime, runtimeCss, runtimeJs, serviceWorker] = await Promise.all([
  read('脚本/工具/工具菜单.js'),
  read('脚本/页面/启动.js'),
  read('index.html'),
  read('脚本/工具/星图新版入口.js'),
  read('样式/星图新版入口.css'),
  read('星图重建/构建-v2/运行时/index.html'),
  read('星图重建/构建-v2/运行时/starmap.css'),
  read('星图重建/构建-v2/运行时/starmap.js'),
  read('星图重建/构建-v2/运行时/sw.js'),
]);

assert.match(menu, /星图新版入口\.js\?v=starmap-v2-site-8/);
assert.doesNotMatch(menu, /from\s+['"].*星图\.js/);
assert.match(startup, /工具菜单\.js\?v=starmap-v2-site-8/);
assert.match(index, /启动\.js\?v=starmap-v2-site-8/);
assert.match(entry, /构建-v2\/运行时\/index\.html/);
assert.match(entry, /runtime\.searchParams\.set\('v', 'starmap-v2-site-10'\)/, 'the embedded map URL is cache-busted when rebuilt');
assert.match(entry, /event\.source !== activeFrame\.contentWindow/);
assert.match(entry, /event\.data\?\.type === 'starmap-v2:close'/);
assert.match(entryCss, /\.starmap-v2-frame[\s\S]*height:\s*100%/);
assert.match(runtime, /id="embedded-close"/);
assert.match(runtime, /星际星图/);
assert.match(runtime, /postMessage\(\{ type: 'starmap-v2:close' \}/);
assert.match(runtimeCss, /\.embedded \.embedded-close/);
assert.match(runtimeJs, /createMissionLoader/);
assert.match(runtimeJs, /mission-query-52/);
assert.match(runtimeJs, /minimumDurationMs:5000/);
assert.match(runtimeJs, /registration\.update\(\)/, 'the map forces a service-worker update check');
assert.match(runtimeJs, /function installLabelInteractions\(\)/);
assert.doesNotMatch(runtimeJs, /el\.addEventListener\('dblclick'/, 'label double-click handling is delegated from the persistent label layer');
assert.match(runtimeJs, /function isSpawnPoint\(o\)\{return o\?\.kind==='location'&&\/\^@ui_pregame_port_\/i\.test/);
assert.match(runtimeJs, /data-spawn-only/);
assert.match(runtimeJs, /spawnFilterViolations/);
assert.match(runtimeJs, /async function readModelLibrary\(\)\{if\(state\.modelLoadPromise\)return state\.modelLoadPromise;state\.modelLoadPromise=/, 'model downloads must not reopen the feature-level loading overlay');
assert.match(runtimeCss, /\.map-label\.spawn-label/);
assert.match(runtimeCss, /\.spawn-only-toggle/);
assert.match(runtimeCss, /#loading-host>\.mission-loader/);
assert.doesNotMatch(runtimeCss, /loading-spinner/);
assert.match(serviceWorker, /starmap-v2-4\.10\.3-LIVE\.13165946-r30/);
assert.match(runtimeJs, /labelNodes=new Map\(\),labelOffsets=new Map\(\)/, 'map labels keep persistent DOM nodes and stable offsets across animation frames');
assert.match(serviceWorker, /CACHE_TTL=24\*60\*60\*1000/);
assert.match(runtime, /id="loading-overlay"/);
assert.match(runtimeJs, /STARMAP_CACHE_TTL=24\*60\*60\*1000/);
assert.match(runtimeJs, /X-Starmap-Cached-At/);

for (const relative of [
  '星图重建/构建-v2/运行时/模型/starmap-model-library.json',
  '星图重建/构建-v2/运行时/模型/starmap-model-library.glb.gz',
  '星图重建/构建-v2/数据/starmap-catalog.json',
  '脚本/第三方/three.min.js',
]) {
  await access(path.join(root, relative));
}

console.log('星图新版站内集成通过：工具入口、加载时机、出生点标记与筛选开关、运行页/模型/目录及关闭消息来源校验正常。');
