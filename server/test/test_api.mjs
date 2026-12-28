// End-to-end test against the local server (AI in mock mode, Open Food Facts replaced by a fake on port 8799):
//   npm run db:local   (first time)
//   npm run dev        (.dev.vars: AI_MOCK=1, AI_PER_USER=5, OFF_URL=http://127.0.0.1:8799)
//   node test/test_api.mjs
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs';

const API = process.env.API || 'http://127.0.0.1:8788';
const ORIGIN = 'http://127.0.0.1:5174';
const DB_ID = (fs.readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8').match(/database_id\s*=\s*"([^"]+)"/) || [])[1];
let passed = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); passed++; console.log('  ✓', msg); };
const rnd = () => crypto.randomBytes(4).toString('hex');
const newKey = () => crypto.randomBytes(32).toString('base64url');

async function call(path, body, token, origin = ORIGIN) {
  const r = await fetch(API + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const j = await r.json();
  return { ...j, status: r.status, cors: r.headers.get('access-control-allow-origin') };
}
async function sql(q, params = []) {
  const r = await fetch(`${API}/cdn-cgi/local/explorer/api/d1/database/${DB_ID}/raw`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sql: q, params }) });
  const j = await r.json();
  if (!j.success) throw new Error(JSON.stringify(j.errors));
  const { columns, rows } = j.result[0].results;
  return rows.map(row => Object.fromEntries(columns.map((c, i) => [c, row[i]])));
}

// fake Open Food Facts
let offHits = 0;
const off = http.createServer((req, res) => {
  offHits++;
  const code = (req.url.match(/product\/(\d+)\.json/) || [])[1];
  res.setHeader('Content-Type', 'application/json');
  if (code === '8850000000017') {
    res.end(JSON.stringify({ status: 1, product: { product_name: 'Test Crackers', product_name_th: 'ข้าวเกรียบทดสอบ', brands: 'TestBrand,Other', serving_size: '30 g', serving_quantity: 30,
      nutriments: { 'energy-kcal_100g': 500, proteins_100g: 6, carbohydrates_100g: 60, fat_100g: 25, sugars_100g: 5, sodium_100g: 0.7 } } }));
  } else if (code === '0000000000017') {
    res.end(JSON.stringify({ status: 1, product: { product_name: 'Kilojoule only', nutriments: { energy_100g: 1046 } } }));
  } else { res.statusCode = 404; res.end(JSON.stringify({ status: 0 })); }
}).listen(8799, '127.0.0.1');

try {
  console.log('health / CORS / config');
  let r = await call('/api/health');
  ok(r.ok && r.app === 'fitnie' && r.cors === ORIGIN, 'health ok, CORS echoes an allowed origin');
  ok((await call('/api/health', undefined, null, 'https://localhost')).cors === 'https://localhost', 'Android app origin (https://localhost) allowed');
  ok((await call('/api/health', undefined, null, 'https://evil.example')).cors === null, 'foreign origin gets no CORS header');
  r = await call('/api/config');
  ok(r.ai === true && r.model === 'claude-opus-5-6', 'config: AI ready (mock), model claude-opus-5-6');

  console.log('accounts');
  const user = 'fit_' + rnd(), key = newKey();
  r = await call('/api/signup', { username: user, key, device: 'Phone', tz: 'Asia/Bangkok' });
  ok(r.status === 200 && r.token && r.user.username === user, 'signup');
  const tA = r.token;
  ok((await call('/api/signup', { username: user.toUpperCase(), key: newKey() })).status === 409, 'username taken (any case)');
  ok((await call('/api/signup', { username: 'x' + rnd(), key: 'password' })).status === 400, 'raw password rejected');
  ok((await call('/api/login', { username: user, key: newKey() })).status === 401, 'wrong key → 401');
  r = await call('/api/login', { username: ' ' + user.toUpperCase(), key, device: 'PC' });
  ok(r.status === 200 && r.token !== tA, 'login gives a second session');
  const tB = r.token;
  ok((await call('/api/sync', { cursor: 0, changes: [] })).status === 401, 'sync without token → 401');

  console.log('sync');
  const now = Date.now();
  const profile = { id: 'profile', type: 'profile', name: 'ทดสอบ', sex: 'm', birthYear: 2004, height: 177, goal: 'lose', updatedAt: now };
  const food = { id: 'f_' + rnd(), type: 'food', date: '2026-12-27', meal: 'l', name: 'ข้าวมันไก่', kcal: 596, p: 23, c: 70, f: 25, updatedAt: now };
  r = await call('/api/sync', { cursor: 0, changes: [profile, food], tz: 'Asia/Bangkok' }, tA);
  ok(r.status === 200 && r.docs.length === 2 && r.cursor === 2, 'device A uploads profile + food (seq 1–2)');
  r = await call('/api/sync', { cursor: 0, changes: [] }, tB);
  ok(r.docs.some(d => d.name === 'ข้าวมันไก่') && r.docs.some(d => d.id === 'profile'), 'device B downloads them');
  r = await call('/api/sync', { cursor: 2, changes: [{ ...food, kcal: 1, updatedAt: now - 5 }] }, tB);
  const stored = (await call('/api/sync', { cursor: 0, changes: [] }, tA)).docs.find(d => d.id === food.id);
  ok(stored.kcal === 596, 'older write does not overwrite a newer one');
  ok((await call('/api/sync', { cursor: 0, changes: [{ id: 'x', type: 'nope', updatedAt: now }] }, tA)).status === 400, 'unknown doc type → 400');
  ok((await call('/api/sync', { cursor: 0, changes: [{ id: 'big', type: 'food', blob: 'x'.repeat(70000), updatedAt: now }] }, tA)).status === 413, 'doc over 64 KB → 413');
  r = await call('/api/sync', { cursor: 0, changes: [{ id: food.id, type: 'food', deleted: true, updatedAt: now + 10 }] }, tA);
  ok((await call('/api/sync', { cursor: r.cursor - 1, changes: [] }, tB)).docs.some(d => d.id === food.id && d.deleted), 'deletion arrives as a tombstone');

  console.log('AI (mock mode)');
  r = await call('/api/ai/food', { text: 'ข้าวกะเพราหมูสับไข่ดาว' }, tA);
  ok(r.status === 200 && r.kind === 'text' && r.result.is_food && r.result.items.length === 3, 'typed meal → 3 items');
  ok(r.result.items.every(it => Number.isInteger(it.kcal) && typeof it.protein === 'number'), 'numbers tidied (kcal integer)');
  ok(r.used === 1 && r.limit === 5, 'usage counted (1 of 5)');
  const fakeJpeg = Buffer.alloc(600, 7).toString('base64');
  r = await call('/api/ai/food', { image: 'data:image/jpeg;base64,' + fakeJpeg, mediaType: 'image/jpeg', hint: 'ไม่กินหนัง' }, tA);
  ok(r.status === 200 && r.kind === 'photo' && r.result.notes.includes('ไม่กินหนัง'), 'photo + hint → analysed (hint passed through)');
  r = await call('/api/ai/label', { image: fakeJpeg, mediaType: 'image/jpeg' }, tA);
  ok(r.status === 200 && r.result.is_label && r.result.per_serving.kcal === 150, 'nutrition label read');
  ok((await call('/api/ai/food', { image: 'abc', mediaType: 'image/jpeg' }, tA)).status === 400, 'broken image → 400');
  ok((await call('/api/ai/food', { image: fakeJpeg, mediaType: 'image/gif' }, tA)).status === 400, 'unsupported image type → 400');
  ok((await call('/api/ai/food', { text: '' }, tA)).status === 400, 'empty text → 400 (not counted)');
  await call('/api/ai/food', { text: 'ส้มตำ' }, tA);
  await call('/api/ai/food', { text: 'ชาเย็น' }, tA);
  r = await call('/api/ai/food', { text: 'เกินโควตา' }, tA);
  ok(r.status === 429 && r.error === 'daily ai limit', '6th call of the day → 429 daily limit');
  r = await call('/api/ai/quota', {}, tA);
  ok(r.used === 5 && r.limit === 5 && r.ready, 'quota endpoint: 5 / 5');
  const usage = await sql('SELECT n, in_tok, out_tok FROM ai_usage WHERE user_id = (SELECT id FROM users WHERE username = ?)', [user]);
  ok(usage.length === 1 && usage[0].n === 5 && usage[0].in_tok === 6000 && usage[0].out_tok === 1500, 'tokens recorded for the cost estimate');
  r = await call('/api/me', {}, tA);
  ok(r.devices.length === 2 && r.ai.used === 5, '/me: devices + AI usage');

  console.log('barcodes');
  r = await call('/api/food/barcode', { code: '8850000000017' }, tA);
  ok(r.found && r.product.name === 'ข้าวเกรียบทดสอบ' && r.product.brand === 'TestBrand', 'Open Food Facts product found (Thai name preferred)');
  ok(r.product.kcal === 150 && r.product.protein === 1.8 && r.product.sodium === 210 && r.product.serving_g === 30, 'per-100 g values scaled to the 30 g serving');
  const hits = offHits;
  r = await call('/api/food/barcode', { code: '8850000000017' }, tB);
  ok(r.found && offHits === hits, 'second lookup served from our table (no OFF call)');
  r = await call('/api/food/barcode', { code: 'https://id.gs1.org/01/08850000000017' }, tA);
  ok(r.found && r.product.code === '8850000000017', 'GS1 Digital Link QR → same product');
  r = await call('/api/food/barcode', { code: '0000000000017' }, tA);
  ok(r.found && r.product.kcal === 250 && r.product.serving_g === 100, 'kJ-only product converted to kcal per 100 g');
  r = await call('/api/food/barcode', { code: '8851234567890' }, tA);
  ok(!r.found, 'unknown barcode → not found');
  const h2 = offHits;
  await call('/api/food/barcode', { code: '8851234567890' }, tA);
  ok(offHits === h2, '"not found" is remembered (no repeated OFF call)');
  r = await call('/api/food/product', { code: '8851234567890', name: 'นมเปรี้ยวทดสอบ', serving: '1 ขวด (180 มล.)', serving_g: 180, kcal: 120, protein: 2, carb: 24, fat: 1.5, source: 'ai' }, tA);
  ok(r.ok && r.product.source === 'ai', 'product added from a label photo');
  r = await call('/api/food/barcode', { code: '8851234567890' }, tB);
  ok(r.found && r.product.name === 'นมเปรี้ยวทดสอบ', '…and everyone finds it now');
  ok((await call('/api/food/barcode', { code: 'abc' }, tA)).status === 400, 'garbage barcode → 400');

  console.log('account');
  r = await call('/api/account/update', { key: newKey(), newUsername: user, newKey: newKey() }, tA);
  ok(r.status === 403, 'wrong current password → 403 (keeps the session)');
  const k2 = newKey();
  r = await call('/api/account/update', { key, newUsername: user, newKey: k2 }, tA);
  ok(r.ok && (await call('/api/sync', { cursor: 0, changes: [] }, tB)).status === 401, 'password changed, other device logged out');
  r = await call('/api/account/delete', { key: k2 }, tA);
  ok(r.ok && (await call('/api/login', { username: user, key: k2 })).status === 401, 'account deleted');
  ok((await sql('SELECT COUNT(*) AS n FROM docs WHERE user_id NOT IN (SELECT id FROM users)'))[0].n === 0, 'no orphaned docs');
} finally {
  off.close();
}
console.log(`\nAPI test: ${passed} checks passed`);
