// Al-Baida read-only API (Cloudflare Pages Functions + D1)
// Routes: GET /api/products, /api/product/:id, /api/categories, /api/branches
export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
  const DB = env.DB;

  const json = (obj, status = 200) =>
    new Response(JSON.stringify(obj), {
      status,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=60',
        'access-control-allow-origin': '*'
      }
    });

  if (request.method !== 'GET') return json({ error: 'method not allowed' }, 405);
  if (!DB) return json({ error: 'DB binding missing' }, 500);

  try {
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
      return json({ count: total.n, page, size, products: rows.results });
    }

    if (path.startsWith('product/')) {
      const id = decodeURIComponent(path.slice('product/'.length));
      const row = await DB.prepare(
        'SELECT p.*, c.name_ar AS cat_name_ar, c.name_en AS cat_name_en FROM products p ' +
        'LEFT JOIN categories c ON c.slug = p.cat_slug WHERE p.id = ?'
      ).bind(id).first();
      if (!row) return json({ error: 'not found' }, 404);
      return json({ product: row });
    }

    if (path === 'categories') {
      const rows = await DB.prepare(
        'SELECT c.slug, c.name_ar, c.name_en, count(p.id) AS n FROM categories c ' +
        'LEFT JOIN products p ON p.cat_slug = c.slug GROUP BY c.slug ORDER BY n DESC'
      ).all();
      return json({ categories: rows.results });
    }

    if (path === 'branches') {
      const rows = await DB.prepare('SELECT id, name_ar, name_en, phone, whatsapp, address_ar, lat, lng, hours_ar FROM branches WHERE active = 1 ORDER BY id').all();
      return json({ branches: rows.results });
    }

    return json({ error: 'not found', path }, 404);
  } catch (e) {
    return json({ error: String(e && e.message || e) }, 500);
  }
}
