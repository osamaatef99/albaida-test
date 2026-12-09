/* Retired service worker. This file only exists so browsers that still have the
   old worker installed can fetch it once and get rid of it: it unregisters
   itself, deletes every cache it created, and reloads the open tabs.
   There is no caching behaviour left. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    try { await self.registration.unregister(); } catch (err) {}
    try {
      var keys = await caches.keys();
      await Promise.all(keys.map(function (k) { return caches.delete(k); }));
    } catch (err) {}
    try {
      var cs = await self.clients.matchAll({ type: 'window' });
      cs.forEach(function (c) { try { c.navigate(c.url); } catch (err) {} });
    } catch (err) {}
  })());
});
self.addEventListener('fetch', function () { /* pass everything through to the network */ });
