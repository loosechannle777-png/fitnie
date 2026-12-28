// Home: calorie ring, macros, quick actions, water, meals, workouts, weight, streak
import { icon, stk, esc, fmt, mascot, $ } from '../ui.js';
import { daySummary, profile, MEALS, addWater, weightOn, streak, settings } from '../model.js';
import { today, addD, relDay, greet, dur, km } from '../dates.js';
import { ring } from '../charts.js';
import { sport, bmi } from '../calc.js';
import { openWeigh, startWeight, weighedToday } from '../bodysheet.js';
import { theme } from '../themes.js';
import { tap } from '../native.js';

export function render(el, st, app) {
  const date = st.date;
  const p = profile();
  const S = daySummary(date);
  const t = S.t;
  const over = S.left < 0;
  const mood = theme(settings().theme).mood;
  const w = weightOn(date), w0 = startWeight();
  const cups = Math.max(6, Math.ceil(t.water / 250)), full = Math.floor(S.water / 250);
  const mac = (k, name, color) => {
    const v = S.sum[k], goal = t[k];
    return `<div class="macro"><small><span>${name}</span><span class="num">${fmt(v)}/${fmt(goal)} ก.</span></small>
      <div class="bar-h"><i style="width:${Math.min(100, goal ? v / goal * 100 : 0)}%;background:${color}"></i></div></div>`;
  };
  const n = streak();
  el.innerHTML = `
  <header class="top">
    <div class="hello grow">${mood === 'cute' ? mascot(over ? 'wow' : S.sum.kcal ? 'happy' : 'smile') : ''}
      <div><span class="sub">${greet()}</span><b>${esc(p.name || 'นักสู้')}</b></div></div>
    <div class="daynav"><button class="icon-btn sm" data-day="-1" aria-label="วันก่อน">${icon('left')}</button><b>${relDay(date)}</b>
      <button class="icon-btn sm" data-day="1" ${date >= today() ? 'disabled style="opacity:.35"' : ''} aria-label="วันถัดไป">${icon('right')}</button></div>
  </header>

  ${p.setup ? '' : `<div class="card" style="margin-bottom:12px"><div class="row">${stk('bullseye')}<div class="grow"><b>ตั้งค่าโปรไฟล์ก่อน</b><div class="muted small">ใส่อายุ ส่วนสูง น้ำหนัก แล้ว Fitnie จะคำนวณแคลต่อวันที่เหมาะกับคุณ</div></div></div>
    <button class="btn pri block" style="margin-top:10px" data-act="setup">${icon('sparkle')} เริ่มตั้งค่า (1 นาที)</button></div>`}

  <div class="card">
    <div class="ring-card">
      <div class="ring ${over ? 'over' : ''}">${ring(S.sum.kcal, S.budget)}
        <div class="ring-center"><small>${over ? 'เกินมา' : 'เหลือกินได้'}</small><b class="num">${fmt(Math.abs(S.left))}</b><small>kcal</small></div></div>
      <div class="eq">
        <div>${icon('flag')}เป้าหมาย<b class="num">${fmt(t.kcal)}</b></div>
        <div>${icon('flame')}ออกกำลังกาย<b class="num">+${fmt(S.bonus)}</b></div>
        <div>${icon('food')}กินไปแล้ว<b class="num">−${fmt(S.sum.kcal)}</b></div>
      </div>
    </div>
    <div class="macros">${mac('protein', 'โปรตีน', 'var(--p)')}${mac('carb', 'คาร์บ', 'var(--cb)')}${mac('fat', 'ไขมัน', 'var(--f)')}</div>
  </div>

  <div class="quick" style="margin-top:12px">
    <button data-add="photo"><span class="qi">${icon('camera')}</span>ถ่ายรูปอาหาร</button>
    <button data-add="barcode"><span class="qi">${icon('scan')}</span>สแกนบาร์โค้ด</button>
    <button data-add="search"><span class="qi">${icon('search')}</span>ค้นหาเมนู</button>
    <button data-act="record"><span class="qi">${icon('play')}</span>เริ่มวิ่ง</button>
  </div>

  <div class="sec-h">${stk('droplet')} น้ำ <span class="muted small num">${fmt(S.water)} / ${fmt(t.water)} มล.</span></div>
  <div class="card tight water">
    <div class="cups" style="--n:${cups <= 12 ? cups : Math.ceil(cups / 2)}">${Array.from({ length: cups }, (_, i) => `<span class="cup ${i < full ? 'full' : ''}"></span>`).join('')}</div>
    <button class="icon-btn sm" data-water="-250" aria-label="ลดน้ำ">${icon('minus')}</button>
    <button class="icon-btn" data-water="250" aria-label="เพิ่มน้ำ 1 แก้ว" style="background:var(--pri);color:var(--on);border:0">${icon('plus')}</button>
  </div>

  <div class="sec-h">${stk('fork_and_knife_with_plate')} มื้ออาหาร <a class="sec-a" href="#/food/${date}">ดูทั้งหมด</a></div>
  <div class="card tight">
    ${MEALS.map(m => {
      const x = S.byMeal[m.id];
      return `<div class="meal-row" data-meal="${m.id}" role="button">${stk(m.st)}<div class="t"><b>${m.name}</b>
        <small>${x.items.length ? esc(x.items.map(i => i.name).join(', ')) : 'ยังไม่ได้บันทึก'}</small></div>
        <b class="num">${x.kcal ? fmt(x.kcal) : ''}</b><button class="icon-btn sm" data-add-meal="${m.id}" aria-label="เพิ่ม${m.name}">${icon('plus')}</button></div>`;
    }).join('')}
  </div>

  <div class="sec-h">${stk('person_running')} ออกกำลังกาย <a class="sec-a" href="#/acts">ทั้งหมด</a></div>
  <div class="card tight">
    ${S.acts.length ? S.acts.map(a => `<a class="meal-row" href="#/act/${a.id}" style="color:inherit;text-decoration:none">${stk(sport(a.sport).st)}
      <div class="t"><b>${esc(a.title || sport(a.sport).name)}</b><small>${a.distance ? km(a.distance) + ' กม. · ' : ''}${dur(a.moving)}</small></div><b class="num">${fmt(a.kcal)} kcal</b></a>`).join('')
      : `<div class="row" style="padding:6px 2px"><span class="grow muted small">วันนี้ยังไม่ได้ขยับเลย ออกไปเดินสัก 20 นาทีก็ได้นะ</span><button class="btn sm pri" data-act="record">${icon('play')} เริ่ม</button></div>`}
  </div>

  <div class="grid2" style="margin-top:12px">
    <div class="card tight" data-act="weigh" role="button">
      <div class="muted small">${stk('balance_scale', 'sm')} น้ำหนัก${weighedToday() ? '' : ' · <span style="color:var(--pri)">ชั่งวันนี้</span>'}</div>
      <div class="weight-mini"><b class="num">${w ? fmt(w, 1) : '–'}</b><span class="muted small">กก.${w && w0 && w !== w0 ? `<br>${w < w0 ? '▼' : '▲'} ${fmt(Math.abs(w - w0), 1)} จากเริ่ม` : ''}</span></div>
      ${w && p.height ? `<div class="muted small">BMI ${fmt(bmi(w, p.height), 1)}</div>` : ''}
    </div>
    <div class="card tight">
      <div class="muted small">${stk('fire', 'sm')} ต่อเนื่อง</div>
      <div class="weight-mini"><b class="num">${n}</b><span class="muted small">วันติด</span></div>
      <div class="muted small">${n ? 'บันทึกทุกวันเก่งมาก!' : 'เริ่มจดวันนี้เลย'}</div>
    </div>
  </div>`;

  el.onclick = e => {
    const d = e.target.closest('[data-day]');
    if (d) { tap(); app.setDate(addD(date, +d.dataset.day)); return; }
    const a = e.target.closest('[data-add]');
    if (a) { app.addFood({ tab: a.dataset.add }); return; }
    const am = e.target.closest('[data-add-meal]');
    if (am) { e.stopPropagation(); app.addFood({ meal: am.dataset.addMeal }); return; }
    const wt = e.target.closest('[data-water]');
    if (wt) { tap(); addWater(date, +wt.dataset.water); return; }
    const m = e.target.closest('[data-meal]');
    if (m) { app.go('food', date); return; }
    const act = e.target.closest('[data-act]');
    if (!act) return;
    const k = act.dataset.act;
    if (k === 'record') app.record();
    if (k === 'weigh') openWeigh(date);
    if (k === 'setup') app.setup();
  };
}
