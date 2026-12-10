(function () {
  var tries = 0;
  function boot() {
    var PC = window.__PC;
    if (!PC || !PC.r) { if (tries++ < 40) setTimeout(boot, 50); return; }
    var K = PC.k, rows = PC.r;
    function ix(n) { return K.indexOf(n); }
    var iId = ix('id'), iCat = ix('cat'), iName = ix('name'), iPrice = ix('price'),
        iOld = ix('old'), iCatL = ix('catlabel'), iIcon = ix('icon'), iEn = ix('ten');
    function q(id) { return document.getElementById(id); }
    function money(n) { return (Math.round(n * 100) / 100).toFixed(2); }
    var id = (new URLSearchParams(location.search).get('id') || '').toUpperCase();
    var row = null, i;
    for (i = 0; i < rows.length; i++) { if (rows[i][iId] === id) { row = rows[i]; break; } }
    var missing = !row;
    if (!row) row = rows[0];
    var cat = row[iCat], catLabel = row[iCatL] || cat, name = row[iName] || '',
        price = parseFloat(row[iPrice]) || 0, old = parseFloat(row[iOld]) || 0;
    document.title = name + ' · صيدلية البيداء الطبية';
    var crumb = q('pdCrumb'); if (crumb) crumb.textContent = name;
    q('pdTitle').textContent = name;
    q('pdCat').textContent = catLabel;
    var pi = q('pdImg'); if (pi) { pi.src = 'cat-' + cat + '.webp'; pi.alt = name; }
    var pv = q('pdPrice'); if (pv) pv.innerHTML = money(price) + ' <small>ريال</small>';
    if (old > price) {
      var po = q('pdOld'); if (po) { po.textContent = money(old) + ' ريال'; po.hidden = false; }
      var pf = q('pdOff'); if (pf) { pf.textContent = 'وفّر ' + money(old - price) + ' ريال'; pf.hidden = false; }
    }
    var cl = q('pdCatLink'); if (cl) cl.href = 'products.html#sec=' + cat;
    var wa = q('pdWa');
    if (wa) wa.href = 'https://wa.me/966559222161?text=' + encodeURIComponent('مرحبًا، أستفسر عن: ' + name);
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
        rel.innerHTML = '<p class="pd-rel-empty">مفيش أصناف تانية في نفس القسم على الموقع التجريبي.</p>';
      } else {
        rel.innerHTML = same.map(function (r) {
          return '<a href="product.html?id=' + encodeURIComponent(r[iId]) + '"><img src="cat-' + r[iCat] + '.webp" alt="" width="240" height="240" loading="lazy"><b>' + r[iName] + '</b><span>' + money(parseFloat(r[iPrice]) || 0) + ' ريال</span></a>';
        }).join('');
      }
    }
  }
  boot();
})();
