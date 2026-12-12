/* Al-Baida customer account: register, sign in, saved addresses */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function csrfToken() {
    var m = document.cookie.match(/(?:^|;\s*)ab_csrf=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }
  var csrfReady = fetch('/api/csrf', { credentials: 'same-origin' })
    .then(csrfToken)
    .catch(function () { return ''; });

  function post(path, body) {
    return csrfReady.then(function (tok) {
      var headers = { 'content-type': 'application/json' };
      if (tok) headers['x-csrf-token'] = tok;
      return fetch('/api/' + path, {
        method: 'POST',
        credentials: 'same-origin',
        headers: headers,
        body: JSON.stringify(body || {})
      });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        return { ok: r.ok, status: r.status, data: j };
      });
    });
  }
  function get(path) {
    return fetch('/api/' + path, { credentials: 'same-origin' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, data: j }; }); });
  }
  function showMsg(node, text, kind) {
    node.textContent = text;
    node.className = 'ac-msg' + (kind ? ' ' + kind : '');
    node.hidden = false;
  }

  // ---------- tabs ----------
  Array.prototype.forEach.call(document.querySelectorAll('.ac-tab'), function (b) {
    b.addEventListener('click', function () {
      var tab = b.getAttribute('data-tab');
      Array.prototype.forEach.call(document.querySelectorAll('.ac-tab'), function (x) {
        x.classList.toggle('is-on', x === b);
      });
      $('acLogin').hidden = tab !== 'login';
      $('acRegister').hidden = tab !== 'register';
    });
  });

  // ---------- state ----------
  function showGuest() {
    $('acGuest').hidden = false;
    $('acUser').hidden = true;
  }

  function showUser(cust) {
    $('acGuest').hidden = true;
    $('acUser').hidden = false;
    $('acName').textContent = cust.name || '';
    $('acPhone').textContent = maskPhone(cust.phone);
    loadAddresses();
  }

  function maskPhone(p) {
    var d = String(p || '').replace(/\D/g, '');
    return d.length >= 6 ? d.slice(0, 2) + '******' + d.slice(-2) : '';
  }

  function boot() {
    get('auth/me').then(function (r) {
      if (r.ok && r.data.customer) showUser(r.data.customer);
      else showGuest();
    }).catch(showGuest);
  }

  // ---------- register ----------
  $('acRegister').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = $('rgBtn'), msg = $('rgMsg');
    msg.hidden = true;
    btn.disabled = true;
    btn.textContent = 'جاري الإنشاء…';
    post('auth/register', {
      name: $('rgName').value.trim(),
      phone: $('rgPhone').value.trim(),
      email: $('rgEmail').value.trim(),
      password: $('rgPass').value
    }).then(function (r) {
      btn.disabled = false;
      btn.textContent = 'إنشاء الحساب';
      if (r.ok && r.data.customer) {
        showUser(r.data.customer);
      } else if (r.status === 409) {
        showMsg(msg, 'فيه حساب مسجل بالرقم ده. جرب تسجيل الدخول.', 'err');
      } else if (r.data && r.data.fields && r.data.fields.length) {
        var map = { name: 'الاسم', phone: 'رقم الموبايل (05xxxxxxxx)', password: 'كلمة السر (٨ حروف على الأقل)', email: 'الإيميل' };
        showMsg(msg, 'راجع: ' + r.data.fields.map(function (f) { return map[f] || f; }).join(' · '), 'err');
      } else {
        showMsg(msg, 'مش قادرين نعمل الحساب دلوقتي. جرب تاني.', 'err');
      }
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = 'إنشاء الحساب';
      showMsg(msg, 'مشكلة في الاتصال. جرب تاني.', 'err');
    });
  });

  // ---------- login ----------
  $('acLogin').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = $('liBtn'), msg = $('liMsg');
    msg.hidden = true;
    btn.disabled = true;
    btn.textContent = 'جاري الدخول…';
    post('auth/login', { phone: $('liPhone').value.trim(), password: $('liPass').value }).then(function (r) {
      btn.disabled = false;
      btn.textContent = 'دخول';
      if (r.ok && r.data.customer) {
        $('liPass').value = '';
        showUser(r.data.customer);
      } else if (r.status === 429) {
        showMsg(msg, 'محاولات كتير. استنى شوية وجرب تاني.', 'err');
      } else {
        showMsg(msg, 'الرقم أو كلمة السر غلط.', 'err');
      }
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = 'دخول';
      showMsg(msg, 'مشكلة في الاتصال. جرب تاني.', 'err');
    });
  });

  // ---------- logout ----------
  $('acLogout').addEventListener('click', function () {
    post('auth/logout', {}).then(function () {
      $('acAddrList').innerHTML = '';
      $('acGuest').hidden = false;
      $('acUser').hidden = true;
      $('liPhone').value = '';
      $('liPass').value = '';
    });
  });

  // ---------- addresses ----------
  function loadAddresses() {
    get('addresses').then(function (r) {
      var box = $('acAddrList');
      box.innerHTML = '';
      var list = (r.ok && r.data.addresses) || [];
      if (!list.length) {
        box.appendChild(el('div', 'ac-empty', 'مفيش عناوين محفوظة لسه. ضيف عنوان تحت عشان يبقى جاهز في الطلب الجاي.'));
        return;
      }
      list.forEach(function (a) {
        var card = el('div', 'ac-addr');
        var left = el('div');
        var title = el('b', null, (a.label || 'عنوان') + (a.is_default ? '' : ''));
        left.appendChild(title);
        left.appendChild(el('small', null, a.city + ' · ' + a.district));
        left.appendChild(el('small', null, a.street));
        card.appendChild(left);
        var right = el('div');
        if (a.is_default) right.appendChild(el('span', 'ac-tag', 'افتراضي'));
        var del = el('button', 'ac-del', 'حذف');
        del.type = 'button';
        del.addEventListener('click', function () {
          post('addresses/delete', { id: a.id }).then(loadAddresses);
        });
        right.appendChild(del);
        card.appendChild(right);
        box.appendChild(card);
      });
    });
  }

  $('acAddrForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = $('adBtn'), msg = $('adMsg');
    msg.hidden = true;
    btn.disabled = true;
    btn.textContent = 'جاري الحفظ…';
    post('addresses', {
      label: $('adLabel').value.trim(),
      city: $('adCity').value.trim(),
      district: $('adDistrict').value.trim(),
      street: $('adStreet').value.trim(),
      is_default: $('adDefault').checked
    }).then(function (r) {
      btn.disabled = false;
      btn.textContent = 'حفظ العنوان';
      if (r.ok) {
        $('adLabel').value = '';
        $('adCity').value = '';
        $('adDistrict').value = '';
        $('adStreet').value = '';
        $('adDefault').checked = false;
        loadAddresses();
        showMsg(msg, 'العنوان اتحفظ.', 'ok');
      } else if (r.data && r.data.fields) {
        showMsg(msg, 'كمّل المدينة والحي والشارع.', 'err');
      } else {
        showMsg(msg, 'مش قادرين نحفظ العنوان دلوقتي.', 'err');
      }
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = 'حفظ العنوان';
      showMsg(msg, 'مشكلة في الاتصال.', 'err');
    });
  });

  boot();
})();
