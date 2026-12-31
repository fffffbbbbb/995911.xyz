const CACHE_NAME='starmap-v2-4.10.3-LIVE.13165946-r52';
const CACHE_TTL=24*60*60*1000;
const SHELL=['./index.html','./starmap.css?v=starmap-v2-site-23','./starmap.js?v=starmap-v2-site-31','./sw.js','../../../脚本/第三方/three.min.js','../../../脚本/工具/任务查询.js?v=mission-query-53','../../../脚本/数据/任务分类.js?v=1'];
const DATA_PATHS=['/星图引擎/构建-v2/运行时/模型/starmap-model-library.json','/星图引擎/构建-v2/运行时/模型/starmap-model-library.glb.gz'];
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE_NAME);await cache.addAll(SHELL);const keys=await cache.keys();await Promise.all(keys.map(async request=>{const response=await cache.match(request);if(!response)return;const headers=new Headers(response.headers);headers.set('X-Starmap-Cached-At',String(Date.now()));await cache.put(request,new Response(response.clone().body,{status:response.status,statusText:response.statusText,headers}));}));await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('starmap-v2-')&&key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url),path=decodeURIComponent(url.pathname);
  if(request.method!=='GET'||url.origin!==self.location.origin)return;
  const isData=DATA_PATHS.includes(path),isShell=request.mode==='navigate'||SHELL.some(file=>decodeURIComponent(new URL(file,self.registration.scope).pathname)===path);
  if(!isData&&!isShell)return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE_NAME),cached=await cache.match(request,{ignoreSearch:true}),cachedAt=Number(cached?.headers.get('X-Starmap-Cached-At')),isFresh=cached&&Number.isFinite(cachedAt)&&Date.now()>=cachedAt&&Date.now()-cachedAt<CACHE_TTL;
    if(isFresh)return cached;
    try{
      const response=await fetch(request,{cache:'no-cache'});
      if(response.ok){
        const headers=new Headers(response.headers);headers.set('X-Starmap-Cached-At',String(Date.now()));
        try{await cache.put(request,new Response(response.clone().body,{status:response.status,statusText:response.statusText,headers}));}catch(cacheError){console.warn('星图本地缓存写入失败。',cacheError);}
      }
      return response;
    }catch(error){if(cached)return cached;return new Response('星图资源尚未缓存。请联网打开一次后再离线使用。',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});}
  })());
});
