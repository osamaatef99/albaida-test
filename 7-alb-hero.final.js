/* Al-Baida hero: builds the walk-in scene at the top of <main>, then drives it from scroll. */
(function () {
  'use strict';
  var IMG = '2-alb-hero.jpg', IMG_SM = '3-alb-hero-sm.jpg';
  var AR = {
    l1: 'صيدلية البيداء', l2: 'أقرب مما تتوقع',
    p: 'فروع بمواعيد محدّثة، كتالوج بأسعار واضحة، وطلب على واتساب من غير مكالمة.',
    cta: 'تسوّق الآن', ctaHref: 'products.html', link: 'الفروع والمواعيد', linkHref: 'branches.html'
  };
  var EN = {
    l1: 'Al-Baida Pharmacy', l2: 'closer than you think',
    p: 'Live branch hours, a clear catalog with prices, and WhatsApp ordering without a call.',
    cta: 'Shop now', ctaHref: 'en-products.html', link: 'Branches & hours', linkHref: 'en-branches.html'
  };
  var T = (document.documentElement.lang || 'ar').toLowerCase().indexOf('en') === 0 ? EN : AR;

  function pic(cls, extra) {
    return '<picture><source media="(max-width:900px)" srcset="' + IMG_SM + '">' +
      '<img class="alb-hero__layer ' + cls + '" src="' + IMG + '" alt="" ' + (extra || '') + '></picture>';
  }

  function markup() {
    return '<section class="alb-hero" data-alb-hero>' +
      '<div class="alb-hero__stage">' +
        '<div class="alb-hero__scene">' +
          pic('alb-hero__layer--far', 'fetchpriority="high" decoding="async"') +
          pic('alb-hero__layer--near', 'decoding="async"') +
          pic('alb-hero__layer--fg', 'aria-hidden="true" decoding="async"') +
          '<div class="alb-hero__grade"></div><div class="alb-hero__light"></div>' +
          '<div class="alb-hero__grain"></div><div class="alb-hero__vig"></div>' +
        '</div>' +
        '<div class="alb-hero__door" aria-hidden="true">' +
          '<div class="alb-hero__leaf alb-hero__leaf--l"><span class="alb-hero__sheen"></span><span class="alb-hero__handle"></span><img class="alb-hero__mark" src="logo-mark.png" alt=""></div>' +
          '<div class="alb-hero__leaf alb-hero__leaf--r"><span class="alb-hero__sheen"></span><span class="alb-hero__handle"></span><img class="alb-hero__mark" src="logo-mark.png" alt=""></div>' +
        '</div>' +
        '<div class="alb-hero__jamb"></div>' +
        '<div class="alb-hero__scrim"></div>' +
        '<div class="wrap alb-hero__copy">' +
          '<h1><span>' + T.l1 + '</span> <span>' + T.l2 + '</span></h1>' +
          '<p>' + T.p + '</p>' +
          '<div class="alb-hero__cta">' +
            '<a class="alb-btn" href="' + T.ctaHref + '">' + T.cta + '</a>' +
            '<a class="alb-link" href="' + T.linkHref + '">' + T.link + ' \u2190</a>' +
          '</div>' +
        '</div>' +
        '<div class="alb-hero__bar"><i></i></div>' +
      '</div></section>';
  }

  var el = null, stage = null, copy = null, liftK = 0, target = 0, cur = 0, ticking = false, rafId = 0;
  var reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function headerH() {
    var hd = document.querySelector('.site-header');
    var h = hd ? hd.offsetHeight : 64;
    document.documentElement.style.setProperty('--alb-hd', h + 'px');
  }
  function measure() {
    headerH();
    if (!copy || window.innerWidth <= 900) { liftK = 0; el.style.setProperty('--alb-lift', '0px'); return; }
    var pad = parseFloat(getComputedStyle(copy).paddingBottom) || 0;
    var hd = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--alb-hd')) || 0;
    liftK = Math.max(0, hd - pad + 16);
  }
  /* the site header pushes the sticky stage below the fold, so lift the copy by exactly that
     much while the header is on screen: the button stays visible from the first moment. */
  function applyLift() {
    if (reduced && reduced.matches) return;
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    var l = liftK - y;
    if (l < 0) l = 0;
    el.style.setProperty('--alb-lift', l.toFixed(1) + 'px');
  }
  function span() { return Math.max(1, el.offsetHeight - stage.offsetHeight); }
  function read() {
    var r = el.getBoundingClientRect();
    var t = -r.top / span();
    target = t < 0 ? 0 : (t > 1 ? 1 : t);
    applyLift();
  }
  function paint() {
    var d = target - cur;
    cur += d * 0.085;
    if (Math.abs(d) < 0.0003) cur = target;
    el.style.setProperty('--alb-p', cur.toFixed(4));
    rafId = (cur !== target) ? requestAnimationFrame(paint) : 0;
    ticking = false;
  }
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { read(); if (!rafId) rafId = requestAnimationFrame(paint); });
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
    if (document.querySelector('[data-alb-hero]')) return;
    var main = document.getElementById('main') || document.querySelector('main');
    if (!main) return;
    var host = document.createElement('div');
    host.innerHTML = markup();
    el = host.firstChild;
    main.insertBefore(el, main.firstChild);
    stage = el.querySelector('.alb-hero__stage');
    copy = el.querySelector('.alb-hero__copy');
    measure();
    pointerLight();
    window.addEventListener('resize', function () { measure(); read(); }, { passive: true });
    if (reduced && reduced.matches) { el.style.setProperty('--alb-p', '0'); return; }
    window.addEventListener('scroll', onScroll, { passive: true });
    read(); cur = target; el.style.setProperty('--alb-p', cur.toFixed(4));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
