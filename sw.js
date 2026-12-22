const CACHE_NAME = 'icap-takip-v20261222-ui1';
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('icap-takip-') && key !== CACHE_NAME) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(req, {cache:'no-cache'});
      if (response.ok && response.type === 'basic') { try { await cache.put(req, response.clone()); } catch (_) {} }
      return response;
    } catch (_) {
      return (await cache.match(req)) || new Response('Bağlantı yok', {status:503});
    }
  })());
});
