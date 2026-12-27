/* La versión viene de APP_VERSION (app.js) a través de sw.js?v=… */
const PREFIJO='remarcador-v';
const CACHE=PREFIJO+(new URL(self.location).searchParams.get('v')||'0');
const FILES=['./','index.html','styles.css','calc.js','boleta.js','imagen.js','vendor/pdf.js','vendor/pdf.worker.js','app.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','apple-touch-icon.png'];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
/* Solo borra cachés de esta app: las otras apps comparten el mismo dominio. */
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith(PREFIJO)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
/* Con internet trae la versión más nueva; sin internet (o muy lento) usa la copia guardada. */
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE),copia=()=>c.match(r,{ignoreSearch:true});
    const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),4000);
    try{
      const res=await fetch(r.url,{cache:'no-cache',signal:ctl.signal});
      if(res.ok){c.put(r,res.clone());return res}
      return (await copia())||res;
    }catch(err){
      return (await copia())||(r.mode==='navigate'?await c.match('index.html'):null)||Response.error();
    }finally{clearTimeout(to)}
  })());
});
