// Al-Baida API (Cloudflare Pages Functions + D1)
// GET  /api/products, /api/product/:id, /api/categories, /api/branches, /api/dump
// POST /api/cart/check  -> current prices + availability for a cart
// POST /api/order       -> create an order (idempotent, stock checked once)
// GET  /api/order/:code -> order + items
// Customer accounts: POST /api/auth/register, /api/auth/login, /api/auth/logout;
// GET /api/auth/me, GET /api/addresses, POST /api/addresses, POST /api/addresses/delete,
// GET /api/my-orders (session) — orders are tied to customer_id once signed in.
export async function onRequest(context) {
  const { request, env } = context;
  let url;
  try { url = new URL(request.url); }
  catch (e) {
    return new Response(JSON.stringify({ error: 'bad request url', code: 'bad_url' }),
      { status: 400, headers: { 'content-type': 'application/json; charset=utf-8' } });
  }
  const path = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
  const DB = env.DB;
  const method = request.method;

  const json = (obj, status = 200, cache = 'no-store', extra) => {
    const headers = {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': cache
    };
    if (extra) Object.assign(headers, extra);
    // Reads are public; writes stay same-origin (no wildcard CORS on mutations).
    if (method === 'GET' && !/^order\//.test(path)) headers['access-control-allow-origin'] = '*';
    return new Response(JSON.stringify(obj), { status, headers });
  };

  if (!DB) return json({ error: 'DB binding missing' }, 500);

  const money = (v) => Math.round((+v || 0) * 100) / 100;
  const pad = (n, w) => String(n).padStart(w, '0');

  try {
    // ---------- writes ----------
    if (method === 'POST') {
      let body = {};
      try { body = await request.json(); } catch (e) { body = {}; }

      const ip = request.headers.get('cf-connecting-ip') || 'unknown';

      // Double-submit CSRF check for anything that changes state and is reachable with a session.
      if (path === 'order' || path === 'addresses' || path === 'addresses/delete') {
        if (!csrfOk(request)) return json({ error: 'missing or bad csrf token', code: 'csrf' }, 403);
      }

      if (path === 'auth/register') {
        const r = await registerCustomer(DB, body, request);
        return json(r.body, r.status, 'no-store', r.headers);
      }
      if (path === 'auth/login') {
        const r = await loginCustomer(DB, body, request);
        return json(r.body, r.status, 'no-store', r.headers);
      }
      if (path === 'auth/logout') {
        const sid = cookieValue(request, CUST_COOKIE);
        if (sid) { try { await DB.prepare('DELETE FROM customer_sessions WHERE id = ?').bind(sid).run(); } catch (e) {} }
        return json({ ok: true }, 200);
      }
      if (path === 'addresses' || path === 'addresses/delete') {
        const me = await currentCustomer(DB, request);
        if (!me) return json({ error: 'not signed in', code: 'auth_required' }, 401);
        const r = path === 'addresses'
          ? await addAddress(DB, me, body)
          : await deleteAddress(DB, me, body);
        return json(r.body, r.status);
      }

      if (path === 'cart/check') {
        const r = await checkCart(DB, body);
        return json(r.body, r.status);
      }

      // Customer order history: the browser sends the tokens it saved, never a query string.
      if (path === 'my-orders') {
        const raw = Array.isArray(body.tokens) ? body.tokens : [];
        const tokens = raw.map((t) => String(t || '').trim().slice(0, 80)).filter((t) => /^[a-f0-9]{32}$/.test(t)).slice(0, 30);
        if (!tokens.length) return json({ orders: [] });
        const marks = tokens.map(() => '?').join(',');
        const rows = await DB.prepare(
          'SELECT o.id, o.code, o.status, o.mode, o.payment_method, o.subtotal, o.vat, o.delivery_fee, o.total, ' +
          'o.customer_name, o.customer_phone, o.notes, o.created_at, o.token, b.id AS branch_id, b.name_ar AS branch_ar, ' +
          'b.name_en AS branch_en, b.whatsapp AS branch_whatsapp FROM orders o JOIN branches b ON b.id = o.branch_id ' +
          'WHERE o.token IN (' + marks + ') ORDER BY o.id DESC LIMIT 30'
        ).bind(...tokens).all();
        const list = [];
        for (const o of rows.results) {
          const items = await DB.prepare(
            'SELECT product_id, name_snapshot, price_snapshot, qty, line_total FROM order_items WHERE order_id = ? ORDER BY id'
          ).bind(o.id).all();
          delete o.token;
          o.customer_phone = maskPhone(o.customer_phone);
          o.items = items.results;
          list.push(o);
        }
        return json({ orders: list });
      }

      if (path === 'order') {
        const hits = await rateCount(DB, 'order:' + ip, 10);
        if (hits >= 20) {
          return new Response(JSON.stringify({
            error: 'too many orders', code: 'rate_limited',
            message: 'Too many orders from this connection. Please try again in a few minutes.',
            retry_after_seconds: 600
          }), {
            status: 429,
            headers: {
              'content-type': 'application/json; charset=utf-8',
              'cache-control': 'no-store',
              'retry-after': '600'
            }
          });
        }
        const me = await currentCustomer(DB, request);
        const r = await createOrder(DB, body, { money, pad, customerId: me ? me.id : null });
        if (r.status === 201) await rateHit(DB, 'order:' + ip);
        return json(r.body, r.status);
      }

      return json({ error: 'method not allowed' }, 405);
    }

    if (method !== 'GET') return json({ error: 'method not allowed' }, 405);

    if (/%(?![0-9A-Fa-f]{2})/.test(url.search)) {
      return json({ error: 'malformed query', code: 'bad_query', message: 'percent-encoding in the query string is invalid' }, 400);
    }

    const langParam = url.searchParams.get('lang');
    if (langParam !== null && langParam !== 'ar' && langParam !== 'en') {
      return json({ error: 'unsupported lang', code: 'bad_lang', allowed: ['ar', 'en'] }, 400);
    }

    if (path === '' || path === 'products') {
      const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
      if (page > 50) return json({ error: 'page too deep', code: 'bad_page', message: 'page must be between 1 and 50' }, 400);
      const sizeRaw = url.searchParams.get('size') || url.searchParams.get('limit') || '24';
      const sizeNum = parseInt(sizeRaw, 10);
      if (!isFinite(sizeNum) || sizeNum < 1) {
        return json({ error: 'bad size', code: 'bad_size', message: 'size/limit must be a positive integer (max 96)' }, 400);
      }
      const size = Math.min(96, Math.max(1, sizeNum));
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
      // The order token travels in a header only. A token in the query string is rejected outright.
      if (url.searchParams.has('token')) {
        return json({ error: 'token must not be sent in the query string', code: 'bad_token_param', header: 'X-Order-Token' }, 400);
      }
      const token = orderTokenFromRequest(request);
      if (!token) return json({ error: 'not found' }, 404);
      const o = await DB.prepare(
        'SELECT o.id, o.code, o.status, o.mode, o.payment_method, o.subtotal, o.vat, o.delivery_fee, o.total, ' +
        'o.customer_name, o.customer_phone, o.notes, o.created_at, b.id AS branch_id, b.name_ar AS branch_ar, ' +
        'b.name_en AS branch_en, b.whatsapp AS branch_whatsapp FROM orders o JOIN branches b ON b.id = o.branch_id WHERE o.code = ? AND o.token = ?'
      ).bind(code, token).first();
      if (!o) return json({ error: 'not found' }, 404);
      o.customer_phone = maskPhone(o.customer_phone);
      const items = await DB.prepare(
        'SELECT product_id, name_snapshot, price_snapshot, qty, line_total FROM order_items WHERE order_id = ? ORDER BY id'
      ).bind(o.id).all();
      return json({ order: o, items: items.results });
    }

    if (path === 'csrf') {
      const token = randomToken() + randomToken();
      return json({ ok: true }, 200, 'no-store', csrfCookie(token));
    }

    if (path === 'auth/me') {
      const me = await currentCustomer(DB, request);
      return json({ customer: me || null });
    }

    if (path === 'addresses') {
      const me = await currentCustomer(DB, request);
      if (!me) return json({ error: 'not signed in', code: 'auth_required' }, 401);
      const rows = await DB.prepare(
        'SELECT id, label, city, district, street, is_default FROM addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC'
      ).bind(me.id).all();
      return json({ addresses: rows.results });
    }

    if (path === 'my-orders') {
      const me = await currentCustomer(DB, request);
      if (!me) return json({ error: 'not signed in', code: 'auth_required', orders: [] }, 401);
      const rows = await DB.prepare(
        'SELECT o.id, o.code, o.status, o.mode, o.payment_method, o.subtotal, o.vat, o.delivery_fee, o.total, ' +
        'o.customer_name, o.customer_phone, o.notes, o.created_at, b.id AS branch_id, b.name_ar AS branch_ar, ' +
        'b.name_en AS branch_en, b.whatsapp AS branch_whatsapp FROM orders o JOIN branches b ON b.id = o.branch_id ' +
        'WHERE o.customer_id = ? ORDER BY o.id DESC LIMIT 50'
      ).bind(me.id).all();
      const list = [];
      for (const o of rows.results) {
        const items = await DB.prepare(
          'SELECT product_id, name_snapshot, price_snapshot, qty, line_total FROM order_items WHERE order_id = ? ORDER BY id'
        ).bind(o.id).all();
        o.customer_phone = maskPhone(o.customer_phone);
        o.items = items.results;
        list.push(o);
      }
      return json({ orders: list });
    }

    return json({ error: 'not found', path }, 404);
  } catch (e) {
    return json({ error: String((e && e.message) || e) }, 500);
  }
}

// ---------- customer accounts ----------
const CUST_COOKIE = 'ab_cust';
const CUST_DAYS = 30;

function csrfCookie(token) {
  return { 'set-cookie': 'ab_csrf=' + token + '; Path=/; Secure; SameSite=Lax; Max-Age=86400' };
}

function csrfOk(request) {
  const c = cookieValue(request, 'ab_csrf');
  const h = (request.headers.get('x-csrf-token') || '').trim();
  return !!c && !!h && c === h && c.length >= 24;
}

function cookieValue(request, name) {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}

function b64(buf) { return btoa(String.fromCharCode(...new Uint8Array(buf))); }
function unb64(str) { return Uint8Array.from(atob(str), (c) => c.charCodeAt(0)); }

async function pbkdf2(password, saltB64) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  return { hash: b64(bits), salt: b64(salt) };
}

async function ensureCustomerSchema(DB) {
  try { await DB.prepare('ALTER TABLE customers ADD COLUMN password_hash TEXT').run(); } catch (e) {}
  try { await DB.prepare('ALTER TABLE customers ADD COLUMN password_salt TEXT').run(); } catch (e) {}
  try {
    await DB.prepare(
      "CREATE TABLE IF NOT EXISTS customer_sessions (id TEXT PRIMARY KEY, customer_id INTEGER NOT NULL, " +
      "created_at TEXT NOT NULL DEFAULT (datetime('now')), expires_at TEXT NOT NULL, ip TEXT)"
    ).run();
  } catch (e) {}
}

async function currentCustomer(DB, request) {
  const sid = cookieValue(request, CUST_COOKIE);
  if (!sid) return null;
  try {
    return await DB.prepare(
      'SELECT c.id, c.name, c.phone, c.email FROM customer_sessions s JOIN customers c ON c.id = s.customer_id ' +
      "WHERE s.id = ? AND s.expires_at > datetime('now')"
    ).bind(sid).first() || null;
  } catch (e) { return null; }
}

function sessionCookie(sid) {
  return { 'set-cookie': CUST_COOKIE + '=' + sid + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + (CUST_DAYS * 86400) };
}

function normPhone(raw) {
  const p = String(raw || '').replace(/[\s\-()]/g, '');
  return PHONE_RE.test(p) ? p : '';
}

async function registerCustomer(DB, body, request) {
  await ensureCustomerSchema(DB);
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const hits = await rateCount(DB, 'reg:' + ip, 10);
  if (hits >= 8) return { status: 429, body: { error: 'too many attempts', code: 'rate_limited', retry_after_seconds: 600 } };

  const name = String(body.name || '').trim().slice(0, 60);
  const phone = normPhone(body.phone);
  const password = String(body.password || '');
  const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
  const fields = [];
  if (name.length < 2) fields.push('name');
  if (!phone) fields.push('phone');
  if (password.length < 8) fields.push('password');
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fields.push('email');
  if (fields.length) {
    return { status: 400, body: { error: 'validation', code: 'validation', fields, message: 'check name, phone (05xxxxxxxx), password (8+ chars)' } };
  }

  const dupe = await DB.prepare('SELECT id FROM customers WHERE phone = ?').bind(phone).first();
  if (dupe) return { status: 409, body: { error: 'account exists', code: 'phone_taken', message: 'فيه حساب مسجل بالرقم ده. جرب تسجيل الدخول.' } };

  const h = await pbkdf2(password);
  const ins = await DB.prepare(
    'INSERT INTO customers (phone, email, name, password_hash, password_salt) VALUES (?,?,?,?,?)'
  ).bind(phone, email || null, name, h.hash, h.salt).run();
  const id = ins.meta && ins.meta.last_row_id;
  await rateHit(DB, 'reg:' + ip);

  const sid = randomToken() + randomToken();
  await DB.prepare(
    "INSERT INTO customer_sessions (id, customer_id, expires_at, ip) VALUES (?, ?, datetime('now','+" + CUST_DAYS + " days'), ?)"
  ).bind(sid, id, ip).run();
  await DB.prepare("DELETE FROM customer_sessions WHERE expires_at < datetime('now')").run();

  return { status: 201, body: { ok: true, customer: { id, name, phone, email: email || null } }, headers: sessionCookie(sid) };
}

async function loginCustomer(DB, body, request) {
  await ensureCustomerSchema(DB);
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const hits = await rateCount(DB, 'login:' + ip, 10);
  if (hits >= 10) return { status: 429, body: { error: 'too many attempts', code: 'rate_limited', retry_after_seconds: 600 } };

  const idRaw = String(body.phone || body.email || '').trim();
  const password = String(body.password || '');
  if (!idRaw || !password) return { status: 400, body: { error: 'missing credentials', code: 'validation', fields: ['phone', 'password'] } };

  const phone = normPhone(idRaw);
  const row = phone
    ? await DB.prepare('SELECT * FROM customers WHERE phone = ?').bind(phone).first()
    : await DB.prepare('SELECT * FROM customers WHERE lower(email) = ?').bind(idRaw.toLowerCase()).first();

  await rateHit(DB, 'login:' + ip);
  if (!row || !row.password_hash) return { status: 401, body: { error: 'wrong credentials', code: 'bad_credentials', message: 'الرقم أو كلمة السر غلط.' } };

  const calc = await pbkdf2(password, row.password_salt);
  if (calc.hash !== row.password_hash) return { status: 401, body: { error: 'wrong credentials', code: 'bad_credentials', message: 'الرقم أو كلمة السر غلط.' } };

  const sid = randomToken() + randomToken();
  await DB.prepare(
    "INSERT INTO customer_sessions (id, customer_id, expires_at, ip) VALUES (?, ?, datetime('now','+" + CUST_DAYS + " days'), ?)"
  ).bind(sid, row.id, ip).run();
  await DB.prepare("DELETE FROM customer_sessions WHERE expires_at < datetime('now')").run();

  return { status: 200, body: { ok: true, customer: { id: row.id, name: row.name, phone: row.phone, email: row.email } }, headers: sessionCookie(sid) };
}

async function addAddress(DB, me, body) {
  const label = String(body.label || '').trim().slice(0, 30);
  const city = String(body.city || '').trim().slice(0, 40);
  const district = String(body.district || '').trim().slice(0, 60);
  const street = String(body.street || '').trim().slice(0, 160);
  const fields = [];
  if (!city) fields.push('city');
  if (!district) fields.push('district');
  if (street.length < 5) fields.push('street');
  if (fields.length) return { status: 400, body: { error: 'validation', code: 'validation', fields } };

  const count = await DB.prepare('SELECT count(*) AS n FROM addresses WHERE customer_id = ?').bind(me.id).first();
  if ((count && count.n) >= 10) return { status: 400, body: { error: 'too many addresses', code: 'limit', message: 'أقصى عدد عناوين ١٠.' } };

  const wantDefault = body.is_default === true || body.is_default === 1 || (count && count.n === 0);
  const stmts = [];
  if (wantDefault) stmts.push(DB.prepare('UPDATE addresses SET is_default = 0 WHERE customer_id = ?').bind(me.id));
  stmts.push(DB.prepare('INSERT INTO addresses (customer_id, label, city, district, street, is_default) VALUES (?,?,?,?,?,?)')
    .bind(me.id, label || null, city, district, street, wantDefault ? 1 : 0));
  await DB.batch(stmts);
  return { status: 201, body: { ok: true } };
}

async function deleteAddress(DB, me, body) {
  const id = parseInt(body.id, 10) || 0;
  if (!id) return { status: 400, body: { error: 'bad id', code: 'validation', fields: ['id'] } };
  const del = await DB.prepare('DELETE FROM addresses WHERE id = ? AND customer_id = ?').bind(id, me.id).run();
  if (!del.meta || del.meta.changes !== 1) return { status: 404, body: { error: 'not found' } };
  return { status: 200, body: { ok: true } };
}

// ---------- cart helpers ----------

function normItems(raw) {
  if (!Array.isArray(raw)) return { items: [], bad: ['items'] };
  const seen = {};
  const out = [];
  const bad = [];
  for (const it of raw.slice(0, 60)) {
    const id = String((it && it.id) || '').trim();
    const rawQ = it && it.q;
    if (!id) { bad.push('items'); continue; }
    // quantity must be a whole number between 1 and 99
    const num = typeof rawQ === 'number' ? rawQ : Number(String(rawQ).trim());
    if (!isFinite(num) || Math.floor(num) !== num || num < 1 || num > 99) { bad.push('qty'); continue; }
    const qq = num;
    if (seen[id]) {
      const sum = seen[id].q + qq;
      if (sum > 99) { bad.push('qty'); continue; }
      seen[id].q = sum;
      continue;
    }
    const row = { id, q: qq, expect: null };
    if (it.p !== undefined && it.p !== null && it.p !== '') {
      const p = +it.p;
      if (isFinite(p)) row.expect = Math.round(p * 100) / 100;
    }
    seen[id] = row;
    out.push(row);
  }
  return { items: out, bad };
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

async function rateCount(DB, key, mins) {
  try {
    const row = await DB.prepare(
      "SELECT count(*) AS n FROM rate_hits WHERE k = ? AND ts >= datetime('now', '-" + mins + " minutes')"
    ).bind(key).first();
    return (row && row.n) || 0;
  } catch (e) { return 0; }
}

async function rateHit(DB, key) {
  try {
    await DB.batch([
      DB.prepare("INSERT INTO rate_hits (k, ts) VALUES (?, datetime('now'))").bind(key),
      DB.prepare("DELETE FROM rate_hits WHERE ts < datetime('now', '-1 day')")
    ]);
  } catch (e) {}
}

async function checkCart(DB, body) {
  const branchId = parseInt(body.branch, 10) || 0;
  const parsed = normItems(body.items);
  const items = parsed.items;
  if (parsed.bad.length) return { status: 400, body: { error: 'bad quantity', code: 'bad_qty', fields: ['qty'], message: 'quantity must be a whole number from 1 to 99' } };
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

const PHONE_RE = /^(?:(?:\+?966|0)?5\d{8}|\+201[0125]\d{8})$/; // Saudi mobiles 05xxxxxxxx / +9665xxxxxxxx (a +20 number is accepted for testing only)
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function randomCode(n) {
  const buf = new Uint8Array(n);
  crypto.getRandomValues(buf);
  let out = '';
  for (let i = 0; i < n; i++) out += CODE_ALPHABET[buf[i] % CODE_ALPHABET.length];
  return out;
}

function randomToken() {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  return Array.from(buf).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function orderTokenFromRequest(request) {
  const h = request.headers.get('x-order-token');
  if (h && h.trim()) return h.trim().slice(0, 80);
  const a = request.headers.get('authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(a.trim());
  return m ? m[1].trim().slice(0, 80) : '';
}

function maskPhone(p) {  const d = String(p || '').replace(/\D/g, '');
  if (d.length < 6) return '****';
  return d.slice(0, 2) + '******' + d.slice(-2);
}

async function existingOrder(DB, idemKey) {
  const prev = await DB.prepare('SELECT code FROM orders WHERE idem_key = ?').bind(idemKey).first();
  if (!prev) return null;
  const o = await DB.prepare(
    'SELECT o.*, b.name_ar AS branch_ar, b.name_en AS branch_en, b.whatsapp AS branch_whatsapp FROM orders o ' +
    'JOIN branches b ON b.id = o.branch_id WHERE o.code = ?'
  ).bind(prev.code).first();
  if (!o) return null;
  o.customer_phone = maskPhone(o.customer_phone);
  delete o.token;
  const items = await DB.prepare(
    'SELECT product_id, name_snapshot, price_snapshot, qty, line_total FROM order_items WHERE order_id = ? ORDER BY id'
  ).bind(o.id).all();
  return { status: 200, body: { ok: true, duplicate: true, order: o, items: items.results } };
}

async function createOrder(DB, body, { money, pad, customerId }) {
  const idem = String(body.idem || '').trim().slice(0, 64);
  if (idem) {
    const prev = await DB.prepare('SELECT code FROM orders WHERE idem_key = ?').bind(idem).first();
    if (prev) {
      const o = await DB.prepare(
        'SELECT o.*, b.name_ar AS branch_ar, b.name_en AS branch_en, b.whatsapp AS branch_whatsapp FROM orders o ' +
        'JOIN branches b ON b.id = o.branch_id WHERE o.code = ?'
      ).bind(prev.code).first();
      if (o) { o.customer_phone = maskPhone(o.customer_phone); }
      const items = await DB.prepare(
        'SELECT product_id, name_snapshot, price_snapshot, qty, line_total FROM order_items WHERE order_id = ? ORDER BY id'
      ).bind(o.id).all();
      return { status: 200, body: { ok: true, duplicate: true, order: o, items: items.results } };
    }
  }

  const errors = [];
  const name = String(body.name || '').trim().slice(0, 60);
  const phoneRaw = String(body.phone || '').replace(/[\s\-()]/g, '');
  // Only the documented values are accepted; anything else is a 400, never silently coerced.
  const ALLOWED_MODE = ['delivery', 'pickup'];
  const ALLOWED_PAY = ['cod', 'transfer'];
  const modeRaw = body.mode === undefined || body.mode === null || body.mode === '' ? 'pickup' : String(body.mode);
  const payRaw = body.pay === undefined || body.pay === null || body.pay === '' ? 'cod' : String(body.pay);
  if (!ALLOWED_MODE.includes(modeRaw)) {
    return { status: 400, body: { error: 'unsupported mode', code: 'bad_mode', field: 'mode', allowed: ALLOWED_MODE } };
  }
  if (!ALLOWED_PAY.includes(payRaw)) {
    return { status: 400, body: { error: 'unsupported payment method', code: 'bad_pay', field: 'pay', allowed: ALLOWED_PAY } };
  }
  const mode = modeRaw;
  const pay = payRaw;
  const address = String(body.address || '').trim().slice(0, 240);
  const notes = String(body.note || '').trim().slice(0, 300);
  const branchId = parseInt(body.branch, 10) || 0;

  if (name.length < 2) errors.push('name');
  if (!PHONE_RE.test(phoneRaw)) errors.push('phone');
  if (mode === 'delivery' && address.length < 10) errors.push('address');

  const branch = branchId ? await DB.prepare('SELECT id, code, name_ar, name_en, whatsapp FROM branches WHERE id = ? AND active = 1').bind(branchId).first() : null;
  if (!branch) errors.push('branch');

  const parsedItems = normItems(body.items);
  const items = parsedItems.items;
  if (parsedItems.bad.length) return { status: 400, body: { error: 'bad quantity', code: 'bad_qty', fields: ['qty'], message: 'quantity must be a whole number from 1 to 99' } };
  if (!items.length) errors.push('items');
  if (errors.length) return { status: 400, body: { error: 'validation', code: 'validation', fields: errors } };

  const r = await priceCart(DB, branchId, items);
  if (r.rx.length) return { status: 409, body: { error: 'rx', code: 'rx_blocked', rx: r.rx } };
  if (r.missing.length) return { status: 409, body: { error: 'unavailable', code: 'unavailable', missing: r.missing, lines: r.lines, total: r.total } };
  if (r.lines.some((l) => l.price_changed)) {
    return { status: 409, body: { error: 'price changed', code: 'price_changed', lines: r.lines, total: r.total } };
  }

  const phone = phoneRaw.replace(/^\+?966/, '0').replace(/^5(\d{8})$/, '05$1');
  // Readable but unguessable: branch prefix + 6 random characters (no running sequence to enumerate).
  let code = '';
  for (let attempt = 0; attempt < 5; attempt++) {
    code = (branch.code || 'SD') + '-' + randomCode(6);
    const clash = await DB.prepare('SELECT 1 AS x FROM orders WHERE code = ?').bind(code).first();
    if (!clash) break;
  }
  const orderToken = randomToken();

  let ins;
  try {
    ins = await DB.prepare(
      'INSERT INTO orders(code, branch_id, status, payment_method, mode, subtotal, vat, delivery_fee, total, ' +
      'customer_name, customer_phone, notes, address_json, idem_key, token, customer_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
    ).bind(code, branchId, 'new', pay, mode, r.subtotal, r.vat, 0, r.total, name, phone, notes || null,
           mode === 'delivery' ? JSON.stringify({ text: address }) : null, idem || null, orderToken, customerId || null).run();
  } catch (e) {
    // Two clicks (or a retry) racing on the same idempotency key: the unique index rejects the loser,
    // so hand back the order that already exists instead of creating a second one.
    if (/UNIQUE/i.test(String((e && e.message) || e)) && idem) {
      const again = await existingOrder(DB, idem);
      if (again) return again;
    }
    throw e;
  }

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

  // Notifications: one row for the branch dashboard, one email row queued for the branch inbox.
  const itemCount = r.lines.reduce((n, l) => n + l.q, 0);
  const summary = (mode === 'delivery' ? 'توصيل' : 'استلام من الفرع') + ' · ' + itemCount + ' صنف · ' + r.total.toFixed(2) + ' ر.س';
  const note = name + ' · ' + summary;
  stmts.push(DB.prepare(
    'INSERT INTO notifications (channel, audience, subject, body, order_id, sent_at) VALUES (?,?,?,?,?,datetime(\'now\'))'
  ).bind('dashboard', 'branch:' + branchId, 'طلب جديد ' + code, note, orderId));
  let notifyEmail = '';
  try {
    const row = await DB.prepare("SELECT value FROM settings WHERE key = 'notify_email'").first();
    notifyEmail = (row && row.value) || '';
  } catch (e) { notifyEmail = ''; }
  stmts.push(DB.prepare(
    'INSERT INTO notifications (channel, audience, subject, body, order_id, sent_at) VALUES (?,?,?,?,?,NULL)'
  ).bind('email', notifyEmail || ('branch:' + branchId), 'طلب جديد ' + code, note, orderId));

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

  if (order) order.customer_phone = maskPhone(order.customer_phone);

  return {
    status: 201,
    body: {
      ok: true,
      order_token: orderToken,
      order,
      items: r.lines.map((l) => ({ product_id: l.id, name_snapshot: l.name, price_snapshot: l.price, qty: l.q, line_total: l.line }))
    }
  };
}
