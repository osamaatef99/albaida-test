// Albaida demo service worker: network first, cache fallback (offline shell)
const V='albaida-v66';
/* Only the app shell is precached. Pages and images are cached at runtime on first view,
   so a first visit no longer pulls ~130 files in the background while the page is loading. */
const FILES=["./", "index.html", "en.html", "404.html", "style.css", "home.css", "storefront.css", "chat.css", "catalog.css", "app.js", "theme.js", "favicon.svg", "logo.svg", "manifest-ar.webmanifest", "manifest-en.webmanifest"];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => Promise.allSettled(FILES.map(f => c.add(new Request(f, { cache: 'reload' })).catch(() => null)))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r, { cache: r.mode === 'navigate' ? 'no-cache' : 'default' }).then(res => { if (res.ok) { const copy = res.clone(); caches.open(V).then(c => c.put(r, copy)); } return res; }).catch(() => caches.match(r).then(m => m || (r.mode === 'navigate' ? caches.match('404.html') : null)).then(m => m || new Response('', { status: 504, statusText: 'Offline' }))));
});
