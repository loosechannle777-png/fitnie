// Activities: weekly stats, personal records, list with route thumbnails, and one activity in detail.
import { icon, stk, esc, fmt, mascot, toast, confirmBox, $ } from '../ui.js';
import { acts, saveAct } from '../model.js';
import { sport, decode, routePath } from '../calc.js';
import { today, addD, weekStart, dur, pace, km, thaiDate, clock, DAYS_S, dow } from '../dates.js';
import { openManualAct } from '../bodysheet.js';
import { createMap, setRoute, pins } from '../map.js';
import { theme } from '../themes.js';
import { settings } from '../model.js';
import * as store from '../store.js';

function thumb(a) {
  const pts = a.poly ? decode(a.poly) : [];
  if (pts.length < 2) return `<div class="thumb" style="display:grid;place-items:center">${stk(sport(a.sport).st)}</div>`;
  const d = routePath(pts, 84, 84, 8);
  const [s] = d.match(/M[\d.]+ [\d.]+/) || [''];
  const e = d.match(/[\d.]+ [\d.]+$/);
  const [sx, sy] = s.slice(1).split(' '), [ex, ey] = e ? e[0].split(' ') : [sx, sy];
  return `<svg class="thumb" viewBox="0 0 84 84"><path d="${d}"/><circle class="s" cx="${sx}" cy="${sy}" r="3.6"/><circle class="e" cx="${ex}" cy="${ey}" r="3.6"/></svg>`;
}
const isRide = a => a.sport === 'ride';
const speedOrPace = a => isRide(a) ? `${a.moving ? (a.distance / a.moving * 3.6).toFixed(1) : 0}<small>กม./ชม.</small>` : `${pace(a.distance ? a.moving / (a.distance / 1000) : 0)}<small>/กม.</small>`;

// best time over an exact distance using km splits (needs whole km)
function bestOver(list, kmN) {
  let best = 0;
  for (const a of list) {
    const s = a.splits || [];
    for (let i = 0; i + kmN <= s.length; i++) {
      const t = s.slice(i, i + kmN).reduce((x, y) => x + y, 0);
      if (!best || t < best) best = t;
    }
  }
  return best;
}

export function render(el, st, app) {
  if (st.view === 'act') return detail(el, st.param, app);
  const list = acts();
  const ws = weekStart(today());
  const days = Array.from({ length: 7 }, (_, i) => addD(ws, i));
  const week = list.filter(a => a.date >= ws);
  const tot = week.reduce((s, a) => ({ d: s.d + (a.distance || 0), t: s.t + (a.moving || 0), k: s.k + (a.kcal || 0) }), { d: 0, t: 0, k: 0 });
  const perDay = days.map(d => list.filter(a => a.date === d).reduce((s, a) => s + (a.moving || 0), 0));
  const maxDay = Math.max(1, ...perDay);
  const runs = list.filter(a => a.sport === 'run');
  const pr1 = bestOver(runs, 1), pr5 = bestOver(runs, 5), longest = Math.max(0, ...runs.map(a => a.distance || 0));
  el.innerHTML = `
  <header class="top"><h1>กิจกรรม<span class="sub">วิ่ง เดิน ปั่น และอื่น ๆ</span></h1>
    <button class="icon-btn" data-manual aria-label="เพิ่มกิจกรรมเอง">${icon('plus')}</button></header>
  <div class="card">
    <div class="muted small">สัปดาห์นี้</div>
    <div class="stat-row" style="margin-top:4px"><div class="stat"><small>ระยะทาง</small><b class="num">${km(tot.d, 1)}<small>กม.</small></b></div>
      <div class="stat"><small>เวลา</small><b class="num">${dur(tot.t, { long: false })}</b></div>
      <div class="stat"><small>เผาผลาญ</small><b class="num">${fmt(tot.k)}<small>kcal</small></b></div></div>
    <div class="week-bars">${days.map((d, i) => `<div class="${d === today() ? 'today' : ''}"><i style="height:${Math.round(perDay[i] / maxDay * 70) + 3}px;${perDay[i] ? '' : 'opacity:.25'}"></i>${DAYS_S[dow(d)]}</div>`).join('')}</div>
  </div>
  ${runs.length ? `<div class="sec-h">${stk('trophy')} สถิติวิ่งที่ดีที่สุด</div>
  <div class="prs"><div class="pr">${stk('stopwatch')}<b class="num">${pr1 ? dur(pr1) : '–'}</b><small>1 กม. เร็วสุด</small></div>
    <div class="pr">${stk('1st_place_medal')}<b class="num">${pr5 ? dur(pr5) : '–'}</b><small>5 กม. เร็วสุด</small></div>
    <div class="pr">${stk('chequered_flag')}<b class="num">${longest ? km(longest, 1) : '–'}</b><small>ไกลสุด (กม.)</small></div></div>` : ''}
  <div class="sec-h">${stk('person_running')} ล่าสุด</div>
  ${list.length ? list.slice(0, 60).map(a => `<a class="card act" href="#/act/${a.id}" style="color:inherit;text-decoration:none;display:grid">
    <div><div class="act-h">${stk(sport(a.sport).st)}<div><b>${esc(a.title || sport(a.sport).name)}</b><small>${thaiDate(a.date, { weekday: true })} · ${clock(a.start)}${a.feel ? ' ' + stk(a.feel, 'sm') : ''}</small></div></div>
      <div class="stat-row">${a.distance ? `<div class="stat"><small>ระยะ</small><b class="num">${km(a.distance)}<small>กม.</small></b></div>` : ''}
        <div class="stat"><small>เวลา</small><b class="num">${dur(a.moving)}</b></div>
        ${a.distance ? `<div class="stat"><small>${isRide(a) ? 'ความเร็ว' : 'เพซ'}</small><b class="num">${speedOrPace(a)}</b></div>` : `<div class="stat"><small>kcal</small><b class="num">${fmt(a.kcal)}</b></div>`}</div></div>
    ${thumb(a)}</a>`).join('<div style="height:10px"></div>')
    : `<div class="empty">${mascot('happy')}<p>ยังไม่มีกิจกรรม<br>กดปุ่มกลางด้านล่างเพื่อเริ่มวิ่งครั้งแรก!</p><button class="btn pri" data-rec>${icon('play')} เริ่มบันทึก</button></div>`}`;
  el.onclick = e => {
    if (e.target.closest('[data-manual]')) openManualAct(today());
    if (e.target.closest('[data-rec]')) app.record();
  };
}

let map = null;
export function cleanup() { try { map && map.remove(); } catch {} map = null; }

function detail(el, id, app) {
  const a = store.get(id);
  if (!a) { el.innerHTML = `<div class="empty">${mascot('wow')}<p>ไม่พบกิจกรรมนี้</p><a class="btn" href="#/acts">กลับ</a></div>`; return; }
  const sp = sport(a.sport);
  const pts = a.poly ? decode(a.poly) : [];
  const splits = a.splits || [];
  const best = splits.length ? Math.min(...splits) : 0;
  el.innerHTML = `
  <header class="top"><a class="icon-btn" href="#/acts" aria-label="กลับ">${icon('left')}</a><h1 style="font-size:20px">${esc(a.title || sp.name)}<span class="sub">${thaiDate(a.date, { weekday: true, year: true, short: false })} · ${clock(a.start)}</span></h1>
    <button class="icon-btn" data-share aria-label="แชร์">${icon('share')}</button></header>
  ${pts.length > 1 ? '<div class="mapbox" data-map></div>' : ''}
  <div class="card" style="margin-top:12px">
    <div class="stat-row">${a.distance ? `<div class="stat"><small>ระยะทาง</small><b class="num">${km(a.distance)}<small>กม.</small></b></div>` : `<div class="stat"><small>ประเภท</small><b style="font-size:16px">${esc(sp.name)}</b></div>`}
      <div class="stat"><small>เวลาเคลื่อนที่</small><b class="num">${dur(a.moving)}</b></div>
      ${a.distance ? `<div class="stat"><small>${isRide(a) ? 'ความเร็วเฉลี่ย' : 'เพซเฉลี่ย'}</small><b class="num">${speedOrPace(a)}</b></div>` : '<div></div>'}</div>
    <div class="stat-row" style="margin-top:10px"><div class="stat"><small>เผาผลาญ</small><b class="num">${fmt(a.kcal)}<small>kcal</small></b></div>
      <div class="stat"><small>ขึ้นเนิน</small><b class="num">${fmt(a.gain || 0)}<small>ม.</small></b></div>
      <div class="stat"><small>เวลารวม</small><b class="num">${dur(a.elapsed || a.moving)}</b></div></div>
    ${a.note ? `<p style="margin:12px 2px 0">${esc(a.note)}</p>` : ''}
  </div>
  ${splits.length ? `<div class="sec-h">${stk('stopwatch')} แยกรายกิโล</div><div class="card tight"><table class="splits">
    ${splits.map((x, i) => `<tr class="${x === best ? 'best' : ''}"><td>กม. ${i + 1}${x === best ? ' ' + stk('fire', 'sm') : ''}</td><td class="num">${isRide(a) ? (3600 / x).toFixed(1) + ' กม./ชม.' : pace(x)}</td><td><div class="pbar" style="width:${Math.round(best / x * 100)}%"></div></td></tr>`).join('')}</table></div>` : ''}
  <div class="grid2" style="margin-top:14px"><button class="btn" data-rename>${icon('edit')} แก้ชื่อ</button><button class="btn danger" data-del>${icon('trash')} ลบ</button></div>`;
  if (pts.length > 1) {
    cleanup();
    createMap($('[data-map]', el), { interactive: true, style: theme(settings().theme).map }).then(m => {
      map = m; setRoute(m, pts, { fit: true }); pins(m, pts);
    }).catch(() => { const b = $('[data-map]', el); if (b) b.innerHTML = `<svg class="thumb" viewBox="0 0 100 60" style="width:100%;height:100%"><path d="${routePath(pts, 100, 60)}"/></svg>`; });
  }
  el.onclick = async e => {
    if (e.target.closest('[data-del]')) {
      if (await confirmBox(`ลบ “${esc(a.title || sp.name)}”?`, { ok: 'ลบ', danger: true })) { store.remove(a.id); toast('ลบแล้ว'); location.hash = '#/acts'; }
    }
    if (e.target.closest('[data-rename]')) {
      const { promptBox } = await import('../ui.js');
      const v = await promptBox('ชื่อกิจกรรม', a.title || '');
      if (v) saveAct({ ...a, title: v });
    }
    if (e.target.closest('[data-share]')) {
      const text = `${a.title || sp.name} · ${a.distance ? km(a.distance) + ' กม. · ' : ''}${dur(a.moving)}${a.distance && !isRide(a) ? ' · เพซ ' + pace(a.moving / (a.distance / 1000)) + '/กม.' : ''} · ${fmt(a.kcal)} kcal — บันทึกด้วย Fitnie`;
      try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('คัดลอกสรุปแล้ว'); } } catch {}
    }
  };
}
