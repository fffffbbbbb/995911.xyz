import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { copyFile, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { createServer as createNetServer } from 'node:net';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const translationPath = join(root, '_本地化源', '任务预翻译批次.json');
const glossaryPath = join(root, '脚本', '数据', '游戏术语表.json');
const edgePath = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const profilePath = join(tmpdir(), 'edge-translate-XHmzP7');
const sourceLabel = 'Edge 本地 Translator API（术语表与占位符保护）';
const apiPlaceholder = /^(?:\[[^\]\r\n]+\]|<\s*=.*?=\s*>|<(?:none|unknown)>)$/i;
const validChinese = (source, translation) => typeof translation === 'string' && translation.trim()
  && translation.trim() !== source && /[\u3400-\u9fff]/.test(translation);

if (!existsSync(edgePath)) throw new Error(`找不到 Edge：${edgePath}`);
const data = JSON.parse(await readFile(translationPath, 'utf8'));
const glossary = JSON.parse(await readFile(glossaryPath, 'utf8'));
const initialTranslated = [...data.titles, ...data.descriptions].filter((row) => row.translation?.trim()).length;
const savePath = `${translationPath}.edge临时`;
const tokenMaps = new Map();

function buildGlossaryMatcher(terms) {
  const allowedCategories = /星系与地点|阵营与组织|制造商|任务与声望|阵营声望与等级|游戏术语与名称|游戏机制与操作|货币与经济|蓝图与制造|飞行与导航|商店与市场|物品类别/;
  const groups = new Map();
  for (const term of terms) {
    const english = String(term.english ?? '').trim();
    const chinese = String(term.chinese ?? '').trim();
    if (!english || !chinese || english.toLowerCase() === chinese.toLowerCase() || english.length < 3 || /[\[\]<>\r\n]/.test(english)) continue;
    const wordCount = (english.match(/[\p{L}\p{N}]+/gu) ?? []).length;
    if (wordCount < 2 && !allowedCategories.test(String(term.category ?? '')) && !/\d/.test(english)) continue;
    const key = english.toUpperCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ english, chinese });
  }

  const patterns = [];
  for (const group of groups.values()) {
    const translations = [...new Set(group.map((item) => item.chinese))];
    if (translations.length !== 1) continue;
    patterns.push({ text: group[0].english.toUpperCase(), replacement: translations[0] });
  }

  const nodes = [{ next: new Map(), fail: 0, output: [] }];
  for (let id = 0; id < patterns.length; id++) {
    let state = 0;
    for (const ch of patterns[id].text) {
      if (!nodes[state].next.has(ch)) {
        nodes[state].next.set(ch, nodes.length);
        nodes.push({ next: new Map(), fail: 0, output: [] });
      }
      state = nodes[state].next.get(ch);
    }
    nodes[state].output.push(id);
  }

  const queue = [];
  for (const state of nodes[0].next.values()) queue.push(state);
  for (let at = 0; at < queue.length; at++) {
    const state = queue[at];
    for (const [ch, child] of nodes[state].next) {
      let fallback = nodes[state].fail;
      while (fallback && !nodes[fallback].next.has(ch)) fallback = nodes[fallback].fail;
      nodes[child].fail = nodes[fallback].next.get(ch) ?? 0;
      nodes[child].output.push(...nodes[nodes[child].fail].output);
      queue.push(child);
    }
  }

  return (text) => {
    const upper = text.toUpperCase();
    const found = [];
    let state = 0;
    for (let i = 0; i < upper.length; i++) {
      const ch = upper[i];
      while (state && !nodes[state].next.has(ch)) state = nodes[state].fail;
      state = nodes[state].next.get(ch) ?? 0;
      for (const id of nodes[state].output) {
        const pattern = patterns[id];
        const start = i - pattern.text.length + 1;
        const end = i + 1;
        if (start < 0) continue;
        if (start > 0 && /[A-Za-z0-9]/.test(text[start - 1])) continue;
        if (end < text.length && /[A-Za-z0-9]/.test(text[end])) continue;
        found.push({ start, length: pattern.text.length, replacement: pattern.replacement });
      }
    }
    found.sort((a, b) => a.start - b.start || b.length - a.length);
    const selected = [];
    let cursor = 0;
    for (const match of found) {
      if (match.start < cursor) continue;
      selected.push(match);
      cursor = match.start + match.length;
    }
    return selected;
  };
}

const findTerms = buildGlossaryMatcher(glossary.terms);

function protectText(kind, index, original) {
  const tokens = [];
  let serial = 0;
  const tokenFor = (value) => {
    const token = `QZPH${String(++serial).padStart(6, '0')}XQZ`;
    tokens.push({ token, value });
    return token;
  };
  let text = original.replace(/<[^>\r\n]+>|\[[^\]\r\n]+\]/g, (value) => tokenFor(value));
  const matches = findTerms(text);
  if (matches.length) {
    let cursor = 0;
    let result = '';
    for (const match of matches) {
      result += text.slice(cursor, match.start) + tokenFor(match.replacement);
      cursor = match.start + match.length;
    }
    text = result + text.slice(cursor);
  }
  tokenMaps.set(`${kind}:${index}`, tokens);
  return { kind, index, text, tokens: tokens.map(({ token }) => token) };
}

function pendingRows() {
  return ['title', 'description'].flatMap((kind) => data[`${kind}s`].flatMap((row, index) =>
    row.translation?.trim() || row.source === '任务源仅提供内部标识，保留原文'
      || !String(row.original || '').trim() || apiPlaceholder.test(String(row.original).trim())
      ? [] : [protectText(kind, index, row.original)]));
}

function restoreText(kind, index, translation) {
  let text = String(translation ?? '');
  const tokens = tokenMaps.get(`${kind}:${index}`) ?? [];
  for (const { token, value } of tokens) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const count = [...text.matchAll(new RegExp(escaped, 'g'))].length;
    if (count !== 1) throw new Error(`保护标记 ${token} 出现 ${count} 次`);
    text = text.replace(token, value);
  }
  if (/QZPH\d{6}XQZ/.test(text)) throw new Error('发现未还原的保护标记');
  return text.trim();
}

function syncRecordTranslations() {
  for (const row of data.titles) {
    if (apiPlaceholder.test(String(row.original || '').trim())) {
      row.translation = null;
      row.source = 'API 占位内容，页面显示未知';
      continue;
    }
    if (!validChinese(row.original, row.translation)) {
      const uuids = new Set(row.uuids || []);
      const hasSourceDescription = data.records.some((record) => uuids.has(record.uuid)
        && String(record.description || '').trim() && !apiPlaceholder.test(String(record.description).trim()));
      row.translation = null;
      row.source = hasSourceDescription ? '模型未生成中文，待复核' : '任务源仅提供内部标识，保留原文';
    }
  }
  for (const row of data.descriptions) {
    if (apiPlaceholder.test(String(row.original || '').trim())) {
      row.translation = null;
      row.source = 'API 占位内容，页面显示未知';
    } else if (!validChinese(row.original, row.translation)) {
      row.translation = null;
      row.source = '模型未生成中文，待复核';
    }
  }
  const descriptionByUuid = new Map();
  for (const row of data.descriptions) {
    for (const uuid of row.uuids ?? []) descriptionByUuid.set(uuid, validChinese(row.original, row.translation) ? row.translation : null);
  }
  const titleByEnglish = new Map(data.titles.map((row) => [row.original,
    validChinese(row.original, row.translation) ? row.translation : null]));
  for (const record of data.records) {
    record.title_zh = apiPlaceholder.test(String(record.title ?? '').trim())
      ? null : (titleByEnglish.get(record.title) || null);
    record.description_zh = apiPlaceholder.test(String(record.description ?? '').trim())
      ? null : (descriptionByUuid.get(record.uuid) || null);
  }
  const translated = data.descriptions.filter((row) => validChinese(row.original, row.translation));
  data.stats.descriptionsTranslated = translated.length;
  data.stats.descriptionInstancesTranslated = translated.reduce((sum, row) => sum + (row.occurrences || 0), 0);
  data.stats.titleTranslated = data.titles.filter((row) => validChinese(row.original, row.translation)).length;
  data.stats.titleInstancesTranslated = data.records.filter((row) => validChinese(row.title, row.title_zh)).length;
}

async function saveData() {
  syncRecordTranslations();
  const json = JSON.stringify(data, null, 2);
  await writeFile(savePath, json, 'utf8');
  await rename(savePath, translationPath);
}

const html = `<!doctype html><meta charset="utf-8"><title>本地任务翻译</title>
<style>body{margin:0;padding:32px;background:#08131e;color:#e6f4fa;font:16px/1.6 system-ui,sans-serif}main{max-width:760px;margin:8vh auto;padding:28px;border:1px solid #27556a;border-radius:16px;background:#102437}h1{margin:0 0 12px;font-size:25px}p{color:#a9c5d0}button{padding:12px 20px;border:0;border-radius:8px;background:#50b8e9;color:#06131d;font:700 16px system-ui;cursor:pointer}button:disabled{opacity:.55;cursor:wait}progress{width:100%;height:18px;margin:20px 0;accent-color:#42c6dc}#status{min-height:48px;color:#9be3ec;white-space:pre-wrap}</style>
<main><h1>Edge 本地任务翻译</h1><p>先按术语表保护专名，再用 Edge 本地 Translator API 批量补齐项目预译。译文在此工作流中生成后写入项目静态预译包，访客页面不调用本机模型。</p><button id="start">开始翻译剩余任务文本</button><progress id="progress" value="0" max="100"></progress><div id="status">等待启动</div></main>
<script>
const button=document.querySelector('#start'),status=document.querySelector('#status'),progress=document.querySelector('#progress');
const escapeRx=s=>s.replace(/[.*+?^\${}()|[\]\\]/g,'\\$&');
button.addEventListener('click',async()=>{
 button.disabled=true;
 let session;
 try{
  const rows=await fetch('/pending').then(r=>r.json());
  if(!rows.length){status.textContent='全部完成：没有待翻译文本。';return}
  if(typeof Translator==='undefined')throw Error('此 Edge 未提供 Translator API');
  status.textContent='载入 Edge 本地翻译模型…';
  session=await Translator.create({sourceLanguage:'en',targetLanguage:'zh-Hans',monitor:m=>m.addEventListener('downloadprogress',e=>{status.textContent='下载模型 '+Math.round(e.loaded/e.total*100)+'%';})});
  progress.max=rows.length;
  let cursor=0,completed=0,saved=0;
  const buffer=[];
  let saveQueue=Promise.resolve();
  const flush=force=>{
   if(!force&&buffer.length<10)return saveQueue;
   while(buffer.length&&(force||buffer.length>=10)){
    const batch=buffer.splice(0,10);
    saveQueue=saveQueue.then(async()=>{
     const response=await fetch('/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({rows:batch})});
     const result=await response.json();
     if(!response.ok||result.rejected)throw Error('保存译文时保护标记校验失败：'+JSON.stringify(result.errors||[]));
     saved+=result.saved;
    });
   }
   return saveQueue;
  };
  async function translateRow(row){
   let output=await session.translate(row.text);
   const intact=row.tokens.every(token=>[...output.matchAll(new RegExp(escapeRx(token),'g'))].length===1);
   if(intact)return output;
   const parts=row.text.split(new RegExp('('+row.tokens.map(escapeRx).join('|')+')','g'));
   const translated=[];
   for(const part of parts){
    if(row.tokens.includes(part))translated.push(part);
    else translated.push(part?await session.translate(part):part);
   }
   return translated.join('');
  }
  async function worker(){
   while(cursor<rows.length){
    const row=rows[cursor++];
    let translation,lastError;
    for(let attempt=0;attempt<3;attempt++){
     try{translation=await translateRow(row);if(translation?.trim())break;throw Error('空译文')}catch(error){lastError=error;await new Promise(r=>setTimeout(r,500*(attempt+1)))}
    }
    if(!translation?.trim())throw Error('任务文本翻译失败，序号 '+row.index+'：'+String(lastError));
    buffer.push({kind:row.kind,index:row.index,translation});completed++;
    progress.value=completed;
    if(completed%10===0){status.textContent='已翻译 '+completed+' / '+rows.length+'；已写入 '+saved+' 条';await flush()}
   }
  }
  await Promise.all(Array.from({length:2},worker));
  await flush(true);
  const result=await fetch('/status').then(r=>r.json());
  status.textContent='全部完成：本轮写入 '+result.translatedThisRun+' 段文本；标题 '+result.translatedTitles+'/'+result.totalTitles+'，说明 '+result.translatedDescriptions+'/'+result.totalDescriptions+'。';
 }catch(error){status.textContent='翻译中断：'+String(error)+'。已完成批次已保存，重新运行可续翻。';button.disabled=false}
 finally{session?.destroy()}
});
</script>`;

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body), 'cache-control': 'no-store' });
  res.end(body);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(html);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/pending') {
      const rows = pendingRows();
      sendJson(res, 200, rows);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/status') {
      const translatedTitles = data.titles.filter((row) => row.translation?.trim()).length;
      const translatedDescriptions = data.descriptions.filter((row) => row.translation?.trim()).length;
      sendJson(res, 200, { totalTitles: data.titles.length, totalDescriptions: data.descriptions.length,
        translatedTitles, translatedDescriptions,
        translatedThisRun: [...data.titles, ...data.descriptions].filter((row) => row.translation?.trim()).length - initialTranslated });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/save') {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 4_000_000) throw new Error('提交批次过大');
        chunks.push(chunk);
      }
      const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      let saved = 0;
      const errors = [];
      for (const row of payload.rows ?? []) {
        const collection = row.kind === 'title' ? data.titles : row.kind === 'description' ? data.descriptions : null;
        const entry = collection?.[row.index];
        if (!entry || entry.translation?.trim()) continue;
        try {
          entry.translation = restoreText(row.kind, row.index, row.translation);
          entry.source = sourceLabel;
          saved++;
        } catch (error) {
          errors.push({ index: row.index, error: String(error) });
        }
      }
      if (saved) await saveData();
      sendJson(res, errors.length ? 422 : 200, { saved, rejected: errors.length, errors });
      return;
    }
    sendJson(res, 404, { error: 'not found' });
  } catch (error) {
    sendJson(res, 500, { error: String(error) });
  }
});

await copyFile(translationPath, join(tmpdir(), `任务预翻译批次.edge备份-${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
const webPort = server.address().port;
const debugPort = await new Promise((resolvePort, rejectPort) => {
  const probe = createNetServer();
  probe.once('error', rejectPort);
  probe.listen(0, '127.0.0.1', () => {
    const port = probe.address().port;
    probe.close(() => resolvePort(port));
  });
});

const profile = profilePath;
const edge = spawn(edgePath, [
  '--headless=new', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`,
  `http://127.0.0.1:${webPort}/`,
], { stdio: 'ignore', windowsHide: true });

let socket;
try {
  const started = Date.now();
  let target;
  while (Date.now() - started < 45_000) {
    try {
      const pages = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then((response) => response.json());
      target = pages.find((page) => page.type === 'page' && page.url.includes(`127.0.0.1:${webPort}`));
      if (target) break;
    } catch {}
    await new Promise((resolveWait) => setTimeout(resolveWait, 300));
  }
  if (!target) throw new Error('无法连接到 Edge 调试页');

  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolveOpen, rejectOpen) => { socket.onopen = resolveOpen; socket.onerror = rejectOpen; });
  let requestId = 0;
  const pending = new Map();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  };
  const cdp = (method, params = {}) => new Promise((resolveCdp) => {
    const id = ++requestId;
    pending.set(id, resolveCdp);
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.result?.exceptionDetails) throw new Error(result.result.exceptionDetails.text);
    return result.result?.result?.value;
  };

  const deadline = Date.now() + 12 * 60 * 60 * 1000;
  let previousStatus = '';
  while (Date.now() < deadline) {
    await new Promise((resolveWait) => setTimeout(resolveWait, 1200));
    const status = await evaluate(`document.querySelector('#status')?.textContent || ''`);
    if (status && status !== previousStatus && (/已翻译 \d+ \/ \d+/.test(status) || status.startsWith('全部完成') || status.startsWith('翻译中断'))) {
      previousStatus = status;
      console.log(status);
    }
    if (status.startsWith('全部完成') || status.startsWith('翻译中断')) break;
    if (status === '等待启动') {
      const point = await evaluate(`(()=>{const r=document.querySelector('#start').getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);
      await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 });
      await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 });
    }
  }
  const finalStatus = await evaluate(`document.querySelector('#status')?.textContent || ''`);
  if (finalStatus.startsWith('全部完成')) {
    syncRecordTranslations();
    await saveData();
    const tasks = Object.create(null);
    for (const record of data.records) {
      const translated = {};
      if (record.title_zh?.trim()) translated.title = record.title_zh.trim();
      if (record.description_zh?.trim()) translated.description = record.description_zh.trim();
      if (Object.keys(translated).length) tasks[record.uuid] = translated;
    }
    const runtimePath = join(root, '脚本', '数据', '任务预翻译.json');
    const existingRuntimePack = JSON.parse(await readFile(runtimePath, 'utf8'));
    const runtimeTemp = `${runtimePath}.tmp`;
    const currentIds = new Set(data.records.map((record) => String(record.uuid).toLowerCase()));
    const retainedTasks = Object.fromEntries(Object.entries(existingRuntimePack.tasks || {})
      .filter(([uuid]) => !currentIds.has(String(uuid).toLowerCase())));
    const mergedTasks = { ...retainedTasks, ...tasks };
    const runtimePack = {
      ...existingRuntimePack,
      schemaVersion: 1,
      sourceSnapshot: data.sourceSnapshot,
      sourceSha: data.sourceSha,
      generatedAt: new Date().toISOString(),
      stats: {
        records: data.records.length,
        taskEntries: Object.keys(mergedTasks).length,
        translatedTitles: data.stats.titleInstancesTranslated,
        translatedDescriptions: data.stats.descriptionInstancesTranslated,
      },
      tasks: mergedTasks,
    };
    const runtimeJson = JSON.stringify(runtimePack);
    await writeFile(runtimeTemp, runtimeJson, 'utf8');
    await rename(runtimeTemp, runtimePath);
    console.log(JSON.stringify({ runtimePath, runtimeBytes: Buffer.byteLength(runtimeJson), ...runtimePack.stats }));
  }
  console.log(JSON.stringify({ finalStatus, profile, translationPath }));
  await cdp('Browser.close').catch(() => {});
} finally {
  socket?.close();
  edge.kill();
  server.close();
}
