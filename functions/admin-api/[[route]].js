// Al-Baida admin API (Cloudflare Pages Functions + D1)
// All routes live under /admin-api and require a staff session cookie.
// Unauthenticated or unauthorised requests get 404 with no data, never 403.
export async function onRequest(context) {
  const { request, env } = context;
  let url;
  try { url = new URL(request.url); }
  catch (e) { return out({ error: 'bad request url' }, 400); }

  const path = url.pathname.replace(/^\/admin-api\/?/, '').replace(/\/$/, '');
  const DB = env.DB;
  const method = request.method;
  if (!DB) return out({ error: 'DB binding missing' }, 500);

  try {
    if (path === 'csrf') {
      const token = randomId(24);
      return out({ ok: true }, 200, { 'set-cookie': 'ab_xsrf=' + token + '; Path=/; Secure; SameSite=Lax; Max-Age=86400' });
    }
    if (path === 'login' && method === 'POST') return await login(DB, request, url);
    if (path === 'logout' && method === 'POST') return await logout(DB, request);

    const staff = await currentStaff(DB, request);
    if (!staff) {
      // The dashboard asks /me before anyone signs in; answer plainly instead of logging a 404.
      if (path === 'me') return out({ staff: null });
      return out({ error: 'not found' }, 404);
    }

    // Double-submit CSRF: every state change from the dashboard carries the cookie value in a header.
    if (method !== 'GET') {
      const c = cookieValue(request, 'ab_xsrf');
      const h = (request.headers.get('x-csrf-token') || '').trim();
      if (!c || !h || c !== h || c.length < 24) return out({ error: 'missing or bad csrf token', code: 'csrf' }, 403);
    }

    if (path === 'me') return out({ staff: publicStaff(staff) });
    if (path === 'branches') return await listBranches(DB, staff);
    if (path === 'notifications') return await listNotifications(DB, staff);
    if (path === 'notifications/read' && method === 'POST') return await markNotifications(DB, staff, request);
    if (path === 'orders') return await listOrders(DB, staff, url);
    if (path.startsWith('order-status/') && method === 'POST') return await setStatus(DB, staff, path.slice(13), request);
    if (path.startsWith('order/')) return await orderDetail(DB, staff, path.slice(6));
    if (path === 'inventory' && method === 'POST') return await setInventory(DB, staff, request);
    if (path === 'inventory') return await listInventory(DB, staff, url);

    return out({ error: 'not found' }, 404);
  } catch (e) {
    return out({ error: 'server error' }, 500);
  }
}

function out(obj, status = 200, extra) {
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'same-origin'
  };
  if (extra) Object.assign(headers, extra);
  const h = new Headers();
  Object.keys(headers).forEach((k) => {
    const v = headers[k];
    if (Array.isArray(v)) v.forEach((one) => h.append(k, one));
    else h.set(k, v);
  });
  return new Response(JSON.stringify(obj), { status, headers: h });
}

// ---------- crypto ----------
const enc = new TextEncoder();
function b64(buf) { return btoa(String.fromCharCode(...new Uint8Array(buf))); }
function unb64(s) { return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); }

async function hashPassword(password, saltB64) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  return { hash: b64(bits), salt: b64(salt) };
}

function randomId(bytes) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(b).map((x) => x.toString(16).padStart(2, '0')).join('');
}

function cookies(request) {
  const raw = request.headers.get('cookie') || '';
  const out = {};
  raw.split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}

function cookieValue(request, name) {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}

const COOKIE = 'ab_admin';
const SESSION_HOURS = 8;

async function ensureSchema(DB) {
  try { await DB.prepare('ALTER TABLE staff ADD COLUMN password_hash TEXT').run(); } catch (e) {}
  try { await DB.prepare('ALTER TABLE staff ADD COLUMN password_salt TEXT').run(); } catch (e) {}
  try {
    await DB.prepare('CREATE TABLE IF NOT EXISTS staff_sessions (id TEXT PRIMARY KEY, staff_id INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime(\'now\')), expires_at TEXT NOT NULL, ip TEXT)').run();
  } catch (e) {}
  try {
    await DB.prepare('CREATE TABLE IF NOT EXISTS login_hits (k TEXT NOT NULL, ts TEXT NOT NULL)').run();
  } catch (e) {}
}

// ---------- sessions ----------
async function currentStaff(DB, request) {
  const id = cookies(request)[COOKIE];
  if (!id) return null;
  const row = await DB.prepare(
    'SELECT s.id AS session_id, s.expires_at, st.* FROM staff_sessions s JOIN staff st ON st.id = s.staff_id ' +
    'WHERE s.id = ? AND s.expires_at > datetime(\'now\') AND st.active = 1'
  ).bind(id).first();
  return row || null;
}

function publicStaff(s) {
  return { id: s.id, name: s.name, role: s.role, branch_id: s.branch_id, email: s.email };
}

async function login(DB, request, url) {
  await ensureSchema(DB);
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const body = await request.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
  const password = String(body.password || '');
  if (!email || !password) return out({ error: 'missing credentials' }, 400);

  const hits = await DB.prepare(
    "SELECT count(*) AS n FROM login_hits WHERE k = ? AND ts >= datetime('now','-10 minutes')"
  ).bind('login:' + ip).first();
  if ((hits && hits.n) >= 10) {
    return out({ error: 'too many attempts', message: 'Too many sign-in attempts. Try again in a few minutes.' }, 429, { 'retry-after': '600' });
  }
  await DB.batch([
    DB.prepare("INSERT INTO login_hits (k, ts) VALUES (?, datetime('now'))").bind('login:' + ip),
    DB.prepare("DELETE FROM login_hits WHERE ts < datetime('now', '-1 day')")
  ]);

  const staff = await DB.prepare('SELECT * FROM staff WHERE lower(email) = ? AND active = 1').bind(email).first();
  if (!staff || !staff.password_hash) return out({ error: 'not found' }, 404);

  const calc = await hashPassword(password, staff.password_salt);
  if (calc.hash !== staff.password_hash) return out({ error: 'not found' }, 404);

  const sid = randomId(32);
  await DB.prepare(
    "INSERT INTO staff_sessions (id, staff_id, expires_at, ip) VALUES (?, ?, datetime('now','+" + SESSION_HOURS + " hours'), ?)"
  ).bind(sid, staff.id, ip).run();
  await DB.prepare("DELETE FROM staff_sessions WHERE expires_at < datetime('now')").run();

  return out({ ok: true, staff: publicStaff(staff) }, 200, {
    'set-cookie': [
      COOKIE + '=' + sid + '; Path=/admin-api; HttpOnly; Secure; SameSite=Lax; Max-Age=' + SESSION_HOURS * 3600,
      COOKIE + '=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'
    ]
  });
}

async function logout(DB, request) {
  const id = cookies(request)[COOKIE];
  if (id) {
    try {
      const row = await DB.prepare('SELECT staff_id FROM staff_sessions WHERE id = ?').bind(id).first();
      if (row) await DB.prepare('DELETE FROM staff_sessions WHERE staff_id = ?').bind(row.staff_id).run();
      else await DB.prepare('DELETE FROM staff_sessions WHERE id = ?').bind(id).run();
    } catch (e) {}
  }
  return out({ ok: true }, 200, {
    'set-cookie': [
      COOKIE + '=; Path=/admin-api; HttpOnly; Secure; SameSite=Lax; Max-Age=0',
      COOKIE + '=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'
    ]
  });
}

// ---------- scope ----------
function scopeBranch(staff) {
  return staff.role === 'company_admin' ? null : staff.branch_id;
}
function maskPhone(p) {
  const d = String(p || '').replace(/\D/g, '');
  if (d.length < 6) return '****';
  return d.slice(0, 2) + '******' + d.slice(-2);
}
function canSeeFullPhone(staff, order) {
  return staff.role === 'branch_manager' && Number(staff.branch_id) === Number(order.branch_id);
}

async function ensureNotify(DB) {
  try { await DB.prepare('ALTER TABLE notifications ADD COLUMN read_at TEXT').run(); } catch (e) {}
}

async function listNotifications(DB, staff) {
  await ensureNotify(DB);
  const scope = scopeBranch(staff);
  const where = ["n.channel = 'dashboard'"];
  const args = [];
  if (scope) { where.push('o.branch_id = ?'); args.push(scope); }
  const rows = await DB.prepare(
    'SELECT n.id, n.subject, n.body, n.created_at, n.read_at, o.code AS order_code, o.status AS order_status, ' +
    'o.branch_id, b.name_ar AS branch_ar, b.whatsapp AS branch_whatsapp, o.total, o.mode ' +
    'FROM notifications n LEFT JOIN orders o ON o.id = n.order_id LEFT JOIN branches b ON b.id = o.branch_id ' +
    'WHERE ' + where.join(' AND ') + ' ORDER BY n.id DESC LIMIT 50'
  ).bind(...args).all();
  const items = rows.results.map((n) => ({
    id: n.id, subject: n.subject, body: n.body, created_at: n.created_at,
    read: n.read_at ? 1 : 0, order_code: n.order_code, order_status: n.order_status,
    branch_id: n.branch_id, branch_ar: n.branch_ar, whatsapp: n.branch_whatsapp,
    total: n.total, mode: n.mode
  }));
  const unread = items.filter((x) => !x.read).length;
  let pendingEmail = 0;
  try {
    const q = await DB.prepare(
      "SELECT count(*) AS n FROM notifications n LEFT JOIN orders o ON o.id = n.order_id " +
      "WHERE n.channel = 'email' AND n.sent_at IS NULL" + (scope ? ' AND o.branch_id = ?' : '')
    ).bind(...(scope ? [scope] : [])).first();
    pendingEmail = (q && q.n) || 0;
  } catch (e) { pendingEmail = 0; }
  return out({ unread, items, pending_email: pendingEmail });
}

async function markNotifications(DB, staff, request) {
  await ensureNotify(DB);
  const scope = scopeBranch(staff);
  const body = await request.json().catch(() => ({}));
  const id = parseInt(body.id, 10) || 0;
  if (id) {
    const upd = await DB.prepare(
      "UPDATE notifications SET read_at = datetime('now') WHERE id = ? AND channel = 'dashboard'"
    ).bind(id).run();
    if (!upd.meta || upd.meta.changes !== 1) return out({ error: 'not found' }, 404);
    return out({ ok: true });
  }
  if (scope) {
    await DB.prepare(
      "UPDATE notifications SET read_at = datetime('now') WHERE channel = 'dashboard' AND read_at IS NULL " +
      "AND order_id IN (SELECT id FROM orders WHERE branch_id = ?)"
    ).bind(scope).run();
  } else {
    await DB.prepare(
      "UPDATE notifications SET read_at = datetime('now') WHERE channel = 'dashboard' AND read_at IS NULL"
    ).run();
  }
  return out({ ok: true });
}

async function listBranches(DB, staff) {
  const scope = scopeBranch(staff);
  const rows = await DB.prepare('SELECT id, code, name_ar, name_en FROM branches WHERE active = 1 ORDER BY id').all();
  const list = rows.results.filter((b) => !scope || Number(b.id) === Number(scope));
  return out({ branches: list });
}

// ---------- orders ----------
async function listOrders(DB, staff, url) {
  const scope = scopeBranch(staff);
  const branch = parseInt(url.searchParams.get('branch') || '0', 10);
  const status = url.searchParams.get('status') || '';
  const q = (url.searchParams.get('q') || '').trim().slice(0, 40);
  const where = [];
  const args = [];
  if (scope) { where.push('o.branch_id = ?'); args.push(scope); }
  if (branch && (!scope || branch === scope)) { where.push('o.branch_id = ?'); args.push(branch); }
  if (status && /^(new|confirmed|ready|delivered|cancelled)$/.test(status)) { where.push('o.status = ?'); args.push(status); }
  if (q) {
    const digits = q.replace(/\D/g, '');
    if (digits.length >= 4) { where.push('(o.code LIKE ? OR o.customer_phone LIKE ?)'); args.push('%' + q.toUpperCase() + '%', '%' + digits + '%'); }
    else { where.push('o.code LIKE ?'); args.push('%' + q.toUpperCase() + '%'); }
  }
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const rows = await DB.prepare(
    'SELECT o.id, o.code, o.status, o.mode, o.payment_method, o.total, o.created_at, o.customer_name, o.customer_phone, ' +
    'o.branch_id, b.name_ar AS branch_ar, b.name_en AS branch_en ' +
    'FROM orders o JOIN branches b ON b.id = o.branch_id' + w + ' ORDER BY o.id DESC LIMIT 100'
  ).bind(...args).all();
  const orders = rows.results.map((o) => ({
    id: o.id, code: o.code, status: o.status, mode: o.mode, payment: o.payment_method, total: o.total,
    created_at: o.created_at, branch_id: o.branch_id, branch_ar: o.branch_ar, branch_en: o.branch_en,
    customer_name: o.customer_name,
    customer_phone: canSeeFullPhone(staff, o) ? o.customer_phone : maskPhone(o.customer_phone)
  }));
  return out({ orders, count: orders.length });
}

async function orderDetail(DB, staff, codeRaw) {
  const code = decodeURIComponent(codeRaw);
  const scope = scopeBranch(staff);
  const o = await DB.prepare(
    'SELECT o.*, b.name_ar AS branch_ar, b.name_en AS branch_en FROM orders o JOIN branches b ON b.id = o.branch_id WHERE o.code = ?'
  ).bind(code).first();
  if (!o) return out({ error: 'not found' }, 404);
  if (scope && Number(o.branch_id) !== Number(scope)) return out({ error: 'not found' }, 404);
  const items = await DB.prepare(
    'SELECT product_id, name_snapshot, price_snapshot, qty, line_total FROM order_items WHERE order_id = ? ORDER BY id'
  ).bind(o.id).all();
  const history = await DB.prepare(
    'SELECT from_status, to_status, by_user, note, at FROM order_status_history WHERE order_id = ? ORDER BY id'
  ).bind(o.id).all();
  return out({
    order: {
      code: o.code, status: o.status, mode: o.mode, payment: o.payment_method,
      subtotal: o.subtotal, vat: o.vat, delivery_fee: o.delivery_fee, total: o.total,
      created_at: o.created_at, branch_id: o.branch_id, branch_ar: o.branch_ar, branch_en: o.branch_en,
      customer_name: o.customer_name,
      customer_phone: canSeeFullPhone(staff, o) ? o.customer_phone : maskPhone(o.customer_phone),
      notes: o.notes, address: o.address_json ? (JSON.parse(o.address_json).text || '') : ''
    },
    items: items.results,
    history: history.results
  });
}

const FLOW = { new: ['confirmed', 'cancelled'], confirmed: ['ready', 'cancelled'], ready: ['delivered', 'cancelled'], delivered: [], cancelled: [] };

async function setStatus(DB, staff, codeRaw, request) {
  if (!['company_admin', 'branch_manager'].includes(staff.role)) return out({ error: 'not found' }, 404);
  const code = decodeURIComponent(codeRaw);
  const body = await request.json().catch(() => ({}));
  const to = String(body.status || '');
  const note = String(body.note || '').slice(0, 200);
  const scope = scopeBranch(staff);
  const o = await DB.prepare('SELECT id, status, branch_id FROM orders WHERE code = ?').bind(code).first();
  if (!o) return out({ error: 'not found' }, 404);
  if (scope && Number(o.branch_id) !== Number(scope)) return out({ error: 'not found' }, 404);
  if (!(FLOW[o.status] || []).includes(to)) return out({ error: 'bad transition', from: o.status, allowed: FLOW[o.status] || [] }, 400);
  await DB.batch([
    DB.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").bind(to, o.id),
    DB.prepare('INSERT INTO order_status_history (order_id, from_status, to_status, by_user, note) VALUES (?,?,?,?,?)')
      .bind(o.id, o.status, to, staff.name, note || null)
  ]);
  return out({ ok: true, status: to });
}

// ---------- inventory ----------
async function listInventory(DB, staff, url) {
  const scope = scopeBranch(staff);
  const branch = parseInt(url.searchParams.get('branch') || '0', 10);
  const q = (url.searchParams.get('q') || '').trim().slice(0, 40);
  const onlyLow = url.searchParams.get('low') === '1';
  const useBranch = scope || (branch || 0);
  const where = [];
  const args = [];
  if (useBranch) { where.push('i.branch_id = ?'); args.push(useBranch); }
  if (q) { where.push('(p.id LIKE ? OR p.name_ar LIKE ?)'); args.push('%' + q + '%', '%' + q + '%'); }
  if (onlyLow) where.push('i.tracked = 1 AND i.qty <= i.min_qty');
  const w = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const rows = await DB.prepare(
    'SELECT i.branch_id, i.product_id, i.qty, i.min_qty, i.tracked, p.name_ar FROM inventory i ' +
    'JOIN products p ON p.id = i.product_id' + w + ' ORDER BY i.tracked DESC, i.qty ASC, p.id LIMIT 200'
  ).bind(...args).all();
  return out({ rows: rows.results });
}

async function setInventory(DB, staff, request) {
  if (!['company_admin', 'branch_manager'].includes(staff.role)) return out({ error: 'not found' }, 404);
  try {
    await DB.prepare(
      'CREATE TABLE IF NOT EXISTS inventory_log (id INTEGER PRIMARY KEY AUTOINCREMENT, branch_id INTEGER NOT NULL, ' +
      "product_id TEXT NOT NULL, old_qty INTEGER, new_qty INTEGER, min_qty INTEGER, by_user TEXT, at TEXT NOT NULL DEFAULT (datetime('now')))"
    ).run();
  } catch (e) {}
  const body = await request.json().catch(() => ({}));
  const scope = scopeBranch(staff);
  const branchId = scope || parseInt(body.branch_id, 10);
  const productId = String(body.product_id || '').trim().slice(0, 20);
  const qty = parseInt(body.qty, 10);
  const minQty = body.min_qty === undefined ? null : parseInt(body.min_qty, 10);
  if (!branchId || !productId || !isFinite(qty) || qty < 0 || qty > 100000) return out({ error: 'bad input' }, 400);
  const before = await DB.prepare('SELECT qty FROM inventory WHERE branch_id = ? AND product_id = ?').bind(branchId, productId).first();
  const upd = await DB.prepare(
    "UPDATE inventory SET qty = ?, tracked = 1, min_qty = COALESCE(?, min_qty), updated_at = datetime('now') WHERE branch_id = ? AND product_id = ?"
  ).bind(qty, isFinite(minQty) ? minQty : null, branchId, productId).run();
  if (!upd.meta || upd.meta.changes !== 1) return out({ error: 'not found' }, 404);
  try {
    await DB.prepare(
      'INSERT INTO inventory_log (branch_id, product_id, old_qty, new_qty, min_qty, by_user) VALUES (?,?,?,?,?,?)'
    ).bind(branchId, productId, before ? before.qty : null, qty, isFinite(minQty) ? minQty : null, staff.name).run();
  } catch (e) {}
  return out({ ok: true, branch_id: branchId, product_id: productId, qty });
}
