// Me: profile + targets, body weight chart, themes, watch connections, settings, account, data
import { icon, stk, esc, fmt, mascot, sheet, toast, confirmBox, $, $$ } from '../ui.js';
import { profile, saveProfile, settings, saveSettings, bodyLogs, weightOn } from '../model.js';
import { targets, bmi, bmiLabel, ACTIVITY, GOALS } from '../calc.js';
import { THEMES, MOODS, theme as themeOf } from '../themes.js';
import { today, thaiDate } from '../dates.js';
import { line } from '../charts.js';
import { openWeigh, startWeight } from '../bodysheet.js';
import { openProfileEditor } from '../onboard.js';
import { openAccount } from '../account.js';
import * as sync from '../sync.js';
import * as store from '../store.js';
import { isNative, isIOS, isAndroid, isStandalone, canRemind, scheduleReminders, setHaptics, tap, shareLink } from '../native.js';
import { VERSION, APP_URL, APK_URL } from '../config.js';

const AVATARS = ['person_running', 'person_lifting_weights', 'person_biking', 'person_swimming', 'flexed_biceps', 'fire', 'high_voltage', 'rocket', 'trophy',
  'smiling_face_with_sunglasses', 'star_struck', 'avocado', 'strawberry', 'cat_face', 'dog_face', 'rabbit_face', 'panda', 'tiger_face', 'unicorn', 'penguin', 'leopard', 'sparkles', 'crown', 'gem_stone'];
export const avatarHtml = p => p.avatar ? `<span class="avatar">${stk(p.avatar)}</span>` : `<span class="avatar">${mascot('happy')}</span>`;

const sw = (key, on, label, hint = '') => `<label class="setting"><div class="t">${label}${hint ? `<small>${hint}</small>` : ''}</div><span class="switch"><input type="checkbox" data-set="${key}" ${on ? 'checked' : ''}><i></i></span></label>`;

export function render(el, st, app) {
  const p = profile(), s = settings();
  const t = targets(p, weightOn(today()));
  const ses = sync.getSession();
  const logs = bodyLogs().filter(b => b.weight);
  const recent = logs.slice(-120);
  const w = weightOn(today()), w0 = startWeight();
  const b = bmi(w, p.height);
  const act = ACTIVITY.find(a => a.id === p.activity), goal = GOALS.find(g => g.id === p.goal);
  const statusTxt = { off: 'ยังไม่ได้เข้าสู่ระบบ · เก็บในเครื่องนี้', idle: 'เชื่อมบัญชีแล้ว', syncing: 'กำลังซิงค์…', ok: 'ซิงค์แล้ว', error: 'ซิงค์ไม่สำเร็จ', offline: 'ออฟไลน์ · จะซิงค์เมื่อต่อเน็ต' };
  const ss = sync.getStatus();
  el.innerHTML = `
  <header class="top"><h1>ฉัน</h1><button class="icon-btn" data-edit aria-label="แก้โปรไฟล์">${icon('edit')}</button></header>
  <div class="card">
    <div class="me-head"><button data-avatar aria-label="เปลี่ยนรูป">${avatarHtml(p)}</button>
      <div class="grow"><b>${esc(p.name || 'ตั้งชื่อเล่นก่อนนะ')}</b>
        <div class="muted small">${ses ? '@' + esc(ses.username) + ' · ' : ''}${statusTxt[ss.state] || ''}${ss.error && ss.state === 'error' ? ' (' + esc(ss.error) + ')' : ''}</div></div>
      <button class="btn sm ${ses ? '' : 'pri'}" data-account>${icon(ses ? 'gear' : 'user')} ${ses ? 'บัญชี' : 'เข้าสู่ระบบ'}</button></div>
  </div>

  <div class="sec-h">${stk('bullseye')} เป้าหมายต่อวัน <button class="sec-a" data-edit>ปรับแผน</button></div>
  <div class="card">
    <div class="targets"><div><b class="num">${fmt(t.kcal)}</b><small>kcal</small></div><div><b class="num">${t.protein}</b><small>โปรตีน ก.</small></div><div><b class="num">${t.carb}</b><small>คาร์บ ก.</small></div><div><b class="num">${t.fat}</b><small>ไขมัน ก.</small></div></div>
    <p class="muted small" style="margin:10px 2px 0">${p.setup ? `${esc(goal ? goal.name : '')}${p.goal !== 'keep' ? ` ${p.rate} กก./สัปดาห์` : ''} · ${esc(act ? act.name : '')} · BMR ${fmt(t.bmr)} · TDEE ${fmt(t.tdee)} kcal · น้ำ ${fmt(t.water)} มล.` : 'ยังไม่ได้ตั้งค่า ตัวเลขนี้เป็นค่าเริ่มต้น'}</p>
  </div>

  <div class="sec-h">${stk('balance_scale')} น้ำหนัก <button class="sec-a" data-weigh>+ ชั่งน้ำหนัก</button></div>
  <div class="card">
    <div class="stat-row"><div class="stat"><small>ตอนนี้</small><b class="num">${w ? fmt(w, 1) : '–'}<small>กก.</small></b></div>
      <div class="stat"><small>เปลี่ยนไป</small><b class="num">${w && w0 ? (w - w0 > 0 ? '+' : '') + fmt(w - w0, 1) : '–'}<small>กก.</small></b></div>
      <div class="stat"><small>เป้าหมาย</small><b class="num">${p.targetWeight ? fmt(p.targetWeight, 1) : '–'}<small>กก.</small></b></div></div>
    ${recent.length > 1 ? `<div style="margin-top:10px">${line(recent.map(x => ({ x: new Date(x.date), y: x.weight })), { target: p.targetWeight || 0, unit: '' })}</div>` : `<p class="muted small">ชั่งน้ำหนักวันละครั้ง (หรือสัปดาห์ละ 2–3 ครั้ง) แล้วจะเห็นกราฟตรงนี้</p>`}
    ${b ? `<p class="muted small" style="margin:6px 2px 0">BMI ${fmt(b, 1)} · ${bmiLabel(b)} (เกณฑ์เอเชีย)</p>` : ''}
    ${logs.length ? `<details style="margin-top:8px"><summary class="small muted">ประวัติ ${logs.length} ครั้ง</summary>${logs.slice(-30).reverse().map(x => `<div class="list-row"><div class="t">${thaiDate(x.date, { year: true })}<small>${x.bodyFat ? 'ไขมัน ' + x.bodyFat + '%' : ''}${x.waist ? ' · เอว ' + x.waist + ' ซม.' : ''}</small></div><b class="num">${fmt(x.weight, 1)}</b><button class="icon-btn sm clear" data-delw="${x.id}" aria-label="ลบ">${icon('trash')}</button></div>`).join('')}</details>` : ''}
  </div>

  <div class="sec-h">${stk('artist_palette')} ธีม</div>
  <div class="card">
    ${MOODS.map(m => `<div class="mood-h"><b>${m.name}</b><small>${m.hint}</small></div>
      <div class="themes">${THEMES.filter(x => x.mood === m.id).map(x => `<button class="th-card ${s.theme === x.id ? 'on' : ''}" data-theme="${x.id}" style="background:${x.grad ? x.grad : x.c.bg};color:${x.c.ink};font-family:'${m.font}',sans-serif">
        <b>${x.name}</b><span class="sw"><i style="background:${x.c.pri}"></i><i style="background:${x.c.acc}"></i><i style="background:${x.c.f}"></i></span>
        <span class="mini" style="background:linear-gradient(90deg,${x.c.pri},${x.c.pri2})"></span>${stk(x.st)}</button>`).join('')}</div>`).join('')}
  </div>

  <div class="sec-h">${stk('watch')} นาฬิกา & แอปสุขภาพ</div>
  <div class="card tight">
    <div class="conn">${stk('watch')}<div class="t"><b>Xiaomi / Redmi Watch</b><small>ผ่าน Mi Fitness → Health Connect (ก้าวเดิน หัวใจ การนอน)</small></div><span class="badge">เร็ว ๆ นี้</span></div>
    <div class="conn">${stk('red_apple')}<div class="t"><b>Apple Watch</b><small>ผ่าน Apple Health + คำสั่งลัด (Shortcuts) บน iPhone</small></div><span class="badge">เร็ว ๆ นี้</span></div>
    <div class="conn">${stk('anatomical_heart')}<div class="t"><b>วัดหัวใจสด ๆ ระหว่างวิ่ง</b><small>นาฬิกา/สายคาดอกที่ปล่อยสัญญาณ Bluetooth</small></div><span class="badge">เร็ว ๆ นี้</span></div>
    <div class="conn">${stk('chequered_flag')}<div class="t"><b>Strava</b><small>ดึงกิจกรรมจากนาฬิกาทุกยี่ห้อที่ซิงค์กับ Strava</small></div><span class="badge">เร็ว ๆ นี้</span></div>
  </div>

  <div class="sec-h">${stk('person_running')} ระหว่างบันทึกกิจกรรม</div>
  <div class="card tight">
    ${sw('voice', s.voice, 'เสียงบอกทุก 1 กม.', 'เวลา เพซ ระยะทาง เป็นภาษาไทย')}
    ${sw('autoPause', s.autoPause, 'หยุดอัตโนมัติ', 'หยุดนับเวลาเมื่อยืนนิ่ง เช่น รอไฟแดง')}
    ${sw('keepAwake', s.keepAwake, 'เปิดหน้าจอค้างไว้', isNative ? 'ปิดได้ แอปบันทึกต่อแม้ปิดจอ' : 'ในเบราว์เซอร์ต้องเปิดหน้าจอไว้')}
  </div>

  ${canRemind ? `<div class="sec-h">${stk('bell')} แจ้งเตือน</div><div class="card tight">
    ${sw('r_meals', s.remind.on && s.remind.meals, 'เตือนจดอาหาร', '8:00 · 12:30 · 19:00')}
    ${sw('r_water', s.remind.on && s.remind.water, 'เตือนดื่มน้ำ', '10:00 · 13:00 · 16:00 · 19:00')}
    ${sw('r_weigh', s.remind.on && s.remind.weigh, 'เตือนชั่งน้ำหนัก', 'ทุกเช้า 7:00')}</div>` : ''}

  <div class="sec-h">${stk('party_popper')} ชวนเพื่อน & ติดตั้ง</div>
  <div class="card tight">
    <button class="setting" data-share style="width:100%;text-align:left">${icon('share')}<div class="t">ชวนเพื่อนมาใช้ Fitnie<small>ส่งลิงก์ทาง LINE หรือแอปไหนก็ได้ · แต่ละคนสมัครบัญชีของตัวเอง</small></div></button>
    ${!isNative && isAndroid ? `<a class="setting" data-apk href="${APK_URL}" style="color:inherit;text-decoration:none">${icon('download')}<div class="t">โหลดแอป Android (APK)<small>แนะนำ · บันทึกการวิ่งตอนปิดจอได้ มีแจ้งเตือน สแกนบาร์โค้ดไวกว่า</small></div></a>` : ''}
    ${!isStandalone ? `<button class="setting" data-install style="width:100%;text-align:left">${icon('download')}<div class="t">ติดตั้งเป็นแอปจากเว็บ<small>${isIOS ? 'Safari → ปุ่มแชร์ → เพิ่มไปยังหน้าจอโฮม' : 'เมนูเบราว์เซอร์ → ติดตั้งแอป'}</small></div></button>` : ''}
  </div>

  <div class="sec-h">${stk('gear')} ทั่วไป</div>
  <div class="card tight">
    ${sw('sound', s.sound, 'เสียงเอฟเฟกต์')}
    ${sw('haptics', s.haptics, 'สั่นเบา ๆ ตอนกดปุ่ม')}
    <button class="setting" data-export style="width:100%;text-align:left">${icon('download')}<div class="t">สำรองข้อมูล (ไฟล์ JSON)<small>${store.count()} รายการในเครื่องนี้</small></div></button>
    <label class="setting" style="cursor:pointer">${icon('upload')}<div class="t">นำเข้าข้อมูลสำรอง<small>รวมกับข้อมูลที่มีอยู่</small></div><input type="file" accept="application/json,.json" data-import hidden></label>
    <div class="setting">${icon('info')}<div class="t">Fitnie ${VERSION}<small>อีโมจิ Microsoft Fluent (MIT) · แผนที่ OpenFreeMap © OpenStreetMap · ข้อมูลสินค้า Open Food Facts · AI โดย Claude</small></div></div>
  </div>
  <div style="height:10px"></div>`;

  el.onclick = async e => {
    const tg = e.target;
    if (tg.closest('[data-edit]')) { openProfileEditor(); return; }
    if (tg.closest('[data-account]')) { openAccount(() => app.render()); return; }
    if (tg.closest('[data-weigh]')) { openWeigh(today()); return; }
    const dw = tg.closest('[data-delw]');
    if (dw) { if (await confirmBox('ลบน้ำหนักวันนี้ออก?', { ok: 'ลบ', danger: true })) store.remove(dw.dataset.delw); return; }
    const th = tg.closest('button[data-theme]');   // not <html data-theme>, which every click is inside
    if (th) { tap(); saveSettings({ theme: th.dataset.theme }); toast('เปลี่ยนเป็นธีม ' + themeOf(th.dataset.theme).name, stk(themeOf(th.dataset.theme).st)); return; }
    if (tg.closest('[data-avatar]')) { pickAvatar(); return; }
    if (tg.closest('[data-install]')) { if (app.installPrompt) { app.installPrompt.prompt(); app.installPrompt = null; } else toast(isIOS ? 'Safari → ปุ่มแชร์ → เพิ่มไปยังหน้าจอโฮม' : 'เปิดเมนูเบราว์เซอร์ แล้วเลือกติดตั้งแอป'); return; }
    if (tg.closest('[data-share]')) { invite(); return; }
    if (tg.closest('[data-export]')) { exportData(); return; }
  };
  el.onchange = async e => {
    const c = e.target.closest('[data-set]');
    if (c) {
      const k = c.dataset.set;
      if (k.startsWith('r_')) {
        const r = { ...s.remind, [k.slice(2)]: c.checked };
        r.on = r.meals || r.water || r.weigh;
        saveSettings({ remind: r });
        const ok = await scheduleReminders(r);
        if (!ok && r.on) toast('ยังไม่ได้รับอนุญาตให้แจ้งเตือน');
        return;
      }
      saveSettings({ [k]: c.checked });
      if (k === 'haptics') setHaptics(c.checked);
      return;
    }
    const imp = e.target.closest('[data-import]');
    if (imp && imp.files[0]) importData(imp.files[0]);
  };
}

function pickAvatar() {
  const s = sheet(`<div class="sh-top"><h2>เลือกรูปโปรไฟล์</h2><button class="icon-btn sm" data-close>${icon('close')}</button></div>
    <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px">
      <button class="avatar" data-a="" style="width:auto;height:auto;aspect-ratio:1">${mascot('happy')}</button>
      ${AVATARS.map(a => `<button class="avatar" data-a="${a}" style="width:auto;height:auto;aspect-ratio:1">${stk(a)}</button>`).join('')}</div>`);
  s.el.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { saveProfile({ avatar: b.dataset.a }); tap(); s.close(); } });
}

async function invite() {
  tap();
  const r = await shareLink({ title: 'Fitnie', text: 'มาใช้ Fitnie ด้วยกัน จับเวลาวิ่ง นับแคล ถ่ายรูปอาหารให้ AI ช่วยนับ', url: APP_URL });
  if (r === 'copied') toast('คัดลอกลิงก์แล้ว วางส่งให้เพื่อนได้เลย', stk('party_popper'));
  else if (r === 'fail') {
    const s = sheet(`<div class="sh-top"><h2>ลิงก์ชวนเพื่อน</h2><button class="icon-btn sm" data-close>${icon('close')}</button></div>
      <p class="muted small" style="margin:0 2px 8px">คัดลอกลิงก์นี้ แล้วส่งให้เพื่อน</p>
      <input class="inp" readonly value="${esc(APP_URL)}">`);
    const inp = $('input', s.el);
    inp.addEventListener('focus', () => inp.select());
  }
}

function exportData() {
  const data = { app: 'fitnie', version: VERSION, exported: new Date().toISOString(), docs: store.allRaw().filter(d => !d.deleted) };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `fitnie-backup-${today()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('บันทึกไฟล์สำรองแล้ว');
}
async function importData(file) {
  try {
    const j = JSON.parse(await file.text());
    if (j.app !== 'fitnie' || !Array.isArray(j.docs)) throw new Error('ไม่ใช่ไฟล์ของ Fitnie');
    if (!await confirmBox(`นำเข้า ${j.docs.length} รายการ?<br><small>รายการที่ซ้ำกัน จะใช้อันที่ใหม่กว่า</small>`, { ok: 'นำเข้า' })) return;
    const n = store.importDocs(j.docs);
    toast(`นำเข้าแล้ว ${n ?? j.docs.length} รายการ`);
  } catch (e) { toast('นำเข้าไม่ได้: ' + esc(e.message)); }
}
