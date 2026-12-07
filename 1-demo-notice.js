/* Demo sample notice.
   The site is a display sample: every WhatsApp order/contact action shows a short
   notice instead of opening WhatsApp, so no real message can reach the pharmacy. */
(function () {
  var root = document.documentElement;
  var isAr = (root.getAttribute('lang') || '').toLowerCase().indexOf('ar') === 0 || root.getAttribute('dir') === 'rtl';
  var MSG = isAr ? 'نسخة تجريبية للعرض فقط. لا يُرسل أي طلب.' : 'Display sample only. No order is sent.';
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
    box.textContent = MSG;
    box.classList.add('show');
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
