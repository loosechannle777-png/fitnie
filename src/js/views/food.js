// Food diary for one day, grouped by meal
import { icon, stk, esc, fmt, mascot, toast } from '../ui.js';
import { daySummary, MEALS, foodsOn, addFood } from '../model.js';
import { today, addD, relDay } from '../dates.js';
import { openEntry } from '../foodsheet.js';
import { tap } from '../native.js';

export function render(el, st, app) {
  const date = st.date;
  const S = daySummary(date);
  const pct = S.budget ? Math.min(100, S.sum.kcal / S.budget * 100) : 0;
  const foodRow = f => `<div class="food" data-id="${f.id}" role="button">
    <span class="th">${f.thumb ? `<img src="${f.thumb}" alt="" style="width:100%;height:100%;object-fit:cover">` : stk(f.st || 'fork_and_knife_with_plate')}</span>
    <div class="t"><b>${esc(f.name)}</b><small>${esc(f.portion || '')}${f.src === 'ai' ? ' · <span class="badge ai">AI</span>' : ''}${f.src === 'barcode' ? ' · บาร์โค้ด' : ''}</small></div>
    <div class="k num">${fmt(f.kcal)}<small>P${fmt(f.protein)} C${fmt(f.carb)} F${fmt(f.fat)}</small></div></div>`;
  el.innerHTML = `
  <header class="top"><h1>ไดอารี่อาหาร<span class="sub">${relDay(date)}</span></h1>
    <div class="daynav"><button class="icon-btn sm" data-day="-1">${icon('left')}</button>
    <button class="icon-btn sm" data-day="1" ${date >= today() ? 'disabled style="opacity:.35"' : ''}>${icon('right')}</button></div></header>
  <div class="card tight">
    <div class="row"><b class="num" style="font-size:22px">${fmt(S.sum.kcal)}</b><span class="muted small">/ ${fmt(S.budget)} kcal</span>
      <span class="grow"></span><span class="small ${S.left < 0 ? 'err' : 'muted'}" style="margin:0">${S.left < 0 ? 'เกิน ' + fmt(-S.left) : 'เหลือ ' + fmt(S.left)}</span></div>
    <div class="bar-h"><i style="width:${pct}%;background:${S.left < 0 ? 'var(--bad)' : 'linear-gradient(90deg,var(--pri),var(--pri2))'}"></i></div>
    <div class="row small muted" style="margin-top:8px;justify-content:space-between">
      <span>โปรตีน <b style="color:var(--ink)">${fmt(S.sum.protein)}</b>/${S.t.protein} ก.</span><span>คาร์บ <b style="color:var(--ink)">${fmt(S.sum.carb)}</b>/${S.t.carb}</span><span>ไขมัน <b style="color:var(--ink)">${fmt(S.sum.fat)}</b>/${S.t.fat}</span></div>
  </div>
  ${MEALS.map(m => {
    const x = S.byMeal[m.id];
    return `<div class="card meal"><div class="meal-h">${stk(m.st)}<b>${m.name}</b><span class="k num">${x.kcal ? fmt(x.kcal) + ' kcal' : ''}</span></div>
      ${x.items.map(foodRow).join('')}
      <div class="row" style="gap:6px"><button class="add-meal" data-add="${m.id}">${icon('plus')} เพิ่ม${m.name}</button>
      ${!x.items.length && foodsOn(addD(date, -1)).some(f => f.meal === m.id) ? `<button class="btn sm ghost" data-copy="${m.id}" title="เหมือนเมื่อวาน">${icon('copy')}</button>` : ''}</div></div>`;
  }).join('')}
  ${S.foods.length ? '' : `<div class="empty">${mascot('smile')}<p>ยังไม่มีอะไรในไดอารี่${relDay(date) === 'วันนี้' ? 'วันนี้' : ''}<br>ถ่ายรูปอาหารให้ AI ช่วยนับแคลก็ได้นะ</p></div>`}`;

  el.onclick = e => {
    const d = e.target.closest('[data-day]');
    if (d) { tap(); app.setDate(addD(date, +d.dataset.day)); return; }
    const a = e.target.closest('[data-add]');
    if (a) { app.addFood({ meal: a.dataset.add }); return; }
    const c = e.target.closest('[data-copy]');
    if (c) {
      const list = foodsOn(addD(date, -1)).filter(f => f.meal === c.dataset.copy);
      list.forEach(f => { const { id, updatedAt, at, ...rest } = f; addFood({ ...rest, date }); });
      tap('success');
      toast(`คัดลอก ${list.length} รายการจากเมื่อวานแล้ว`);
      return;
    }
    const f = e.target.closest('[data-id]');
    if (f) openEntry(S.foods.find(x => x.id === f.dataset.id));
  };
}
