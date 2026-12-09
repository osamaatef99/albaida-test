(function () {
  /* retired service worker: unregister it and drop its caches on every page */
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      navigator.serviceWorker.getRegistrations().then(function (rs) {
        rs.forEach(function (r) { r.unregister(); });
      }).catch(function () {});
    }
    if (window.caches && caches.keys) caches.keys().then(function (k) { k.forEach(function (n) { caches.delete(n); }); }).catch(function () {});
  } catch (e) {}
  if ('IntersectionObserver' in window) document.documentElement.className += ' lz';
  try {
    var t = localStorage.getItem('albaida_theme_v2') || localStorage.getItem('albaida_theme');
    if (t === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  } catch (e) {}
  try {
    if (!document.documentElement.hasAttribute('data-hero')) return;
    var pl = document.createElement('link'), small = window.matchMedia && window.matchMedia('(max-width:900px)').matches;
    pl.rel = 'preload'; pl.as = 'image'; pl.setAttribute('fetchpriority', 'high');
    pl.href = small ? '1-2-8-alb-hero-820.webp' : '2-1-2-alb-hero.webp';
    (document.head || document.documentElement).appendChild(pl);
  } catch (e) {}
})();
