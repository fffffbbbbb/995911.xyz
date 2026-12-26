import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SNAPSHOT = join(ROOT, '脚本', '数据', '静态快照', 'v1', '物品');
const GLOSSARY_PATH = join(ROOT, '脚本', '数据', '游戏术语表.json');
const OUTPUT = join(ROOT, '脚本', '数据', '物品本地Edge翻译.json');
const PAGE = join(ROOT, '维护工具', '物品查询', '本地Edge物品翻译器.html');
const USER_DATA = join(process.env.LOCALAPPDATA || tmpdir(), 'StarCitizenLocalTranslator', 'item-edge-profile');
const CAMEL = /([a-z0-9])([A-Z])/g;
const ENGLISH = /[A-Za-z]{2}/;
const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

async function readJson(path, fallback) { try { return JSON.parse(await readFile(path, 'utf8')); } catch { return fallback; } }
async function writeAtomic(path, value) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, JSON.stringify(value), 'utf8');
  await rename(temporary, path);
}
function string(value) { return typeof value === 'string' ? value.trim() : ''; }
function hasChinese(value) { return /[\u3400-\u9fff]/.test(String(value || '')); }
function camelWords(value) { return String(value || '').replace(CAMEL, '$1 $2').replace(/_/g, ' ').trim(); }
function isTechnicalMeasurement(value) {
  const text = String(value || '').trim();
  return /^[+-]?(?:\d+(?:[,.]\d+)*|\.\d+)\s*(?:[a-zµμ%°/²³-]+|\b(?:SCU|HP|REM)\b)/i.test(text)
    || /^[\da-f]{8}-[\da-f-]{27,}$/i.test(text);
}

async function buildQueue() {
  const manifest = await readJson(join(SNAPSHOT, 'latest.json'), null);
  if (!manifest?.pageCounts) throw new Error('找不到物品快照。请先生成物品查询快照。');
  const saved = await readJson(OUTPUT, { translations: {} });
  const translations = structuredClone(saved.translations || {});
  for (const [bucket, entries] of Object.entries(saved.overrides || {})) {
    translations[bucket] = { ...(translations[bucket] || {}), ...entries };
  }
  const pending = new Map();
  const add = (bucket, key, source) => {
    key = string(key); source = string(source);
    if (!key || !source || !ENGLISH.test(source) || translations[bucket]?.[key]) return;
    const identity = `${bucket}\0${key}`;
    if (!pending.has(identity)) pending.set(identity, { bucket, key, text: source });
  };
  const categories = Object.keys(manifest.pageCounts);
  for (const category of categories) for (let page = 1; page <= manifest.pageCounts[category]; page++) {
    const file = join(SNAPSHOT, 'details', category, `page-${page}.json`);
    const data = await readJson(file, null);
    if (!Array.isArray(data?.items)) throw new Error(`物品详情页损坏：${file}`);
    for (const item of data.items) {
      if (!item.nameZh || ENGLISH.test(item.nameZh)) add('names', item.name, item.nameZh || item.name);
      if (item.type && item.typeZh && ENGLISH.test(item.typeZh)) add('typeLabels', item.type, item.typeZh);
      if (item.manufacturer && (!item.manufacturerZh || ENGLISH.test(item.manufacturerZh))) {
        add('manufacturers', item.manufacturer, item.manufacturerZh || item.manufacturer);
      }
      const subtypeLabel = camelWords(item.subType);
      if (item.subType && item.subType.toUpperCase() !== 'UNDEFINED' && (!item.subTypeZh || ENGLISH.test(item.subTypeZh))) {
        add('subTypes', item.subType, item.subTypeZh || subtypeLabel);
      }
      if (item.description) add('descriptions', item.description, item.description);
      for (const property of item.properties || []) {
        if (property.key && property.label && ENGLISH.test(property.label)) add('propertyLabels', property.key, property.label);
        if (property.group && ENGLISH.test(property.group)) add('propertyGroups', property.group, property.group);
        if (typeof property.value === 'string' && ENGLISH.test(property.value) && !isTechnicalMeasurement(property.value)) {
          add('propertyValues', property.value, property.value);
        }
      }
    }
  }
  const entries = [...pending.values()];
  return { entries, uniqueTextCount: new Set(entries.map((entry) => entry.text)).size, manifest, translations, overrides: saved.overrides || {} };
}

const queue = await buildQueue();
console.log(`待翻译字段 ${queue.entries.length.toLocaleString()} 项，去重后文本 ${queue.uniqueTextCount.toLocaleString()} 条。`);
if (process.argv.includes('--dry-run')) {
  const buckets = Object.groupBy(queue.entries, (entry) => entry.bucket);
  for (const [bucket, entries] of Object.entries(buckets)) {
    console.log(`  ${bucket}: ${entries.length.toLocaleString()} 项，${new Set(entries.map((entry) => entry.text)).size.toLocaleString()} 种文本`);
  }
  console.log(`预计模型输入 ${queue.entries.reduce((sum, entry) => sum + entry.text.length, 0).toLocaleString()} 字符。`);
  process.exit(0);
}
if (!queue.entries.length) { console.log('物品翻译已经完整。'); process.exit(0); }

const state = { done: 0, total: queue.entries.length, failures: [], complete: false, error: '', message: '', lastPrint: 0 };
let savedTranslations = structuredClone(queue.translations);
const server = createServer(async (request, response) => {
  const send = (code, body, type = 'application/json; charset=utf-8') => {
    response.writeHead(code, { 'content-type': type, 'access-control-allow-origin': '*' });
    response.end(typeof body === 'string' ? body : JSON.stringify(body));
  };
  if (request.method === 'OPTIONS') { response.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type' }); return response.end(); }
  if (request.method === 'GET' && request.url === '/') return send(200, await readFile(PAGE, 'utf8'), 'text/html; charset=utf-8');
  if (request.method === 'GET' && request.url === '/api/queue') return send(200, { entries: queue.entries, uniqueTextCount: queue.uniqueTextCount });
  if (request.method === 'GET' && request.url === '/api/glossary') return send(200, await readJson(GLOSSARY_PATH, { terms: [] }));
  if (request.method === 'GET' && request.url === '/api/status') return send(200, state);
  if (request.method === 'POST' && ['/api/save', '/api/complete', '/api/error', '/api/progress'].includes(request.url)) {
    let body = '';
    for await (const chunk of request) body += chunk;
    const data = JSON.parse(body || '{}');
    if (request.url === '/api/save') {
      for (const [bucket, key, value] of data.batch || []) {
        if (!savedTranslations[bucket]) savedTranslations[bucket] = {};
        savedTranslations[bucket][key] = value;
      }
      state.done = Number(data.done) || state.done;
      state.failures = data.failures || state.failures;
      await persist();
    } else if (request.url === '/api/progress') {
      state.message = String(data.message || '');
    } else if (request.url === '/api/complete') {
      state.done = Number(data.done) || state.done;
      state.failures = data.failures || [];
      state.complete = true;
      state.error = '';
      await persist();
    } else {
      state.error = String(data.error || '翻译器运行失败');
      state.complete = true;
      await persist();
    }
    return send(200, { ok: true });
  }
  return send(404, { error: 'not found' });
});

async function persist() {
  const result = {
    schemaVersion: 1,
    engine: 'Microsoft Edge Translator API · 本机模型',
    source: queue.manifest.source,
    sourceSha: queue.manifest.sourceSha,
    updatedAt: new Date().toISOString(),
    glossaryPath: '脚本/数据/游戏术语表.json',
    failures: state.failures,
    overrides: queue.overrides,
    translations: savedTranslations,
  };
  await writeAtomic(OUTPUT, result);
  if (state.done !== state.lastPrint || state.complete) {
    state.lastPrint = state.done;
    console.log(`本机译文已保存 ${state.done.toLocaleString()} / ${state.total.toLocaleString()}，失败 ${state.failures.length} 项${state.complete ? '，任务结束' : ''}。`);
  }
}

function findEdge() {
  const candidates = [
    process.env.EDGE_PATH,
    process.env['ProgramFiles(x86)'] && join(process.env['ProgramFiles(x86)'], 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    process.env.ProgramFiles && join(process.env.ProgramFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate));
}
async function freePort() {
  const probe = createServer();
  await new Promise((resolveListen, reject) => probe.once('error', reject).listen(0, '127.0.0.1', resolveListen));
  const port = probe.address().port;
  await new Promise((resolveClose) => probe.close(resolveClose));
  return port;
}

let edge;
let ws;
let cdpId = 0;
const cdpWaiters = new Map();
function cdpSend(method, params = {}) {
  const id = ++cdpId;
  return new Promise((resolveCdp, rejectCdp) => {
    cdpWaiters.set(id, { resolve: resolveCdp, reject: rejectCdp });
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => { if (cdpWaiters.has(id)) { cdpWaiters.delete(id); rejectCdp(new Error(`CDP timeout: ${method}`)); } }, 10000).unref();
  });
}

try {
  await new Promise((resolveListen, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolveListen));
  const appPort = server.address().port;
  const debugPort = await freePort();
  const edgePath = findEdge();
  if (!edgePath) throw new Error('找不到 Microsoft Edge。');
  edge = spawn(edgePath, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-allow-origins=*',
    `--remote-debugging-port=${debugPort}`, `--user-data-dir=${USER_DATA}`, `http://127.0.0.1:${appPort}/`,
  ], { detached: true, stdio: 'ignore', windowsHide: true });
  console.log('已启动 Edge 专用本机翻译配置，模型缓存保留在当前 Windows 用户本地。');
  let target;
  for (let attempt = 0; attempt < 90; attempt++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
      target = targets.find((entry) => entry.type === 'page' && entry.url.startsWith(`http://127.0.0.1:${appPort}/`));
      if (target) break;
    } catch { /* Edge 尚未开放调试端口 */ }
    await sleep(500);
  }
  if (!target) throw new Error('Edge 页面启动超时。');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolveOpen, reject) => { ws.addEventListener('open', resolveOpen, { once: true }); ws.addEventListener('error', reject, { once: true }); });
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && cdpWaiters.has(message.id)) {
      const waiter = cdpWaiters.get(message.id); cdpWaiters.delete(message.id);
      if (message.error) waiter.reject(new Error(message.error.message)); else waiter.resolve(message.result);
    }
  });
  await cdpSend('Runtime.enable');
  const buttonPosition = await cdpSend('Runtime.evaluate', {
    expression: '(()=>{const r=document.querySelector("#start").getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()',
    returnByValue: true,
  });
  const { x, y } = buttonPosition.result.value;
  await cdpSend('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await cdpSend('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await cdpSend('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  let lastMessage = '';
  for (;;) {
    await sleep(2500);
    const status = await (await fetch(`http://127.0.0.1:${appPort}/api/status`)).json();
    if (status.message && status.message !== lastMessage) { lastMessage = status.message; console.log(status.message); }
    if (status.complete) {
      if (status.error) throw new Error(`Edge 本机翻译失败。\n${status.error}`);
      break;
    }
  }
  const final = await readJson(OUTPUT, null);
  const applied = spawnSync(process.execPath, [join(ROOT, '维护工具', '物品查询', '应用本地译文.mjs')], { cwd: ROOT, encoding: 'utf8' });
  if (applied.status !== 0) throw new Error(`将译文写回物品快照失败。\n${applied.stderr || applied.stdout}`);
  if (applied.stdout) console.log(applied.stdout.trim());
  console.log(`Edge 本机翻译完成。译文字段已保存到 ${OUTPUT}，翻译桶 ${Object.keys(final?.translations || {}).join('、')}。`);
  if (state.failures.length) console.warn(`仍有 ${state.failures.length} 项模型错误，已保留清单，下一次可重试。`);
} finally {
  try { ws?.close(); } catch { /* ignored */ }
  if (edge && !edge.killed) edge.kill();
  try { server.close(); } catch { /* ignored */ }
}
