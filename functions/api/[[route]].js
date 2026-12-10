// Al-Baida API (Cloudflare Pages Functions + D1)
// GET  /api/products, /api/product/:id, /api/categories, /api/branches, /api/dump
// POST /api/cart/check  -> current prices + availability for a cart
// POST /api/order       -> create an order (idempotent, stock checked once)
// GET  /api/order/:code -> order + items
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
  const DB = env.DB;
  const method = request.method;

  const json = (obj, status = 200, cache = 'no-store') => {
    const headers = {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': cache
    };
    // Reads are public; writes stay same-origin (no wildcard CORS on mutations).
    if (method === 'GET') headers['access-control-allow-origin'] = '*';
    return new Response(JSON.stringify(obj), { status, headers });
  };

  if (!DB) return json({ error: 'DB binding missing' }, 500);

  const money = (v) => Math.round((+v || 0) * 100) / 100;
  const pad = (n, w) => String(n).padStart(w, '0');

  try {
    // ---------- writes ----------
    if (method === 'POST') {
      let body = {};
      try { body = await request.json(); } catch (e) { return json({ error: 'bad json' }, 400); }

      const ip = request.headers.get('cf-connecting-ip') || 'unknown';

      if (path === 'cart/check') {
        if (!(await rateOk(DB, 'check:' + ip, 60, 10))) return json({ error: 'too many requests', code: 'rate_limited' }, 429);
        const r = await checkCart(DB, body);
        return json(r.body, r.status);
      }

      if (path === 'order') {
        if (!(await rateOk(DB, 'order:' + ip, 8, 10))) return json({ error: 'too many requests', code: 'rate_limited' }, 429);
        const r = await createOrder(DB, body, { money, pad });
        return json(r.body, r.status);
      }

      // TEMPORARY: one-shot schema migration for phase 6. Removed after running.
      if (path === '_migrate' && url.searchParams.get('token') === 'albaida-mig-6') {
        const stmts = [
          "ALTER TABLE orders ADD COLUMN mode TEXT NOT NULL DEFAULT 'pickup'",
          'ALTER TABLE orders ADD COLUMN customer_name TEXT',
          'ALTER TABLE orders ADD COLUMN customer_phone TEXT',
          'ALTER TABLE orders ADD COLUMN idem_key TEXT',
          'CREATE UNIQUE INDEX IF NOT EXISTS ux_orders_idem ON orders(idem_key) WHERE idem_key IS NOT NULL',
          'ALTER TABLE branches ADD COLUMN code TEXT',
          "UPDATE branches SET code = 'SD' WHERE id = 1",
          "UPDATE branches SET code = 'HZ' WHERE id = 2",
          "UPDATE branches SET code = 'SL' WHERE id = 3",
          'CREATE TABLE IF NOT EXISTS order_counters (branch_id INTEGER PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0)'
        ];
        const log = [];
        for (const s of stmts) {
          try { const r = await DB.prepare(s).run(); log.push({ sql: s, ok: true, changes: r.meta && r.meta.changes }); }
          catch (e) { log.push({ sql: s, ok: false, err: String((e && e.message) || e) }); }
        }
        try { await DB.prepare('ALTER TABLE inventory ADD COLUMN tracked INTEGER NOT NULL DEFAULT 0').run(); } catch (e) {}
        const stock = url.searchParams.get('stock');
        if (stock) {
          const [pid, qty, br] = stock.split(':');
          await DB.prepare('UPDATE inventory SET qty = ?, tracked = 1, updated_at = datetime(\'now\') WHERE branch_id = ? AND product_id = ?')
            .bind(parseInt(qty, 10) || 0, parseInt(br, 10) || 1, pid).run();
        }
        const untrack = url.searchParams.get('untrack');
        if (untrack) {
          await DB.prepare('UPDATE inventory SET qty = 0, tracked = 0, updated_at = datetime(\'now\') WHERE product_id = ?').bind(untrack).run();
        }
        if (url.searchParams.get('reset') === '1') {
          await DB.batch([
            DB.prepare('DELETE FROM order_items'),
            DB.prepare('DELETE FROM order_status_history'),
            DB.prepare('DELETE FROM orders'),
            DB.prepare('DELETE FROM order_counters')
          ]);
        }
        const cols = await DB.prepare('PRAGMA table_info(orders)').all();
        const brs = await DB.prepare('SELECT id, code, name_ar FROM branches ORDER BY id').all();
        const inv = await DB.prepare('SELECT product_id, branch_id, qty, tracked FROM inventory WHERE tracked = 1').all();
        const oc = await DB.prepare('SELECT count(*) AS n FROM orders').first();
        return json({ log, orders_cols: cols.results.map((c) => c.name), branches: brs.results, tracked_rows: inv.results, orders_count: oc.n });
      }

      return json({ error: 'method not allowed' }, 405);
    }

    if (method !== 'GET') return json({ error: 'method not allowed' }, 405);

    if (path === '' || path === 'products') {
      const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
      const size = Math.min(96, Math.max(1, parseInt(url.searchParams.get('size') || '24', 10) || 24));
      const cat = url.searchParams.get('cat');
      const q = url.searchParams.get('q');
      const where = [];
      const args = [];
      if (cat) { where.push('cat_slug = ?'); args.push(cat); }
      if (q) { where.push('(name_ar LIKE ? OR name_en LIKE ?)'); args.push('%' + q + '%', '%' + q + '%'); }
      const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
      const total = await DB.prepare('SELECT count(*) AS n FROM products' + w).bind(...args).first();
      const rows = await DB.prepare(
        'SELECT id, cat_slug, name_ar, name_en, tar_ar, ten_ar, price, old_price, off_pct, icon, sprite_ci, rx_required ' +
        'FROM products' + w + ' ORDER BY id LIMIT ? OFFSET ?'
      ).bind(...args, size, (page - 1) * size).all();
      return json({ count: total.n, page, size, products: rows.results }, 200, 'public, max-age=60');
    }

    if (path.startsWith('product/')) {
      const id = decodeURIComponent(path.slice('product/'.length));
      const row = await DB.prepare(
        'SELECT p.*, c.name_ar AS cat_name_ar, c.name_en AS cat_name_en FROM products p ' +
        'LEFT JOIN categories c ON c.slug = p.cat_slug WHERE p.id = ?'
      ).bind(id).first();
      if (!row) return json({ error: 'not found' }, 404);
      return json({ product: row }, 200, 'public, max-age=60');
    }

    if (path === 'dump') {
      const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'ar';
      const rows = await DB.prepare(
        'SELECT p.id, p.cat_slug, p.name_ar, p.name_en, p.tar_ar, p.ten_ar, p.price, p.old_price, p.off_pct, ' +
        'p.icon, p.sprite_ci, c.name_ar AS cat_ar, c.name_en AS cat_en ' +
        'FROM products p LEFT JOIN categories c ON c.slug = p.cat_slug ORDER BY p.id'
      ).all();
      const out = rows.results.map(function (p) {
        const name = lang === 'en' ? (p.name_en || p.name_ar) : p.name_ar;
        const label = lang === 'en' ? (p.cat_en || p.cat_ar) : p.cat_ar;
        return [p.id, p.cat_slug, '', '', String(p.off_pct || 0), Number(p.price).toFixed(2),
                Number(p.old_price || 0).toFixed(2), name, p.tar_ar || name, p.ten_ar || name, label, p.icon, p.sprite_ci];
      });
      return new Response(JSON.stringify({ count: out.length, r: out }), {
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=120' }
      });
    }

    if (path === 'categories') {
      const rows = await DB.prepare(
        'SELECT c.slug, c.name_ar, c.name_en, count(p.id) AS n FROM categories c ' +
        'LEFT JOIN products p ON p.cat_slug = c.slug GROUP BY c.slug ORDER BY n DESC'
      ).all();
      return json({ categories: rows.results }, 200, 'public, max-age=120');
    }

    if (path === 'branches') {
      const rows = await DB.prepare(
        'SELECT id, code, name_ar, name_en, phone, whatsapp, address_ar, lat, lng, hours_ar FROM branches WHERE active = 1 ORDER BY id'
      ).all();
      return json({ branches: rows.results }, 200, 'public, max-age=120');
    }

    if (path.startsWith('order/')) {
      const code = decodeURIComponent(path.slice('order/'.length));
      const o = await DB.prepare(
        'SELECT o.id, o.code, o.status, o.mode, o.payment_method, o.subtotal, o.vat, o.delivery_fee, o.total, ' +
        'o.customer_name, o.customer_phone, o.notes, o.created_at, b.id AS branch_id, b.name_ar AS branch_ar, ' +
        'b.name_en AS branch_en, b.whatsapp AS branch_whatsapp FROM orders o JOIN branches b ON b.id = o.branch_id WHERE o.code = ?'
      ).bind(code).first();
      if (!o) return json({ error: 'not found' }, 404);
      const items = await DB.prepare(
        'SELECT product_id, name_snapshot, price_snapshot, qty, line_total FROM order_items WHERE order_id = ? ORDER BY id'
      ).bind(o.id).all();
      return json({ order: o, items: items.results });
    }

    return json({ error: 'not found', path }, 404);
  } catch (e) {
    return json({ error: String((e && e.message) || e) }, 500);
  }
}

// ---------- cart helpers ----------

function normItems(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = {};
  const out = [];
  for (const it of raw.slice(0, 60)) {
    const id = String((it && it.id) || '').trim();
    const q = parseInt(it && it.q, 10);
    if (!id || !(q > 0)) continue;
    const qq = Math.min(99, q);
    if (seen[id]) { seen[id].q = Math.min(99, seen[id].q + qq); continue; }
    const row = { id, q: qq, expect: null };
    if (it.p !== undefined && it.p !== null && it.p !== '') {
      const p = +it.p;
      if (isFinite(p)) row.expect = Math.round(p * 100) / 100;
    }
    seen[id] = row;
    out.push(row);
  }
  return out;
}

async function priceCart(DB, branchId, items) {
  const ids = items.map((i) => i.id);
  if (!ids.length) return { lines: [], missing: [], rx: [], subtotal: 0, vat: 0, total: 0 };
  const ph = ids.map(() => '?').join(',');
  const prods = await DB.prepare(
    'SELECT id, name_ar, name_en, price, rx_required, status FROM products WHERE id IN (' + ph + ')'
  ).bind(...ids).all();
  const byId = {};
  for (const p of prods.results) byId[p.id] = p;
  const inv = branchId
    ? await DB.prepare(
        'SELECT product_id, qty, reserved, min_qty, tracked FROM inventory WHERE branch_id = ? AND product_id IN (' + ph + ')'
      ).bind(branchId, ...ids).all()
    : { results: [] };
  const invById = {};
  for (const r of inv.results) invById[r.product_id] = r;

  const lines = [];
  const missing = [];
  const rx = [];
  let total = 0;
  for (const it of items) {
    const p = byId[it.id];
    if (!p || p.status !== 'active') { missing.push({ id: it.id, reason: 'unavailable' }); continue; }
    if (+p.rx_required === 1) { rx.push({ id: it.id, name: p.name_ar }); continue; }
    const price = Math.round((+p.price || 0) * 100) / 100;
    const invRow = invById[it.id];
    // Stock is enforced only for products the pharmacy actually tracks (qty or min_qty set).
    const tracked = !!invRow && +invRow.tracked === 1;
    const available = tracked ? Math.max(0, (+invRow.qty || 0) - (+invRow.reserved || 0)) : null;
    if (tracked && it.q > available) {
      missing.push({ id: it.id, reason: 'stock', available, name: p.name_ar });
      continue;
    }
    const line = {
      id: p.id,
      name: p.name_ar,
      price,
      q: it.q,
      line: Math.round(price * it.q * 100) / 100,
      tracked,
      available,
      price_changed: it.expect !== null && Math.abs(it.expect - price) > 0.004,
      expected: it.expect
    };
    total += line.line;
    lines.push(line);
  }
  total = Math.round(total * 100) / 100;
  const vat = Math.round((total - total / 1.15) * 100) / 100;
  const subtotal = Math.round((total - vat) * 100) / 100;
  return { lines, missing, rx, subtotal, vat, total };
}

async function rateOk(DB, key, max, mins) {
  try { await DB.prepare('CREATE TABLE IF NOT EXISTS rate_hits (k TEXT NOT NULL, ts TEXT NOT NULL)').run(); } catch (e) {}
  const row = await DB.prepare(
    "SELECT count(*) AS n FROM rate_hits WHERE k = ? AND ts >= datetime('now', '-" + mins + " minutes')"
  ).bind(key).first();
  const n = (row && row.n) || 0;
  if (n >= max) return false;
  try {
    await DB.batch([
      DB.prepare("INSERT INTO rate_hits (k, ts) VALUES (?, datetime('now'))").bind(key),
      DB.prepare("DELETE FROM rate_hits WHERE ts < datetime('now', '-1 day')")
    ]);
  } catch (e) {}
  return true;
}

async function checkCart(DB, body) {
  const branchId = parseInt(body.branch, 10) || 0;
  const items = normItems(body.items);
  if (!items.length) return { status: 400, body: { error: 'empty cart', code: 'empty' } };
  const branch = branchId ? await DB.prepare('SELECT id, code, name_ar, name_en, whatsapp FROM branches WHERE id = ? AND active = 1').bind(branchId).first() : null;
  if (!branch) return { status: 400, body: { error: 'bad branch', code: 'branch' } };
  const r = await priceCart(DB, branchId, items);
  return {
    status: 200,
    body: {
      ok: !r.missing.length && !r.rx.length,
      branch,
      lines: r.lines,
      missing: r.missing,
      rx: r.rx,
      subtotal: r.subtotal,
      vat: r.vat,
      total: r.total,
      price_changed: r.lines.some((l) => l.price_changed)
    }
  };
}

const PHONE_RE = /^(?:\+?966|0)?5\d{8}$/;

async function createOrder(DB, body, { money, pad }) {
  const idem = String(body.idem || '').trim().slice(0, 64);
  if (idem) {
    const prev = await DB.prepare('SELECT code FROM orders WHERE idem_key = ?').bind(idem).first();
    if (prev) {
      const o = await DB.prepare(
        'SELECT o.*, b.name_ar AS branch_ar, b.name_en AS branch_en, b.whatsapp AS branch_whatsapp FROM orders o ' +
        'JOIN branches b ON b.id = o.branch_id WHERE o.code = ?'
      ).bind(prev.code).first();
      const items = await DB.prepare(
        'SELECT product_id, name_snapshot, price_snapshot, qty, line_total FROM order_items WHERE order_id = ? ORDER BY id'
      ).bind(o.id).all();
      return { status: 200, body: { ok: true, duplicate: true, order: o, items: items.results } };
    }
  }

  const errors = [];
  const name = String(body.name || '').trim().slice(0, 60);
  const phoneRaw = String(body.phone || '').replace(/[\s\-()]/g, '');
  const mode = body.mode === 'delivery' ? 'delivery' : 'pickup';
  const pay = body.pay === 'transfer' ? 'transfer' : 'cod';
  const address = String(body.address || '').trim().slice(0, 240);
  const notes = String(body.note || '').trim().slice(0, 300);
  const branchId = parseInt(body.branch, 10) || 0;

  if (name.length < 2) errors.push('name');
  if (!PHONE_RE.test(phoneRaw)) errors.push('phone');
  if (mode === 'delivery' && address.length < 10) errors.push('address');
  if (!['cod', 'transfer'].includes(pay)) errors.push('pay');

  const branch = branchId ? await DB.prepare('SELECT id, code, name_ar, name_en, whatsapp FROM branches WHERE id = ? AND active = 1').bind(branchId).first() : null;
  if (!branch) errors.push('branch');

  const items = normItems(body.items);
  if (!items.length) errors.push('items');
  if (errors.length) return { status: 400, body: { error: 'validation', code: 'validation', fields: errors } };

  const r = await priceCart(DB, branchId, items);
  if (r.rx.length) return { status: 409, body: { error: 'rx', code: 'rx_blocked', rx: r.rx } };
  if (r.missing.length) return { status: 409, body: { error: 'unavailable', code: 'unavailable', missing: r.missing, lines: r.lines, total: r.total } };
  if (r.lines.some((l) => l.price_changed)) {
    return { status: 409, body: { error: 'price changed', code: 'price_changed', lines: r.lines, total: r.total } };
  }

  const phone = phoneRaw.replace(/^\+?966/, '0').replace(/^5(\d{8})$/, '05$1');
  const seqRow = await DB.prepare(
    'INSERT INTO order_counters(branch_id, n) VALUES(?, 1) ON CONFLICT(branch_id) DO UPDATE SET n = n + 1 RETURNING n'
  ).bind(branchId).first();
  const seq = seqRow && seqRow.n ? seqRow.n : 1;
  const code = (branch.code || 'SD') + '-' + pad(seq, 5);

  const ins = await DB.prepare(
    'INSERT INTO orders(code, branch_id, status, payment_method, mode, subtotal, vat, delivery_fee, total, ' +
    'customer_name, customer_phone, notes, address_json, idem_key) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
  ).bind(code, branchId, 'new', pay, mode, r.subtotal, r.vat, 0, r.total, name, phone, notes || null,
         mode === 'delivery' ? JSON.stringify({ text: address }) : null, idem || null).run();

  const orderId = ins.meta && ins.meta.last_row_id;
  const stmts = [];
  for (const l of r.lines) {
    stmts.push(DB.prepare(
      'INSERT INTO order_items(order_id, product_id, name_snapshot, price_snapshot, qty, line_total) VALUES(?,?,?,?,?,?)'
    ).bind(orderId, l.id, l.name, l.price, l.q, l.line));
  }
  stmts.push(DB.prepare(
    'INSERT INTO order_status_history(order_id, from_status, to_status, by_user, note) VALUES(?,?,?,?,?)'
  ).bind(orderId, null, 'new', 'customer', 'order placed on website'));
  const invIdx = [];
  for (const l of r.lines) {
    if (!l.tracked) continue;
    invIdx.push({ id: l.id, name: l.name, idx: stmts.length });
    stmts.push(DB.prepare(
      'UPDATE inventory SET qty = qty - ?, updated_at = datetime(\'now\') WHERE branch_id = ? AND product_id = ? AND qty >= ?'
    ).bind(l.q, branchId, l.id, l.q));
  }
  const res = await DB.batch(stmts);
  const stockFails = [];
  for (const x of invIdx) {
    const meta = res[x.idx] && res[x.idx].meta;
    if (!meta || meta.changes !== 1) stockFails.push({ id: x.id, name: x.name });
  }
  if (stockFails.length) {
    await DB.batch([
      DB.prepare('UPDATE orders SET status = ?, updated_at = datetime(\'now\') WHERE id = ?').bind('cancelled', orderId),
      DB.prepare('INSERT INTO order_status_history(order_id, from_status, to_status, by_user, note) VALUES(?,?,?,?,?)')
        .bind(orderId, 'new', 'cancelled', 'system', 'stock changed during checkout')
    ]);
    return { status: 409, body: { error: 'stock changed', code: 'unavailable', missing: stockFails } };
  }

  const order = await DB.prepare(
    'SELECT o.id, o.code, o.status, o.mode, o.payment_method, o.subtotal, o.vat, o.delivery_fee, o.total, ' +
    'o.customer_name, o.customer_phone, o.notes, o.address_json, o.created_at, b.id AS branch_id, b.name_ar AS branch_ar, ' +
    'b.name_en AS branch_en, b.whatsapp AS branch_whatsapp FROM orders o JOIN branches b ON b.id = o.branch_id WHERE o.id = ?'
  ).bind(orderId).first();

  return {
    status: 201,
    body: {
      ok: true,
      order,
      items: r.lines.map((l) => ({ product_id: l.id, name_snapshot: l.name, price_snapshot: l.price, qty: l.q, line_total: l.line }))
    }
  };
}
