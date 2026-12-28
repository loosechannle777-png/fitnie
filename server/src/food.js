// Barcode products: our shared table first, then Open Food Facts (free, open data). Results are cached in D1;
// "not found" is remembered for 3 days so we don't keep asking OFF for the same code.
const DAY = 864e5;
const OFF_FIELDS = 'product_name,product_name_th,product_name_en,generic_name,brands,serving_size,serving_quantity,nutriments,image_front_small_url';

// digits only (EAN-8/13, UPC-A/E, GTIN-14); a GS1 Digital Link QR (".../01/<gtin>") is also accepted
export function cleanCode(v) {
  let s = String(v || '').trim();
  const dl = s.match(/\/01\/(\d{8,14})/);
  if (dl) s = dl[1];
  s = s.replace(/\s+/g, '');
  if (!/^\d{6,14}$/.test(s)) return '';
  return s.length === 14 && s.startsWith('0') ? s.slice(1) : s;
}

const num = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; };
const r1 = v => Math.round(num(v) * 10) / 10;
const pub = r => ({ code: r.code, name: r.name, brand: r.brand, serving: r.serving, serving_g: r.serving_g, kcal: Math.round(r.kcal),
  protein: r1(r.protein), carb: r1(r.carb), fat: r1(r.fat), sugar: r1(r.sugar), sodium: Math.round(r.sodium), image: r.image, source: r.source });

export async function lookupBarcode(env, code) {
  const row = await env.DB.prepare('SELECT * FROM products WHERE code = ?').bind(code).first();
  if (row && row.source !== 'miss') return { found: true, product: pub(row) };
  if (row && Date.now() - row.updated < 3 * DAY) return { found: false };
  let p = null;
  try { p = await fromOFF(env, code); }
  catch (e) { console.error('off lookup', code, e && e.message); return { found: false, error: 'lookup failed' }; }
  if (!p) {
    await env.DB.prepare(`INSERT INTO products (code, source, updated) VALUES (?, 'miss', ?)
      ON CONFLICT(code) DO UPDATE SET updated = excluded.updated WHERE products.source = 'miss'`).bind(code, Date.now()).run();
    return { found: false };
  }
  await upsert(env, { ...p, code, source: 'off', added_by: null }, true);
  return { found: true, product: pub({ ...p, code, source: 'off' }) };
}

async function fromOFF(env, code) {
  const base = env.OFF_URL || 'https://world.openfoodfacts.org';
  const r = await fetch(`${base}/api/v2/product/${code}.json?fields=${OFF_FIELDS}`, {
    headers: { 'User-Agent': 'Fitnie/0.1 (personal fitness app)', Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('OFF HTTP ' + r.status);
  const j = await r.json();
  if (j.status !== 1 || !j.product) return null;
  const pr = j.product, n = pr.nutriments || {};
  const name = (pr.product_name_th || pr.product_name || pr.product_name_en || pr.generic_name || '').trim();
  const sq = num(pr.serving_quantity);
  // value per serving when OFF has it, else per 100 g scaled to the serving (or per 100 g when no serving size)
  const per = key => {
    const s = n[key + '_serving'];
    if (sq && s !== undefined && s !== '' && Number.isFinite(Number(s))) return num(s);
    const h = n[key + '_100g'];
    if (h !== undefined && h !== '' && Number.isFinite(Number(h))) return sq ? num(h) * sq / 100 : num(h);
    return 0;
  };
  let kcal = per('energy-kcal');
  if (!kcal) { const kj = per('energy'); if (kj) kcal = kj / 4.184; }
  if (!name && !kcal) return null;
  return {
    name: name.slice(0, 120), brand: String(pr.brands || '').split(',')[0].trim().slice(0, 60),
    serving: sq ? String(pr.serving_size || `${sq} g`).slice(0, 60) : '100 g', serving_g: sq || 100,
    kcal, protein: per('proteins'), carb: per('carbohydrates'), fat: per('fat'), sugar: per('sugars'),
    sodium: per('sodium') * 1000, image: String(pr.image_front_small_url || '').slice(0, 300),
  };
}

async function upsert(env, p, fromOff) {
  // a product someone typed in or read from a label is not overwritten by OFF data
  await env.DB.prepare(`INSERT INTO products (code, name, brand, serving, serving_g, kcal, protein, carb, fat, sugar, sodium, image, source, added_by, updated)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(code) DO UPDATE SET name = excluded.name, brand = excluded.brand, serving = excluded.serving, serving_g = excluded.serving_g,
      kcal = excluded.kcal, protein = excluded.protein, carb = excluded.carb, fat = excluded.fat, sugar = excluded.sugar, sodium = excluded.sodium,
      image = excluded.image, source = excluded.source, added_by = excluded.added_by, updated = excluded.updated
    WHERE ${fromOff ? "products.source = 'miss'" : '1'}`)
    .bind(p.code, p.name, p.brand, p.serving, num(p.serving_g), num(p.kcal), num(p.protein), num(p.carb), num(p.fat), num(p.sugar), num(p.sodium),
      p.image || '', p.source, p.added_by, Date.now()).run();
}

// someone adds / corrects a product (typed in, or read from a label photo by the AI)
export async function saveProduct(env, user, b) {
  const code = cleanCode(b.code);
  if (!code) return { ok: false, error: 'bad barcode' };
  const name = String(b.name || '').trim().slice(0, 120);
  const kcal = num(b.kcal);
  if (!name || kcal > 5000) return { ok: false, error: 'bad product' };
  const p = { code, name, brand: String(b.brand || '').trim().slice(0, 60), serving: String(b.serving || '').trim().slice(0, 60) || '1 หน่วย',
    serving_g: Math.min(num(b.serving_g), 5000), kcal, protein: Math.min(num(b.protein), 500), carb: Math.min(num(b.carb), 1000), fat: Math.min(num(b.fat), 500),
    sugar: Math.min(num(b.sugar), 1000), sodium: Math.min(num(b.sodium), 50000), image: '', source: b.source === 'ai' ? 'ai' : 'user', added_by: user.id };
  await upsert(env, p, false);
  return { ok: true, product: pub(p) };
}
