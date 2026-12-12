(function () {
  var KEY = 'albaida_demo_cart_v2';
  var BKEY = 'albaida_demo_branch_v1';
  var IKEY = 'albaida_order_idem_v1';
  var lang = (/[?&]lang=en/.test(location.search) || document.documentElement.lang === 'en') ? 'en' : 'ar';

  var S = {
    ar: {
      unit: 'ر.س للوحدة', cur: 'ر.س', unknown: 'السعر يؤكده الفرع',
      formTitle: 'بيانات الطلب', branch: 'الفرع', name: 'الاسم', namePh: 'الاسم الكامل',
      phone: 'رقم الجوال', phonePh: '05xxxxxxxx', mode: 'طريقة الاستلام', pickup: 'استلام من الفرع', delivery: 'توصيل',
      address: 'العنوان', addressPh: 'الحي، الشارع، رقم المبنى', notes: 'ملاحظات (اختياري)', notesPh: 'أي ملاحظات للفرع',
      pay: 'طريقة الدفع', cod: 'الدفع عند الاستلام', transfer: 'تحويل بنكي',
      payNote: 'لا يوجد دفع إلكتروني على الموقع. الدفع نقدًا عند الاستلام أو تحويل بنكي، ويؤكده الفرع.',
      submit: 'تأكيد الطلب', submitting: 'جاري تأكيد الطلب…', reConfirm: 'تأكيد بالأسعار الجديدة',
      errName: 'اكتب اسمك (حرفين على الأقل).', errPhone: 'اكتب رقم جوال سعودي صحيح مثل 0551234567.',
      errAddress: 'اكتب العنوان بالتفصيل (10 أحرف على الأقل).', errBranch: 'اختر الفرع.', errItems: 'السلة فاضية.',
      changedTitle: 'الأسعار اتغيرت', changedBody: 'سعر الأصناف دي اتغير من آخر مرة. راجع السعر الجديد وبعدين أكّد تاني.',
      unTitle: 'أصناف مش متاحة', unBody: 'الأصناف دي مش متاحة بالكمية المطلوبة دلوقتي. عدّل الكمية أو احذفها وكمّل.',
      rxTitle: 'أصناف تحتاج وصفة', rxBody: 'الأصناف دي تُصرف بوصفة طبية ومش متاحة للطلب أونلاين.',
      doneTitle: 'تم تسجيل طلبك', doneBody: 'الفرع هيتواصل معاك لتأكيد الطلب والدفع.',
      orderNo: 'رقم الطلب', wa: 'إرسال الطلب على واتساب', newOrder: 'طلب جديد', status: 'الحالة', statusNew: 'جديد',
      pickupAt: 'الاستلام من', deliveryFrom: 'التوصيل من', itemsLabel: 'الأصناف', totalLabel: 'الإجمالي',
      error: 'حصل خطأ، جرّب تاني.', network: 'مش قادر أوصل للخادم. جرّب تاني.',
      stockLeft: 'المتاح', outOfStock: 'غير متاح', priceNow: 'السعر الحالي', copy: 'نسخ رقم الطلب', copied: 'تم النسخ', removeUnavailable: 'احذف الأصناف غير المتاحة', pricesUpdated: 'الأسعار اتحدثت'
    },
    en: {
      unit: 'SAR each', cur: 'SAR', unknown: 'Price confirmed by branch',
      formTitle: 'Order details', branch: 'Branch', name: 'Name', namePh: 'Full name',
      phone: 'Mobile number', phonePh: '05xxxxxxxx', mode: 'Fulfilment', pickup: 'Pick up at branch', delivery: 'Delivery',
      address: 'Address', addressPh: 'District, street, building', notes: 'Notes (optional)', notesPh: 'Anything the branch should know',
      pay: 'Payment method', cod: 'Cash on delivery', transfer: 'Bank transfer',
      payNote: 'There is no online payment on this site. Pay cash on delivery or by bank transfer; the branch confirms it.',
      submit: 'Confirm order', submitting: 'Confirming…', reConfirm: 'Confirm with new prices',
      errName: 'Enter your name (at least 2 letters).', errPhone: 'Enter a valid Saudi mobile number, e.g. 0551234567.',
      errAddress: 'Enter the full address (at least 10 characters).', errBranch: 'Choose a branch.', errItems: 'Your cart is empty.',
      changedTitle: 'Prices changed', changedBody: 'These items have a new price since you added them. Review it, then confirm again.',
      unTitle: 'Items unavailable', unBody: 'These items are not available in the requested quantity. Change the quantity or remove them to continue.',
      rxTitle: 'Prescription items', rxBody: 'These items need a prescription and cannot be ordered online.',
      doneTitle: 'Order placed', doneBody: 'The branch will contact you to confirm the order and payment.',
      orderNo: 'Order number', wa: 'Send the order on WhatsApp', newOrder: 'New order', status: 'Status', statusNew: 'New',
      pickupAt: 'Pick up from', deliveryFrom: 'Delivery from', itemsLabel: 'Items', totalLabel: 'Total',
      error: 'Something went wrong, please try again.', network: 'Could not reach the server. Please try again.',
      stockLeft: 'Available', outOfStock: 'Unavailable', priceNow: 'Current price', copy: 'Copy order number', copied: 'Copied', removeUnavailable: 'Remove unavailable items', pricesUpdated: 'Prices updated'
    }
  }[lang];

  var $ = function (s) { return document.querySelector(s); };
  function money(v) { return (Math.round((+v || 0) * 100) / 100).toFixed(2); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save(c) { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} }
  function idem() {
    var v = null; try { v = localStorage.getItem(IKEY); } catch (e) {}
    if (!v) {
      v = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : ('idem-' + Date.now() + '-' + Math.random().toString(16).slice(2));
      try { localStorage.setItem(IKEY, v); } catch (e) {}
    }
    return v;
  }
  function newIdem() {
    var v = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : ('idem-' + Date.now() + '-' + Math.random().toString(16).slice(2));
    try { localStorage.setItem(IKEY, v); } catch (e) {}
    return v;
  }
  function csrfToken() {
    var m = document.cookie.match(/(?:^|;\s*)ab_csrf=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }
  var csrfReady = fetch('/api/csrf', { credentials: 'same-origin' })
    .then(csrfToken)
    .catch(function () { return ''; });

  function api(path, body) {
    return csrfReady.then(function (tok) {
      if (!body) return fetch('/api/' + path);
      var headers = { 'content-type': 'application/json' };
      if (tok) headers['x-csrf-token'] = tok;
      return fetch('/api/' + path, { method: 'POST', headers: headers, body: JSON.stringify(body) });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { j.__status = r.status; return j; });
    });
  }

  var cart = load();
  var list = $('#cpList'), empty = $('#cpEmpty');
  var waBtn = $('#cpWa'), clearBtn = $('#cpClear'), coBtn = $('#cpCheckout');
  var wrap = $('#cpCheckoutWrap');
  var branchSel = document.getElementById('cpBranch');
  var branches = [];
  var selectedBranch = 1;
  var priceWarned = false;
  var lastOrder = null;
  var hasUnavailable = false;
  var priceNotices = [];
  var unavailableIds = [];
  var noticeBox = $('#cpNotice');

  function ids() { return Object.keys(cart).filter(function (id) { return cart[id] && cart[id].q > 0; }); }
  function totals() {
    var n = 0, sum = 0;
    ids().forEach(function (id) { n += cart[id].q; if (typeof cart[id].p === 'number') sum += cart[id].p * cart[id].q; });
    sum = Math.round(sum * 100) / 100;
    var vat = Math.round((sum - sum / 1.15) * 100) / 100;
    return { n: n, gross: sum, net: Math.round((sum - vat) * 100) / 100, vat: vat };
  }
  function branchName(b) { return !b ? '' : (lang === 'en' ? (b.name_en || b.name_ar) : b.name_ar); }

  function render() {
    var t = totals();
    $('#cpCount').textContent = t.n;
    $('#cpNet').textContent = money(t.net);
    $('#cpVat').textContent = money(t.vat);
    $('#cpTotal').textContent = money(t.gross);
    var badge = document.querySelector('#cartCount'); if (badge) badge.textContent = t.n;
    list.textContent = '';
    empty.hidden = ids().length > 0;
    [waBtn, clearBtn, coBtn].forEach(function (b) { if (b) b.disabled = ids().length === 0 || (b === coBtn && hasUnavailable); });
    ids().forEach(function (id) {
      var it = cart[id], li = el('li', 'cp-item');
      var th = el('span', 'cp-thumb');
      var icn = it.ic && document.getElementById('i-' + it.ic) ? it.ic : 'pill';
      th.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-' + icn + '"/></svg>';
      var info = el('span', 'cp-info');
      info.appendChild(el('b', null, it.ar || id));
      if (typeof it.p === 'number') info.appendChild(el('small', null, money(it.p) + ' ' + S.unit));
      var side = el('span', 'cp-side-col');
      var line = el('strong', 'cp-line', typeof it.p === 'number' ? money(it.p * it.q) + ' ' + S.cur : S.unknown);
      var qty = el('span', 'cp-qty');
      function btn(txt, lab, fn) { var x = el('button', null, txt); x.type = 'button'; x.setAttribute('aria-label', lab + ' ' + (it.ar || id)); x.addEventListener('click', fn); return x; }
      qty.appendChild(btn('−', lang === 'en' ? 'decrease' : 'إنقاص', function () { if (cart[id].q <= 1) delete cart[id]; else cart[id].q--; save(cart); render(); }));
      qty.appendChild(el('span', null, it.q));
      qty.appendChild(btn('+', lang === 'en' ? 'increase' : 'زيادة', function () { if (cart[id].q < 99) cart[id].q++; save(cart); render(); }));
      var rm = el('button', lang === 'en' ? 'Remove' : 'حذف');
      rm.type = 'button'; rm.className = 'cp-remove';
      rm.setAttribute('aria-label', (lang === 'en' ? 'remove ' : 'حذف ') + (it.ar || id));
      rm.addEventListener('click', function () { delete cart[id]; save(cart); render(); });
      side.appendChild(line); side.appendChild(qty); side.appendChild(rm);
      li.appendChild(th); li.appendChild(info); li.appendChild(side); list.appendChild(li);
    });
  }

  function waText() {
    var t = totals(), lines = [lang === 'en' ? 'Order list from Al-Baida website:' : 'قائمة طلب من موقع البيداء:'];
    ids().forEach(function (id, i) {
      lines.push((i + 1) + ') ' + (cart[id].ar || id) + ' × ' + cart[id].q + (typeof cart[id].p === 'number' ? ' — ' + money(cart[id].p * cart[id].q) + ' ' + S.cur : ''));
    });
    var b = branches.filter(function (x) { return x.id === selectedBranch; })[0];
    lines.push((lang === 'en' ? 'Branch: ' : 'الفرع: ') + branchName(b));
    lines.push((lang === 'en' ? 'Total: ' : 'الإجمالي: ') + money(t.gross) + ' ' + S.cur);
    return lines.join('\n');
  }
  function openWa(text, phone) {
    window.open('https://wa.me/' + (phone || '966559222161') + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
  }


  // ---- on-open validation (prices + availability, before the customer confirms) ----
  function clearNotice() { if (noticeBox) noticeBox.textContent = ''; }
  function removeUnavailable() {
    unavailableIds.forEach(function (id) { delete cart[id]; });
    save(cart); unavailableIds = []; hasUnavailable = false;
    clearNotice(); render(); preflight();
  }
  function showNotice(blocks) {
    if (!noticeBox) return;
    noticeBox.textContent = '';
    priceNotices.concat(blocks).forEach(function (b) {
      var box = el('div', 'co-warn');
      box.appendChild(el('strong', null, b.title));
      box.appendChild(el('p', null, b.body));
      if (b.items && b.items.length) {
        var ul = el('ul', 'co-warn-list');
        b.items.forEach(function (x) { ul.appendChild(el('li', null, x)); });
        box.appendChild(ul);
      }
      if (b.action) {
        var btn = el('button', 'btn ghost', b.action.label); btn.type = 'button';
        btn.addEventListener('click', b.action.fn);
        box.appendChild(btn);
      }
      noticeBox.appendChild(box);
    });
  }
  function preflight() {
    if (!ids().length) { hasUnavailable = false; unavailableIds = []; clearNotice(); return; }
    var payload = { branch: selectedBranch, items: ids().map(function (id) { return { id: id, q: cart[id].q, p: cart[id].p }; }) };
    api('cart/check', payload).then(function (res) {
      if (res.__status !== 200) return;
      var blocks = [];
      var changed = (res.lines || []).filter(function (l) { return l.price_changed; });
      if (changed.length) {
        priceNotices = [{
          title: S.pricesUpdated, body: S.changedBody,
          items: changed.map(function (l) { return l.name + ': ' + money(l.expected) + ' → ' + money(l.price) + ' ' + S.cur; })
        }];
        applyLines(res.lines || []);
      }
      var missing = res.missing || [];
      var rx = res.rx || [];
      if (missing.length) {
        hasUnavailable = true;
        unavailableIds = missing.map(function (m) { return m.id; });
        blocks.push({
          title: S.unTitle, body: S.unBody,
          items: missing.map(function (m) {
            var n = m.name || (cart[m.id] && cart[m.id].ar) || m.id;
            return n + (m.reason === 'stock' ? ' — ' + S.stockLeft + ': ' + (m.available || 0) : ' — ' + S.outOfStock);
          }),
          action: { label: S.removeUnavailable, fn: removeUnavailable }
        });
      }
      if (rx.length) {
        hasUnavailable = true;
        blocks.push({ title: S.rxTitle, body: S.rxBody, items: rx.map(function (x) { return x.name || x.id; }) });
      }
      showNotice(blocks);
      render();
    }).catch(function () {});
  }

  // ---- checkout form ----
  function field(labelText, input) {
    var l = el('label', 'co-field');
    l.appendChild(el('span', null, labelText));
    l.appendChild(input);
    return l;
  }
  function radioGroup(name, opts) {
    var box = el('div', 'co-radios');
    opts.forEach(function (o, i) {
      var l = el('label', 'co-radio');
      var r = document.createElement('input');
      r.type = 'radio'; r.name = name; r.value = o.v; if (i === 0) r.checked = true;
      l.appendChild(r); l.appendChild(el('span', null, o.t));
      box.appendChild(l);
    });
    return box;
  }

  function buildForm() {
    wrap.textContent = '';
    var card = el('div', 'cp-card co-card');
    card.appendChild(el('h2', null, S.formTitle));

    var sel = document.createElement('select');
    sel.id = 'coBranch';
    branches.forEach(function (b) { var o = document.createElement('option'); o.value = b.id; o.textContent = branchName(b); sel.appendChild(o); });
    sel.value = String(selectedBranch);
    sel.addEventListener('change', function () { selectedBranch = parseInt(sel.value, 10) || 1; try { localStorage.setItem(BKEY, sel.value); } catch (e) {} if (branchSel) branchSel.value = sel.value; });
    card.appendChild(field(S.branch, sel));

    var name = document.createElement('input'); name.id = 'coName'; name.type = 'text'; name.maxLength = 60; name.autocomplete = 'name'; name.placeholder = S.namePh;
    var phone = document.createElement('input'); phone.id = 'coPhone'; phone.type = 'tel'; phone.inputMode = 'tel'; phone.maxLength = 16; phone.autocomplete = 'tel'; phone.placeholder = S.phonePh;
    card.appendChild(field(S.name, name));
    card.appendChild(field(S.phone, phone));

    var mode = radioGroup('coMode', [{ v: 'pickup', t: S.pickup }, { v: 'delivery', t: S.delivery }]);
    card.appendChild(el('div', 'co-label', S.mode));
    card.appendChild(mode);

    var addr = document.createElement('textarea'); addr.id = 'coAddress'; addr.rows = 2; addr.maxLength = 240; addr.placeholder = S.addressPh;
    var addrWrap = field(S.address, addr); addrWrap.id = 'coAddressWrap'; addrWrap.hidden = true;
    card.appendChild(addrWrap);
    mode.addEventListener('change', function () {
      var v = mode.querySelector('input:checked').value;
      addrWrap.hidden = v !== 'delivery';
    });

    var note = document.createElement('textarea'); note.id = 'coNote'; note.rows = 2; note.maxLength = 300; note.placeholder = S.notesPh;
    card.appendChild(field(S.notes, note));

    var pay = radioGroup('coPay', [{ v: 'cod', t: S.cod }, { v: 'transfer', t: S.transfer }]);
    card.appendChild(el('div', 'co-label', S.pay));
    card.appendChild(pay);
    card.appendChild(el('p', 'cp-mini muted', S.payNote));

    var err = el('div', 'co-errors'); err.id = 'coErrors'; err.hidden = true;
    card.appendChild(err);

    var submit = el('button', 'btn cp-checkout', S.submit);
    submit.type = 'button'; submit.id = 'coSubmit';
    submit.addEventListener('click', function () { onSubmit(submit); });
    card.appendChild(submit);

    wrap.appendChild(card);
    wrap.hidden = false;
    return card;
  }

  function showErrors(msgs) {
    var box = $('#coErrors');
    if (!box) return;
    box.textContent = '';
    if (!msgs.length) { box.hidden = true; return; }
    msgs.forEach(function (m) { box.appendChild(el('p', null, m)); });
    box.hidden = false;
  }

  function warnBlock(title, body, items) {
    var box = el('div', 'co-warn');
    box.appendChild(el('strong', null, title));
    box.appendChild(el('p', null, body));
    if (items && items.length) {
      var ul = el('ul', 'co-warn-list');
      items.forEach(function (x) { ul.appendChild(el('li', null, x)); });
      box.appendChild(ul);
    }
    return box;
  }

  function applyLines(lines) {
    lines.forEach(function (l) {
      if (!cart[l.id]) return;
      cart[l.id].p = l.price;
    });
    save(cart);
    render();
  }

  function onSubmit(btn) {
    var msgs = [];
    var name = ($('#coName') || {}).value || '';
    var phone = ($('#coPhone') || {}).value || '';
    var modeEl = document.querySelector('input[name=coMode]:checked');
    var payEl = document.querySelector('input[name=coPay]:checked');
    var addrEl = $('#coAddress');
    var noteEl = $('#coNote');
    var mode = modeEl ? modeEl.value : 'pickup';
    var pay = payEl ? payEl.value : 'cod';
    var address = addrEl ? addrEl.value : '';
    var note = noteEl ? noteEl.value : '';

    if (ids().length === 0) msgs.push(S.errItems);
    if (name.trim().length < 2) msgs.push(S.errName);
    if (!/^(?:\+?966|0)?5\d{8}$/.test(phone.replace(/[\s\-()]/g, ''))) msgs.push(S.errPhone);
    if (mode === 'delivery' && address.trim().length < 10) msgs.push(S.errAddress);
    if (!selectedBranch) msgs.push(S.errBranch);
    showErrors(msgs);
    if (msgs.length) return;

    var payload = {
      idem: idem(), name: name.trim(), phone: phone.trim(), branch: selectedBranch, mode: mode, pay: pay,
      address: address.trim(), note: note.trim(),
      items: ids().map(function (id) { return { id: id, q: cart[id].q, p: cart[id].p }; })
    };
    btn.disabled = true; btn.textContent = S.submitting;
    api('order', payload).then(function (res) {
      btn.disabled = false; btn.textContent = S.submit;
      if (res.__status === 201 || (res.__status === 200 && res.order)) return showDone(res);
      if (res.__status === 409 && res.code === 'price_changed') {
        applyLines(res.lines || []);
        var items = (res.lines || []).filter(function (l) { return l.price_changed; }).map(function (l) {
          return l.name + ': ' + money(l.expected) + ' → ' + money(l.price) + ' ' + S.cur;
        });
        wrap.textContent = '';
        wrap.appendChild(warnBlock(S.changedTitle, S.changedBody, items));
        var again = el('button', 'btn cp-checkout', S.reConfirm); again.type = 'button';
        again.addEventListener('click', function () { wrap.textContent = ''; buildForm(); });
        wrap.appendChild(again);
        return;
      }
      if (res.__status === 409 && res.code === 'unavailable') {
        var its = (res.missing || []).map(function (m) {
          var n = m.name || (cart[m.id] && cart[m.id].ar) || m.id;
          return n + (m.reason === 'stock' ? ' — ' + S.stockLeft + ': ' + (m.available || 0) : ' — ' + S.outOfStock);
        });
        wrap.textContent = '';
        wrap.appendChild(warnBlock(S.unTitle, S.unBody, its));
        var back = el('button', 'btn cp-checkout', S.submit); back.type = 'button';
        back.addEventListener('click', function () { wrap.textContent = ''; buildForm(); });
        wrap.appendChild(back);
        return;
      }
      if (res.__status === 409 && res.code === 'rx_blocked') {
        wrap.textContent = '';
        wrap.appendChild(warnBlock(S.rxTitle, S.rxBody, (res.rx || []).map(function (x) { return x.name || x.id; })));
        return;
      }
      if (res.__status === 400 && res.fields) {
        var map = { name: S.errName, phone: S.errPhone, address: S.errAddress, branch: S.errBranch, items: S.errItems };
        showErrors(res.fields.map(function (f) { return map[f] || S.error; }));
        return;
      }
      showErrors([S.error]);
    }).catch(function () {
      btn.disabled = false; btn.textContent = S.submit;
      showErrors([S.network]);
    });
  }

  function showDone(res) {
    var o = res.order, items = res.items || [];
    lastOrder = { order: o, items: items };
    // keep the one-time order token so this browser can reopen its own order later
    try {
      var mine = JSON.parse(localStorage.getItem('albaida_my_orders_v1') || '{}') || {};
      mine[o.code] = { token: res.order_token || null, at: o.created_at || null, total: o.total };
      localStorage.setItem('albaida_my_orders_v1', JSON.stringify(mine));
    } catch (e) {}
    cart = {}; save(cart); render(); newIdem();
    wrap.textContent = '';
    var card = el('div', 'cp-card co-done');
    card.appendChild(el('h2', null, S.doneTitle));
    card.appendChild(el('p', 'muted', S.doneBody));
    var code = el('div', 'co-code');
    code.appendChild(el('span', null, S.orderNo));
    code.appendChild(el('strong', null, o.code));
    card.appendChild(code);
    var dl = el('dl', 'cp-sum');
    function row(k, v) { var d = el('div'); d.appendChild(el('dt', null, k)); var dd = el('dd', null, v); d.appendChild(dd); dl.appendChild(d); }
    row(S.status, S.statusNew);
    row(o.mode === 'delivery' ? S.deliveryFrom : S.pickupAt, lang === 'en' ? (o.branch_en || o.branch_ar) : o.branch_ar);
    row(S.itemsLabel, String(items.reduce(function (s, i) { return s + i.qty; }, 0)));
    row(S.totalLabel, money(o.total) + ' ' + S.cur);
    card.appendChild(dl);
    var ul = el('ul', 'co-done-items');
    items.forEach(function (i) { ul.appendChild(el('li', null, i.name_snapshot + ' × ' + i.qty + ' — ' + money(i.line_total) + ' ' + S.cur)); });
    card.appendChild(ul);
    var wa = el('button', 'btn cp-wa', S.wa); wa.type = 'button';
    wa.addEventListener('click', function () {
      var lines = [lang === 'en' ? ('Order ' + o.code) : ('طلب رقم ' + o.code), ''];
      items.forEach(function (i) { lines.push('• ' + i.name_snapshot + ' × ' + i.qty + ' — ' + money(i.line_total) + ' ' + S.cur); });
      lines.push('', S.totalLabel + ': ' + money(o.total) + ' ' + S.cur);
      lines.push((o.mode === 'delivery' ? S.deliveryFrom : S.pickupAt) + ': ' + (lang === 'en' ? (o.branch_en || o.branch_ar) : o.branch_ar));
      openWa(lines.join('\n'), o.branch_whatsapp);
    });
    card.appendChild(wa);
    var nb = el('button', 'btn ghost', S.newOrder); nb.type = 'button';
    nb.addEventListener('click', function () { location.href = lang === 'en' ? 'en-products.html' : 'products.html'; });
    card.appendChild(nb);
    wrap.appendChild(card);
    wrap.hidden = false;
    if (wrap.scrollIntoView) wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---- wiring ----
  if (waBtn) waBtn.addEventListener('click', function () { openWa(waText()); });
  if (clearBtn) clearBtn.addEventListener('click', function () { cart = {}; save(cart); render(); });
  if (coBtn) coBtn.addEventListener('click', function () {
    if (ids().length === 0) return;
    if (wrap && !wrap.hidden && wrap.textContent) { wrap.hidden = true; return; }
    buildForm();
  });
  if (branchSel) {
    branchSel.addEventListener('change', function () {
      selectedBranch = parseInt(branchSel.value, 10) || 1;
      try { localStorage.setItem(BKEY, branchSel.value); } catch (e) {}
    });
  }

  api('branches').then(function (res) {
    branches = (res && res.branches) || [];
    if (branchSel && branches.length) {
      branchSel.textContent = '';
      branches.forEach(function (b) { var o = document.createElement('option'); o.value = b.id; o.textContent = branchName(b); branchSel.appendChild(o); });
    }
    var saved = null; try { saved = localStorage.getItem(BKEY); } catch (e) {}
    selectedBranch = parseInt(saved || (branches[0] && branches[0].id) || 1, 10);
    if (branchSel) branchSel.value = String(selectedBranch);
    preflight();
  }).catch(function () {});

  render();
})();
