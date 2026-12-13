const CACHE_PREFIX='arbeitszeit-pwa-';
const LEGACY_CACHE_PREFIX='arbeitszeit-v';
const CACHE=CACHE_PREFIX+'v5-92-2026-12-14';
const isOwnedCache=key=>key.startsWith(CACHE_PREFIX)||key.startsWith(LEGACY_CACHE_PREFIX);
const APP_FILES=['./','./index.html','./app.css?v=5.92','./imported-data.js','./private-seed.js?v=5.92','./app.js?v=5.92','./reporting.js?v=5.92','./manifest.webmanifest?v=5.92','./icon-v584-180.png','./icon-v584-192.png','./icon-v584-512.png'];
const CACHEABLE_PATHS=new Set(APP_FILES.filter(file=>file!=='./').map(file=>new URL(file,self.location.href).pathname));
self.addEventListener('install',event=>event.waitUntil((async()=>{
 try{
  const cache=await caches.open(CACHE);
  await cache.addAll(APP_FILES.map(file=>new Request(new URL(file,self.location.href),{cache:'reload'})));
  const read=async path=>{const response=await cache.match(path);if(!response)throw Error('Datei fehlt: '+path);return await response.text()};
  const [html,app,report,seed,css,manifest]=await Promise.all(['./index.html','./app.js?v=5.92','./reporting.js?v=5.92','./private-seed.js?v=5.92','./app.css?v=5.92','./manifest.webmanifest?v=5.92'].map(read));
  const meta=JSON.parse(manifest);
  for(const size of [180,192,512]){
   const icon=await cache.match('./icon-v584-'+size+'.png');if(!icon)throw Error('App-Icon fehlt');
   const bytes=await icon.arrayBuffer();if(bytes.byteLength<24)throw Error('App-Icon beschädigt');
   const view=new DataView(bytes);if(view.getUint32(0)!==0x89504e47||view.getUint32(4)!==0x0d0a1a0a||view.getUint32(12)!==0x49484452||view.getUint32(16)!==size||view.getUint32(20)!==size)throw Error('App-Icon ungültig');
  }
  if(meta.version!=='5.92'||!meta.name.includes('5.92')||!meta.short_name.includes('5.92')||!['manifest.webmanifest','app.css','private-seed.js','app.js','reporting.js'].every(n=>html.includes(n+'?v=5.92'))||!html.includes('periodPickerModal87')||!html.includes('timesPeriodBar86')||!html.includes('carryModal91')||!css.includes('V5.83 – audio test controls')||!css.includes('V5.91 – annual leave rollover and deadline review')||!seed.includes('2026-12-12-151056')||!app.includes("APP_VERSION='5.92'")||!app.includes('function recordCarry91(')||!app.includes('function directPdf87(')||!css.includes('V5.92 – paginated A4 report preview')||!html.includes('pdfZoom92')||!report.includes('function mobileReportHtml(')||!report.includes('function pdfReportPages(p,preview=false)'))throw Error('Unvollständige App-Version; bisherige Version bleibt aktiv.');
 }catch(error){await caches.delete(CACHE);throw error}
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>isOwnedCache(key)&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{if(event.request.method!=='GET')return;const url=new URL(event.request.url);if(url.origin!==self.location.origin)return;if(event.request.mode==='navigate'){event.respondWith(caches.open(CACHE).then(cache=>cache.match('./index.html')).then(cached=>cached||fetch(event.request)));return}if(!CACHEABLE_PATHS.has(url.pathname))return;event.respondWith(caches.open(CACHE).then(async cache=>{const cached=await cache.match(event.request);if(cached)return cached;const response=await fetch(event.request);if(response&&response.ok&&response.type==='basic'){const known=APP_FILES.some(file=>new URL(file,self.location.href).href===url.href);if(known)await cache.put(event.request,response.clone())}return response}));});
