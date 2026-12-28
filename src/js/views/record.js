// Record a run / walk / ride with GPS: full-screen map, live stats, voice cues, pause, lock, summary.
import { icon, stk, esc, fmt, sheet, toast, confirmBox, mascot, confetti, $, $$ } from '../ui.js';
import { createRecorder, savedRecording, clearSaved } from '../recorder.js';
import { settings, saveSettings, saveAct, weightOn } from '../model.js';
import { SPORTS, sport as sportOf, workoutKcal, simplify, encode, routePath } from '../calc.js';
import { dur, pace, km, partOfDay, today } from '../dates.js';
import { watchGPS, keepAwake, say, tap, isNative, isIOS, openLocationSettings } from '../native.js';
import { createMap, setRoute, setMe } from '../map.js';
import { theme } from '../themes.js';

const GPS_SPORTS = SPORTS.filter(s => s.gps);
let open = false;

export function checkResume(app) {
  const s = savedRecording();
  if (!s || s.status === 'ready') return false;
  if (s.status === 'done') {
    // finished but the summary was never saved (app closed) -> offer the summary again
    confirmBox(`มีการ${sportOf(s.sport).name}ที่ยังไม่ได้บันทึก (${km(s.distance)} กม.)<br>บันทึกเก็บไว้ไหม?`, { ok: 'ดูสรุปและบันทึก', cancel: 'ทิ้ง', pose: 'wow' })
      .then(ok => { if (ok) summary(createRecorder({ resume: s }).summary(), app); else clearSaved(); });
    return true;
  }
  confirmBox(`การ${sportOf(s.sport).name}ค้างอยู่ (${km(s.distance)} กม. · ${dur(s.moving)})<br>บันทึกต่อไหม?`, { ok: 'ทำต่อ', cancel: 'ทิ้ง', pose: 'wow' })
    .then(ok => { if (ok) openRecorder(app, { resume: s }); else clearSaved(); });
  return true;
}

export function openRecorder(app, { resume = null } = {}) {
  if (open) return;
  open = true;
  const set = settings();
  let sp = resume ? resume.sport : (GPS_SPORTS.some(s => s.id === set.lastSport) ? set.lastSport : 'run');
  let rec = resume ? createRecorder({ resume }) : null;
  let map = null, stopGps = null, timer = 0, lastFix = null, locked = false, lastRouteDraw = 0, voice = set.voice;
  const wrap = document.createElement('div');
  wrap.className = 'rec';
  wrap.innerHTML = `<div class="map"><div data-map></div>
      <div class="rec-top"><button class="icon-btn" data-x aria-label="ปิด">${icon('down')}</button><span class="gps-pill" data-gps><i></i><span>กำลังหา GPS…</span></span>
      <span class="grow"></span><button class="icon-btn" data-voice aria-label="เสียงบอก">${icon(voice ? 'volume' : 'mute')}</button></div></div>
    <div class="rec-panel">
      <div data-pick class="sport-pick">${GPS_SPORTS.map(s => `<button data-sp="${s.id}" class="${s.id === sp ? 'on' : ''}">${stk(s.st)}${s.name.split('/')[0]}</button>`).join('')}</div>
      <div class="rec-main"><small data-mainlabel>ระยะทาง (กม.)</small><div class="big-num num" data-dist>0.00</div></div>
      <div class="rec-stats"><div><b class="num" data-time>0:00</b><small>เวลา</small></div><div><b class="num" data-pace>–:––</b><small data-pacelabel>เพซ /กม.</small></div><div><b class="num" data-kcal>0</b><small>kcal</small></div></div>
      <div class="rec-btns" data-btns></div>
      <div class="rec-label" data-label></div>
    </div>`;
  document.body.appendChild(wrap);
  document.documentElement.style.overflow = 'hidden';
  const $w = s => $(s, wrap);

  const isRide = () => sp === 'ride';
  const weight = weightOn(today());
  function draw() {
    const s = rec ? rec.state : null;
    $w('[data-pick]').hidden = !!(rec && rec.state.status !== 'ready');
    $w('[data-x]').hidden = !!(rec && ['rec', 'auto', 'paused'].includes(rec.state.status));
    if (s) {
      $w('[data-dist]').textContent = km(s.distance);
      $w('[data-time]').textContent = dur(s.moving);
      if (isRide()) {
        $w('[data-pace]').textContent = s.moving > 0 ? (s.distance / s.moving * 3.6).toFixed(1) : '0.0';
        $w('[data-pacelabel]').textContent = 'กม./ชม.';
      } else {
        const cur = rec.recentPace() || rec.pace();
        $w('[data-pace]').textContent = pace(cur);
      }
      $w('[data-kcal]').textContent = fmt(workoutKcal({ type: sp, distance: s.distance, moving: s.moving, gain: 0 }, weight));
    }
    const st = s ? s.status : 'ready';
    wrap.classList.toggle('paused', st === 'paused');
    const B = $w('[data-btns]');
    const want = st === 'ready' ? 'ready' : st === 'paused' ? 'paused' : 'rec';
    if (B.dataset.mode !== want) {
      B.dataset.mode = want;
      B.innerHTML = want === 'ready' ? `<button class="rbtn go" data-go aria-label="เริ่ม">${icon('play')}</button>`
        : want === 'rec' ? `<button class="rbtn" data-lock aria-label="ล็อกหน้าจอ">${icon('lock')}</button><button class="rbtn go" data-pause aria-label="หยุดพัก">${icon('pause')}</button><span style="width:74px"></span>`
        : `<button class="rbtn go" data-resume aria-label="ไปต่อ">${icon('play')}</button><button class="rbtn stop" data-stop aria-label="จบ (กดค้าง)"><span class="fill"></span>${icon('stop')}</button>`;
    }
    $w('[data-label]').innerHTML = st === 'ready' ? (lastFix && lastFix.acc < 25 ? 'GPS พร้อมแล้ว กดเริ่มได้เลย' : 'รอ GPS สักครู่ (ออกไปที่โล่งจะเร็วขึ้น)')
      : st === 'auto' ? '<span class="auto-tag">หยุดอัตโนมัติ</span> ขยับต่อแล้วจะนับต่อเอง'
      : st === 'paused' ? 'หยุดพักอยู่ · กดค้างปุ่มแดงเพื่อจบ' : (isNative ? 'ปิดหน้าจอได้ ยังบันทึกต่อ' : isIOS ? 'iPhone: เปิดหน้าจอแอปนี้ค้างไว้ระหว่างบันทึก' : 'เปิดหน้าจอแอปนี้ไว้ระหว่างบันทึก');
  }

  function gpsPill(p) {
    const el = $w('[data-gps]');
    const acc = p ? Math.round(p.acc) : 999;
    el.className = 'gps-pill ' + (acc <= 12 ? 'ok' : acc <= 30 ? 'mid' : '');
    el.querySelector('span').textContent = p ? `GPS ±${acc} ม.` : 'กำลังหา GPS…';
  }

  async function startGps() {
    stopGps = await watchGPS(p => {
      lastFix = p;
      gpsPill(p);
      if (rec) rec.fix(p);
      if (map) {
        setMe(map, p.lat, p.lng, !locked);
        if (rec && Date.now() - lastRouteDraw > 2000) { lastRouteDraw = Date.now(); setRoute(map, rec.state.points); }
      }
      draw();
    }, err => {
      if (err === 'denied') {
        $w('[data-label]').innerHTML = 'ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง ' + (isNative ? '<button class="btn sm" data-settings>เปิดการตั้งค่า</button>' : '— อนุญาตตำแหน่งในการตั้งค่าเบราว์เซอร์');
        const b = $w('[data-settings]'); if (b) b.onclick = openLocationSettings;
      }
    }, { message: `กำลังบันทึกการ${sportOf(sp).name}`, title: 'Fitnie' });
  }

  function hookRecorder() {
    rec.on((ev, s) => {
      if (ev.type === 'split' && voice) {
        const avg = s.moving / (s.distance / 1000);
        say(`${ev.km} กิโลเมตร เวลา ${spoken(s.moving)} ${isRide() ? `ความเร็วเฉลี่ย ${(s.distance / s.moving * 3.6).toFixed(1)} กิโลเมตรต่อชั่วโมง` : `เพซกิโลนี้ ${spoken(ev.sec)} เพซเฉลี่ย ${spoken(avg)}`}`);
      }
      if (ev.type === 'split') tap('medium');
      if (ev.type === 'auto' && voice) say(ev.on ? 'หยุดอัตโนมัติ' : 'ไปต่อ');
    });
  }
  if (rec) hookRecorder();

  const start = () => {
    rec = createRecorder({ sport: sp, autoPause: set.autoPause && sp !== 'hike' });
    hookRecorder();
    rec.start();
    saveSettings({ lastSport: sp });
    tap('heavy');
    if (voice) say(`เริ่มบันทึกการ${sportOf(sp).name} สู้ ๆ`);
    if (lastFix) rec.fix({ ...lastFix, t: Date.now() });
    draw();
  };

  wrap.addEventListener('click', async e => {
    if (locked) return;
    const t = e.target;
    const spb = t.closest('[data-sp]');
    if (spb) { sp = spb.dataset.sp; $$('[data-sp]', wrap).forEach(b => b.classList.toggle('on', b === spb)); tap(); draw(); return; }
    if (t.closest('[data-go]')) {
      if (!lastFix || lastFix.acc > 40) {
        if (!await confirmBox('GPS ยังไม่แม่น ระยะทางช่วงแรกอาจคลาดเคลื่อน<br>เริ่มเลยไหม?', { ok: 'เริ่มเลย', cancel: 'รอ GPS' })) return;
      }
      start(); return;
    }
    if (t.closest('[data-pause]')) { rec.pause(); tap('medium'); if (voice) say('หยุดพัก'); draw(); return; }
    if (t.closest('[data-resume]')) { rec.resume(); tap('medium'); if (voice) say('ไปต่อ'); draw(); return; }
    if (t.closest('[data-lock]')) { lock(); return; }
    if (t.closest('[data-voice]')) {
      voice = !voice; saveSettings({ voice });
      $w('[data-voice]').innerHTML = icon(voice ? 'volume' : 'mute');
      toast(voice ? 'เปิดเสียงบอกทุกกิโลเมตร' : 'ปิดเสียงบอก');
      if (voice) say('เปิดเสียงแล้ว');
      return;
    }
    if (t.closest('[data-x]')) { close(); return; }
  });

  // finish = press and hold the red button (no accidental stops)
  let holdT = 0;
  wrap.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-stop]');
    if (!b || locked) return;
    b.classList.add('hold');
    holdT = setTimeout(() => { b.classList.remove('hold'); finish(); }, 900);
  });
  const cancelHold = () => { clearTimeout(holdT); const b = $w('[data-stop]'); if (b) b.classList.remove('hold'); };
  wrap.addEventListener('pointerup', cancelHold);
  wrap.addEventListener('pointercancel', cancelHold);
  wrap.addEventListener('pointerleave', cancelHold);

  function lock() {
    locked = true;
    const l = document.createElement('div');
    l.className = 'lockscreen';
    l.innerHTML = `<button class="btn big" data-unlock>${icon('unlock')} กดค้างเพื่อปลดล็อก</button>`;
    wrap.appendChild(l);
    let t = 0;
    const b = l.querySelector('[data-unlock]');
    b.addEventListener('pointerdown', () => { t = setTimeout(() => { locked = false; l.remove(); tap(); }, 700); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => clearTimeout(t)));
  }

  function finish() {
    if (rec.state.distance < 30 && rec.state.moving < 60) {
      confirmBox('ยังสั้นมาก ทิ้งการบันทึกนี้ไหม?', { ok: 'ทิ้ง', cancel: 'บันทึกต่อ', danger: true }).then(ok => { if (ok) { rec.discard(); close(true); } });
      return;
    }
    const sum = rec.finish();
    tap('success');
    if (voice) say(`จบแล้ว ระยะทาง ${km(sum.distance)} กิโลเมตร เวลา ${spoken(sum.moving)} เก่งมาก`);
    close(true);
    summary(sum, app);
  }

  function close(force = false) {
    if (!force && rec && ['rec', 'auto', 'paused'].includes(rec.state.status)) return;
    clearInterval(timer);
    if (stopGps) stopGps();
    keepAwake(false);
    try { map && map.remove(); } catch {}
    wrap.remove();
    document.documentElement.style.overflow = '';
    open = false;
    app.closeRecorder = null;
  }
  // Android back button: minimise instead of losing a recording
  app.closeRecorder = () => { if (rec && ['rec', 'auto', 'paused'].includes(rec.state.status)) return false; close(); return true; };

  timer = setInterval(() => { if (rec) { rec.tick(); draw(); } }, 1000);
  if (set.keepAwake) keepAwake(true);
  draw();
  startGps();
  createMap($w('[data-map]'), { style: theme(set.theme).map, zoom: 15.5 }).then(m => {
    map = m;
    if (lastFix) setMe(map, lastFix.lat, lastFix.lng);
    if (rec) setRoute(map, rec.state.points, { fit: rec.state.points.length > 1 });
  }).catch(() => { $w('[data-map]').innerHTML = '<div class="empty" style="padding-top:40px">ออฟไลน์อยู่ แผนที่ไม่ขึ้น แต่ยังบันทึก GPS ได้</div>'; });
}

// 372 s -> "6 นาที 12 วินาที"
function spoken(sec) {
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return [h && `${h} ชั่วโมง`, m && `${m} นาที`, (!h && s) && `${s} วินาที`].filter(Boolean).join(' ') || '0 วินาที';
}

// ---------- after the workout ----------
const FEELS = [['woozy_face', 'เหนื่อยมาก'], ['hot_face', 'หนัก'], ['smiling_face_with_smiling_eyes', 'สบาย'], ['smiling_face_with_sunglasses', 'ฟิตมาก'], ['star_struck', 'ดีที่สุด']];
export function summary(sum, app) {
  const sp = sportOf(sum.sport);
  const pts = simplify(sum.points.map(p => [p[0], p[1]]), 3).slice(0, 4000);
  const title0 = `${sp.name.split('/')[0]}ตอน${partOfDay(new Date(sum.start))}`;
  const kcal = workoutKcal({ type: sum.sport, distance: sum.distance, moving: sum.moving, gain: sum.gain }, weightOn(today()));
  let feel = '';
  const avgPace = sum.distance > 0 ? sum.moving / (sum.distance / 1000) : 0;
  const best = sum.splits.length ? Math.min(...sum.splits) : 0;
  const s = sheet(`<div class="sh-top">${stk(sp.st)}<h2>สรุปการ${esc(sp.name.split('/')[0])}</h2></div>
    <svg class="thumb" viewBox="0 0 100 60" style="width:100%;height:150px" preserveAspectRatio="xMidYMid meet"><path d="${routePath(pts, 100, 60)}"/></svg>
    <div class="stat-row" style="margin:12px 0"><div class="stat"><small>ระยะทาง</small><b class="num">${km(sum.distance)}<small>กม.</small></b></div>
      <div class="stat"><small>เวลา</small><b class="num">${dur(sum.moving)}</b></div>
      <div class="stat"><small>${sum.sport === 'ride' ? 'ความเร็ว' : 'เพซเฉลี่ย'}</small><b class="num">${sum.sport === 'ride' ? (sum.moving ? (sum.distance / sum.moving * 3.6).toFixed(1) : '0') + '<small>กม./ชม.</small>' : pace(avgPace)}</b></div></div>
    <div class="stat-row"><div class="stat"><small>เผาผลาญ</small><b class="num">${fmt(kcal)}<small>kcal</small></b></div>
      <div class="stat"><small>ขึ้นเนิน</small><b class="num">${fmt(sum.gain)}<small>ม.</small></b></div>
      <div class="stat"><small>เวลารวมพัก</small><b class="num">${dur(sum.elapsed)}</b></div></div>
    ${sum.splits.length ? `<h3 style="margin:14px 2px 4px;font-size:15px">แยกรายกิโล</h3><table class="splits">${sum.splits.map((x, i) => `<tr class="${x === best ? 'best' : ''}"><td>กม. ${i + 1}</td><td class="num">${pace(x)}</td><td><div class="pbar" style="width:${Math.round(best / x * 100)}%"></div></td></tr>`).join('')}</table>` : ''}
    <label class="fld"><span>ชื่อ</span><input class="inp" data-title maxlength="60" value="${esc(title0)}"></label>
    <div class="muted small" style="margin:4px 2px">รู้สึกยังไง</div>
    <div class="chips">${FEELS.map(([st, n]) => `<button class="chip" data-feel="${st}">${stk(st)} ${n}</button>`).join('')}</div>
    <label class="fld"><span>บันทึกเพิ่ม</span><textarea class="inp" data-note rows="2" maxlength="300" placeholder="เส้นทาง อากาศ อาการ…"></textarea></label>
    <div class="foot"><button class="btn danger" data-del>${icon('trash')} ทิ้ง</button><button class="btn pri" data-ok>${icon('check')} บันทึก</button></div>`, { dismiss: false });
  s.el.addEventListener('click', async e => {
    const f = e.target.closest('[data-feel]');
    if (f) { feel = f.dataset.feel; $$('[data-feel]', s.el).forEach(x => x.classList.toggle('on', x === f)); tap(); return; }
    if (e.target.closest('[data-del]')) {
      if (await confirmBox('ทิ้งการบันทึกนี้จริง ๆ ใช่ไหม?', { ok: 'ทิ้ง', danger: true })) { clearSaved(); s.close(); }
      return;
    }
    if (e.target.closest('[data-ok]')) {
      const a = saveAct({ sport: sum.sport, start: sum.start, moving: sum.moving, elapsed: sum.elapsed, distance: sum.distance, gain: sum.gain, kcal,
        splits: sum.splits, poly: encode(pts), title: $('[data-title]', s.el).value.trim() || title0, note: $('[data-note]', s.el).value.trim(), feel, src: 'gps' });
      clearSaved();
      s.close();
      const r = s.el.getBoundingClientRect();
      confetti(innerWidth / 2, Math.max(120, r.top), 22);
      toast(`บันทึกแล้ว · ${km(a.distance)} กม. · ${fmt(a.kcal)} kcal`, stk('trophy'));
      app.go('act', a.id);
    }
  });
}
