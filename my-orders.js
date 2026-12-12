/* Al-Baida customer order history: reads saved tokens from this browser only */
(function () {
  'use strict';

  var KEY = 'albaida_my_orders_v1';
  var STATUS = { new: 'جديد', confirmed: 'مؤكد', ready: 'جاهز', delivered: 'تم التسليم', cancelled: 'ملغي' };
  var MODE = { delivery: 'توصيل', pickup: 'استلام من الفرع' };
  var PAY = { cod: 'كاش عند الاستلام', transfer: 'تحويل' };

  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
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

  function savedTokens() {
    try {
      var map = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
      return Object.keys(map).map(function (k) {
        return map[k] && map[k].token ? map[k].token : null;
      }).filter(Boolean);
    } catch (e) { return []; }
  }

  function msg(text, warn) {
    var m = $('moMsg');
    m.textContent = text;
    m.className = 'mo-msg' + (warn ? ' warn' : '');
    m.hidden = false;
  }

  function render(orders) {
    var box = $('moList');
    box.innerHTML = '';
    orders.forEach(function (o) {
      var card = el('div', 'mo-card');
      var top = el('div', 'mo-card-top');
      top.appendChild(el('span', 'mo-code', o.code));
      top.appendChild(el('span', 'mo-pill st-' + o.status, STATUS[o.status] || o.status));
      card.appendChild(top);

      var meta = el('div', 'mo-meta');
      meta.appendChild(el('span', null, 'الفرع: ' + (o.branch_ar || '')));
      meta.appendChild(el('span', null, MODE[o.mode] || o.mode || ''));
      meta.appendChild(el('span', null, PAY[o.payment_method] || o.payment_method || ''));
      meta.appendChild(el('span', 'mo-phone', o.customer_phone || ''));
      meta.appendChild(el('span', 'dt', dt(o.created_at)));
      card.appendChild(meta);

      var items = el('div', 'mo-items');
      (o.items || []).forEach(function (it) {
        var r = el('div', 'mo-item');
        var l = el('div');
        l.appendChild(el('span', null, it.name_snapshot || it.product_id));
        l.appendChild(el('small', null, 'الكمية ' + it.qty + ' × ' + money(it.price_snapshot)));
        r.appendChild(l);
        r.appendChild(el('b', null, money(it.line_total)));
        items.appendChild(r);
      });
      var tot = el('div', 'mo-total');
      tot.appendChild(el('span', null, 'الإجمالي'));
      tot.appendChild(el('span', null, money(o.total)));
      items.appendChild(tot);
      card.appendChild(items);

      if (o.branch_whatsapp) {
        var wa = el('a', 'mo-meta', 'كلم الفرع على واتساب');
        wa.href = 'https://wa.me/' + String(o.branch_whatsapp).replace(/\D/g, '');
        wa.target = '_blank';
        wa.rel = 'noopener';
        wa.style.display = 'inline-block';
        wa.style.marginTop = '8px';
        card.appendChild(wa);
      }
      box.appendChild(card);
    });
  }

  function get(path) {
    return fetch('/api/' + path, { credentials: 'same-origin' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, data: j }; }); });
  }

  function accountBar(cust) {
    var bar = el('div', 'mo-bar');
    var who = el('span', null, 'مسجل دخول: ');
    who.appendChild(el('b', null, cust.name || ''));
    bar.appendChild(who);
    var a = el('a', null, 'حسابي وعناويني');
    a.href = '/account';
    bar.appendChild(a);
    $('moList').parentNode.insertBefore(bar, $('moList'));
    var sub = document.getElementById('moSub');
    if (sub) sub.textContent = 'طلباتك المرتبطة بحسابك، بتفضل معاك على أي جهاز.';
  }

  function load() {
    get('auth/me').then(function (me) {
      if (me.ok && me.data.customer) {
        accountBar(me.data.customer);
        get('my-orders').then(function (r) {
          var list = (r.ok && r.data.orders) || [];
          if (!list.length) {
            msg('لسه مفيش طلبات على حسابك. أول ما تعمل طلب من السلة، هيظهر هنا.', false);
            return;
          }
          render(list);
        }).catch(function () {
          msg('مش قادرين نجيب طلباتك دلوقتي. جرب تحدّث الصفحة بعد شوية.', true);
        });
        return;
      }
      // not signed in: fall back to the tokens this browser saved before accounts existed
      var tokens = savedTokens();
      if (!tokens.length) {
        msg('مفيش طلبات محفوظة على الجهاز ده. اعمل حساب عشان طلباتك تفضل معاك على أي جهاز، أو اعمل طلب جديد من السلة.', true);
        var cta = el('a', 'mo-cta', 'تسجيل / دخول');
        cta.href = '/account';
        $('moMsg').appendChild(document.createElement('br'));
        $('moMsg').appendChild(cta);
        return;
      }
      var skel = el('div', 'mo-skel');
      $('moList').appendChild(skel);
      fetch('/api/my-orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tokens: tokens })
      }).then(function (r) { return r.json(); }).then(function (j) {
        $('moList').innerHTML = '';
        var list = (j && j.orders) || [];
        if (!list.length) {
          msg('مفيش طلبات محفوظة على الجهاز ده.', true);
          return;
        }
        render(list);
        var note = el('p', 'mo-note', 'الطلبات دي محفوظة على الجهاز ده بس. ');
        var link = el('a', null, 'اعمل حساب');
        link.href = '/account';
        note.appendChild(link);
        note.appendChild(document.createTextNode(' عشان تفضل معاك على أي جهاز.'));
        $('moList').parentNode.insertBefore(note, $('moList'));
      }).catch(function () {
        $('moList').innerHTML = '';
        msg('مش قادرين نجيب طلباتك دلوقتي. جرب تحدّث الصفحة بعد شوية.', true);
      });
    });
  }

  load();
})();
