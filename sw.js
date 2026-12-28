/* La versión viene de APP_VERSION (app.js) a través de sw.js?v=… */
const PREFIJO='remarcador-v';
const CACHE=PREFIJO+(new URL(self.location).searchParams.get('v')||'0');
const FILES=['./','index.html','styles.css','calc.js','boleta.js','foto.js','imagen.js','visor.js','instalacion.js','compartir.js','copia.js','vendor/pdf-lib.min.js','vendor/pdf.js','vendor/pdf.worker.js','app.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','apple-touch-icon.png'];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
/* El lector de fotos pesa varios MB: se guarda aparte la primera vez que se usa y no se vuelve a bajar en cada versión.
   Si se cambia algo en vendor/ocr, hay que subir este número. */
const OCR='remarcador-ocr-1';
/* Boleta que llega desde el menú Compartir del celular: queda aquí solo hasta que la app la abre. */
const RECIBIDA='remarcador-recibida';
async function recibir(r){
  let n=0;
  try{
    const fs=(await r.formData()).getAll('boleta').filter(f=>f&&f.size),f=fs[0];n=fs.length;
    if(f)await (await caches.open(RECIBIDA)).put('boleta',new Response(f,{headers:{'content-type':f.type||'application/octet-stream','x-nombre':encodeURIComponent(f.name||'')}}));
  }catch(e){n=0}
  return Response.redirect('./?boleta='+n,303);
}
/* Solo borra cachés de esta app: las otras apps comparten el mismo dominio. */
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('remarcador-')&&k!==CACHE&&k!==OCR&&k!==RECIBIDA).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
/* Con internet trae la versión más nueva; sin internet (o muy lento) usa la copia guardada. */
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method==='POST'&&new URL(r.url).pathname===new URL('compartida',self.registration.scope).pathname){e.respondWith(recibir(r));return}
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  if(new URL(r.url).pathname.includes('/vendor/ocr/')){
    e.respondWith((async()=>{
      const c=await caches.open(OCR),ya=await c.match(r.url);
      if(ya)return ya;
      const res=await fetch(r.url);
      if(res.ok)await c.put(r.url,res.clone());
      return res;
    })());
    return;
  }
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
