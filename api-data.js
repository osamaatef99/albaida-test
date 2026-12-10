// Al-Baida product data loader.
// API first (async, 5s timeout), same-origin static file as the CSP-safe fallback.
// Sets window.__PC in exactly the shape the storefront expects, then loads the page scripts
// listed in this tag's data-then attribute, so they always run with data in hand.
(function () {
  var ar = document.documentElement.lang !== 'en';
  var K = ["id", "cat", "needs", "flag", "off", "price", "old", "name", "tar", "ten", "catlabel", "icon"];
  var T = ar ? ["<div class=\"p-img sec-@@C@@\"><div class=\"cimg @@I@@\" role=\"img\" aria-label=\"@@N@@\"></div><button type=\"button\" class=\"fav\" data-fav aria-pressed=\"false\" aria-label=\"حفظ @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"@@F@@ @@F@@ 24 24\"><use href=\"#i-heart\"/></svg></button></div><h3>@@N@@</h3><div class=\"p-price\"><p class=\"price\"><strong>@@P@@</strong> <small>ر.س</small></p></div><div class=\"buy-row\"><span class=\"step\"><button type=\"button\" class=\"st-btn\" data-dec aria-label=\"أنقص الكمية\">−</button><strong class=\"st-q\">1</strong><button type=\"button\" class=\"st-btn\" data-inc aria-label=\"زد الكمية\">+</button></span><button type=\"button\" class=\"btn-add-ic\" data-add aria-label=\"أضف إلى القائمة @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"@@F@@ @@F@@ 24 24\"><use href=\"#i-cart\"/></svg></button></div>", "<div class=\"p-img sec-@@C@@\"><div class=\"cimg @@I@@\" role=\"img\" aria-label=\"@@N@@\"></div><button type=\"button\" class=\"fav\" data-fav aria-pressed=\"false\" aria-label=\"حفظ @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 24 24\"><use href=\"#i-heart\"/></svg></button></div><h3>@@N@@</h3><div class=\"p-price\"><p class=\"price\"><strong>@@P@@</strong> <small>ر.س</small><del>@@O@@ <small>ر.س</small></del></p><small class=\"off-tag\">خصم @@F@@%</small></div><div class=\"buy-row\"><span class=\"step\"><button type=\"button\" class=\"st-btn\" data-dec aria-label=\"أنقص الكمية\">−</button><strong class=\"st-q\">1</strong><button type=\"button\" class=\"st-btn\" data-inc aria-label=\"زد الكمية\">+</button></span><button type=\"button\" class=\"btn-add-ic\" data-add aria-label=\"أضف إلى القائمة @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 24 24\"><use href=\"#i-cart\"/></svg></button></div>"] : ["<div class=\"p-img sec-@@C@@\"><div class=\"cimg @@I@@\" role=\"img\" aria-label=\"@@N@@\"></div><button type=\"button\" class=\"fav\" data-fav aria-pressed=\"false\" aria-label=\"Save @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"@@F@@ @@F@@ 24 24\"><use href=\"#i-heart\"/></svg></button></div><h3>@@N@@</h3><div class=\"p-price\"><p class=\"price\"><strong>@@P@@</strong> <small>SAR</small></p></div><div class=\"buy-row\"><span class=\"step\"><button type=\"button\" class=\"st-btn\" data-dec aria-label=\"Decrease quantity\">−</button><strong class=\"st-q\">1</strong><button type=\"button\" class=\"st-btn\" data-inc aria-label=\"Increase quantity\">+</button></span><button type=\"button\" class=\"btn-add-ic\" data-add aria-label=\"Add to list @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"@@F@@ @@F@@ 24 24\"><use href=\"#i-cart\"/></svg></button></div>", "<div class=\"p-img sec-@@C@@\"><div class=\"cimg @@I@@\" role=\"img\" aria-label=\"@@N@@\"></div><button type=\"button\" class=\"fav\" data-fav aria-pressed=\"false\" aria-label=\"Save @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 24 24\"><use href=\"#i-heart\"/></svg></button></div><h3>@@N@@</h3><div class=\"p-price\"><p class=\"price\"><strong>@@P@@</strong> <small>SAR</small><del>@@O@@ <small>SAR</small></del></p><small class=\"off-tag\">Off @@F@@%</small></div><div class=\"buy-row\"><span class=\"step\"><button type=\"button\" class=\"st-btn\" data-dec aria-label=\"Decrease quantity\">−</button><strong class=\"st-q\">1</strong><button type=\"button\" class=\"st-btn\" data-inc aria-label=\"Increase quantity\">+</button></span><button type=\"button\" class=\"btn-add-ic\" data-add aria-label=\"Add to list @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 24 24\"><use href=\"#i-cart\"/></svg></button></div>"];
  var W = "ten";
  var FALLBACK = ar ? 'pcards-ar.js?v=2' : 'pcards-en.js?v=2';
  var me = document.currentScript;
  var THEN = (me && me.getAttribute('data-then') || '').split(',').filter(Boolean);
  var started = false;

  function inject(src) {
    var s = document.createElement('script');
    s.src = src;
    s.async = false;
    document.body.appendChild(s);
  }
  function ready() {
    window.__PC_READY = true;
    var sk = document.getElementById('pcSkel');
    if (sk && sk.parentNode) sk.parentNode.removeChild(sk);
    THEN.forEach(inject);
    try { document.dispatchEvent(new Event('pc-data-ready')); } catch (e) {}
  }
  function skeleton() {
    var grid = document.getElementById('grid');
    if (!grid || grid.children.length || document.getElementById('pcSkel')) return;
    var box = document.createElement('div');
    box.id = 'pcSkel';
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr));padding:6px 0 18px';
    for (var i = 0; i < 8; i++) {
      var c = document.createElement('div');
      c.style.cssText = 'height:210px;border-radius:18px;border:1px solid rgba(13,24,54,.07);background:#f1f4f8';
      box.appendChild(c);
    }
    grid.parentNode.insertBefore(box, grid);
  }
  function apply(d) {
    if (!d || !d.r || !d.r.length) return false;
    d.k = K; d.t = T; d.w = W;
    window.__PC = d; window.__PC_SOURCE = 'api';
    return true;
  }
  function loadStatic() {
    var s = document.createElement('script');
    s.src = FALLBACK;
    s.onload = function () { window.__PC_SOURCE = 'static'; ready(); };
    s.onerror = function () { ready(); };
    document.head.appendChild(s);
  }
  function start() {
    if (started) return; started = true;
    skeleton();
    var done = false, ctrl = ('AbortController' in window) ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (done) return; done = true;
      try { if (ctrl) ctrl.abort(); } catch (e) {}
      loadStatic();
    }, 5000);
    var opts = { credentials: 'same-origin', cache: 'no-cache' };
    if (ctrl) opts.signal = ctrl.signal;
    fetch('/api/dump?lang=' + (ar ? 'ar' : 'en'), opts).then(function (r) {
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    }).then(function (d) {
      if (done) return; done = true; clearTimeout(timer);
      if (apply(d)) ready(); else loadStatic();
    }).catch(function () {
      if (done) return; done = true; clearTimeout(timer);
      loadStatic();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
