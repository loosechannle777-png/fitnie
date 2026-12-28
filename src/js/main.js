// Fitnie — app shell, router, bottom navigation, first-run welcome.
import * as store from './store.js';
import * as sync from './sync.js';
import { applyTheme, theme } from './themes.js';
import { settings, profile } from './model.js';
import { icon, mascot, sheet, topSheet, toast, $, $$, debounce } from './ui.js';
import { today } from './dates.js';
import { isNative, isAndroid, isIOS, isStandalone, onBack, onResume, nativeChrome, setHaptics } from './native.js';
import { APK_URL } from './config.js';
import { openAdd } from './foodsheet.js';
import { openRecorder, checkResume } from './views/record.js';
import { openProfileEditor } from './onboard.js';
import { openAccount } from './account.js';
import * as todayV from './views/today.js';
import * as foodV from './views/food.js';
import * as actsV from './views/acts.js';
import * as meV from './views/me.js';

const VIEWS = { today: todayV, food: foodV, acts: actsV, act: actsV, me: meV };
const NAV = [['today', 'home', 'วันนี้'], ['food', 'food', 'อาหาร'], ['rec', 'record', 'บันทึก'], ['acts', 'pulse', 'กิจกรรม'], ['me', 'user', 'ฉัน']];
const state = { view: 'today', date: today(), param: '' };

const app = {
  state,
  installPrompt: null,
  closeRecorder: null,
  go(view, param = '') { location.hash = `#/${view}${param ? '/' + param : ''}`; },
  setDate(d) { const v = state.view === 'food' ? 'food' : 'today'; location.hash = `#/${v}/${d}`; },
  addFood(opts = {}) { openAdd({ date: state.view === 'food' || state.view === 'today' ? state.date : today(), ...opts }); },
  record() { openRecorder(app); },
  setup() { openProfileEditor({ first: !profile().setup }); },
  render: () => render(),
};

function parseHash() {
  const [, v, p] = location.hash.split('/');
  state.view = VIEWS[v] ? v : 'today';
  state.param = p || '';
  state.date = /^\d{4}-\d{2}-\d{2}$/.test(state.param) && state.param <= today() ? state.param : today();
}

function shell() {
  document.body.innerHTML = `<div class="app"><main id="view"></main></div>
    <nav class="bnav">${NAV.map(([v, ic, n]) => v === 'rec'
      ? `<button class="rec-btn" data-nav="rec" aria-label="เริ่มบันทึกกิจกรรม"><span class="o">${icon(ic)}</span><small>${n}</small></button>`
      : `<button data-nav="${v}">${icon(ic)}<small>${n}</small></button>`).join('')}</nav>`;
  $('.bnav').addEventListener('click', e => {
    const b = e.target.closest('[data-nav]');
    if (!b) return;
    const v = b.dataset.nav;
    if (v === 'rec') { app.record(); return; }
    if (state.view === v || (v === 'acts' && state.view === 'act')) { scrollTo({ top: 0, behavior: 'smooth' }); if (state.view !== 'act') return; }
    app.go(v);
  });
}

let lastKey = '';
function render() {
  const s = settings();
  const t = applyTheme(s.theme);
  setHaptics(s.haptics);
  document.documentElement.dataset.sound = s.sound ? 'on' : 'off';
  const key = state.view + '/' + state.param;
  if (key !== lastKey && VIEWS[lastKey.split('/')[0]] && VIEWS[lastKey.split('/')[0]].cleanup) VIEWS[lastKey.split('/')[0]].cleanup();
  const y = scrollY;
  VIEWS[state.view].render($('#view'), state, app);
  if (key !== lastKey) scrollTo(0, 0); else scrollTo(0, y);
  lastKey = key;
  const navOn = state.view === 'act' ? 'acts' : state.view;
  $$('.bnav [data-nav]').forEach(b => b.classList.toggle('on', b.dataset.nav === navOn));
  nativeChrome(!!t.dark, t.c.bg);
}

function welcome() {
  const s = sheet(`<div class="dlg">${mascot('love', 'dlg-m')}<h2>ยินดีต้อนรับสู่ Fitnie</h2>
    <p>จดอาหาร ถ่ายรูปให้ AI นับแคล สแกนบาร์โค้ด และจับเวลาวิ่งได้ในแอปเดียว</p>
    <button class="btn pri block big" data-w="new">${icon('sparkle')} เริ่มใช้งาน</button>
    ${sync.available() ? `<button class="btn block" style="margin-top:8px" data-w="login">${icon('user')} มีบัญชีแล้ว เข้าสู่ระบบ</button>` : ''}
    ${!isNative && isAndroid ? `<a class="btn block ghost" style="margin-top:8px;color:inherit;text-decoration:none" data-apk href="${APK_URL}">${icon('download')} โหลดแอป Android (APK)</a>
      <p class="muted small" style="margin:4px 0 0">บันทึกการวิ่งตอนปิดจอได้ มีแจ้งเตือน · หรือใช้บนเว็บนี้ต่อก็ได้</p>` : ''}
    ${!isNative && isIOS && !isStandalone ? `<p class="muted small" style="margin:12px 0 0">ใช้แบบแอป: กดปุ่มแชร์ของ Safari → เพิ่มไปยังหน้าจอโฮม</p>` : ''}</div>`, { cls: 'small', dismiss: false });
  s.el.addEventListener('click', e => {
    const b = e.target.closest('[data-w]');
    if (!b) return;
    localStorage.setItem('fitnie.welcomed', '1');
    s.close();
    if (b.dataset.w === 'new') openProfileEditor({ first: true });
    else openAccount(() => { render(); if (!profile().setup) setTimeout(() => { if (!profile().setup) openProfileEditor({ first: true }); }, 1500); });
  });
}

async function boot() {
  await store.init();
  applyTheme(settings().theme, { force: true });
  shell();
  parseHash();
  render();
  addEventListener('hashchange', () => { parseHash(); render(); });
  const rerender = debounce(render, 60);
  store.on(info => {
    // don't redraw the screen underneath someone typing in it
    const a = document.activeElement;
    if (a && $('#view').contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
    rerender();
  });
  sync.onStatus(st => { if (state.view === 'me') rerender(); });
  sync.start();
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); app.installPrompt = e; });

  onBack(() => {
    const top = topSheet();
    if (top) { top.close(); return true; }
    if (app.closeRecorder) return app.closeRecorder();
    if (state.view !== 'today') { history.length > 1 ? history.back() : app.go('today'); return true; }
    return false;
  });
  onResume(() => { sync.syncNow(); if (state.date !== today() && !location.hash.includes('/20')) render(); });

  if (!isNative && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost') && !localStorage.getItem('fitnie.nosw')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // home-screen shortcut "เริ่มวิ่ง" opens ./?rec=1
  const wantRec = new URLSearchParams(location.search).has('rec');
  if (wantRec) history.replaceState(null, '', location.pathname + location.hash);
  window.__fitnie = { app, store, sync };   // used by tools/test_ui.mjs
  if (!localStorage.getItem('fitnie.welcomed') && !profile().setup && !sync.getSession()) welcome();
  else if (!checkResume(app) && wantRec) app.record();
}

boot().catch(e => {
  document.body.innerHTML = `<div class="boot" style="font-size:16px;padding:20px;text-align:center">เปิดแอปไม่สำเร็จ<br><small>${String(e && e.message || e)}</small></div>`;
});
