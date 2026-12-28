// "Add food" sheet: search the Thai food list, AI photo / text, barcode + label, quick add; plus edit sheets.
import { sheet, icon, stk, esc, toast, $, $$, debounce, fmt, uid, mascot, confirmBox } from './ui.js';
import { CATS, searchFoods } from './foods.js';
import { MEALS, mealNow, addFood, recentFoods, myFoods, saveMyFood, updateFood, removeFood } from './model.js';
import * as ai from './ai.js';
import * as bc from './barcode.js';
import { getPhoto, tap, isNative } from './native.js';
import { today } from './dates.js';
import { openAccount } from './account.js';

const TABS = [['search', 'search', 'ค้นหา'], ['photo', 'camera', 'ถ่ายรูป'], ['text', 'sparkle', 'บอก AI'], ['barcode', 'barcode', 'บาร์โค้ด'], ['quick', 'edit', 'ใส่เอง']];
const r1 = v => Math.round((+v || 0) * 10) / 10;
const mealSeg = cur => `<div class="seg meal-seg">${MEALS.map(m => `<button data-meal="${m.id}" class="${m.id === cur ? 'on' : ''}">${m.name}</button>`).join('')}</div>`;
function bindMeal(root, get, set) {
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-meal]');
    if (!b || !root.contains(b)) return;
    set(b.dataset.meal);
    $$('[data-meal]', root).forEach(x => x.classList.toggle('on', x.dataset.meal === get()));
  });
}
const macroPills = o => `<div class="mac-pills"><span><i style="background:var(--p)"></i>โปรตีน ${fmt(o.protein, 1)} ก.</span><span><i style="background:var(--cb)"></i>คาร์บ ${fmt(o.carb, 1)} ก.</span><span><i style="background:var(--f)"></i>ไขมัน ${fmt(o.fat, 1)} ก.</span></div>`;

// guess an emoji for a dish name (AI results, typed foods)
const STICKER_RULES = [
  // words that contain other keywords (ขนมปัง has นม, ชานมไข่มุก has ไข่) go first
  [/ชานม|ไข่มุก|boba|bubble/i, 'bubble_tea'], [/ขนมปัง|bread|toast|แซนด์วิช|sandwich/i, 'bread'], [/ขนมจีน/i, 'steaming_bowl'],
  [/กะเพรา|ราดแกง|ข้าวผัดพริก|curry rice|basil/i, 'curry_rice'], [/ก๋วยเตี๋ยว|บะหมี่|ราเมน|เส้น|noodle|ramen|เย็นตาโฟ|เกาเหลา/i, 'steaming_bowl'],
  [/ผัดไทย|ผัดซีอิ๊ว|สปาเก็ต|pasta|spaghetti|ราดหน้า/i, 'spaghetti'], [/โจ๊ก|ข้าวต้ม|congee|porridge/i, 'bowl_with_spoon'],
  [/ข้าวเหนียว|sticky/i, 'rice_ball'], [/เค้ก|cake/i, 'shortcake'], [/ไอศกรีม|ice cream/i, 'ice_cream'], [/ช็อกโกแลต|chocolate/i, 'chocolate_bar'],
  [/ข้าว|rice/i, 'cooked_rice'], [/ไข่ดาว|ไข่เจียว|fried egg|omelet/i, 'cooking'], [/ไข่|egg/i, 'egg'],
  [/ไก่|chicken|wing/i, 'poultry_leg'], [/ปลา|fish|salmon|tuna/i, 'fish'], [/กุ้ง|shrimp|prawn/i, 'shrimp'], [/หมึก|squid/i, 'squid'],
  [/หมู|เนื้อ|pork|beef|steak|bacon/i, 'cut_of_meat'], [/ส้มตำ|ยำ|ลาบ|สลัด|salad|ผัก|veget/i, 'green_salad'],
  [/แกง|ต้ม|soup|curry|stew/i, 'pot_of_food'], [/ขนม|dessert|sweet|snack/i, 'dango'],
  [/กาแฟ|coffee|latte|americano/i, 'hot_beverage'], [/เบียร์|beer/i, 'beer_mug'], [/นม|milk|yogurt|โยเกิร์ต/i, 'glass_of_milk'],
  [/ชา|tea|น้ำหวาน|soda|น้ำอัดลม|juice|น้ำผลไม้/i, 'cup_with_straw'],
  [/พิซซ่า|pizza/i, 'pizza'], [/เบอร์เกอร์|burger/i, 'hamburger'], [/เฟรนช์ฟราย|fries/i, 'french_fries'], [/ซูชิ|sushi/i, 'sushi'],
  [/กล้วย|banana/i, 'banana'], [/มะม่วง|mango/i, 'mango'], [/แตงโม|watermelon/i, 'watermelon'], [/แอปเปิ้ล|apple/i, 'red_apple'], [/ส้ม|orange/i, 'tangerine'],
  [/ผลไม้|fruit/i, 'grapes'],
];
export function guessSticker(...names) {
  const s = names.filter(Boolean).join(' ');
  for (const [re, st] of STICKER_RULES) if (re.test(s)) return st;
  return 'fork_and_knife_with_plate';
}

// ================= add sheet =================
export function openAdd({ date = today(), meal = mealNow(), tab = 'search', onDone } = {}) {
  const ctx = { date, meal };
  const s = sheet(`<div class="sp">
    <div class="sh-top"><h2>เพิ่มอาหาร</h2><button class="icon-btn sm" data-close aria-label="ปิด">${icon('close')}</button></div>
    ${mealSeg(ctx.meal)}
    <div class="add-tabs">${TABS.map(([id, ic, n]) => `<button data-tab="${id}">${icon(ic)}<span>${n}</span></button>`).join('')}</div>
    <div class="tab-body" style="flex:1;min-height:0;display:flex;flex-direction:column"></div></div>`, { cls: 'tall add-sheet', onClose: () => onDone && onDone() });
  bindMeal($('.meal-seg', s.el), () => ctx.meal, v => { ctx.meal = v; });
  const body = $('.tab-body', s.el);
  const show = id => {
    $$('[data-tab]', s.el).forEach(b => b.classList.toggle('on', b.dataset.tab === id));
    body.onclick = body.oninput = body.onchange = null;   // each tab installs its own handlers
    ({ search: tabSearch, photo: tabPhoto, text: tabText, barcode: tabBarcode, quick: tabQuick })[id](body, ctx, s);
  };
  s.el.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tap(); show(b.dataset.tab); } });
  ctx.show = show;
  show(tab);
  return s;
}

// ---------- search ----------
function tabSearch(body, ctx, s) {
  let cat = 'all';
  body.innerHTML = `<input class="inp" type="search" placeholder="ค้นหา เช่น กะเพรา ข้าวมันไก่ ชาไทย" enterkeyhint="search" autocomplete="off">
    <div class="chips" style="margin-top:8px">${CATS.map(([id, n]) => `<button class="chip ${id === 'all' ? 'on' : ''}" data-cat="${id}">${n}</button>`).join('')}</div>
    <div class="results"></div>`;
  const inp = $('input', body), res = $('.results', body);
  let list = [];
  const row = (f, i) => `<div class="res" data-i="${i}" role="button">${stk(f.st || 'fork_and_knife_with_plate')}
    <div class="t"><b>${esc(f.name)}</b><small>${esc(f.portion || '')}${f.grams ? ` · ${f.grams} ก.` : ''}${f.brand ? ' · ' + esc(f.brand) : ''}${f.src === 'my' ? ' · <span class="badge">ของฉัน</span>' : ''}</small></div>
    <span class="k">${fmt(f.kcal)}</span><button class="plus" data-plus="${i}" aria-label="เพิ่มเลย">${icon('plus')}</button></div>`;
  const draw = () => {
    const q = inp.value.trim();
    const mine = myFoods();
    if (!q && cat === 'all') {
      const rec = recentFoods(12);
      list = [...rec, ...mine.filter(m => !rec.some(r => r.name === m.name)), ...searchFoods('', 'all').slice(0, 60)];
      let html = '', i = 0;
      if (rec.length) { html += `<div class="sec-h" style="margin-top:6px">${icon('history')} กินบ่อย/ล่าสุด</div>` + rec.map(f => row(f, i++)).join(''); }
      const myOnly = list.slice(i, i + mine.filter(m => !rec.some(r => r.name === m.name)).length);
      if (myOnly.length) { html += `<div class="sec-h">${icon('bookmark')} เมนูของฉัน</div>` + myOnly.map(f => row(f, i++)).join(''); }
      html += `<div class="sec-h">${icon('food')} เมนูยอดนิยม</div>` + list.slice(i).map(f => row(f, i++)).join('');
      res.innerHTML = html;
      return;
    }
    list = searchFoods(q, cat, mine).slice(0, 80);
    res.innerHTML = list.length ? list.map(row).join('')
      : `<div class="empty">${mascot('wow')}<p>ไม่เจอ “${esc(q)}”<br>ลองให้ AI ช่วย หรือใส่แคลเอง</p>
        <div class="row" style="justify-content:center"><button class="btn sm" data-goto="text">${icon('sparkle')} บอก AI</button><button class="btn sm" data-goto="quick">${icon('edit')} ใส่เอง</button></div></div>`;
  };
  inp.addEventListener('input', debounce(draw, 120));
  body.onclick = e => {
    const c = e.target.closest('[data-cat]');
    if (c) { cat = c.dataset.cat; $$('[data-cat]', body).forEach(x => x.classList.toggle('on', x === c)); draw(); return; }
    const g = e.target.closest('[data-goto]');
    if (g) { ctx.prefill = inp.value.trim(); ctx.show(g.dataset.goto); return; }
    const p = e.target.closest('[data-plus]');
    if (p) {
      const f = list[+p.dataset.plus];
      logItem(f, 1, ctx);
      tap('success');
      toast(`เพิ่ม ${esc(f.name)} แล้ว`, stk(f.st || 'fork_and_knife_with_plate'));
      return;
    }
    const r = e.target.closest('[data-i]');
    if (r) openDetail(list[+r.dataset.i], { date: ctx.date, meal: ctx.meal, onAdded: () => s.close() });
  };
  draw();
  if (!isNative) setTimeout(() => inp.focus(), 300);
}

function logItem(f, qty, ctx, extra = {}) {
  return addFood({
    date: ctx.date, meal: ctx.meal, name: f.name, portion: qty === 1 ? f.portion : `${fmt(qty, 2)} × ${f.portion || 'ที่'}`,
    grams: Math.round((f.grams || 0) * qty), qty, kcal: f.kcal * qty, protein: (f.protein || 0) * qty, carb: (f.carb || 0) * qty, fat: (f.fat || 0) * qty,
    st: f.st, src: f.src === 'recent' ? f.srcWas || 'db' : f.src || 'db', ref: f.id && !f.id.startsWith('fd:') ? f.id : undefined, code: f.code, brand: f.brand, ...extra,
  });
}

// ---------- portion picker ----------
export function openDetail(f, { date = today(), meal = mealNow(), onAdded } = {}) {
  const ctx = { date, meal };
  const base = f.qty && f.qty !== 1 ? { ...f, kcal: f.kcal / f.qty, protein: f.protein / f.qty, carb: f.carb / f.qty, fat: f.fat / f.qty, grams: f.grams / f.qty } : f;
  let qty = 1;
  const s = sheet(`<div class="sh-top">${stk(base.st || 'fork_and_knife_with_plate', 'big')}<h2>${esc(base.name)}</h2><button class="icon-btn sm" data-close>${icon('close')}</button></div>
    <div class="muted small">${esc(base.portion || '')}${base.grams ? ` · ${Math.round(base.grams)} กรัม` : ''}${base.brand ? ' · ' + esc(base.brand) : ''}${base.src === 'db' ? ' · ค่าประมาณ' : ''}</div>
    <div class="portion chips" style="margin-top:10px">${[0.5, 1, 1.5, 2, 3].map(q => `<button class="chip ${q === 1 ? 'on' : ''}" data-q="${q}">${q === 0.5 ? '½' : q === 1.5 ? '1½' : q} ${esc(shortUnit(base.portion))}</button>`).join('')}</div>
    ${base.grams ? `<label class="fld"><span>หรือใส่น้ำหนักเอง</span><div class="unit" data-u="กรัม"><input class="inp" inputmode="decimal" data-g placeholder="${Math.round(base.grams)}"></div></label>` : ''}
    <div class="big-kcal"><b class="num" data-k>${fmt(base.kcal)}</b> <span class="muted">kcal</span></div>
    <div data-m>${macroPills(base)}</div>
    ${mealSeg(ctx.meal)}
    <div class="foot"><button class="btn" data-save-my>${icon('bookmark')} เก็บเป็นเมนูของฉัน</button><button class="btn pri" data-add>${icon('plus')} เพิ่ม</button></div>`);
  bindMeal($('.meal-seg', s.el), () => ctx.meal, v => { ctx.meal = v; });
  const upd = () => {
    $('[data-k]', s.el).textContent = fmt(base.kcal * qty);
    $('[data-m]', s.el).innerHTML = macroPills({ protein: base.protein * qty, carb: base.carb * qty, fat: base.fat * qty });
  };
  s.el.addEventListener('click', e => {
    const q = e.target.closest('[data-q]');
    if (q) { qty = +q.dataset.q; $$('[data-q]', s.el).forEach(x => x.classList.toggle('on', x === q)); const g = $('[data-g]', s.el); if (g) g.value = ''; upd(); tap(); }
  });
  const gi = $('[data-g]', s.el);
  if (gi) gi.addEventListener('input', () => { const g = parseFloat(gi.value); if (g > 0) { qty = g / base.grams; $$('[data-q]', s.el).forEach(x => x.classList.remove('on')); upd(); } });
  $('[data-add]', s.el).onclick = () => {
    logItem(base, qty, ctx);
    tap('success');
    toast(`เพิ่ม ${esc(base.name)} · ${fmt(base.kcal * qty)} kcal`, stk(base.st || 'fork_and_knife_with_plate'));
    s.close();
    onAdded && onAdded();
  };
  $('[data-save-my]', s.el).onclick = () => { saveMyFood({ ...base, id: base.src === 'my' ? base.id : '' }); toast('เก็บไว้ใน “เมนูของฉัน” แล้ว', stk('bookmark_tabs')); };
  return s;
}
const shortUnit = p => { const m = String(p || 'ที่').match(/^\d*\s*(\S+)/); return m ? m[1].replace(/^\(|\)$/g, '') : 'ที่'; };

// ---------- edit a diary entry ----------
export function openEntry(doc) {
  const per = { kcal: doc.kcal / (doc.qty || 1), protein: doc.protein / (doc.qty || 1), carb: doc.carb / (doc.qty || 1), fat: doc.fat / (doc.qty || 1), grams: (doc.grams || 0) / (doc.qty || 1) };
  let qty = doc.qty || 1, meal = doc.meal;
  const s = sheet(`<div class="sh-top">${doc.thumb ? `<img src="${doc.thumb}" class="th" style="width:46px;height:46px;border-radius:12px;object-fit:cover" alt="">` : stk(doc.st || 'fork_and_knife_with_plate')}
      <h2 style="font-size:18px">${esc(doc.name)}</h2><button class="icon-btn sm" data-close>${icon('close')}</button></div>
    <div class="muted small">${esc(doc.portion || '')}${doc.src === 'ai' ? ' · <span class="badge ai">AI</span>' : ''}${doc.conf === 'low' ? ' <span class="badge low">AI ไม่ค่อยแน่ใจ</span>' : ''}</div>
    <label class="fld"><span>ชื่อ</span><input class="inp" data-name value="${esc(doc.name)}" maxlength="80"></label>
    <div class="row" style="justify-content:center;gap:14px;margin:6px 0">
      <button class="icon-btn" data-d="-0.5">${icon('minus')}</button><div class="center"><b class="num" style="font-size:26px" data-q>${fmt(qty, 2)}</b><div class="muted small">เท่าของที่บันทึก</div></div>
      <button class="icon-btn" data-d="0.5">${icon('plus')}</button></div>
    <div class="big-kcal"><b class="num" data-k>${fmt(doc.kcal)}</b> <span class="muted">kcal</span></div>
    <div data-m>${macroPills(doc)}</div>
    ${mealSeg(meal)}
    <div class="foot"><button class="btn danger" data-del>${icon('trash')} ลบ</button><button class="btn" data-my>${icon('bookmark')} เก็บ</button><button class="btn pri" data-ok>${icon('check')} บันทึก</button></div>`);
  bindMeal($('.meal-seg', s.el), () => meal, v => { meal = v; });
  const upd = () => {
    $('[data-q]', s.el).textContent = fmt(qty, 2);
    $('[data-k]', s.el).textContent = fmt(per.kcal * qty);
    $('[data-m]', s.el).innerHTML = macroPills({ protein: per.protein * qty, carb: per.carb * qty, fat: per.fat * qty });
  };
  s.el.addEventListener('click', e => { const d = e.target.closest('[data-d]'); if (d) { qty = Math.max(0.25, Math.round((qty + +d.dataset.d) * 4) / 4); upd(); tap(); } });
  $('[data-ok]', s.el).onclick = () => {
    updateFood(doc.id, { name: $('[data-name]', s.el).value.trim() || doc.name, meal, qty, kcal: Math.round(per.kcal * qty), protein: r1(per.protein * qty), carb: r1(per.carb * qty), fat: r1(per.fat * qty), grams: Math.round(per.grams * qty) });
    s.close();
  };
  $('[data-del]', s.el).onclick = async () => { if (await confirmBox(`ลบ “${esc(doc.name)}” ออกจากไดอารี่?`, { ok: 'ลบ', danger: true })) { removeFood(doc.id); s.close(); } };
  $('[data-my]', s.el).onclick = () => { saveMyFood({ ...doc, ...per, id: '', portion: doc.portion }); toast('เก็บไว้ใน “เมนูของฉัน” แล้ว'); };
}

// ---------- AI: shared gate ----------
async function aiGate(body) {
  const st = await ai.state();
  if (st === 'ok') return true;
  body.innerHTML = st === 'login'
    ? `<div class="empty">${mascot('love')}<p><b>เข้าสู่ระบบก่อน แล้วใช้ AI นับแคลจากรูปได้เลย</b><br>สมัครฟรี ใช้ชื่อผู้ใช้กับรหัสผ่านอย่างเดียว</p><button class="btn pri" data-login>${icon('user')} เข้าสู่ระบบ / สมัคร</button></div>`
    : `<div class="empty">${mascot('sleep')}<p><b>ยังไม่ได้เชื่อมเซิร์ฟเวอร์ AI</b><br>ระหว่างนี้ค้นหาเมนู สแกนบาร์โค้ด หรือใส่แคลเองได้ตามปกติ</p></div>`;
  const b = $('[data-login]', body);
  if (b) b.onclick = () => openAccount();
  return false;
}
const LOAD_MSG = ['กำลังดูว่ามีอะไรบ้างในจาน', 'กำลังกะปริมาณแต่ละอย่าง', 'กำลังนับน้ำมันกับน้ำตาลที่แอบอยู่', 'กำลังรวมแคลอรี่กับโปรตีน', 'ใกล้เสร็จแล้ว'];
function loading(body, text) {
  body.innerHTML = `<div class="ai-load">${mascot('wow')}<p><b data-lm>${text || LOAD_MSG[0]}</b><span class="dots"></span></p><p class="muted small">Claude Opus 5.6 กำลังวิเคราะห์ · ใช้เวลาประมาณ 10–40 วินาที</p></div>`;
  let i = 0;
  const t = setInterval(() => { const el = $('[data-lm]', body); if (!el) return clearInterval(t); i = Math.min(LOAD_MSG.length - 1, i + 1); el.textContent = LOAD_MSG[i]; }, 6000);
  return () => clearInterval(t);
}
async function quotaLine() {
  const q = await ai.quota();
  return q ? `<p class="muted small center">วันนี้ใช้ AI ไปแล้ว ${q.used}/${q.limit} ครั้ง</p>` : '';
}

// ---------- photo ----------
async function tabPhoto(body, ctx, s) {
  if (!await aiGate(body)) return;
  body.innerHTML = `<div class="empty" style="padding-top:6px">${mascot('happy')}<p><b>ถ่ายรูปอาหาร แล้ว AI บอกแคลให้</b><br>ถ่ายจากด้านบน ให้เห็นทั้งจาน ช่วยให้กะปริมาณได้แม่นขึ้น</p></div>
    <div class="grid2"><button class="btn pri big" data-src="camera">${icon('camera')} ถ่ายรูป</button><button class="btn big" data-src="gallery">${icon('upload')} เลือกรูป</button></div>
    <div data-q></div>`;
  quotaLine().then(h => { const q = $('[data-q]', body); if (q) q.innerHTML = h; });
  body.onclick = async e => {
    const b = e.target.closest('[data-src]');
    if (!b) return;
    let blob;
    try { blob = await getPhoto(b.dataset.src); } catch (err) { toast('เปิดกล้องไม่ได้: ' + esc(err.message || err)); return; }
    if (!blob) return;
    body.onclick = null;
    photoReady(body, ctx, s, blob);
  };
}
function photoReady(body, ctx, s, blob) {
  const url = URL.createObjectURL(blob);
  body.innerHTML = `<div class="results"><img class="photo-prev" src="${url}" alt="">
    <label class="fld"><span>บอก AI เพิ่ม (ไม่บังคับ)</span><input class="inp" data-hint maxlength="200" placeholder="เช่น ข้าวครึ่งจาน, ไม่ใส่น้ำมัน, กินไปครึ่งเดียว"></label>
    <div class="grid2"><button class="btn" data-again>${icon('camera')} ถ่ายใหม่</button><button class="btn pri" data-go>${icon('sparkle')} วิเคราะห์</button></div></div>`;
  $('[data-again]', body).onclick = () => tabPhoto(body, ctx, s);
  $('[data-go]', body).onclick = async () => {
    const hint = $('[data-hint]', body).value.trim();
    const stop = loading(body);
    try {
      const r = await ai.photo(blob, { hint, context: MEALS.find(m => m.id === ctx.meal).name });
      stop();
      review(body, ctx, s, r.result, { thumb: r.thumb, preview: url, used: r.used, limit: r.limit });
    } catch (e) {
      stop();
      body.innerHTML = `<div class="empty">${mascot('sleep')}<p>${esc(ai.errorText(e))}</p><button class="btn pri" data-retry>${icon('sync')} ลองอีกครั้ง</button></div>`;
      $('[data-retry]', body).onclick = () => photoReady(body, ctx, s, blob);
    }
  };
}

// ---------- text ----------
async function tabText(body, ctx, s) {
  if (!await aiGate(body)) return;
  const ex = ['ข้าวมันไก่ 1 จาน กับน้ำเปล่า', 'ส้มตำไทย ไก่ย่าง 1 ชิ้น ข้าวเหนียว 1 ห่อ', 'ลาเต้เย็นหวานน้อย 1 แก้ว', 'สลัดอกไก่ น้ำสลัดงา'];
  body.innerHTML = `<div class="results"><p class="muted small" style="margin:2px 2px 8px">เล่าแบบที่พูดกับเพื่อนได้เลย AI จะแยกรายการและนับแคลให้</p>
    <textarea class="inp" rows="4" maxlength="500" data-t placeholder="เช่น ${esc(ex[0])}">${esc(ctx.prefill || '')}</textarea>
    <div class="chips" style="margin:8px 0">${ex.map(t => `<button class="chip" data-ex>${esc(t)}</button>`).join('')}</div>
    <button class="btn pri block big" data-go>${icon('sparkle')} ให้ AI คำนวณ</button><div data-q></div></div>`;
  ctx.prefill = '';
  quotaLine().then(h => { const q = $('[data-q]', body); if (q) q.innerHTML = h; });
  const ta = $('[data-t]', body);
  body.onclick = async e => {
    const x = e.target.closest('[data-ex]');
    if (x) { ta.value = x.textContent; return; }
    if (!e.target.closest('[data-go]')) return;
    const t = ta.value.trim();
    if (t.length < 2) { ta.focus(); return; }
    body.onclick = null;
    const stop = loading(body, 'กำลังอ่านว่ากินอะไรบ้าง');
    try {
      const r = await ai.text(t, { context: MEALS.find(m => m.id === ctx.meal).name });
      stop();
      review(body, ctx, s, r.result, { used: r.used, limit: r.limit });
    } catch (err) {
      stop();
      body.innerHTML = `<div class="empty">${mascot('sleep')}<p>${esc(ai.errorText(err))}</p><button class="btn pri" data-retry>${icon('sync')} ลองอีกครั้ง</button></div>`;
      $('[data-retry]', body).onclick = () => { ctx.prefill = t; tabText(body, ctx, s); };
    }
  };
}

// ---------- AI result review ----------
function review(body, ctx, s, res, { thumb, preview, used, limit } = {}) {
  if (!res || !res.is_food || !res.items || !res.items.length) {
    body.innerHTML = `<div class="empty">${mascot('wow')}<p><b>ดูเหมือนจะไม่ใช่อาหาร</b><br>${esc(res && res.notes || 'ลองถ่ายใหม่ให้เห็นอาหารชัด ๆ')}</p>
      <div class="row" style="justify-content:center"><button class="btn" data-goto="photo">${icon('camera')} ถ่ายใหม่</button><button class="btn" data-goto="text">${icon('sparkle')} พิมพ์บอก</button></div></div>`;
    body.onclick = e => { const g = e.target.closest('[data-goto]'); if (g) ctx.show(g.dataset.goto); };
    return;
  }
  const items = res.items.map(it => ({ ...it, on: true, g: it.grams || 0 }));
  const val = (it, k) => it.grams > 0 ? it[k] * (it.g / it.grams) : it[k];
  body.innerHTML = `<div class="results">
    ${preview ? `<img class="photo-prev" src="${preview}" alt="" style="max-height:170px">` : ''}
    <div class="row" style="margin:10px 0 2px"><input class="inp" data-title value="${esc(res.title || '')}" maxlength="60" style="font-weight:600"></div>
    <div data-items></div>
    <div class="big-kcal"><b class="num" data-total></b> <span class="muted">kcal รวม</span></div><div data-m></div>
    ${res.notes ? `<div class="note">${icon('info', 'tiny')} ${esc(res.notes)}</div>` : ''}
    ${res.tips ? `<div class="note">${icon('heart', 'tiny')} ${esc(res.tips)}</div>` : ''}
    ${used ? `<p class="muted small center">AI วันนี้ ${used}/${limit} ครั้ง · ตัวเลขเป็นค่าประมาณ แก้กรัมได้</p>` : ''}
    <button class="btn pri block big" data-save>${icon('check')} บันทึก</button></div>`;
  const draw = () => {
    $('[data-items]', body).innerHTML = items.map((it, i) => `<div class="ai-item ${it.on ? '' : 'off'}">
      <label class="nm row" style="gap:8px"><input type="checkbox" data-on="${i}" ${it.on ? 'checked' : ''}> ${esc(it.name)}</label><div class="k num">${fmt(val(it, 'kcal'))}</div>
      <div class="pt">${esc(it.portion || '')} ${it.grams ? `<input class="inp" inputmode="decimal" data-g="${i}" value="${Math.round(it.g)}"> ก.` : ''}
        ${it.confidence === 'low' ? '<span class="badge low">ไม่ค่อยแน่ใจ</span>' : ''}</div></div>`).join('');
    total();
  };
  const total = () => {
    const sum = { kcal: 0, protein: 0, carb: 0, fat: 0 };
    for (const it of items) if (it.on) for (const k of Object.keys(sum)) sum[k] += val(it, k);
    $('[data-total]', body).textContent = fmt(sum.kcal);
    $('[data-m]', body).innerHTML = macroPills(sum);
    $$('.ai-item', body).forEach((el, i) => { el.querySelector('.k').textContent = fmt(val(items[i], 'kcal')); });
    $('[data-save]', body).disabled = !items.some(it => it.on);
  };
  body.oninput = e => { const g = e.target.closest('[data-g]'); if (g) { const v = parseFloat(g.value); if (v >= 0) { items[+g.dataset.g].g = v; total(); } } };
  body.onchange = e => { const c = e.target.closest('[data-on]'); if (c) { items[+c.dataset.on].on = c.checked; c.closest('.ai-item').classList.toggle('off', !c.checked); total(); } };
  body.onclick = e => {
    if (!e.target.closest('[data-save]')) return;
    const grp = 'g' + uid();
    let first = true, n = 0, kc = 0;
    for (const it of items) {
      if (!it.on) continue;
      const f = it.grams > 0 ? it.g / it.grams : 1;
      addFood({ date: ctx.date, meal: ctx.meal, name: it.name, portion: it.portion, grams: Math.round(it.g), qty: 1, kcal: it.kcal * f, protein: it.protein * f,
        carb: it.carb * f, fat: it.fat * f, st: guessSticker(it.name, it.name_en), src: 'ai', grp, conf: it.confidence, thumb: first && thumb ? thumb : undefined,
        note: first ? $('[data-title]', body).value.trim() : undefined });
      first = false; n++; kc += it.kcal * f;
    }
    tap('success');
    toast(`บันทึก ${n} รายการ · ${fmt(kc)} kcal`, stk('sparkles'));
    s.close();
  };
  draw();
}

// ---------- barcode ----------
function tabBarcode(body, ctx, s) {
  body.innerHTML = `<div class="empty" style="padding-top:6px">${stk('package', 'xl')}<p><b>สแกนบาร์โค้ดหรือ QR บนห่อขนม/เครื่องดื่ม</b><br>ดึงข้อมูลโภชนาการจาก Open Food Facts และจากที่เพื่อน ๆ ช่วยกันเพิ่ม</p></div>
    <button class="btn pri block big" data-scan>${icon('scan')} เปิดกล้องสแกน</button>
    <div class="row" style="margin-top:12px"><input class="inp" inputmode="numeric" data-code placeholder="หรือพิมพ์เลขใต้บาร์โค้ด" maxlength="20"><button class="btn" data-find>${icon('search')}</button></div>
    <div data-out style="margin-top:10px"></div>`;
  const out = $('[data-out]', body);
  const go = async raw => {
    const code = bc.cleanCode(raw);
    if (!code) { out.innerHTML = `<p class="err">อ่านได้ “${esc(String(raw).slice(0, 80))}” แต่ไม่ใช่บาร์โค้ดสินค้า</p>`; return; }
    out.innerHTML = `<p class="center muted">กำลังค้นหา ${esc(code)}<span class="dots"></span></p>`;
    const r = await bc.lookup(code);
    if (r.found) {
      const p = r.product;
      out.innerHTML = '';
      openDetail(productItem(p), { date: ctx.date, meal: ctx.meal, onAdded: () => s.close() });
      return;
    }
    out.innerHTML = `<div class="card flat center"><b>ยังไม่มีข้อมูลสินค้า ${esc(code)}</b><p class="muted small">${r.error ? 'ต่อเน็ตไม่ได้ ลองใหม่อีกครั้ง' : 'ช่วยเพิ่มข้อมูลจากฉลาก แล้วครั้งหน้าใครสแกนก็เจอ'}</p>
      <div class="grid2"><button class="btn pri" data-label>${icon('camera')} ถ่ายฉลาก</button><button class="btn" data-manual>${icon('edit')} กรอกเอง</button></div></div>`;
    $('[data-label]', out).onclick = () => labelFlow(body, ctx, s, code);
    $('[data-manual]', out).onclick = () => productForm(body, ctx, s, { code });
  };
  $('[data-scan]', body).onclick = async () => {
    try {
      const r = await bc.scan(m => { out.innerHTML = `<p class="center muted">${esc(m)}</p>`; });
      if (r && r.value) { tap('success'); $('[data-code]', body).value = bc.cleanCode(r.value) || ''; go(r.value); }
    } catch (e) { out.innerHTML = `<p class="err">${esc(e.message || 'สแกนไม่ได้')}</p>`; }
  };
  $('[data-find]', body).onclick = () => go($('[data-code]', body).value);
  $('[data-code]', body).onkeydown = e => { if (e.key === 'Enter') go(e.target.value); };
}
const productItem = p => ({ id: 'bc:' + p.code, name: p.name, brand: p.brand, portion: p.serving || '1 หน่วย', grams: p.serving_g || 0, kcal: p.kcal, protein: p.protein, carb: p.carb, fat: p.fat, st: 'package', src: 'barcode', code: p.code });

async function labelFlow(body, ctx, s, code) {
  if (!await aiGate(body)) return;
  let blob;
  try { blob = await getPhoto('camera'); } catch { blob = null; }
  if (!blob) return tabBarcode(body, ctx, s);
  const stop = loading(body, 'กำลังอ่านตารางโภชนาการ');
  try {
    const r = await ai.label(blob);
    stop();
    const L = r.result;
    if (!L || !L.is_label) { productForm(body, ctx, s, { code }, 'อ่านฉลากไม่ออก ลองกรอกเองนะ'); return; }
    productForm(body, ctx, s, { code, name: L.product, brand: L.brand, serving: L.serving, serving_g: L.serving_g, kcal: L.per_serving.kcal, protein: L.per_serving.protein,
      carb: L.per_serving.carb, fat: L.per_serving.fat, sugar: L.per_serving.sugar, sodium: L.per_serving.sodium_mg, source: 'ai' }, L.notes ? 'AI อ่านจากฉลาก: ' + L.notes : 'AI อ่านจากฉลากแล้ว ตรวจตัวเลขอีกครั้งนะ');
  } catch (e) {
    stop();
    productForm(body, ctx, s, { code }, ai.errorText(e));
  }
}
function productForm(body, ctx, s, p, msg = '') {
  const v = k => p[k] != null && p[k] !== 0 ? esc(p[k]) : '';
  body.innerHTML = `<div class="results">${msg ? `<div class="note">${esc(msg)}</div>` : ''}
    <label class="fld"><span>ชื่อสินค้า</span><input class="inp" data-f="name" value="${v('name')}" maxlength="120"></label>
    <div class="fld-row"><label class="fld"><span>ยี่ห้อ</span><input class="inp" data-f="brand" value="${v('brand')}"></label>
      <label class="fld"><span>1 หน่วยบริโภค</span><input class="inp" data-f="serving" value="${v('serving')}" placeholder="1 ซอง (30 ก.)"></label></div>
    <div class="fld-row"><label class="fld"><span>น้ำหนัก/หน่วย (กรัม)</span><input class="inp" inputmode="decimal" data-f="serving_g" value="${v('serving_g')}"></label>
      <label class="fld"><span>พลังงาน (kcal)</span><input class="inp" inputmode="decimal" data-f="kcal" value="${v('kcal')}"></label></div>
    <div class="fld-row3"><label class="fld"><span>โปรตีน ก.</span><input class="inp" inputmode="decimal" data-f="protein" value="${v('protein')}"></label>
      <label class="fld"><span>คาร์บ ก.</span><input class="inp" inputmode="decimal" data-f="carb" value="${v('carb')}"></label>
      <label class="fld"><span>ไขมัน ก.</span><input class="inp" inputmode="decimal" data-f="fat" value="${v('fat')}"></label></div>
    <p class="muted small">ค่าทั้งหมดต่อ 1 หน่วยบริโภค · บาร์โค้ด ${esc(p.code)}</p>
    <button class="btn pri block big" data-ok>${icon('check')} บันทึกสินค้า</button></div>`;
  $('[data-ok]', body).onclick = () => {
    const g = k => $(`[data-f=${k}]`, body).value.trim();
    const n = k => Math.max(0, parseFloat(g(k)) || 0);
    const prod = { code: p.code, name: g('name'), brand: g('brand'), serving: g('serving') || '1 หน่วย', serving_g: n('serving_g'), kcal: n('kcal'), protein: n('protein'),
      carb: n('carb'), fat: n('fat'), sugar: p.sugar || 0, sodium: p.sodium || 0, source: p.source === 'ai' ? 'ai' : 'user' };
    if (!prod.name) { toast('ใส่ชื่อสินค้าก่อนนะ'); return; }
    bc.share(prod);   // shared in the background (offline or slow network must not block logging)
    saveMyFood({ ...productItem(prod), id: '' });
    openDetail(productItem(prod), { date: ctx.date, meal: ctx.meal, onAdded: () => s.close() });
  };
}

// ---------- quick add ----------
function tabQuick(body, ctx, s) {
  body.innerHTML = `<div class="results"><label class="fld"><span>ชื่อ (ไม่บังคับ)</span><input class="inp" data-f="name" maxlength="80" value="${esc(ctx.prefill || '')}" placeholder="เช่น ขนมงานเลี้ยง"></label>
    <label class="fld"><span>พลังงาน</span><div class="unit" data-u="kcal"><input class="inp" inputmode="decimal" data-f="kcal" placeholder="0"></div></label>
    <div class="fld-row3"><label class="fld"><span>โปรตีน ก.</span><input class="inp" inputmode="decimal" data-f="protein"></label>
      <label class="fld"><span>คาร์บ ก.</span><input class="inp" inputmode="decimal" data-f="carb"></label>
      <label class="fld"><span>ไขมัน ก.</span><input class="inp" inputmode="decimal" data-f="fat"></label></div>
    <label class="row" style="margin:6px 2px"><input type="checkbox" data-keep> <span class="small">เก็บไว้ใน “เมนูของฉัน” ด้วย</span></label>
    <button class="btn pri block big" data-ok>${icon('plus')} เพิ่ม</button></div>`;
  ctx.prefill = '';
  $('[data-ok]', body).onclick = () => {
    const g = k => $(`[data-f=${k}]`, body).value.trim();
    const n = k => Math.max(0, parseFloat(g(k)) || 0);
    let kcal = n('kcal');
    if (!kcal) kcal = Math.round(n('protein') * 4 + n('carb') * 4 + n('fat') * 9);
    if (!kcal) { toast('ใส่แคลอรี่ก่อนนะ'); return; }
    const f = { name: g('name') || 'อาหาร (ใส่เอง)', portion: '1 ที่', kcal, protein: n('protein'), carb: n('carb'), fat: n('fat'), st: guessSticker(g('name')), src: 'quick' };
    addFood({ ...f, date: ctx.date, meal: ctx.meal });
    if ($('[data-keep]', body).checked) saveMyFood(f);
    tap('success');
    toast(`เพิ่ม ${fmt(kcal)} kcal แล้ว`);
    s.close();
  };
}
