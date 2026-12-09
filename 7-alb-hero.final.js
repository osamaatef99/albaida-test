/* Al-Baida hero: mounts the shopfront scene at the top of <main> and opens the door once.
   The shut door stands alone with its hanging plaque; the headline and button arrive when
   it opens. No scroll mapping, no pinning, no per-frame work: the first tap, wheel or
   scroll adds a class, one CSS transition plays, and every listener is removed. */
(function () {
  'use strict';
  var IMG = '1-2-alb-hero.jpg', IMG_SM = '2-8-alb-hero-820.jpg', GLASS = '3-6-alb-hero-glass.jpg', FG = '4-7-alb-hero-fg.jpg';
  var AR = {
    l1: 'صيدلية البيداء', l2: 'أقرب مما تتوقع',
    p: 'فروع بمواعيد محدّثة، كتالوج بأسعار واضحة، وطلب على واتساب من غير مكالمة.',
    cta: 'تسوّق الآن', ctaHref: 'products.html', link: 'الفروع والمواعيد', linkHref: 'branches.html',
    sign: 'مفتوح الآن', pull: 'اسحب'
  };
  var EN = {
    l1: 'Al-Baida Pharmacy', l2: 'closer than you think',
    p: 'Live branch hours, a clear catalog with prices, and WhatsApp ordering without a call.',
    cta: 'Shop now', ctaHref: 'en-products.html', link: 'Branches & hours', linkHref: 'en-branches.html',
    sign: 'OPEN NOW', pull: 'PULL'
  };
  var T = (document.documentElement.lang || 'ar').toLowerCase().indexOf('en') === 0 ? EN : AR;

  var IMG_W = '2-1-2-alb-hero.webp', IMG_SMW = '1-2-8-alb-hero-820.webp';
  function pic(cls, extra) {
    return '<picture>' +
      '<source type="image/webp" media="(max-width:900px)" srcset="' + IMG_SMW + '">' +
      '<source type="image/webp" srcset="' + IMG_W + '">' +
      '<source media="(max-width:900px)" srcset="' + IMG_SM + '">' +
      '<img class="alb-hero__layer ' + cls + '" src="' + IMG + '" alt="" ' + (extra || '') + '></picture>';
  }
  function leaf(side) {
    var sign = side === 'r'
      ? '<span class="alb-hero__sign"><i class="alb-hero__sign-c"></i><i class="alb-hero__sign-c alb-hero__sign-c--r"></i>' +
        '<span class="alb-hero__sign-t">' + T.sign + '</span></span>' +
        '<span class="alb-hero__pull">' + T.pull + '</span>'
      : '';
    return '<div class="alb-hero__leaf alb-hero__leaf--' + side + '">' +
      '<picture><source media="(max-width:900px)" srcset="g-m-392-392.webp 392w, g-m-392-784.webp 784w, g-m-392-1176.webp 1176w" sizes="392px"><img class="alb-hero__glass" src="g-d-720-720.webp" srcset="g-d-720-720.webp 720w, g-d-720-1440.webp 1440w, g-d-720-2160.webp 2160w" sizes="724px" alt="" aria-hidden="true" decoding="async"></picture>' +
      '<span class="alb-hero__sheen"></span><span class="alb-hero__handle"></span>' +
      '<img class="alb-hero__mark" src="logo-mark.png" alt="" aria-hidden="true">' + sign + '</div>';
  }

  function markup() {
    return '<section class="alb-hero" data-alb-hero>' +
      '<div class="alb-hero__stage">' +
        '<div class="alb-hero__scene">' +
          pic('alb-hero__layer--far', 'fetchpriority="high" decoding="async"') +
          pic('alb-hero__layer--near', 'decoding="async"') +
          '<img class="alb-hero__layer alb-hero__layer--fg" src="' + FG + '" alt="" aria-hidden="true" decoding="async">' +
          '<div class="alb-hero__grade"></div><div class="alb-hero__light"></div><div class="alb-hero__vig"></div>' +
        '</div>' +
        '<div class="alb-hero__door" aria-hidden="true">' + leaf('l') + leaf('r') + '</div>' +
        '<div class="alb-hero__jamb"></div>' +
        '<div class="alb-hero__scrim"></div>' +
        '<div class="wrap alb-hero__copy">' +
          '<h1><span>' + T.l1 + '</span> <span>' + T.l2 + '</span></h1>' +
          '<div class="alb-hero__cta">' +
            '<a class="alb-btn" href="' + T.ctaHref + '">' + T.cta + '</a>' +
          '</div>' +
        '</div>' +
      '</div></section>';
  }

  var el = null, opened = false, fallback = 0, reduced = null;

  if (window.matchMedia) reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* measured on load and on resize only, never while scrolling */
  function measure() {
    var hd = document.querySelector('.site-header');
    var bn = document.querySelector('.bottom-nav');
    document.documentElement.style.setProperty('--alb-bn', (bn ? bn.offsetHeight : 0) + 'px');
  }

  function detach() {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('wheel', open);
    window.removeEventListener('touchmove', open);
    if (el) el.removeEventListener('pointerdown', open);
    clearTimeout(fallback);
  }

  /* the single moment of work: add the class, let CSS play the transition, then stop */
  function open() {
    if (opened || !el) return;
    opened = true;
    el.classList.add('alb-hero--open');
    detach();
  }

  function onScroll() {
    if ((window.pageYOffset || document.documentElement.scrollTop || 0) > 0) open();
  }

  function pointerLight() {
    var cta = el.querySelector('.alb-hero__cta');
    if (!cta) return;
    cta.addEventListener('pointermove', function (e) {
      var b = e.target.closest ? e.target.closest('.alb-btn') : null;
      if (!b) return;
      var r = b.getBoundingClientRect();
      b.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
      b.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
    }, { passive: true });
  }

  function init() {
    el = document.querySelector('[data-alb-hero]');
    if (!el) {
      var main = document.getElementById('main') || document.querySelector('main');
      if (!main) return;
      var host = document.createElement('div');
      host.innerHTML = markup();
      el = host.firstChild;
      main.insertBefore(el, main.firstChild);
    }
    document.documentElement.classList.add('alb-ready');
    measure();
    pointerLight();
    window.addEventListener('resize', measure, { passive: true });
    window.addEventListener('orientationchange', measure, { passive: true });
    if (reduced && reduced.matches) { el.classList.add('alb-hero--open'); return; }
    /* opens on the first touch, wheel or scroll; the listeners are gone right after */
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', open, { passive: true });
    window.addEventListener('touchmove', open, { passive: true });
    el.addEventListener('pointerdown', open, { passive: true });
    fallback = setTimeout(open, 3000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
