const CACHE_PREFIX='arbeitszeit-pwa-';
const LEGACY_CACHE_PREFIX='arbeitszeit-v';
const CACHE=`${CACHE_PREFIX}v5-74-2026-12-12`;
const isOwnedCache=key=>key.startsWith(CACHE_PREFIX)||key.startsWith(LEGACY_CACHE_PREFIX);
const APP_FILES=['./','./index.html','./app.css?v=5.74','./imported-data.js','./app.js?v=5.74','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'];
const CACHEABLE_PATHS=new Set(APP_FILES.filter(file=>file!=='./').map(file=>new URL(file,self.location.href).pathname));
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(async cache=>{await cache.addAll(APP_FILES.map(file=>new Request(new URL(file,self.location.href),{cache:'reload'})));const index=await cache.match('./index.html');if(!index||!(await index.text()).includes('app.js?v=5.74'))throw new Error('Unvollständige App-Version; bisherige Version bleibt aktiv.');}).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>isOwnedCache(key)&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{if(event.request.method!=='GET')return;const url=new URL(event.request.url);if(url.origin!==self.location.origin)return;if(event.request.mode==='navigate'){event.respondWith(caches.open(CACHE).then(cache=>cache.match('./index.html')).then(cached=>cached||fetch(event.request)));return}if(!CACHEABLE_PATHS.has(url.pathname))return;event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(response=>{if(!response||!response.ok||response.type!=='basic')return response;const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));return response}))) });
