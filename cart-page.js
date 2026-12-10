(function () {
  var KEY = 'albaida_demo_cart_v2';
  var $ = function (s) { return document.querySelector(s); };
  function money(v) { return (Math.round((+v || 0) * 100) / 100).toFixed(2); }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} }
  var cart = load();
  var list = $('#cpList'), empty = $('#cpEmpty');
  var waBtn = $('#cpWa'), clearBtn = $('#cpClear'), coBtn = $('#cpCheckout'), coNote = $('#cpCheckoutNote');
  var WA = '966559222161';
  var BKEY = 'albaida_demo_branch_v1';
  var branchSel = document.getElementById('cpBranch');
  try { var bs = localStorage.getItem(BKEY); if (bs && branchSel) branchSel.value = bs; } catch (e) {}
  if (branchSel) branchSel.addEventListener('change', function () { try { localStorage.setItem(BKEY, branchSel.value); } catch (e) {} });

  function render() {
    var ids = Object.keys(cart).filter(function (id) { return cart[id] && cart[id].q > 0; });
    var n = 0, sum = 0;
    ids.forEach(function (id) { n += cart[id].q; if (typeof cart[id].p === 'number') sum += cart[id].p * cart[id].q; });
    var gross = sum, net = gross / 1.15, vat = gross - net;
    $('#cpCount').textContent = n;
    $('#cpNet').textContent = money(net);
    $('#cpVat').textContent = money(vat);
    $('#cpTotal').textContent = money(gross);
    var badge = document.querySelector('#cartCount'); if (badge) badge.textContent = n;
    list.textContent = '';
    empty.hidden = ids.length > 0;
    [waBtn, clearBtn, coBtn].forEach(function (b) { if (b) b.disabled = ids.length === 0; });
    ids.forEach(function (id) {
      var it = cart[id], li = document.createElement('li'); li.className = 'cp-item';
      var th = document.createElement('span'); th.className = 'cp-thumb';
      var icn = it.ic && document.getElementById('i-' + it.ic) ? it.ic : 'pill';
      th.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-' + icn + '"/></svg>';
      var info = document.createElement('span'); info.className = 'cp-info';
      var b = document.createElement('b'); b.textContent = it.ar || id; info.appendChild(b);
      if (typeof it.p === 'number') { var up = document.createElement('small'); up.textContent = money(it.p) + ' ر.س للوحدة'; info.appendChild(up); }
      var side = document.createElement('span'); side.className = 'cp-side-col';
      var line = document.createElement('strong'); line.className = 'cp-line';
      line.textContent = typeof it.p === 'number' ? money(it.p * it.q) + ' ر.س' : 'السعر يؤكده الفرع';
      var qty = document.createElement('span'); qty.className = 'cp-qty';
      function btn(txt, lab, fn) { var x = document.createElement('button'); x.type = 'button'; x.textContent = txt; x.setAttribute('aria-label', lab + ' ' + (it.ar || id)); x.addEventListener('click', fn); return x; }
      qty.appendChild(btn('−', 'إنقاص', function () { if (cart[id].q <= 1) delete cart[id]; else cart[id].q--; save(cart); render(); }));
      var num = document.createElement('span'); num.textContent = it.q; qty.appendChild(num);
      qty.appendChild(btn('+', 'زيادة', function () { if (cart[id].q < 99) cart[id].q++; save(cart); render(); }));
      var rm = document.createElement('button'); rm.type = 'button'; rm.className = 'cp-remove'; rm.textContent = 'حذف';
      rm.setAttribute('aria-label', 'حذف ' + (it.ar || id));
      rm.addEventListener('click', function () { delete cart[id]; save(cart); render(); });
      side.appendChild(line); side.appendChild(qty); side.appendChild(rm);
      li.appendChild(th); li.appendChild(info); li.appendChild(side); list.appendChild(li);
    });
  }

  function waText() {
    var ids = Object.keys(cart), lines = ['قائمة طلب من موقع البيداء (نسخة تجريبية):'];
    ids.forEach(function (id, i) { lines.push((i + 1) + ') ' + (cart[id].ar || id) + ' × ' + cart[id].q + (typeof cart[id].p === 'number' ? ' — ' + money(cart[id].p * cart[id].q) + ' ر.س' : '')); });
    var BN = { '1': 'فرع السادة', '2': 'فرع الحزم', '3': 'فرع السلمان' };
    lines.push('فرع الاستلام: ' + (BN[branchSel ? branchSel.value : '1'] || BN['1']));
    lines.push('الإجمالي (نموذجي): ' + money(Object.keys(cart).reduce(function (s, id) { return s + (typeof cart[id].p === 'number' ? cart[id].p * cart[id].q : 0); }, 0)) + ' ر.س');
    return lines.join('\n');
  }
  if (waBtn) waBtn.addEventListener('click', function () {
    window.open('https://wa.me/' + WA + '?text=' + encodeURIComponent(waText()), '_blank', 'noopener');
  });
  if (clearBtn) clearBtn.addEventListener('click', function () { cart = {}; save(cart); render(); });
  if (coBtn) coBtn.addEventListener('click', function () { if (coNote) coNote.hidden = false; });
  render();
})();
