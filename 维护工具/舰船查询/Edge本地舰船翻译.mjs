import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { copyFile, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { createServer as createNetServer } from 'node:net';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const taskPath = join(root, '_本地化源', '舰船翻译任务.json');
const outputPath = join(root, '脚本', '数据', '舰船本地翻译.json');
const edgePath = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const profilePath = join(tmpdir(), 'edge-ship-translate');
const sourceLabel = 'Edge 本地 Translator API（游戏术语表保护）';
if (!existsSync(edgePath)) throw new Error(`找不到 Edge：${edgePath}`);

const taskData = JSON.parse(await readFile(taskPath, 'utf8'));
const existing = existsSync(outputPath)
  ? JSON.parse(await readFile(outputPath, 'utf8'))
  : { schemaVersion: 1, translations: {} };
const translations = existing.translations || {};
for (const row of taskData.rows || []) row.translation = translations[row.original] || row.translation || '';
const tempTaskPath = `${taskPath}.edge临时`;
const savePath = `${taskPath}.tmp`;
const escapeRx = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function restoreTranslation(row, translation) {
  let output = String(translation || '');
  for (const token of row.tokens || []) {
    const count = [...output.matchAll(new RegExp(escapeRx(token.token), 'g'))].length;
    if (count !== 1) throw new Error(`术语保护标记 ${token.token} 应出现一次，实际 ${count} 次`);
    output = output.replace(token.token, token.value);
  }
  if (/SHIPTERM\d{5}QZ/.test(output)) throw new Error('存在未恢复的术语标记');
  return output.trim();
}

const pendingRows = () => taskData.rows.filter((row) => !row.translation?.trim())
  .map(({ index, original, text, tokens }) => ({ index, original, text, tokens }));

async function saveData() {
  const mergedTranslations = { ...translations };
  for (const row of taskData.rows) {
    if (row.translation?.trim()) mergedTranslations[row.original] = row.translation.trim();
  }
  Object.assign(translations, mergedTranslations);
  const next = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    source: sourceLabel,
    translations: mergedTranslations,
  };
  await writeFile(`${outputPath}.tmp`, JSON.stringify(next), 'utf8');
  await rename(`${outputPath}.tmp`, outputPath);
  await writeFile(savePath, JSON.stringify(taskData), 'utf8');
  await rename(savePath, taskPath);
}

const html = `<!doctype html><meta charset="utf-8"><title>舰船数据本地翻译</title>
<style>body{margin:0;padding:32px;background:#08131e;color:#e6f4fa;font:16px/1.6 system-ui,sans-serif}main{max-width:760px;margin:8vh auto;padding:28px;border:1px solid #27556a;border-radius:16px;background:#102437}h1{margin:0 0 12px;font-size:25px}p{color:#a9c5d0}button{padding:12px 20px;border:0;border-radius:8px;background:#50b8e9;color:#06131d;font:700 16px system-ui;cursor:pointer}button:disabled{opacity:.55;cursor:wait}progress{width:100%;height:18px;margin:20px 0;accent-color:#42c6dc}#status{min-height:48px;color:#9be3ec;white-space:pre-wrap}</style>
<main><h1>舰船数据本地翻译</h1><p>专有词先由项目游戏术语表命中并锁定，再用 Edge 本地 Translator API 翻译剩余字段。完成后译文写入本地静态预翻译 JSON，访客页面不调用本机模型。</p><button id="start">开始补齐翻译</button><progress id="progress" value="0" max="100"></progress><div id="status">等待启动</div></main>
<script>
const button=document.querySelector('#start'),status=document.querySelector('#status'),progress=document.querySelector('#progress');
const countToken=(value,token)=>value.split(token).length-1;
button.addEventListener('click',async()=>{button.disabled=true;const sessions=new Map();try{
 const rows=await fetch('/pending').then(r=>r.json());if(!rows.length){status.textContent='全部完成：没有待翻译文本。';return}
 if(typeof Translator==='undefined')throw Error('此 Edge 未提供 Translator API');status.textContent='载入 Edge 本地翻译模型…';
 progress.max=rows.length;let cursor=0,completed=0,saved=0,buffer=[],queue=Promise.resolve();
 const flush=force=>{while(buffer.length&&(force||buffer.length>=8)){const batch=buffer.splice(0,8);queue=queue.then(async()=>{const r=await fetch('/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({rows:batch})});const j=await r.json();if(!r.ok||j.rejected)throw Error(JSON.stringify(j.errors||j));saved+=j.saved})}return queue};
 async function translate(row){const language=row.language||'en';let session=sessions.get(language);if(!session){status.textContent='载入 '+language+'→简体中文 本地模型…';session=await Translator.create({sourceLanguage:language,targetLanguage:'zh-Hans',monitor:m=>m.addEventListener('downloadprogress',e=>{status.textContent='下载 '+language+' 翻译模型 '+Math.round(e.loaded/e.total*100)+'%'} )});sessions.set(language,session)}let out=await session.translate(row.text);const ok=row.tokens.every(t=>countToken(out,t.token)===1);if(ok)return out;const tokenRx=new RegExp('('+row.tokens.map(t=>t.token).join('|')+')','g');const parts=row.text.split(tokenRx);const protectedTokens=new Set(row.tokens.map(t=>t.token));const translated=[];for(const p of parts)translated.push(protectedTokens.has(p)?p:(p?await session.translate(p):p));return translated.join('')}
 async function worker(){while(cursor<rows.length){const row=rows[cursor++];let result,last;for(let n=0;n<3;n++){try{result=await translate(row);if(result?.trim()&&/[\\u3400-\\u9fff]/.test(result))break;throw Error('译文未生成中文')}catch(e){last=e;await new Promise(r=>setTimeout(r,500*(n+1)))}}if(!result?.trim()||!/[\\u3400-\\u9fff]/.test(result))throw Error('翻译失败：'+row.original+' '+String(last));buffer.push({index:row.index,translation:result});completed++;progress.value=completed;if(completed%8===0){status.textContent='已翻译 '+completed+' / '+rows.length+'；已保存 '+saved+' 条';await flush()}}}
 await Promise.all([worker(),worker()]);await flush(true);status.textContent='全部完成：本轮完成 '+completed+' 条，累计已保存 '+(await fetch('/status').then(r=>r.json())).translated+' 条。';
 }catch(e){status.textContent='翻译中断：'+String(e)+'。已完成批次已保存，重新运行可续翻。';button.disabled=false}finally{for(const session of sessions.values())session?.destroy()}});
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
    } else if (req.method === 'GET' && url.pathname === '/pending') {
      sendJson(res, 200, pendingRows());
    } else if (req.method === 'GET' && url.pathname === '/status') {
      sendJson(res, 200, { total: taskData.rows.length, translated: taskData.rows.filter((row) => row.translation?.trim()).length });
    } else if (req.method === 'POST' && url.pathname === '/save') {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 1_000_000) throw new Error('提交批次过大');
        chunks.push(chunk);
      }
      const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      let saved = 0;
      const errors = [];
      for (const row of payload.rows || []) {
        const target = taskData.rows[row.index];
        if (!target || target.translation?.trim()) continue;
        try {
          const value = restoreTranslation(target, row.translation);
          if (!value || value === target.original || !/[\u3400-\u9fff]/.test(value)) throw new Error('译文未产生有效中文');
          target.translation = value;
          saved++;
        } catch (error) {
          errors.push({ index: row.index, message: String(error) });
        }
      }
      if (saved) await saveData();
      sendJson(res, errors.length ? 422 : 200, { saved, rejected: errors.length, errors });
    } else sendJson(res, 404, { error: 'not found' });
  } catch (error) {
    sendJson(res, 500, { error: String(error) });
  }
});

await copyFile(taskPath, tempTaskPath);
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

const edge = spawn(edgePath, [
  '--headless=new', '--no-first-run', '--no-default-browser-check',
  `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profilePath}`,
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
  if (!target) throw new Error('无法连接到 Edge 翻译页');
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

  const deadline = Date.now() + 4 * 60 * 60 * 1000;
  let previousStatus = '';
  while (Date.now() < deadline) {
    await new Promise((resolveWait) => setTimeout(resolveWait, 1000));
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
  if (finalStatus.startsWith('全部完成')) await saveData();
  console.log(JSON.stringify({ finalStatus, outputPath, taskPath }));
  await cdp('Browser.close').catch(() => {});
} finally {
  socket?.close();
  edge.kill();
  server.close();
  await Promise.all([tempTaskPath, savePath, `${outputPath}.tmp`].map((path) => unlink(path).catch(() => {})));
}
