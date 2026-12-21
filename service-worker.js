const CACHE='mediaforge-static-text-continuity-phase3-hotfix2-20261221-webview-regex-fix-matcherfix2-pdfspacingfix-dehyphenfix-hyphenfix2-crosspagefix';
const ASSETS=['./','./index.html','./styles.css','./app.js','./tools/text-continuity/readers.js','./tools/text-continuity/matcher.js','./table-capture.js','./manifest.webmanifest','./version.json','./vendor/jszip.min.js','./vendor/pdfjs/pdf.mjs','./vendor/pdfjs/pdf.worker.mjs','./vendor/pdfjs/pdf.renderer.mjs','./vendor/pdfjs/pdf.sandbox.mjs','./vendor/pdfjs/LICENSE','./tools/vendor-pdfjs.ps1','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)));
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('mediaforge-static-')&&key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('message',event=>{
  if(event.data==='SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin || request.method!=='GET') return;
  // Network-first for version metadata, cache-first for app shell/assets.
  if(url.pathname.endsWith('/version.json')){
    event.respondWith(fetch(request,{cache:'no-store'}).then(response=>{
      if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}
      return response;
    }).catch(()=>caches.match(request)));
    return;
  }
  event.respondWith(caches.match(request).then(cached=>{
    if(cached) return cached;
    return fetch(request).then(response=>{
      if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}
      return response;
    }).catch(()=>caches.match('./index.html'));
  }));
});
