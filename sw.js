// Retire only this installation's old training caches. Preserve saved history and settings.
const scope = self.registration.scope;
const next = 'https://b737-training-jhp.upperpig64.chatgpt.site/';
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith('mcdu-pwa:' + scope + ':') || name.startsWith('mcdu-atis-bundled:' + scope + ':')) {
      await caches.delete(name);
    } else if (/^mcdu-v[34]-pwa-/.test(name)) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        if (request.url.startsWith(scope)) await cache.delete(request);
      }
    }
  }
  await self.clients.claim();
  const windows = await self.clients.matchAll({type:'window'});
  // Do not wait for navigation here. Its fetch is queued until activation completes.
  for (const w of windows) {
    if (w.url.startsWith(scope) && w.frameType === 'top-level') {
      w.navigate(scope + '?entry=online').catch(()=>{});
    }
  }
})()));
self.addEventListener('fetch',event=>{
  if (!event.request.url.startsWith(scope)) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(Promise.resolve(Response.redirect(next,302)));
  } else if (!event.request.url.startsWith(scope+'sw.js')) {
    event.respondWith(Promise.resolve(new Response('Training moved online.',{status:410,headers:{'Cache-Control':'no-store'}})));
  }
});
