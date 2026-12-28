// UI test: open the built app (www/) in headless Chrome as a phone, go through every main feature against the
// local server, then log in from a second "device" and check the data synced.  Saves screenshots.
//   cd server && npm run dev        (AI_MOCK=1, OFF_URL=http://127.0.0.1:8799 in .dev.vars)
//   node tools/build.mjs && node tools/test_ui.mjs [outDir]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { launch, serve, sleep } from './chrome.mjs';
import { APP_URL, APK_URL } from '../src/js/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] || path.join(ROOT, '_work', 'shots'));
fs.mkdirSync(out, { recursive: true });
const API = process.env.API || 'http://127.0.0.1:8788';
const server = await serve(path.join(ROOT, 'www'), 5174);   // port 5174 = an allowed CORS origin
const base = `http://127.0.0.1:${server.port}/`;
const fails = [];
const check = (ok, msg) => { if (!ok) { fails.push(msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
const shot = (p, name, opts) => p.shot(path.join(out, name + '.png'), opts);

// EAN-13 with a valid check digit, random each run so the server's product cache never answers for us
const ean = prefix => { const d = (prefix + crypto.randomInt(1e9).toString().padStart(9, '0')).slice(0, 12); let s = 0; for (let i = 0; i < 12; i++) s += +d[i] * (i % 2 ? 3 : 1); return d + ((10 - s % 10) % 10); };
const FOUND = ean('885'), MISSING = ean('886');

// stand-in for Open Food Facts (the local server is started with OFF_URL pointing here)
const off = http.createServer((req, res) => {
  const code = (req.url.match(/product\/(\d+)\.json/) || [])[1];
  res.setHeader('Content-Type', 'application/json');
  if (code === FOUND) res.end(JSON.stringify({ status: 1, product: { product_name: 'Test Wafer', product_name_th: 'เวเฟอร์ทดสอบ', brands: 'Fitnie Foods', serving_size: '1 ซอง (36 g)',
    serving_quantity: 36, nutriments: { 'energy-kcal_100g': 520, proteins_100g: 6, carbohydrates_100g: 62, fat_100g: 27 } } }));
  else { res.statusCode = 404; res.end(JSON.stringify({ status: 0 })); }
}).listen(8799, '127.0.0.1');

try { const h = await (await fetch(API + '/api/health')).json(); if (!h.ok) throw 0; }
catch { console.log('local server not running on ' + API + ' (cd server && npm run dev)'); process.exit(2); }

// before any page script: point the app at the local server, no service worker, fake camera + GPS
const PRELUDE = `
localStorage.setItem('fitnie.api', ${JSON.stringify(API)});
localStorage.setItem('fitnie.nosw', '1');
(() => {
  // file input -> a generated "food photo"
  const click = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type !== 'file') return click.call(this);
    const c = document.createElement('canvas'); c.width = 640; c.height = 480;
    const g = c.getContext('2d'); g.fillStyle = '#f4e3c1'; g.fillRect(0, 0, 640, 480);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(320, 240, 200, 0, 7); g.fill();
    g.fillStyle = '#5a8f29'; g.beginPath(); g.arc(270, 220, 70, 0, 7); g.fill();
    g.fillStyle = '#c8742b'; g.beginPath(); g.arc(380, 270, 80, 0, 7); g.fill();
    c.toBlob(b => { const dt = new DataTransfer(); dt.items.add(new File([b], 'food.jpg', { type: 'image/jpeg' })); this.files = dt.files; this.dispatchEvent(new Event('change')); }, 'image/jpeg', 0.9);
  };
  // geolocation driven by the test: __gps.push(lat, lng, acc, t)
  const cbs = new Map(); let n = 0;
  window.__gps = { push: (lat, lng, acc = 5, t = Date.now()) => cbs.forEach(cb => cb({ coords: { latitude: lat, longitude: lng, accuracy: acc, altitude: 10, speed: null }, timestamp: t })), count: () => cbs.size };
  const geo = { watchPosition: cb => { cbs.set(++n, cb); return n; }, clearWatch: id => cbs.delete(id), getCurrentPosition: cb => cb({ coords: { latitude: 13.7563, longitude: 100.5018, accuracy: 8 }, timestamp: Date.now() }) };
  Object.defineProperty(navigator, 'geolocation', { get: () => geo });
  // share sheet -> remember what would have been shared
  Object.defineProperty(navigator, 'share', { configurable: true, value: async d => { window.__shared = d; } });
})();`;

async function newPhone(chrome, { width = 390, height = 844 } = {}) {
  const p = await chrome.page({ width, height, dpr: 2 });
  await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: PRELUDE });
  // hold the mouse on an element (finish button)
  p.hold = async (sel, ms) => {
    const b = await p.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    if (!b) throw new Error('no element ' + sel);
    await p.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: b.x, y: b.y, button: 'left', clickCount: 1 });
    await sleep(ms);
    await p.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', clickCount: 1 });
  };
  p.fill = async (sel, value) => { await p.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.focus(); e.value = ${JSON.stringify(String(value))}; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); })()`); };
  p.has = sel => p.ev(`!!document.querySelector(${JSON.stringify(sel)})`);
  p.waitFor = async (sel, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.has(sel)) return true; await sleep(150); } return false; };
  p.foods = () => p.ev(`window.__fitnie.store.all('food').length`);
  return p;
}
const closeSheets = p => p.ev(`document.querySelectorAll('.sheet-wrap').forEach(w => w.remove())`);
const user = 'ui_' + crypto.randomBytes(3).toString('hex'), pass = 'pass-' + crypto.randomBytes(4).toString('hex');

const chrome = await launch();
const p = await newPhone(chrome);
try {
  // ---------- first start + onboarding ----------
  await p.goto(base + 'index.html');
  await sleep(700);
  check(await p.has('.sheet [data-w="new"]'), 'welcome sheet on first start');
  check(await p.has('.sheet [data-w="login"]'), 'welcome offers login (server configured)');
  check(await p.ev(`(document.querySelector('.sheet [data-apk]') || {}).href`) === APK_URL, 'welcome links the Android APK (Android browser)');
  await shot(p, '01_welcome');
  await p.click('[data-w="new"]');
  check(await p.waitFor('.sheet [data-k="age"]'), 'profile wizard opens');
  await p.fill('[data-k="name"]', 'ต่อ'); await p.click('[data-sex="m"]');
  await p.fill('[data-k="age"]', 22); await p.fill('[data-k="height"]', 177); await p.fill('[data-k="weight"]', 93); await p.fill('[data-k="bodyFat"]', 25);
  await shot(p, '02_wizard_1');
  await p.click('[data-next]'); await sleep(300);
  await p.click('[data-act="move"]'); await p.click('[data-next]'); await sleep(300);
  await p.click('[data-goal="lose"]'); await sleep(200); await p.click('[data-rate="0.5"]'); await p.fill('[data-k="targetWeight"]', 70);
  await shot(p, '03_wizard_3');
  await p.click('[data-next]'); await sleep(400);
  await shot(p, '04_wizard_summary');
  await p.click('[data-next]'); await sleep(700);
  const prof = await p.ev(`window.__fitnie.store.get('profile')`);
  check(prof && prof.setup && prof.weight === 93 && prof.height === 177, 'profile saved (93 kg, 177 cm)');
  await shot(p, '05_today_empty');
  check(await p.has('.ring'), 'today ring drawn');

  // ---------- food: search ----------
  await p.click('[data-add="search"]');
  check(await p.waitFor('.add-sheet .results .res'), 'food search shows popular list');
  await p.fill('.add-sheet input[type=search]', 'กะเพรา'); await sleep(450);
  const hits = await p.ev(`[...document.querySelectorAll('.add-sheet .res b')].map(b => b.textContent)`);
  check(hits.length > 0 && hits.every(h => h.includes('กะเพรา')), `search "กะเพรา" -> ${hits.length} dishes`);
  await shot(p, '06_search');
  await p.click('.add-sheet [data-plus="0"]'); await sleep(400);
  check(await p.foods() === 1, 'plus button adds a dish');
  await p.click('.add-sheet .res[data-i="1"] .t'); await sleep(500);
  check(await p.has('.sheet [data-q="1.5"]'), 'portion picker opens');
  await p.click('.sheet [data-q="1.5"]'); await sleep(150);
  await shot(p, '07_portion');
  await p.click('.sheet [data-add]'); await sleep(600);
  check(await p.foods() === 2 && !(await p.has('.add-sheet')), 'portion 1.5 added, sheets closed');
  const qty = await p.ev(`window.__fitnie.store.all('food').map(f => f.qty).sort().join(',')`);
  check(qty === '1,1.5', 'quantities 1 and 1.5 saved');

  // ---------- quick add + water + weight ----------
  await p.click('[data-add="search"]'); await sleep(400);
  await p.click('[data-tab="quick"]'); await sleep(250);
  await p.fill('.add-sheet [data-f="name"]', 'ขนมงานวันเกิด'); await p.fill('.add-sheet [data-f="kcal"]', 320);
  await p.click('.add-sheet [data-ok]'); await sleep(500);
  check(await p.foods() === 3, 'quick add 320 kcal');
  await p.click('[data-water="250"]'); await sleep(150); await p.click('[data-water="250"]'); await sleep(300);
  check(await p.ev(`(window.__fitnie.store.all('water')[0] || {}).ml`) === 500, 'water 2 cups = 500 ml');
  await p.click('[data-act="weigh"]'); await sleep(400);
  await p.fill('.sheet [data-w]', '92.4'); await p.click('.sheet [data-ok]'); await sleep(500);
  check(await p.ev(`window.__fitnie.store.all('body').some(b => b.weight === 92.4)`), 'weigh-in 92.4 kg');

  // ---------- account (sign up) ----------
  await p.ev(`location.hash = '#/me'`); await sleep(600);
  await p.click('[data-account]');
  check(await p.waitFor('[data-auth] [name=u]'), 'login form');
  await sleep(300);
  await p.fill('[data-auth] [name=u]', user); await p.fill('[data-auth] [name=p]', pass);
  await shot(p, '08_signup');
  await p.click('[data-kind="signup"]');
  for (let i = 0; i < 40 && !(await p.ev(`!!window.__fitnie.sync.getSession()`)); i++) await sleep(250);
  check(await p.ev(`!!window.__fitnie.sync.getSession()`), 'signed up as ' + user);
  await closeSheets(p);
  await sleep(1500);

  // ---------- AI text (mock server) ----------
  await p.ev(`location.hash = '#/today'`); await sleep(400);
  await p.click('[data-add="search"]'); await sleep(400);
  await p.click('[data-tab="text"]');
  check(await p.waitFor('.add-sheet [data-t]'), 'AI text tab ready (logged in)');
  await p.click('.add-sheet [data-ex]'); await p.click('.add-sheet [data-go]');
  check(await p.waitFor('.add-sheet [data-save]', 15000), 'AI text -> review list');
  await shot(p, '09_ai_text_review');
  const nItems = await p.ev(`document.querySelectorAll('.add-sheet .ai-item').length`);
  await p.click('.add-sheet [data-save]'); await sleep(600);
  check(await p.ev(`window.__fitnie.store.all('food').filter(f => f.src === 'ai').length`) === nItems && nItems > 0, `AI items saved (${nItems})`);

  // ---------- AI photo ----------
  await p.click('[data-add="photo"]');
  check(await p.waitFor('.add-sheet [data-src="camera"]'), 'photo tab ready');
  await p.click('.add-sheet [data-src="camera"]');
  check(await p.waitFor('.add-sheet .photo-prev'), 'photo preview');
  await p.fill('.add-sheet [data-hint]', 'ข้าวครึ่งจาน');
  await p.click('.add-sheet [data-go]');
  check(await p.waitFor('.add-sheet [data-save]', 15000), 'AI photo -> review list');
  await shot(p, '10_ai_photo_review');
  await p.click('.add-sheet [data-save]'); await sleep(600);
  check(await p.ev(`window.__fitnie.store.all('food').some(f => f.thumb && f.thumb.startsWith('data:image'))`), 'photo thumb kept with the first item');

  // ---------- barcode (server -> fake OFF) ----------
  await p.click('[data-add="barcode"]'); await sleep(400);
  await p.fill('.add-sheet [data-code]', FOUND); await p.click('.add-sheet [data-find]');
  check(await p.waitFor('.sheet:not(.add-sheet) [data-add]', 8000), 'barcode found -> portion picker');
  const bname = await p.ev(`document.querySelector('.sheet:not(.add-sheet) h2').textContent`);
  check(bname === 'เวเฟอร์ทดสอบ', 'product name in Thai: ' + bname);
  await shot(p, '11_barcode_found');
  await p.click('.sheet:not(.add-sheet) [data-add]'); await sleep(600);
  const wafer = await p.ev(`window.__fitnie.store.all('food').find(f => f.code === ${JSON.stringify(FOUND)})`);
  check(wafer && Math.round(wafer.kcal) === 187, 'wafer 36 g = 187 kcal (520/100 g)');
  await p.click('[data-add="barcode"]'); await sleep(400);
  await p.fill('.add-sheet [data-code]', MISSING); await p.click('.add-sheet [data-find]');
  check(await p.waitFor('.add-sheet [data-manual]', 8000), 'unknown barcode -> offer label/manual');
  await p.click('.add-sheet [data-manual]'); await sleep(300);
  await p.fill('.add-sheet [data-f="name"]', 'นมเปรี้ยวทดสอบ'); await p.fill('.add-sheet [data-f="serving"]', '1 ขวด'); await p.fill('.add-sheet [data-f="kcal"]', 90);
  await p.fill('.add-sheet [data-f="protein"]', 2);
  await p.click('.add-sheet [data-ok]');
  check(await p.waitFor('.sheet:not(.add-sheet) [data-add]', 6000), 'manual product -> portion picker');
  await p.click('.sheet:not(.add-sheet) [data-add]'); await sleep(600);
  const tok = await p.ev(`window.__fitnie.sync.getSession().token`);
  let shared = {};
  for (let i = 0; i < 20 && !shared.found; i++) {   // shared in the background: give it a moment
    shared = await (await fetch(API + '/api/food/barcode', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok, Origin: base.slice(0, -1) }, body: JSON.stringify({ code: MISSING }) })).json();
    if (!shared.found) await sleep(500);
  }
  check(shared.found && shared.product.name === 'นมเปรี้ยวทดสอบ', 'manual product shared on the server for the next person');
  await closeSheets(p);
  await p.ev(`location.hash = '#/today'`); await sleep(600);
  await shot(p, '12_today_filled');
  await shot(p, '12b_today_full', { full: true });

  // ---------- manual activity ----------
  await p.ev(`location.hash = '#/acts'`); await sleep(500);
  await p.click('[data-manual]'); await sleep(400);
  await p.click('.sheet [data-sp="gym"]'); await p.fill('.sheet [data-min]', 60); await sleep(150);
  await p.click('.sheet [data-ok]'); await sleep(500);
  const gym = await p.ev(`window.__fitnie.store.all('act').find(a => a.sport === 'gym')`);
  check(gym && gym.kcal > 200 && gym.kcal < 500, 'gym 60 min saved with kcal ' + (gym && Math.round(gym.kcal)));

  // ---------- GPS run ----------
  await p.click('.rec-btn'); await sleep(1500);
  check(await p.has('.rec [data-go]'), 'recorder opens');
  check(await p.ev(`window.__gps.count()`) > 0, 'GPS watch started before the run (warm-up)');
  let t0 = Date.now(), lat = 13.7563, lng = 100.5018;
  for (let i = 0; i < 4; i++) { await p.ev(`__gps.push(${lat}, ${lng}, 6, ${t0 + i * 1000})`); await sleep(60); }
  await shot(p, '13_rec_ready');
  await p.click('.rec [data-go]'); await sleep(400);
  // ~1.3 km north-east at 3.6 m/s (4:38 /km), one fix per "second"
  const T = Date.now();
  for (let i = 1; i <= 360; i++) {
    lat += 0.0000235; lng += 0.0000215;
    await p.ev(`__gps.push(${lat.toFixed(7)}, ${lng.toFixed(7)}, 5, ${T + i * 1000})`);
    if (i % 60 === 0) await sleep(30);
  }
  await sleep(1300);
  const dist = await p.ev(`parseFloat(document.querySelector('.rec [data-dist]').textContent)`);
  check(dist >= 1.1 && dist <= 1.5, 'distance after the fake run: ' + dist + ' km');
  await shot(p, '14_rec_running');
  await p.click('.rec [data-pause]'); await sleep(300);
  check(await p.has('.rec [data-stop]'), 'paused -> finish button');
  await p.hold('.rec [data-stop]', 1200); await sleep(900);
  check(await p.has('.sheet [data-feel]'), 'hold finish -> summary sheet');
  await p.click('.sheet [data-feel="star_struck"]');
  await shot(p, '15_run_summary');
  await p.click('.sheet [data-ok]'); await sleep(1500);
  const run = await p.ev(`window.__fitnie.store.all('act').find(a => a.sport === 'run')`);
  check(run && run.poly && run.distance > 1100 && run.splits && run.splits.length === 1, `run saved: ${run && Math.round(run.distance)} m, ${run && run.splits && run.splits.length} split, route kept`);
  check(await p.ev(`location.hash.startsWith('#/act/')`), 'opens the activity page after saving');
  await sleep(2500);
  await shot(p, '16_activity_detail');
  await p.ev(`location.hash = '#/acts'`); await sleep(700);
  await shot(p, '17_activities');

  // ---------- food diary + me + themes ----------
  await p.ev(`location.hash = '#/food'`); await sleep(600);
  await shot(p, '18_food_diary');
  check(await p.ev(`document.querySelectorAll('.food-row, .frow, [data-id]').length`) >= 6, 'food diary lists the entries');
  await p.ev(`location.hash = '#/me'`); await sleep(700);
  await shot(p, '19_me');
  await shot(p, '19b_me_full', { full: true });
  check(await p.ev(`(document.querySelector('[data-apk]') || {}).href`) === APK_URL, 'me: APK download link (Android browser)');
  // avatar / install / backup / share used to be caught by the theme handler (<html data-theme> matched closest())
  await p.ev(`window.__toasts = []; new MutationObserver(() => document.querySelectorAll('.toast').forEach(t => window.__toasts.push(t.textContent))).observe(document.body, { childList: true, subtree: true })`);
  await p.click('[data-share]'); await sleep(300);
  const invited = await p.ev(`window.__shared`);
  check(invited && invited.url === APP_URL && /Fitnie/.test(invited.text), 'me: invite button shares the app link');
  await p.click('[data-install]'); await sleep(300);
  try { await p.cdp('Page.setDownloadBehavior', { behavior: 'deny' }); } catch {}   // keep the backup file out of Downloads
  await p.click('[data-export]'); await sleep(300);
  check(await p.ev(`window.__toasts.some(t => /ไฟล์สำรอง/.test(t))`), 'me: backup button makes a file');
  await p.click('[data-avatar]');
  check(await p.waitFor('.sheet [data-a="panda"]'), 'me: avatar picker opens');
  await p.click('.sheet [data-a="panda"]'); await sleep(400);
  check((await p.ev(`window.__fitnie.store.get('profile')`)).avatar === 'panda', 'me: avatar changed');
  check(!(await p.ev(`window.__toasts.some(t => /ธีม/.test(t))`)), 'me: only theme cards change the theme');
  for (const th of ['strawberry', 'aurora', 'matcha', 'mono', 'blaze', 'lavender', 'ocean', 'oat']) {
    await p.click(`[data-theme="${th}"]`); await sleep(350);
    check(await p.ev(`document.documentElement.dataset.theme`) === th, 'theme ' + th);
    await p.ev(`location.hash = '#/today'`); await sleep(500);
    await shot(p, '20_theme_' + th);
    await p.ev(`location.hash = '#/me'`); await sleep(500);
  }
  await p.click('[data-theme="neon"]'); await sleep(300);

  // ---------- sync up ----------
  await p.ev(`window.__fitnie.sync.syncNow()`); await sleep(1500);
  const st = await p.ev(`window.__fitnie.sync.getStatus()`);
  check(st.state === 'ok' && (await p.ev(`window.__fitnie.store.dirtyIds().length`)) === 0, 'sync finished, nothing left to send (' + st.state + (st.error ? ' ' + st.error : '') + ')');
  const localCount = await p.ev(`window.__fitnie.store.count()`);
  check(p.errors.filter(e => !/favicon|tiles\.openfreemap|net::ERR|status of 40[13]/.test(e)).length === 0, 'no page errors on phone 1' + (p.errors.length ? ': ' + p.errors.slice(0, 5).join(' | ') : ''));

  // ---------- second device ----------
  const chrome2 = await launch();
  const q = await newPhone(chrome2);
  await q.goto(base + 'index.html'); await sleep(700);
  await q.click('[data-w="login"]');
  check(await q.waitFor('[data-auth] [name=u]'), 'device 2: login form');
  await sleep(400);
  await q.fill('[data-auth] [name=u]', user); await q.fill('[data-auth] [name=p]', pass);
  await q.click('[data-kind="login"]');
  for (let i = 0; i < 40 && !(await q.ev(`!!window.__fitnie.sync.getSession()`)); i++) await sleep(250);
  check(await q.ev(`!!window.__fitnie.sync.getSession()`), 'device 2: logged in');
  await sleep(2500);
  await q.ev(`window.__fitnie.sync.syncNow()`); await sleep(1500);
  const n2 = await q.ev(`window.__fitnie.store.count()`);
  check(n2 === localCount, `second device got every doc (${n2}/${localCount})`);
  if (n2 !== localCount) {
    console.log('  session:', await q.ev(`JSON.stringify(window.__fitnie.sync.getSession())`), 'status:', await q.ev(`window.__fitnie.sync.getStatus()`));
    console.log('  sheets:', await q.ev(`[...document.querySelectorAll('.sheet')].map(s => s.textContent.replace(/\\s+/g, ' ').slice(0, 200))`));
    await shot(q, '99_device2_problem');
  }
  check(await q.ev(`!!(window.__fitnie.store.get('profile') || {}).setup`), 'profile came across (no wizard on device 2)');
  await closeSheets(q);
  await q.ev(`location.hash = '#/today'`); await sleep(700);
  await shot(q, '21_device2_today');
  check(q.errors.filter(e => !/favicon|tiles\.openfreemap|net::ERR|status of 40[13]/.test(e)).length === 0, 'no page errors on phone 2' + (q.errors.length ? ': ' + q.errors.slice(0, 5).join(' | ') : ''));
  q.close(); await chrome2.close();

  // ---------- desktop ----------
  const d = await chrome.page({ width: 1280, height: 820, dpr: 1, mobile: false });
  await d.cdp('Page.addScriptToEvaluateOnNewDocument', { source: PRELUDE });
  await d.goto(base + 'index.html#/today'); await sleep(900);
  await shot(d, '22_desktop');
  await d.ev(`location.hash = '#/me'`); await sleep(600);
  check(await d.ev(`!!document.querySelector('[data-share]') && !document.querySelector('[data-apk]')`), 'desktop: invite button, no APK link');
  d.close();
} catch (e) {
  fails.push('crash: ' + (e.stack || e));
  console.log('CRASH', e);
  try { await shot(p, '99_crash'); } catch {}
} finally {
  if (p.errors.length) console.log('page errors:', p.errors.slice(0, 12));
  p.close(); await chrome.close(); server.close(); off.close();
}
console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASSED', '· screenshots in', out);
process.exit(fails.length ? 1 : 0);
