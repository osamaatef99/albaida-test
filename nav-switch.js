/* TEMPORARY preview switch for the bottom bar.
   ?nav=clear  -> fully transparent, no blur, no border
   ?nav=glass2 -> glass with a deeper bottom stop (20% -> 52%) and text that flips to
                  dark over light sections
   no parameter -> the default glass bar
   Delete this file and its <script> tag to remove the switch. */
(function () {
  'use strict';
  var q = location.search;
  var root = document.documentElement;
  try {
    if (/[?&]nav=clear\b/.test(q)) { root.classList.add('nav-clear'); return; }
    if (!/[?&]nav=glass2\b/.test(q)) return;
    root.classList.add('nav-glass2');
    if (!('IntersectionObserver' in window)) return;

    function lum(c) {
      var m = c && c.match(/[\d.]+/g);
      if (!m || m.length < 3) return 1;
      var a = m.slice(0, 3).map(function (x) {
        x = +x / 255;
        return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
      });
      var l = 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
      var alpha = m.length > 3 ? +m[3] : 1;
      return l * alpha + (1 - alpha); /* transparent background counts as white paper */
    }

    var seen = [];
    function consider(e) {
      if (!e || e.nodeType !== 1 || seen.indexOf(e) !== -1) return;
      if (e.hasAttribute('data-nav-dark') || e.classList.contains('alb-hero')) {
        seen.push(e);
        io.observe(e);
        /* the hero is a dark photograph: white bar text over it */
        light[e.__i = seen.length] = e.hasAttribute('data-nav-dark') ? +e.getAttribute('data-nav-dark') : 0;
        return;
      }
      var bg = getComputedStyle(e).backgroundColor;
      var l = lum(bg);
      var dark = l < 0.4;
      seen.push(e);
      light[e.__i = seen.length] = dark ? 0 : 1;
      io.observe(e);
    }
    var light = {};

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var isLight = light[en.target.__i];
        if (isLight === undefined) return;
        root.classList.toggle('nav-on-light', !!isLight);
      });
    }, { rootMargin: '-84% 0px -6% 0px', threshold: 0 });

    var main = document.getElementById('main') || document.querySelector('main');
    if (!main) return;
    [].forEach.call(main.children, consider);
  } catch (e) {}
})();
