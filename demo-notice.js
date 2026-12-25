/* Demo sample notice.
   Two jobs:
   1. A slim, always-visible strip that says the storefront is a sample build with test data,
      so nobody landing on the public link mistakes it for a live pharmacy.
   2. Every WhatsApp order/contact action shows a short notice instead of opening WhatsApp,
      so no real message can reach the pharmacy. */
(function () {
  var root = document.documentElement;
  var isAr = (root.getAttribute('lang') || '').toLowerCase().indexOf('ar') === 0 || root.getAttribute('dir') === 'rtl';

  var stripEl = null;

  var STRIP = isAr
    ? 'نموذج تجريبي — بيانات وأسعار للعرض فقط، ولا يُرسل أي طلب.'
    : 'Sample build — display data only, no order is sent.';
  var TOAST = isAr ? 'نسخة تجريبية للعرض فقط. لا يُرسل أي طلب.' : 'Display sample only. No order is sent.';

  /* ---------- persistent strip ---------- */
  function paint(el, styles) {
    for (var k in styles) if (Object.prototype.hasOwnProperty.call(styles, k)) el.style[k] = styles[k];
  }

  // How much of the bottom of the viewport is already taken by the site's own fixed bars
  // (bottom nav, sticky cart actions). The strip sits above them instead of covering them.
  function bottomStackOffset() {
    var vh = window.innerHeight;
    var top = vh;
    var all = document.body ? document.body.getElementsByTagName('*') : [];
    var limit = Math.min(all.length, 6000);
    for (var i = 0; i < limit; i++) {
      var el = all[i];
      if (el.id === 'demo-sample-strip') continue;
      var cs = getComputedStyle(el);
      if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      var r = el.getBoundingClientRect();
      if (r.height <= 0 || r.height > vh * 0.4) continue;
      if (r.width < window.innerWidth * 0.6) continue;  // bars are wide; ignore floating bubbles
      if (r.bottom < vh - 130) continue;                // not pinned near the bottom
      if (r.top < top) top = r.top;
    }
    var off = Math.round(vh - top);
    return off > 0 && off < vh * 0.5 ? off : 0;
  }

  // Small fixed controls (the assistant bubble, the toast) would end up half-hidden
  // behind the strip; nudge each one up by the strip's height once, so nothing is covered.
  function liftFloating(bar) {
    var sr = bar.getBoundingClientRect();
    var all = document.body.getElementsByTagName('*');
    var limit = Math.min(all.length, 6000);
    for (var i = 0; i < limit; i++) {
      var el = all[i];
      if (el === bar || bar.contains(el)) continue;
      if (el.getAttribute('data-demo-lift')) continue;
      var cs = getComputedStyle(el);
      if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') continue;
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.height > 120) continue;      // skip full panels
      if (r.top >= window.innerHeight) continue;                   // offscreen
      if (r.bottom <= sr.top + 1 || r.top >= sr.bottom - 1) continue; // no overlap
      var base = parseFloat(cs.bottom);
      if (isNaN(base)) continue;
      el.setAttribute('data-demo-lift', '1');
      el.style.bottom = Math.round(base + sr.height + 6) + 'px';
    }
  }

  function buildStrip() {
    if (document.getElementById('demo-sample-strip')) return;
    var bar = document.createElement('div');
    bar.id = 'demo-sample-strip';
    bar.setAttribute('role', 'note');
    var narrow = window.matchMedia('(max-width: 420px)').matches;
    paint(bar, {
      position: 'fixed',
      left: '0',
      right: '0',
      bottom: '0',
      zIndex: '9000',
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '7px',
      padding: narrow ? '6px 12px' : '7px 14px',
      background: '#0d1836',
      color: '#dbe8f7',
      font: (narrow ? '500 12px/1.45 ' : '500 12.5px/1.5 ') + '"Cairo", "Segoe UI", system-ui, -apple-system, Arial, sans-serif',
      textAlign: 'center',
      borderTop: '1px solid rgba(122,178,232,.28)',
      boxShadow: '0 -4px 14px rgba(13,24,54,.18)',
      pointerEvents: 'none'
    });

    var dot = document.createElement('span');
    paint(dot, {
      flex: '0 0 auto',
      width: '7px',
      height: '7px',
      borderRadius: '50%',
      background: '#4aa3ea',
      boxShadow: '0 0 0 3px rgba(74,163,234,.18)'
    });
    bar.appendChild(dot);

    var txt = document.createElement('span');
    txt.textContent = STRIP;
    paint(txt, { maxWidth: '980px', minWidth: '0', textAlign: 'center' });
    bar.appendChild(txt);

    document.body.appendChild(bar);
    stripEl = bar;

    function place() {
      var off = bottomStackOffset();
      bar.style.bottom = off + 'px';
      document.body.style.paddingBottom = (bar.offsetHeight + off) + 'px';
      liftFloating(bar);
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('orientationchange', place);
    setTimeout(place, 600);
  }

  if (document.body) buildStrip();
  else document.addEventListener('DOMContentLoaded', buildStrip);

  /* ---------- WhatsApp guard ---------- */
  var box = null, timer = 0;

  function isWa(u) { return typeof u === 'string' && /wa\.me|whatsapp/i.test(u); }

  function show() {
    if (!box) {
      box = document.createElement('div');
      box.className = 'toast demo-sample-toast';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      document.body.appendChild(box);
    }
    box.textContent = TOAST;
    box.classList.add('show');
    if (stripEl) box.style.bottom = (parseInt(stripEl.style.bottom, 10) || 0) + stripEl.offsetHeight + 12 + 'px';
    clearTimeout(timer);
    timer = setTimeout(function () { box.classList.remove('show'); }, 3400);
  }

  function up(el, sel) {
    while (el && el.nodeType === 1) { if (el.matches && el.matches(sel)) return el; el = el.parentNode; }
    return null;
  }

  function onTap(e) {
    var a = up(e.target, 'a[href]');
    if (a && isWa(a.getAttribute('href'))) { e.preventDefault(); e.stopPropagation(); show(); return; }
    if (up(e.target, '[data-wa]')) { e.preventDefault(); e.stopPropagation(); show(); }
  }

  document.addEventListener('click', onTap, true);
  document.addEventListener('auxclick', onTap, true);

  var open = window.open;
  window.open = function (u) {
    if (isWa(u)) { show(); return null; }
    return open.apply(window, arguments);
  };
})();
