'use strict';
// Solo archivos públicos de la aplicación. Los datos y las credenciales nunca pasan por la caché.
const scope=self.registration.scope;
const prefix='sillacoach-'+scope+'-';
const files=['index.html','score.js','tactica.js','coach.js','evolution.js','context.js','mobile.js','mobile.css',
  'partido.js','cuentas.css','config.js','cuentas.js','seguridad.html','seguridad.js','manifest.webmanifest','icon-192.png','icon-512.png'];
const url=file=>new URL(file,scope).href;
const control=prefix+'indice';
const key=url('silla-version');
let refreshing;
async function version(){
  const response=await (await caches.open(control)).match(key);
  return response?response.text():null;
}
async function notify(){
  const tabs=await self.clients.matchAll({type:'window'});
  for(const tab of tabs)if(tab.url.startsWith(scope))tab.postMessage('actualizacion');
}
async function snapshot(){
  const before=await version();
  const pieces=await Promise.all(files.map(async file=>{
    const response=await fetch(url(file),{cache:'no-store',signal:AbortSignal.timeout(9000)});
    if(!response.ok||response.redirected)throw new Error(file);
    const bytes=await response.clone().arrayBuffer();
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    return {file,response,signature:Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')};
  }));
  const name=prefix+pieces.map(p=>p.signature.slice(0,16)).join('');
  if(name===before&&await caches.has(name))return name;
  const cache=await caches.open(name);
  await Promise.all(pieces.map(p=>cache.put(url(p.file),p.response)));
  await (await caches.open(control)).put(key,new Response(name));
  if(before&&before!==name)await notify();
  for(const k of await caches.keys()){
    if(k.startsWith(prefix)&&![name,control,before].includes(k))await caches.delete(k);
  }
  return name;
}
function refresh(){
  if(!refreshing)refreshing=snapshot().finally(()=>{refreshing=null;});
  return refreshing;
}
self.addEventListener('install',e=>e.waitUntil(refresh().then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',e=>{
  if(e.data==='revisar')e.waitUntil(refresh().catch(()=>{}));
});
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const path=req.url.split('?')[0];
  const nav=req.mode==='navigate'&&(path===scope||path===url('index.html'));
  if(!nav&&!files.some(f=>url(f)===path))return;
  e.respondWith((async()=>{
    let name;
    if(nav){try{name=await refresh();}catch{}}
    name=name||await version();
    if(name){
      const hit=await (await caches.open(name)).match(nav?url('index.html'):path);
      if(hit)return hit;
    }
    return fetch(req,{cache:'no-store'});
  })());
});
