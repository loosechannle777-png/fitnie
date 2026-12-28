// Log in / sign up, and account management (username, password, devices, delete).
import { esc, icon, mascot, sheet, toast, confirmBox, stk, $ } from './ui.js';
import * as sync from './sync.js';
import * as store from './store.js';

const errText = e => e.status === 403 ? 'รหัสผ่านปัจจุบันไม่ถูกต้อง' : e.status === 409 ? 'ชื่อผู้ใช้นี้มีคนใช้แล้ว ลองชื่ออื่นนะ'
  : e.status === 401 ? 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' : e.status === 429 ? 'ลองผิดหลายครั้งเกินไป รอ 10 นาทีแล้วลองใหม่นะ'
  : e.status === 400 ? 'ข้อมูลไม่ถูกต้อง' : e.message === 'network' ? 'ต่ออินเทอร์เน็ตไม่ได้' : 'เชื่อมต่อไม่ได้: ' + e.message;

export function openAccount(onChange = () => {}) {
  if (!sync.available()) {
    sheet(`<div class="dlg">${mascot('sleep', 'dlg-m')}<h3>ยังไม่มีเซิร์ฟเวอร์</h3><p>แอปนี้ยังไม่ได้ตั้งค่าเซิร์ฟเวอร์ ข้อมูลทั้งหมดเก็บในเครื่องนี้ก่อน</p>
      <button class="btn pri" data-close>เข้าใจแล้ว</button></div>`, { cls: 'small' });
    return;
  }
  return sync.getSession() ? manage(onChange) : loginSheet(onChange);
}

function loginSheet(onChange) {
  const s = sheet(`<div class="dlg">${mascot('love', 'dlg-m')}<h3>บัญชี Fitnie</h3>
    <p>ใช้บัญชีเดียวกันได้ทั้งมือถือ แท็บเล็ต และคอม · ไม่ต้องใช้อีเมล</p>
    <form data-auth autocomplete="on" style="text-align:left">
      <label class="fld"><span>ชื่อผู้ใช้</span><input class="inp" name="u" autocapitalize="none" spellcheck="false" autocomplete="username" maxlength="40" placeholder="a-z 0-9 _ . -"></label>
      <label class="fld"><span>รหัสผ่าน (อย่างน้อย 6 ตัว)</span><input class="inp" name="p" type="password" autocomplete="current-password" maxlength="200"></label>
      <p class="err" hidden></p>
      <div class="grid2"><button class="btn pri" data-kind="login">${icon('user')} เข้าสู่ระบบ</button><button class="btn" data-kind="signup">${icon('sparkle')} สมัครใหม่</button></div>
      <p class="muted small" style="margin-top:10px">รหัสผ่านถูกเข้ารหัสในเครื่องก่อนส่ง เซิร์ฟเวอร์ไม่เห็นรหัสผ่านจริง · ลืมรหัสผ่านแล้วกู้คืนไม่ได้ จดไว้ด้วยนะ</p>
    </form></div>`, { cls: 'small' });
  const form = $('[data-auth]', s.el);
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('click', async e => {
    const b = e.target.closest('[data-kind]');
    if (!b) return;
    e.preventDefault();
    const u = sync.normUser(form.u.value), p = form.p.value, err = $('.err', form);
    const bad = sync.checkUser(u) || (p.length < 6 ? 'รหัสผ่านอย่างน้อย 6 ตัวนะ' : '');
    if (bad) { err.textContent = bad; err.hidden = false; return; }
    const kind = b.dataset.kind, local = store.count();
    let merge = true;
    if (kind === 'login' && local > 2) merge = await confirmBox(`ในเครื่องนี้มีข้อมูลอยู่ ${local} รายการ<br>รวมเข้ากับบัญชีด้วยไหม?`, { ok: 'รวมเข้าไปด้วย', cancel: 'ใช้ของบัญชีอย่างเดียว', pose: 'love' });
    const label = b.innerHTML;
    b.disabled = true; err.hidden = true; b.textContent = 'รอแป๊บนึง…';
    try {
      await sync[kind](u, p);
      // local data is touched only after the account is confirmed (a wrong password must never wipe anything)
      if (merge) store.markAllDirty(); else await store.wipe();
      await sync.syncNow();
      toast(kind === 'signup' ? 'สมัครเรียบร้อย ยินดีต้อนรับ!' : 'เข้าสู่ระบบแล้ว กำลังซิงค์ข้อมูล', stk('party_popper'));
      s.close();
      onChange();
    } catch (ex) {
      err.textContent = errText(ex); err.hidden = false; b.disabled = false; b.innerHTML = label;
    }
  });
}

function manage(onChange) {
  const ses = sync.getSession();
  const s = sheet(`<div class="sh-top"><h2>${icon('user')} @${esc(ses.username)}</h2><button class="icon-btn sm" data-close>${icon('close')}</button></div>
    <div class="card flat tight" data-dev><span class="muted small">กำลังโหลดรายชื่อเครื่อง…</span></div>
    <h3 style="margin:16px 2px 6px;font-size:16px">${icon('key')} เปลี่ยนชื่อผู้ใช้ / รหัสผ่าน</h3>
    <form data-acc autocomplete="off">
      <input class="inp" name="cur" type="password" autocomplete="current-password" placeholder="รหัสผ่านปัจจุบัน (ต้องใส่ทุกครั้ง)">
      <input class="inp" name="nu" style="margin-top:8px" autocapitalize="none" spellcheck="false" placeholder="ชื่อผู้ใช้ใหม่" value="${esc(ses.username)}">
      <input class="inp" name="np" style="margin-top:8px" type="password" autocomplete="new-password" placeholder="รหัสผ่านใหม่ (ไม่เปลี่ยนก็เว้นว่าง)">
      <input class="inp" name="np2" style="margin-top:8px" type="password" autocomplete="new-password" placeholder="พิมพ์รหัสผ่านใหม่อีกครั้ง">
      <p class="err" hidden></p>
      <button class="btn pri block" style="margin-top:8px" data-p="acc">${icon('check')} บันทึก</button>
      <p class="muted small">เปลี่ยนแล้ว เครื่องอื่นจะถูกออกจากระบบ</p>
    </form>
    <div class="grid2" style="margin-top:10px"><button class="btn" data-p="others">${icon('logout')} ออกจากเครื่องอื่น</button><button class="btn" data-p="logout">${icon('logout')} ออกจากระบบ</button></div>
    <button class="btn ghost danger block" style="margin-top:8px" data-p="delete">${icon('trash')} ลบบัญชี</button>`);
  const el = s.el;
  sync.me().then(r => {
    const box = $('[data-dev]', el);
    if (!box) return;
    box.innerHTML = `<b class="small">เครื่องที่เข้าสู่ระบบ (${r.devices.length})</b>` + r.devices.map(d => `<div class="list-row" style="padding:6px 0">${icon('watch')}<div class="t">${esc(d.device || 'อุปกรณ์')}<small>ใช้ล่าสุด ${new Date(d.lastSeen).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}</small></div></div>`).join('')
      + (r.ai && r.ai.ready ? `<p class="muted small" style="margin:6px 0 0">AI วันนี้ใช้ไป ${r.ai.used}/${r.ai.limit} ครั้ง</p>` : '');
  }).catch(() => { const box = $('[data-dev]', el); if (box) box.innerHTML = '<span class="muted small">ออฟไลน์อยู่</span>'; });
  el.addEventListener('submit', e => e.preventDefault());
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    e.preventDefault();
    const p = b.dataset.p;
    if (p === 'acc') {
      const f = $('[data-acc]', el), err = $('.err', f);
      const show = t => { err.textContent = t; err.hidden = !t; };
      const cur = f.cur.value, nu = sync.normUser(f.nu.value), np = f.np.value;
      if (!cur) return show('ใส่รหัสผ่านปัจจุบันก่อนนะ');
      const bad = sync.checkUser(nu); if (bad) return show(bad);
      if (np && np.length < 6) return show('รหัสผ่านใหม่อย่างน้อย 6 ตัว');
      if (np !== f.np2.value) return show('รหัสผ่านใหม่สองช่องไม่ตรงกัน');
      if (nu === sync.getSession().username && !np) return show('ยังไม่ได้เปลี่ยนอะไรเลย');
      show(''); b.disabled = true;
      try {
        await sync.changeAccount(cur, nu, np);
        toast('บันทึกแล้ว เครื่องอื่นต้องเข้าสู่ระบบใหม่', stk('key'));
        f.cur.value = f.np.value = f.np2.value = '';
        $('.sh-top h2', el).innerHTML = `${icon('user')} @${esc(sync.getSession().username)}`;
      } catch (ex) { show(errText(ex)); }
      b.disabled = false;
      return;
    }
    if (p === 'others') {
      if (!await confirmBox('ออกจากระบบทุกเครื่อง ยกเว้นเครื่องนี้?', { ok: 'ออกเลย' })) return;
      try { await sync.logoutOthers(); toast('เครื่องอื่นออกจากระบบแล้ว'); } catch (ex) { toast(errText(ex)); }
      return;
    }
    if (p === 'logout') {
      const wipe = await confirmBox('ออกจากระบบ<br><small>ลบข้อมูลในเครื่องนี้ด้วยไหม? (ข้อมูลในบัญชียังอยู่)</small>', { ok: 'ลบข้อมูลในเครื่อง', cancel: 'เก็บไว้ในเครื่อง', pose: 'sleep' });
      await sync.logout(wipe);
      s.close(); toast('ออกจากระบบแล้ว'); onChange();
      return;
    }
    if (p === 'delete') {
      const pw = await askPassword();
      if (!pw) return;
      if (!await confirmBox('ลบบัญชีและข้อมูลทั้งหมดบนเซิร์ฟเวอร์จริง ๆ ใช่ไหม?<br><small>ข้อมูลในเครื่องนี้ยังอยู่ · กู้คืนไม่ได้</small>', { ok: 'ลบบัญชี', danger: true })) return;
      try { await sync.deleteAccount(pw); s.close(); toast('ลบบัญชีแล้ว'); onChange(); } catch (ex) { toast(errText(ex)); }
    }
  });
}

function askPassword() {
  return new Promise(res => {
    const s = sheet(`<div class="dlg"><h3>ยืนยันด้วยรหัสผ่าน</h3><input class="inp" type="password" autocomplete="current-password" placeholder="รหัสผ่านปัจจุบัน">
      <div class="grid2"><button class="btn" data-v="0">ยกเลิก</button><button class="btn danger" data-v="1">ต่อไป</button></div></div>`, { cls: 'small', onClose: v => res(v || '') });
    const inp = s.el.querySelector('input');
    setTimeout(() => inp.focus(), 50);
    s.el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) s.close(b.dataset.v === '1' ? inp.value : ''); });
  });
}
