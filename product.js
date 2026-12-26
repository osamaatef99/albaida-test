(function () {
  var tries = 0;
  function boot() {
    var PC = window.__PC;
    if (!PC || !PC.r) { if (tries++ < 40) setTimeout(boot, 50); return; }
    var isEN = document.documentElement.lang === 'en';
    var T = isEN ? {
      suffix: ' · Al-Baidaa Medical Pharmacy', cur: 'SAR', save: 'Save ', empty: 'No other items in this section on the demo site.',
      wa: 'Hello, I would like to ask about: ', page: 'en-product.html', list: 'en-products.html'
    } : {
      suffix: ' · صيدلية البيداء الطبية', cur: 'ريال', save: 'وفّر ', empty: 'مفيش أصناف تانية في نفس القسم على الموقع التجريبي.',
      wa: 'مرحبًا، أستفسر عن: ', page: 'product.html', list: 'products.html'
    };
    var K = PC.k, rows = PC.r;
    function ix(n) { return K.indexOf(n); }
    var iId = ix('id'), iCat = ix('cat'), iName = ix('name'), iPrice = ix('price'),
        iOld = ix('old'), iCatL = ix('catlabel'), iIcon = ix('icon'), iEn = ix('ten'), iCi = 12;
    function q(id) { return document.getElementById(id); }
    function money(n) { return (Math.round(n * 100) / 100).toFixed(2); }
    var id = (new URLSearchParams(location.search).get('id') || '').toUpperCase();
    var row = null, i;
    for (i = 0; i < rows.length; i++) { if (rows[i][iId] === id) { row = rows[i]; break; } }
    var missing = !row;
    if (!row) {
      document.title = (isEN ? 'Item not found' : 'الصنف غير موجود') + T.suffix;
      var cr = q('pdCrumb'); if (cr) cr.textContent = isEN ? 'Not found' : 'غير موجود';
      var t1 = q('pdTitle'); if (t1) t1.textContent = isEN ? 'We could not find this item in the demo catalog.' : 'الصنف ده مش موجود في كتالوج التجربة.';
      var c1 = q('pdCat'); if (c1) c1.textContent = isEN ? 'Demo catalog' : 'كتالوج التجربة';
      var pr1 = q('pdPrice'); if (pr1) pr1.textContent = '—';
      var ac1 = q('pdAdd'); if (ac1) { ac1.disabled = true; ac1.textContent = isEN ? 'Not available' : 'غير متاح'; }
      var wa1 = q('pdWa'); if (wa1) wa1.textContent = isEN ? 'Ask the pharmacist' : 'اسأل الصيدلي';
      var rl1 = q('pdRel'); if (rl1) rl1.innerHTML = '<p class="pd-rel-empty">' + (isEN ? 'Browse the shop to pick another item.' : 'تصفح التسوق واختار صنف تاني.') + '</p>';
      return;
    }
    var cat = row[iCat], catLabel = row[iCatL] || cat, name = row[iName] || '',
        price = parseFloat(row[iPrice]) || 0, old = parseFloat(row[iOld]) || 0;
    document.title = name + T.suffix;
    var crumb = q('pdCrumb'); if (crumb) crumb.textContent = name;
    q('pdTitle').textContent = name;
    q('pdCat').textContent = catLabel;
    function ciOf(r) { var h = r[iCi]; return (typeof h === 'string' && /^ci-[0-9a-f]+$/.test(h)) ? h : ''; }
    function ciRule(h) {
      for (var s2 = 0; s2 < document.styleSheets.length; s2++) {
        var rs; try { rs = document.styleSheets[s2].cssRules; } catch (err) { continue; }
        if (!rs) continue;
        for (var j = 0; j < rs.length; j++) {
          if (rs[j].selectorText === '.' + h && rs[j].style && rs[j].style.backgroundImage) return rs[j].style;
        }
      }
      return null;
    }
    var pi = q('pdImg'), cap = q('pdCap'), hash = ciOf(row), st = hash ? ciRule(hash) : null;
    if (pi) {
      pi.className = 'pd-shot';
      pi.removeAttribute('style');
      pi.setAttribute('aria-label', name);
      if (st) {
        var box = pi.getBoundingClientRect().width || 360, k = box / 150;
        var sz = st.backgroundSize.split(' '), po = st.backgroundPosition.split(' ');
        pi.style.backgroundImage = st.backgroundImage;
        pi.style.backgroundSize = (parseFloat(sz[0]) * k) + 'px ' + (parseFloat(sz[1]) * k) + 'px';
        pi.style.backgroundPosition = (parseFloat(po[0]) * k) + 'px ' + (parseFloat(po[1]) * k) + 'px';
        if (cap) cap.hidden = true;
      } else {
        pi.classList.add('is-empty');
        if (cap) { cap.hidden = false; cap.textContent = isEN ? 'No product photo for this item yet.' : 'الصورة الفعلية للصنف لسه مش متاحة.'; }
      }
    }
    var pv = q('pdPrice'); if (pv) pv.innerHTML = money(price) + ' <small>' + T.cur + '</small>';
    if (old > price) {
      var po = q('pdOld'); if (po) { po.textContent = money(old) + ' ' + T.cur; po.hidden = false; }
      var pf = q('pdOff'); if (pf) { pf.textContent = T.save + money(old - price) + ' ' + T.cur; pf.hidden = false; }
    }
    var cl = q('pdCatLink'); if (cl) cl.href = T.list + '#sec=' + cat;
    var wa = q('pdWa');
    if (wa) wa.href = 'https://wa.me/201125750922?text=%D9%85%D8%B1%D8%AD%D8%A8%D9%8B%D8%A7%D8%8C%20%D9%87%D8%B0%D9%87%20%D9%86%D8%B3%D8%AE%D8%A9%20%D8%AA%D8%AC%D8%B1%D9%8A%D8%A8%D9%8A%D8%A9%20%D9%85%D9%86%20%D9%85%D9%88%D9%82%D8%B9%20%D8%B5%D9%8A%D8%AF%D9%84%D9%8A%D8%A9%20%D8%A7%D9%84%D8%A8%D9%8A%D8%AF%D8%A7%D8%A1%D8%8C%20%D9%88%D9%84%D8%A7%20%D9%8A%D8%AA%D9%85%20%D8%A5%D8%B1%D8%B3%D8%A7%D9%84%20%D8%A3%D9%8A%20%D8%B7%D9%84%D8%A8%20%D8%AD%D9%82%D9%8A%D9%82%D9%8A.' + encodeURIComponent(T.wa + name);
    var n = 1, out = q('pdQ');
    function setN(v) { n = Math.max(1, Math.min(99, v)); if (out) out.textContent = n; }
    var mn = q('pdMinus'), pl = q('pdPlus');
    if (mn) mn.onclick = function () { setN(n - 1); };
    if (pl) pl.onclick = function () { setN(n + 1); };
    var add = q('pdAdd');
    if (add) add.onclick = function () {
      if (missing || !/^P\d{3,4}$/.test(row[iId]) || !window.__albaidaAdd) return;
      for (var k = 0; k < n; k++) window.__albaidaAdd(row[iId], name, row[iEn] || name, price, row[iIcon] || '');
      var btn = document.getElementById('cartBtn'); if (btn) btn.click();
    };
    var rel = q('pdRel');
    if (rel) {
      var same = [];
      for (i = 0; i < rows.length && same.length < 4; i++) {
        if (rows[i][iCat] === cat && rows[i][iId] !== row[iId]) same.push(rows[i]);
      }
      if (!same.length) {
        rel.innerHTML = '<p class="pd-rel-empty">' + T.empty + '</p>';
      } else {
        rel.innerHTML = same.map(function (r) {
          var rh = ciOf(r), shot = rh ? '<span class="cimg ' + rh + '"></span>' : '<span class="pd-rel-noimg" aria-hidden="true"></span>';
          return '<a href="' + T.page + '?id=' + encodeURIComponent(r[iId]) + '">' + shot + '<b dir="auto">' + r[iName] + '</b><span>' + money(parseFloat(r[iPrice]) || 0) + ' ' + T.cur + '</span></a>';
        }).join('');
      }
    }
  }
  boot();
})();
