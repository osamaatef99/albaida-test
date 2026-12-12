/* Al-Baida staff dashboard logic (no framework, CSP-safe) */
(function () {
  'use strict';

  var API = '/admin-api/';
  var state = { staff: null, branches: [], tab: 'orders', orders: [], stock: [], cur: null, notifs: [], notifTimer: null };

  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  var STATUS_AR = { new: 'جديد', confirmed: 'مؤكد', ready: 'جاهز', delivered: 'تم التسليم', cancelled: 'ملغي' };
  var FLOW = { new: ['confirmed', 'cancelled'], confirmed: ['ready', 'cancelled'], ready: ['delivered', 'cancelled'], delivered: [], cancelled: [] };
  var MODE_AR = { delivery: 'توصيل', pickup: 'استلام من الفرع' };
  var PAY_AR = { cod: 'كاش عند الاستلام', transfer: 'تحويل' };

  function csrfToken() {
    var m = document.cookie.match(/(?:^|;\s*)ab_csrf_admin=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }
  var csrfReady = fetch(API + 'csrf', { credentials: 'same-origin' })
    .then(csrfToken)
    .catch(function () { return ''; });

  function api(path, opts) {
    opts = opts || {};
    var method = opts.method || 'GET';
    return csrfReady.then(function (tok) {
      var headers = {};
      if (opts.body) headers['content-type'] = 'application/json';
      if (method !== 'GET' && tok) headers['x-csrf-token'] = tok;
      return fetch(API + path, {
        method: method,
        credentials: 'same-origin',
        headers: Object.keys(headers).length ? headers : undefined,
        body: opts.body ? JSON.stringify(opts.body) : undefined
      });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        return { ok: r.ok, status: r.status, data: j };
      });
    });
  }

  function money(n) { return (Number(n) || 0).toFixed(2) + ' ر.س'; }

  function dt(s) {
    if (!s) return '';
    var p = String(s).replace('T', ' ').split(' ');
    var d = (p[0] || '').split('-');
    var t = (p[1] || '').slice(0, 5);
    if (d.length < 3) return String(s);
    return d[2] + '/' + d[1] + ' · ' + t;
  }

  function fillBranches(selects) {
    selects.forEach(function (sel) {
      if (!sel) return;
      while (sel.options.length > 1) sel.remove(1);
      state.branches.forEach(function (b) {
        var o = el('option', null, b.name_ar || b.name_en || ('فرع ' + b.id));
        o.value = String(b.id);
        sel.appendChild(o);
      });
      if (state.staff && state.staff.role !== 'company_admin' && state.staff.branch_id) {
        sel.value = String(state.staff.branch_id);
        sel.disabled = true;
      }
    });
  }

  // ---------- auth ----------
  function boot() {
    api('me').then(function (r) {
      if (r.ok && r.data.staff) {
        state.staff = r.data.staff;
        showApp();
      } else {
        showLogin();
      }
    }).catch(function () { showLogin(); });
  }

  function showLogin() {
    $('viewLogin').hidden = false;
    $('viewApp').hidden = true;
    $('admUser').hidden = true;
  }

  function showApp() {
    $('viewLogin').hidden = true;
    $('viewApp').hidden = false;
    $('admUser').hidden = false;
    $('admWho').textContent = state.staff.name + (state.staff.role === 'company_admin' ? ' — مدير شركة' : ' — مدير فرع');
    api('branches').then(function (r) {
      state.branches = (r.ok && r.data.branches) || [];
      fillBranches([$('fBranch'), $('sBranch')]);
      loadOrders();
      loadStock();
      loadNotifs();
      if (state.notifTimer) clearInterval(state.notifTimer);
      state.notifTimer = setInterval(loadNotifs, 45000);
    });
  }

  $('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = $('loginBtn'), err = $('loginErr');
    err.hidden = true;
    btn.disabled = true;
    btn.textContent = 'جاري الدخول…';
    api('login', { method: 'POST', body: { email: $('loginEmail').value, password: $('loginPass').value } })
      .then(function (r) {
        btn.disabled = false;
        btn.textContent = 'دخول';
        if (r.ok && r.data.staff) {
          state.staff = r.data.staff;
          $('loginPass').value = '';
          showApp();
        } else if (r.status === 429) {
          err.textContent = 'محاولات كتير. استنى شوية وجرب تاني.';
          err.hidden = false;
        } else {
          err.textContent = 'الإيميل أو كلمة السر غلط.';
          err.hidden = false;
        }
      })
      .catch(function () {
        btn.disabled = false;
        btn.textContent = 'دخول';
        err.textContent = 'مشكلة في الاتصال. جرب تاني.';
        err.hidden = false;
      });
  });

  $('admLogout').addEventListener('click', function () {
    api('logout', { method: 'POST' }).then(function () {
      state.staff = null;
      if (state.notifTimer) { clearInterval(state.notifTimer); state.notifTimer = null; }
      $('ordersList').innerHTML = '';
      $('stockList').innerHTML = '';
      showLogin();
    });
  });

  // ---------- tabs ----------
  Array.prototype.forEach.call(document.querySelectorAll('.adm-tab'), function (b) {
    b.addEventListener('click', function () {
      state.tab = b.getAttribute('data-tab');
      Array.prototype.forEach.call(document.querySelectorAll('.adm-tab'), function (x) {
        x.classList.toggle('is-on', x === b);
      });
      $('tabOrders').hidden = state.tab !== 'orders';
      $('tabStock').hidden = state.tab !== 'stock';
    });
  });

  // ---------- notifications ----------
  function loadNotifs() {
    if (!state.staff) return;
    api('notifications').then(function (r) {
      if (!r.ok || !r.data) return;
      state.notifs = r.data.items || [];
      var n = r.data.unread || 0;
      var badge = $('admBadge');
      badge.textContent = n > 99 ? '99+' : String(n);
      badge.hidden = n === 0;
      $('admBell').setAttribute('aria-label', n ? ('إشعارات الأوردرات — ' + n + ' جديد') : 'إشعارات الأوردرات');
      if (!$('notifSheet').hidden) renderNotifs();
    });
  }

  function notifTime(s) {
    if (!s) return '';
    var p = String(s).replace('T', ' ').split(' ');
    var d = (p[0] || '').split('-');
    var t = (p[1] || '').slice(0, 5);
    if (d.length < 3) return String(s);
    return d[2] + '/' + d[1] + ' · ' + t;
  }

  function renderNotifs() {
    var box = $('notifList');
    box.innerHTML = '';
    var items = state.notifs;
    $('notifMeta').textContent = items.length ? (items.length + ' إشعار · ' + items.filter(function (x) { return !x.read; }).length + ' غير مقروء') : '';
    if (!items.length) {
      box.appendChild(el('div', 'adm-empty', 'مفيش إشعارات لسه. أي أوردر جديد هيوصل هنا.'));
      return;
    }
    items.forEach(function (n) {
      var card = el('div', 'adm-notif' + (n.read ? '' : ' unread'));
      var top = el('div', 'adm-notif-top');
      top.appendChild(el('b', null, n.subject || 'طلب جديد'));
      top.appendChild(el('span', 'adm-meta', notifTime(n.created_at)));
      card.appendChild(top);
      card.appendChild(el('div', 'adm-meta', n.body || ''));
      var acts = el('div', 'adm-notif-acts');
      if (n.order_code) {
        var open = el('button', 'adm-btn sm primary', 'افتح الأوردر ' + n.order_code);
        open.type = 'button';
        open.addEventListener('click', function () {
          closeNotifs();
          openOrder(n.order_code);
        });
        acts.appendChild(open);
        if (n.whatsapp) {
          var wa = el('a', 'adm-btn sm', 'واتساب الفرع');
          wa.href = 'https://wa.me/' + String(n.whatsapp).replace(/\D/g, '') + '?text=' +
            encodeURIComponent('طلب جديد ' + n.order_code + ' — ' + (n.body || ''));
          wa.target = '_blank';
          wa.rel = 'noopener';
          acts.appendChild(wa);
        }
      }
      if (!n.read) {
        var rd = el('button', 'adm-btn sm', 'تم');
        rd.type = 'button';
        rd.addEventListener('click', function () {
          api('notifications/read', { method: 'POST', body: { id: n.id } }).then(function () { loadNotifs(); });
        });
        acts.appendChild(rd);
      }
      card.appendChild(acts);
      box.appendChild(card);
    });
  }

  function openNotifs() {
    renderNotifs();
    $('notifSheet').hidden = false;
    document.body.style.overflow = 'hidden';
    loadNotifs();
  }
  function closeNotifs() {
    $('notifSheet').hidden = true;
    document.body.style.overflow = '';
  }

  $('admBell').addEventListener('click', openNotifs);
  $('notifReadAll').addEventListener('click', function () {
    api('notifications/read', { method: 'POST', body: {} }).then(function () {
      loadNotifs();
      setTimeout(renderNotifs, 300);
    });
  });

  // ---------- orders ----------
  var qTimer = null;
  function bindOrders() {
    $('fBranch').addEventListener('change', loadOrders);
    $('fStatus').addEventListener('change', loadOrders);
    $('fQ').addEventListener('input', function () {
      clearTimeout(qTimer);
      qTimer = setTimeout(loadOrders, 350);
    });
  }

  function loadOrders() {
    var p = [];
    if ($('fBranch').value) p.push('branch=' + encodeURIComponent($('fBranch').value));
    if ($('fStatus').value) p.push('status=' + encodeURIComponent($('fStatus').value));
    if ($('fQ').value.trim()) p.push('q=' + encodeURIComponent($('fQ').value.trim()));
    $('ordersMeta').textContent = 'جاري التحميل…';
    api('orders' + (p.length ? '?' + p.join('&') : '')).then(function (r) {
      if (r.status === 404) { showLogin(); return; }
      var list = (r.ok && r.data.orders) || [];
      state.orders = list;
      $('ordersMeta').textContent = list.length ? (list.length + ' أوردر') : '';
      renderOrders(list);
    });
  }

  function renderOrders(list) {
    var box = $('ordersList');
    box.innerHTML = '';
    if (!list.length) {
      box.appendChild(el('div', 'adm-empty', 'مفيش أوردرات مطابقة.'));
      return;
    }
    list.forEach(function (o) {
      var row = el('div', 'adm-row');
      var top = el('div', 'adm-row-top');
      top.appendChild(el('span', 'adm-code', o.code));
      top.appendChild(el('span', 'adm-pill st-' + o.status, STATUS_AR[o.status] || o.status));
      row.appendChild(top);

      var mid = el('div', 'adm-row-mid');
      var b1 = el('span', null, 'الفرع: ');
      b1.appendChild(el('b', null, o.branch_ar || ''));
      mid.appendChild(b1);
      var b2 = el('span', null, 'العميل: ');
      b2.appendChild(el('b', null, o.customer_name || '—'));
      mid.appendChild(b2);
      var b3 = el('span', 'adm-phone', o.customer_phone || '');
      mid.appendChild(b3);
      mid.appendChild(el('span', null, MODE_AR[o.mode] || o.mode || ''));
      var dts = el('span', 'dt', dt(o.created_at));
      mid.appendChild(dts);
      row.appendChild(mid);

      var bot = el('div', 'adm-row-bot');
      bot.appendChild(el('span', 'adm-total', money(o.total)));
      var open = el('button', 'adm-btn sm', 'التفاصيل');
      open.type = 'button';
      open.addEventListener('click', function () { openOrder(o.code); });
      bot.appendChild(open);
      row.appendChild(bot);
      box.appendChild(row);
    });
  }

  function openOrder(code) {
    api('order/' + encodeURIComponent(code)).then(function (r) {
      if (!r.ok || !r.data.order) return;
      state.cur = r.data;
      renderDetail(r.data);
      $('orderSheet').hidden = false;
      document.body.style.overflow = 'hidden';
    });
  }

  function closeSheet() {
    $('orderSheet').hidden = true;
    document.body.style.overflow = '';
    state.cur = null;
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (n) {
    n.addEventListener('click', function () {
      closeSheet();
      if ($('notifSheet')) { $('notifSheet').hidden = true; document.body.style.overflow = ''; }
    });
  });

  function renderDetail(d) {
    var box = $('orderDetail');
    box.innerHTML = '';
    var o = d.order;
    var h = el('h2', 'adm-h3', 'أوردر ' + o.code);
    box.appendChild(h);
    box.appendChild(el('span', 'adm-pill st-' + o.status, STATUS_AR[o.status] || o.status));

    var kv = el('dl', 'adm-kv');
    function add(k, v, cls) {
      kv.appendChild(el('dt', null, k));
      kv.appendChild(el('dd', cls || null, v == null || v === '' ? '—' : String(v)));
    }
    add('الفرع', o.branch_ar);
    add('العميل', o.customer_name);
    add('الموبايل', o.customer_phone, 'adm-phone');
    add('الطريقة', MODE_AR[o.mode] || o.mode);
    add('الدفع', PAY_AR[o.payment] || o.payment);
    add('العنوان', o.address);
    add('ملاحظات', o.notes);
    add('التاريخ', dt(o.created_at), 'dt');
    box.appendChild(kv);

    var items = el('div', 'adm-items');
    (d.items || []).forEach(function (it) {
      var r = el('div', 'adm-item');
      var l = el('div');
      l.appendChild(el('span', null, it.name_snapshot || it.product_id));
      l.appendChild(el('small', null, it.product_id + ' × ' + it.qty + ' · ' + money(it.price_snapshot)));
      r.appendChild(l);
      r.appendChild(el('b', null, money(it.line_total)));
      items.appendChild(r);
    });
    var tot = el('div', 'adm-item');
    tot.appendChild(el('b', null, 'الإجمالي'));
    tot.appendChild(el('b', null, money(o.total)));
    items.appendChild(tot);
    box.appendChild(items);

    var next = FLOW[o.status] || [];
    if (next.length) {
      var note = el('div', 'adm-note');
      var lbl = el('label', null, 'ملاحظة على التغيير (اختياري)');
      var ta = document.createElement('textarea');
      ta.id = 'statusNote';
      ta.maxLength = 200;
      lbl.appendChild(ta);
      note.appendChild(lbl);
      box.appendChild(note);

      var acts = el('div', 'adm-actions');
      next.forEach(function (st) {
        var b = el('button', 'adm-btn ' + (st === 'cancelled' ? 'danger' : 'primary'), '→ ' + (STATUS_AR[st] || st));
        b.type = 'button';
        b.addEventListener('click', function () { changeStatus(o.code, st, b); });
        acts.appendChild(b);
      });
      box.appendChild(acts);
    } else {
      box.appendChild(el('p', 'adm-meta', 'الأوردر ده خلص — مفيش تغيير حالة متاح.'));
    }

    if (d.history && d.history.length) {
      box.appendChild(el('p', 'adm-meta', 'سجل التغييرات'));
      var ul = el('ul', 'adm-hist');
      d.history.forEach(function (x) {
        var t = dt(x.at);
        var line = (STATUS_AR[x.from_status] || x.from_status || '—') + ' ← ' + (STATUS_AR[x.to_status] || x.to_status) +
          ' · ' + (x.by_user || '') + (x.note ? ' · ' + x.note : '') + ' · ' + t;
        ul.appendChild(el('li', null, line));
      });
      box.appendChild(ul);
    }
  }

  function changeStatus(code, to, btn) {
    var ta = document.getElementById('statusNote');
    btn.disabled = true;
    api('order-status/' + encodeURIComponent(code), { method: 'POST', body: { status: to, note: ta ? ta.value : '' } })
      .then(function (r) {
        btn.disabled = false;
        if (r.ok) {
          openOrder(code);
          loadOrders();
        } else {
          alert('مش قادر أغير الحالة: ' + ((r.data && (r.data.error || r.data.message)) || r.status));
        }
      })
      .catch(function () { btn.disabled = false; alert('مشكلة في الاتصال.'); });
  }

  // ---------- stock ----------
  function bindStock() {
    $('sBranch').addEventListener('change', loadStock);
    $('sLow').addEventListener('change', loadStock);
    $('sQ').addEventListener('input', function () {
      clearTimeout(qTimer);
      qTimer = setTimeout(loadStock, 350);
    });
  }

  function loadStock() {
    var p = [];
    if ($('sBranch').value) p.push('branch=' + encodeURIComponent($('sBranch').value));
    if ($('sQ').value.trim()) p.push('q=' + encodeURIComponent($('sQ').value.trim()));
    if ($('sLow').checked) p.push('low=1');
    $('stockMeta').textContent = 'جاري التحميل…';
    api('inventory' + (p.length ? '?' + p.join('&') : '')).then(function (r) {
      if (r.status === 404) { showLogin(); return; }
      var rows = (r.ok && r.data.rows) || [];
      state.stock = rows;
      $('stockMeta').textContent = rows.length ? (rows.length + ' صنف') : '';
      renderStock(rows);
    });
  }

  function renderStock(rows) {
    var box = $('stockList');
    box.innerHTML = '';
    if (!rows.length) {
      box.appendChild(el('div', 'adm-empty', 'مفيش أصناف مطابقة.'));
      return;
    }
    rows.forEach(function (it) {
      var row = el('div', 'adm-row');
      var top = el('div', 'adm-row-top');
      top.appendChild(el('span', 'adm-code', it.product_id));
      if (it.tracked) {
        top.appendChild(el('span', 'adm-pill ' + (it.qty <= it.min_qty ? 'st-ready' : 'st-confirmed'),
          it.qty <= it.min_qty ? 'تحت الحد' : 'متتبع'));
      } else {
        top.appendChild(el('span', 'adm-pill st-new', 'غير متتبع'));
      }
      row.appendChild(top);
      row.appendChild(el('div', 'adm-row-mid', it.name_ar || ''));

      var grid = el('div', 'adm-filters');
      var lq = el('label', null, 'الكمية');
      var iq = document.createElement('input');
      iq.type = 'number'; iq.min = '0'; iq.step = '1'; iq.value = String(it.qty || 0);
      iq.inputMode = 'numeric';
      lq.appendChild(iq);
      var lm = el('label', null, 'حد التنبيه');
      var im = document.createElement('input');
      im.type = 'number'; im.min = '0'; im.step = '1'; im.value = String(it.min_qty || 0);
      im.inputMode = 'numeric';
      lm.appendChild(im);
      grid.appendChild(lq); grid.appendChild(lm);
      row.appendChild(grid);

      var bot = el('div', 'adm-row-bot');
      var save = el('button', 'adm-btn sm primary', 'حفظ');
      save.type = 'button';
      var msg = el('span', 'adm-meta', '');
      save.addEventListener('click', function () {
        save.disabled = true;
        api('inventory', {
          method: 'POST',
          body: { branch_id: it.branch_id, product_id: it.product_id, qty: parseInt(iq.value, 10), min_qty: parseInt(im.value, 10) }
        }).then(function (r) {
          save.disabled = false;
          msg.textContent = r.ok ? 'اتحفظ ✓' : 'فشل الحفظ';
        }).catch(function () { save.disabled = false; msg.textContent = 'مشكلة في الاتصال'; });
      });
      bot.appendChild(save);
      bot.appendChild(msg);
      row.appendChild(bot);
      box.appendChild(row);
    });
  }

  bindOrders();
  bindStock();
  boot();
})();
