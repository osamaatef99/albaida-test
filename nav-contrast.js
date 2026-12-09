/* v94: bottom-bar label contrast.
   The bar is a translucent navy veil, so its labels must flip colour to stay
   readable over whatever section is under it. Section backgrounds are read once
   on load (and again when the theme changes), never per frame; the hero counts
   as dark. Adds/removes .nav-on-light on <html>. */
(function () {
  'use strict';
  var root = document.documentElement;
  if (!('IntersectionObserver' in window) || !root) return;

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      var isLight = light[en.target.__navi];
      if (isLight === undefined) return;
      root.classList.toggle('nav-on-light', !!isLight);
    });
  }, { rootMargin: '-84% 0px -6% 0px', threshold: 0 });

  var light = {}, seen = [], page = { r: 255, g: 255, b: 255 };

  function parse(c) {
    var m = c && c.match(/[\d.]+/g);
    if (!m || m.length < 3) return null;
    return { r: +m[0], g: +m[1], b: +m[2], a: m.length > 3 ? +m[3] : 1 };
  }
  function lin(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function lum(c) { return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b); }

  function base() {
    var dark = root.getAttribute('data-theme') === 'dark';
    var b = parse(getComputedStyle(document.body).backgroundColor);
    if (!b || b.a < 1) {
      var html = parse(getComputedStyle(document.documentElement).backgroundColor);
      if (html && html.a > 0) b = html;
    }
    if (!b || b.a < 1) return dark ? { r: 11, g: 18, b: 38 } : { r: 255, g: 255, b: 255 };
    return b;
  }

  function isDark(e) {
    if (e.hasAttribute('data-nav-dark')) return e.getAttribute('data-nav-dark') !== '0';
    if (e.classList.contains('alb-hero')) return true;
    var c = parse(getComputedStyle(e).backgroundColor);
    if (!c || c.a === 0) return lum(page) < 0.4;            /* transparent: the page shows through */
    var r = c.r * c.a + page.r * (1 - c.a);
    var g = c.g * c.a + page.g * (1 - c.a);
    var b = c.b * c.a + page.b * (1 - c.a);
    return lum({ r: r, g: g, b: b }) < 0.4;
  }

  function run() {
    var main = document.getElementById('main') || document.querySelector('main');
    if (!main) return;
    page = base();
    io.disconnect();
    light = {}; seen = [];
    [].forEach.call(main.children, function (e) {
      if (!e || e.nodeType !== 1 || seen.indexOf(e) !== -1) return;
      seen.push(e);
      light[e.__navi = seen.length] = isDark(e) ? 0 : 1;
      io.observe(e);
    });
    /* first decision without waiting for a scroll: the topmost section wins */
    var first = seen[0];
    if (first && light[first.__navi] !== undefined) root.classList.toggle('nav-on-light', !!light[first.__navi]);
  }

  try {
    run();
    if (window.MutationObserver) {
      new MutationObserver(function () { setTimeout(run, 0); })
        .observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    }
  } catch (e) {}
})();
