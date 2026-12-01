// Albaida catalog search. Reads the item index embedded in the page, filters
// locally, and renders cards that link to their section. No network calls.
(function () {
  var box = document.getElementById('catIndex');
  var input = document.getElementById('catSearch');
  var out = document.getElementById('catResults');
  var count = document.getElementById('catCount');
  var grid = document.querySelector('.catgrid');
  if (!box || !input || !out) return;

  var items;
  try { items = JSON.parse(box.textContent).items; } catch (e) { return; }

  function norm(s) {
    return (s || '')
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  var BOX = 150;
  var prepared = items.map(function (it) {
    return { id: it[0], name: it[1], price: it[2], cat: it[3], file: it[4], col: it[5], row: it[6], box: it[7], w: it[8], h: it[9],
             key: norm(it[1] + ' ' + it[3]) };
  });

  function money(v) { return Number(v).toFixed(2); }

  function card(it) {
    var a = document.createElement('article');
    a.className = 'ccard';
    var d = document.createElement('div');
    d.className = 'cimg ci-' + it.id;
    d.setAttribute('role', 'img');
    d.setAttribute('aria-label', it.name);
    var h = document.createElement('h3');
    h.className = 'cname';
    h.textContent = it.name;
    var p = document.createElement('p');
    p.className = 'cprice';
    var s = document.createElement('strong');
    s.textContent = money(it.price);
    p.appendChild(s);
    p.appendChild(document.createTextNode(' ر.س'));
    a.appendChild(d); a.appendChild(h); a.appendChild(p);
    return a;
  }

  var MAX = 60;
  function render(q) {
    var nq = norm(q);
    if (!nq) {
      out.hidden = true;
      out.textContent = '';
      if (grid) grid.hidden = false;
      if (count) count.textContent = items.length + ' صنفًا معروضًا';
      return;
    }
    var hits = prepared.filter(function (it) { return it.key.indexOf(nq) !== -1; });
    out.textContent = '';
    hits.slice(0, MAX).forEach(function (it) { out.appendChild(card(it)); });
    out.hidden = false;
    if (grid) grid.hidden = true;
    if (count) {
      count.textContent = hits.length
        ? hits.length + ' نتيجة' + (hits.length > MAX ? ' — تظهر أول ' + MAX : '')
        : 'لا نتائج';
    }
  }

  var t;
  input.addEventListener('input', function () {
    clearTimeout(t);
    t = setTimeout(function () { render(input.value); }, 120);
  });
  input.addEventListener('search', function () { render(input.value); });
})();
