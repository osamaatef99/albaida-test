// Al-Baida product data loader: API first, static file as a safe fallback.
// Produces window.__PC in exactly the shape the storefront already expects, so nothing else changes.
(function () {
  var ar = document.documentElement.lang !== 'en';
  var K = ["id","cat","needs","flag","off","price","old","name","tar","ten","catlabel","icon"];
  var T_AR = ["<div class=\"p-img sec-@@C@@\"><div class=\"cimg @@I@@\" role=\"img\" aria-label=\"@@N@@\"></div><button type=\"button\" class=\"fav\" data-fav aria-pressed=\"false\" aria-label=\"حفظ @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"@@F@@ @@F@@ 24 24\"><use href=\"#i-heart\"/></svg></button></div><h3>@@N@@</h3><div class=\"p-price\"><p class=\"price\"><strong>@@P@@</strong> <small>ر.س</small></p></div><div class=\"buy-row\"><span class=\"step\"><button type=\"button\" class=\"st-btn\" data-dec aria-label=\"أنقص الكمية\">−</button><strong class=\"st-q\">1</strong><button type=\"button\" class=\"st-btn\" data-inc aria-label=\"زد الكمية\">+</button></span><button type=\"button\" class=\"btn-add-ic\" data-add aria-label=\"أضف إلى القائمة @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"@@F@@ @@F@@ 24 24\"><use href=\"#i-cart\"/></svg></button></div>","<div class=\"p-img sec-@@C@@\"><div class=\"cimg @@I@@\" role=\"img\" aria-label=\"@@N@@\"></div><button type=\"button\" class=\"fav\" data-fav aria-pressed=\"false\" aria-label=\"حفظ @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 24 24\"><use href=\"#i-heart\"/></svg></button></div><h3>@@N@@</h3><div class=\"p-price\"><p class=\"price\"><strong>@@P@@</strong> <small>ر.س</small><del>@@O@@ <small>ر.س</small></del></p><small class=\"off-tag\">خصم @@F@@%</small></div><div class=\"buy-row\"><span class=\"step\"><button type=\"button\" class=\"st-btn\" data-dec aria-label=\"أنقص الكمية\">−</button><strong class=\"st-q\">1</strong><button type=\"button\" class=\"st-btn\" data-inc aria-label=\"زد الكمية\">+</button></span><button type=\"button\" class=\"btn-add-ic\" data-add aria-label=\"أضف إلى القائمة @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 24 24\"><use href=\"#i-cart\"/></svg></button></div>"];
  var T_EN = ["<div class=\"p-img sec-@@C@@\"><div class=\"cimg @@I@@\" role=\"img\" aria-label=\"@@N@@\"></div><button type=\"button\" class=\"fav\" data-fav aria-pressed=\"false\" aria-label=\"Save @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"@@F@@ @@F@@ 24 24\"><use href=\"#i-heart\"/></svg></button></div><h3>@@N@@</h3><div class=\"p-price\"><p class=\"price\"><strong>@@P@@</strong> <small>SAR</small></p></div><div class=\"buy-row\"><span class=\"step\"><button type=\"button\" class=\"st-btn\" data-dec aria-label=\"Decrease quantity\">−</button><strong class=\"st-q\">1</strong><button type=\"button\" class=\"st-btn\" data-inc aria-label=\"Increase quantity\">+</button></span><button type=\"button\" class=\"btn-add-ic\" data-add aria-label=\"Add to list @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"@@F@@ @@F@@ 24 24\"><use href=\"#i-cart\"/></svg></button></div>","<div class=\"p-img sec-@@C@@\"><div class=\"cimg @@I@@\" role=\"img\" aria-label=\"@@N@@\"></div><button type=\"button\" class=\"fav\" data-fav aria-pressed=\"false\" aria-label=\"Save @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 24 24\"><use href=\"#i-heart\"/></svg></button></div><h3>@@N@@</h3><div class=\"p-price\"><p class=\"price\"><strong>@@P@@</strong> <small>SAR</small><del>@@O@@ <small>SAR</small></del></p><small class=\"off-tag\">Off @@F@@%</small></div><div class=\"buy-row\"><span class=\"step\"><button type=\"button\" class=\"st-btn\" data-dec aria-label=\"Decrease quantity\">−</button><strong class=\"st-q\">1</strong><button type=\"button\" class=\"st-btn\" data-inc aria-label=\"Increase quantity\">+</button></span><button type=\"button\" class=\"btn-add-ic\" data-add aria-label=\"Add to list @@N@@\"><svg class=\"ic\" aria-hidden=\"true\" focusable=\"false\" viewBox=\"0 0 24 24\"><use href=\"#i-cart\"/></svg></button></div>"];
  var T = ar ? T_AR : T_EN;
  var W = "ten";
  var FALLBACK = ar ? 'pcards-ar.js?v=2' : 'pcards-en.js?v=2';
  function get(url) { var x = new XMLHttpRequest(); x.open('GET', url, false); x.send(null); return x; }
  function apply(d) {
    if (!d || !d.r || !d.r.length) return false;
    d.k = K; d.t = T; d.w = W;
    window.__PC = d; window.__PC_SOURCE = 'api';
    return true;
  }
  try {
    var r = get('/api/dump?lang=' + (ar ? 'ar' : 'en'));
    if (r.status === 200 && apply(JSON.parse(r.responseText))) return;
  } catch (e) {}
  try {
    var f = get(FALLBACK);
    if (f.status === 200 && f.responseText) { (new Function(f.responseText))(); window.__PC_SOURCE = 'static'; }
  } catch (e) {}
})();
