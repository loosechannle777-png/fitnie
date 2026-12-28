// Quick sheets for body weight and manual workouts
import { sheet, icon, stk, esc, toast, $, $$, fmt } from './ui.js';
import { logBody, weightOn, saveAct, profile } from './model.js';
import { SPORTS, workoutKcal, sport as sportOf } from './calc.js';
import { today, thaiDate } from './dates.js';
import { tap } from './native.js';
import * as store from './store.js';

export function openWeigh(date = today()) {
  const cur = store.get('b:' + date) || {};
  const last = weightOn(date);
  const s = sheet(`<div class="sh-top">${stk('balance_scale')}<h2>บันทึกน้ำหนัก</h2><button class="icon-btn sm" data-close>${icon('close')}</button></div>
    <label class="fld"><span>วันที่</span><input class="inp" type="date" data-d value="${date}" max="${today()}"></label>
    <div class="fld-row"><label class="fld"><span>น้ำหนัก</span><div class="unit" data-u="กก."><input class="inp" inputmode="decimal" data-w value="${cur.weight || ''}" placeholder="${last || ''}"></div></label>
    <label class="fld"><span>% ไขมัน (ถ้ามี)</span><div class="unit" data-u="%"><input class="inp" inputmode="decimal" data-bf value="${cur.bodyFat || ''}"></div></label></div>
    <label class="fld"><span>รอบเอว (ถ้ามี)</span><div class="unit" data-u="ซม."><input class="inp" inputmode="decimal" data-waist value="${cur.waist || ''}"></div></label>
    <p class="muted small">ชั่งตอนเช้าหลังเข้าห้องน้ำ ก่อนกินอะไร ค่าจะนิ่งที่สุด</p>
    <button class="btn pri block big" data-ok>${icon('check')} บันทึก</button>`);
  $('[data-ok]', s.el).onclick = () => {
    const w = parseFloat($('[data-w]', s.el).value), bf = parseFloat($('[data-bf]', s.el).value), waist = parseFloat($('[data-waist]', s.el).value);
    const d = $('[data-d]', s.el).value || date;
    if (!(w > 20 && w < 400)) { toast('ใส่น้ำหนักให้ถูกต้องก่อนนะ'); return; }
    const f = { weight: Math.round(w * 10) / 10 };
    if (bf > 2 && bf < 70) f.bodyFat = Math.round(bf * 10) / 10;
    if (waist > 30 && waist < 250) f.waist = Math.round(waist);
    logBody(d, f);
    const diff = last ? f.weight - last : 0;
    tap('success');
    toast(diff ? `${fmt(f.weight, 1)} กก. (${diff > 0 ? '+' : ''}${fmt(diff, 1)})` : `บันทึก ${fmt(f.weight, 1)} กก. แล้ว`, stk('balance_scale'));
    s.close();
  };
}

// log a workout without GPS (gym, football, swim...)
export function openManualAct(date = today(), onSaved) {
  let sp = 'gym';
  const now = new Date();
  const s = sheet(`<div class="sh-top">${stk('flexed_biceps')}<h2>เพิ่มกิจกรรมเอง</h2><button class="icon-btn sm" data-close>${icon('close')}</button></div>
    <div class="chips" style="flex-wrap:wrap">${SPORTS.map(x => `<button class="chip ${x.id === sp ? 'on' : ''}" data-sp="${x.id}">${stk(x.st)} ${x.name}</button>`).join('')}</div>
    <div class="fld-row"><label class="fld"><span>วันที่</span><input class="inp" type="date" data-d value="${date}" max="${today()}"></label>
      <label class="fld"><span>เริ่มเวลา</span><input class="inp" type="time" data-t value="${String(now.getHours()).padStart(2, '0')}:00"></label></div>
    <div class="fld-row"><label class="fld"><span>ระยะเวลา</span><div class="unit" data-u="นาที"><input class="inp" inputmode="numeric" data-min value="45"></div></label>
      <label class="fld" data-distf hidden><span>ระยะทาง</span><div class="unit" data-u="กม."><input class="inp" inputmode="decimal" data-km></div></label></div>
    <label class="fld"><span>ชื่อ (ไม่บังคับ)</span><input class="inp" data-title maxlength="60" placeholder="เช่น เล่นอก-ไหล่"></label>
    <div class="big-kcal"><b class="num" data-k>0</b> <span class="muted">kcal (ประมาณ)</span></div>
    <button class="btn pri block big" data-ok>${icon('check')} บันทึก</button>`);
  const calc = () => {
    const min = parseFloat($('[data-min]', s.el).value) || 0, kmv = parseFloat($('[data-km]', s.el).value) || 0;
    const gps = sportOf(sp).gps;
    $('[data-distf]', s.el).hidden = !gps;
    const k = workoutKcal({ type: sp, distance: gps ? kmv * 1000 : 0, moving: min * 60 }, weightOn($('[data-d]', s.el).value));
    $('[data-k]', s.el).textContent = fmt(k);
    return { min, kmv, k };
  };
  s.el.addEventListener('click', e => { const c = e.target.closest('[data-sp]'); if (c) { sp = c.dataset.sp; $$('[data-sp]', s.el).forEach(x => x.classList.toggle('on', x === c)); calc(); } });
  s.el.addEventListener('input', calc);
  calc();
  $('[data-ok]', s.el).onclick = () => {
    const { min, kmv, k } = calc();
    if (!(min > 0)) { toast('ใส่ระยะเวลาก่อนนะ'); return; }
    const d = $('[data-d]', s.el).value || date, t = $('[data-t]', s.el).value || '12:00';
    const [Y, M, D] = d.split('-').map(Number), [h, m] = t.split(':').map(Number);
    const start = new Date(Y, M - 1, D, h, m).getTime();
    const a = saveAct({ sport: sp, start, date: d, moving: Math.round(min * 60), elapsed: Math.round(min * 60), distance: Math.round(kmv * 1000), gain: 0, kcal: k,
      title: $('[data-title]', s.el).value.trim() || sportOf(sp).name, src: 'manual' });
    tap('success');
    toast(`บันทึก ${esc(a.title)} · ${fmt(k)} kcal`, stk(sportOf(sp).st));
    s.close();
    onSaved && onSaved(a);
  };
}
export const weighedToday = () => !!store.get('b:' + today());
export const lastWeighLabel = () => { const l = store.all('body').sort((a, b) => a.date < b.date ? 1 : -1)[0]; return l ? thaiDate(l.date) : ''; };
// weight when the plan started (saved by the profile wizard), else the first weigh-in
export const startWeight = () => { const p = profile(); if (p.startWeight) return p.startWeight; const l = store.all('body').filter(b => b.weight).sort((a, b) => a.date < b.date ? -1 : 1)[0]; return l ? l.weight : p.weight; };
