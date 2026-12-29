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
const testPage = `<!doctype html><meta charset="utf-8">
<div id="modal-overlay" class="show"><div class="modal-content"><div id="body"></div></div></div>
<script type="module">
import { openScUnpackedToolbox, openScUnpackedTradeCalculator } from '/脚本/工具/SCUnpacked工具箱.js?v=browser-test';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const until = async selector => { for (let i=0;i<200;i++){const node=document.querySelector(selector);if(node)return node;await wait(50);}throw Error('等待超时 '+selector); };
const check = (ok,message) => { if(!ok) throw Error(message); };
const dataRequests=[];
const nativeFetch=window.fetch.bind(window);
window.fetch=(input,init)=>{const url=new URL(typeof input==='string'?input:input.url,location.href);dataRequests.push(url);return nativeFetch(input,init);};
try {
  const start=performance.now();
  const body=document.getElementById('body');
  openScUnpackedTradeCalculator(body);
  const loader=await until('.mission-loader');
  check(!loader.classList.contains('compact'),'首次进入应使用完整加载动画');
  const standaloneCommodity=await until('[data-commodity]');
  check(performance.now()-start>=2900&&performance.now()-start<=3800,'首次打开动画应为单次三秒周期');

  const commodity=standaloneCommodity;
  commodity.click();
  const buy=document.querySelector('[data-buy-price]');
  const sell=document.querySelector('[data-sell-price]');
  check(buy&&sell,'选择商品后没有路线价格输入框');
  buy.value='10';sell.value='20';buy.dispatchEvent(new Event('input',{bubbles:true}));
  check(document.querySelector('[data-calc]').textContent.includes('10 UEC'),'贸易毛利计算错误：'+document.querySelector('[data-calc]').textContent+' 数量='+document.querySelector('input[data-scu]').value+' 采购='+document.querySelector('[data-buy-price]').value+' 出售='+document.querySelector('[data-sell-price]').value);
  document.querySelector('[data-favorite]').click();
  const restore=await until('[data-favorite-index]');
  restore.click();
  check(document.querySelector('[data-buy-price]').value==='10','收藏路线未恢复输入价格');

  openScUnpackedToolbox(body);
  await until('.scu-tab:not([disabled])');
  check(!document.querySelector('[data-key="trade"]'),'贸易页签仍留在数据工具中');
  check(document.querySelectorAll('.scu-tab').length===4,'星际数据工具页签数量错误');

  document.querySelector('[data-key="mining"]').click();
  await until('[data-limit]');
  check(document.querySelectorAll('[data-results] .scu-card').length>0,'采矿资源没有结果');

  document.querySelector('[data-key="starmap"]').click();
  const place=await until('[data-list] [data-id]');
  place.click();
  check(document.querySelector('[data-detail] h4'),'星图地点详情没有打开');

  document.querySelector('[data-key="hauling"]').click();
  const task=await until('[data-plan-task]');
  task.click();
  check(document.querySelector('[data-plan-summary]').textContent.includes('1 项任务'),'货运任务汇总没有更新');
  check(!document.querySelector('[data-results]').textContent.includes('数量 1–0 件'),'货运未知上限被错误显示为零');

  document.querySelector('[data-key="factions"]').click();
  await until('[data-score]');
  check(document.querySelectorAll('[data-results] .scu-card').length>0,'阵营声望数据没有显示');
  check(!document.querySelector('[data-results]').textContent.includes('undefined'),'声望层级出现未定义字段');
  check(dataRequests.every(url=>url.origin===location.origin&&!url.pathname.startsWith('/api/')&&!url.hostname.includes('github')),'浏览器访问了外部 API 或 GitHub');
  await fetch('/__result',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ok:true,requests:dataRequests.map(url=>url.pathname)})});
} catch(error) {
  await fetch('/__result',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ok:false,error:error.stack||String(error)})});
}
</script>`;

test('standalone trade calculator and four data-tool tabs work', { skip: process.platform !== 'win32' || !existsSync(edge), timeout: 60000 }, async () => {
  const temp = path.resolve(os.tmpdir());
  const profile = await mkdtemp(path.join(temp, 'scunpacked-toolbox-test-'));
  let complete;
  const result = new Promise(resolve => { complete = resolve; });
  const types = { '.js':'text/javascript', '.json':'application/json', '.css':'text/css', '.avif':'image/avif' };
  const server = createServer(async (request,response) => {
    try {
      const pathname=decodeURIComponent(new URL(request.url,'http://localhost').pathname);
      if(pathname==='/__test'){response.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});response.end(testPage);}
      else if(pathname==='/__result'&&request.method==='POST'){
        let body='';for await(const chunk of request)body+=chunk;
        response.writeHead(200,{'Content-Type':'text/plain'});response.end('ok');complete(JSON.parse(body));
      } else {
        const file=path.resolve(root,'.'+pathname);
        if(!file.startsWith(path.resolve(root)+path.sep))throw Error('无效路径');
        const data=await readFile(file);response.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});response.end(data);
      }
    } catch { response.writeHead(404);response.end(); }
  });
  let browser,timer;
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    browser=spawn(edge,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--user-data-dir='+profile,`http://127.0.0.1:${server.address().port}/__test`],{windowsHide:true,stdio:'ignore'});
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('浏览器测试超时')),50000);});
    const outcome=await Promise.race([result,timeout]);
    assert.equal(outcome.ok,true,outcome.error);
    assert.ok(outcome.requests.some(url=>url.endsWith('/manifest.json')),'未读取静态数据索引');
    assert.ok(outcome.requests.some(url=>url.endsWith('/trade.json')),'独立贸易计算器未读取贸易分片');
    for(const key of ['mining','starmap','hauling','factions'])assert.ok(outcome.requests.some(url=>url.endsWith(`/${key}.json`)),`未按需读取 ${key} 分片`);
  } finally {
    clearTimeout(timer);
    if(browser?.pid){
      const cleanup=`$processes=Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($env:SCUNPACKED_TEST_PROFILE,[StringComparison]::OrdinalIgnoreCase) -ge 0 -and $_.CommandLine -notmatch '--type=' }; foreach($process in $processes){taskkill.exe /PID $process.ProcessId /T /F | Out-Null}`;
      await runFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',cleanup],{windowsHide:true,timeout:10000,env:{...process.env,SCUNPACKED_TEST_PROFILE:profile}}).catch(()=>{});
    }
    if(browser?.pid&&browser.exitCode===null)await new Promise(resolve=>{const stop=spawn('taskkill.exe',['/PID',String(browser.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});stop.on('error',resolve);stop.on('exit',resolve);});
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
    if(path.dirname(profile)===temp&&path.basename(profile).startsWith('scunpacked-toolbox-test-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:200}).catch(()=>{});
  }
});
