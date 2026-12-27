// Offline-Betrieb: Seite immer zuerst aus dem Netz (Updates kommen sofort an), Audio aus dem Speicher.
const C='job-englisch-1',SHELL=['./','podcasts.js','audio.js','manifest.webmanifest','icon-192.png','fonts/inter.woff2','fonts/space-grotesk.woff2'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('job-englisch-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
async function audio(req){
  const c=await caches.open(C);let r=await c.match(req.url);
  if(!r){r=await fetch(req.url);if(!r.ok)return r;await c.put(req.url,r.clone())}
  const m=/bytes=(\d+)-(\d*)/.exec(req.headers.get('range')||'');if(!m)return r;
  const b=await r.arrayBuffer(),a=+m[1],z=m[2]?Math.min(+m[2],b.byteLength-1):b.byteLength-1;
  if(a>=b.byteLength)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${b.byteLength}`}});
  return new Response(b.slice(a,z+1),{status:206,headers:{'Content-Type':'audio/mpeg','Content-Range':`bytes ${a}-${z}/${b.byteLength}`,'Content-Length':String(z-a+1),'Accept-Ranges':'bytes'}})}
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(u.pathname.endsWith('.mp3')){e.respondWith(audio(e.request));return}
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request,k)))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||Response.error())))});
