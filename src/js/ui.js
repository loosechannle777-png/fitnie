// Small UI toolkit: icons, mascot, emoji stickers, bottom sheets, toasts, confirm, confetti, sounds.

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const buzz = (ms = 8) => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };
export const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? Number(n.toFixed(d)) : 0; };
export const fmt = (v, d = 0) => Number(v || 0).toLocaleString('th-TH', { maximumFractionDigits: d, minimumFractionDigits: 0 });

// Microsoft Fluent Emoji 3D (MIT) as small webp files
export const stk = (name, cls = '') => `<img class="stk ${cls}" src="stickers/${name}.webp" alt="" loading="lazy" decoding="async" draggable="false">`;

const P = {
  home: '<path d="M3.5 11L12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>',
  food: '<path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10"/><path d="M17 21V3c-2.5 1.2-3.5 4-3.5 7.5 0 2 1.2 3 3.5 3"/>',
  record: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.6" fill="currentColor"/>',
  pulse: '<path d="M3 12.5h4l2.2-5.5 4 11 2.6-7.5 1.2 2h4"/>',
  user: '<circle cx="12" cy="8.4" r="4"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  left: '<path d="M14.5 6l-6 6 6 6"/>',
  right: '<path d="M9.5 6l6 6-6 6"/>',
  down: '<path d="M6 9.5l6 6 6-6"/>',
  up: '<path d="M6 14.5l6-6 6 6"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  check: '<path d="M5 12.5l4.4 4.4L19 7.2"/>',
  camera: '<path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3v11H4z"/><circle cx="12" cy="13.6" r="3.6"/>',
  barcode: '<path d="M4 6v12M7 6v12M10.5 6v12M13 6v12M16.5 6v12M20 6v12" stroke-width="1.8"/>',
  scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M4 12h16"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  edit: '<path d="M4.5 19.5l.8-4L15.6 5.2a2 2 0 0 1 2.9 0l.3.3a2 2 0 0 1 0 2.9L8.5 18.7z"/><path d="M13.6 7.2l3.2 3.2"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  drop: '<path d="M12 3.5s6.5 7 6.5 11a6.5 6.5 0 0 1-13 0c0-4 6.5-11 6.5-11z"/>',
  flame: '<path d="M12 21c-4 0-6.5-2.7-6.5-6.2 0-3.6 3-5.6 3.6-9.3 2.6 1.5 4 3.6 4.3 5.8.9-.7 1.5-2 1.6-3.2 2 1.6 3.5 4.2 3.5 6.8 0 3.4-2.5 6.1-6.5 6.1z"/>',
  scale: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8 9.5a5 5 0 0 1 8 0l-3 3"/>',
  timer: '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V10M9.5 3h5M18.5 6.5l1.5-1.5"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  pause: '<path d="M8 5.5v13M16 5.5v13" stroke-width="3.2"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 7.6-1.7"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.4"/>',
  route: '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 18h7.5a3 3 0 0 0 0-6h-7a3 3 0 0 1 0-6H16"/>',
  locate: '<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="7.5"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5"/>',
  layers: '<path d="M12 4l8.5 4.5L12 13 3.5 8.5z"/><path d="M3.5 12.5L12 17l8.5-4.5M3.5 16.5L12 21l8.5-4.5"/>',
  heart: '<path d="M12 19.5s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.6-7.5 10-7.5 10z"/>',
  chart: '<path d="M4 20h16M7 16.5V11M12 16.5V6.5M17 16.5v-4"/>',
  gear: '<path d="M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z"/><path d="M19.4 13.5l1.6 1.2-1.8 3.1-1.9-.7a7.6 7.6 0 0 1-1.9 1.1l-.3 2h-3.6l-.3-2a7.6 7.6 0 0 1-1.9-1.1l-1.9.7-1.8-3.1 1.6-1.2a7.6 7.6 0 0 1 0-2.9L3.6 9.3l1.8-3.1 1.9.7a7.6 7.6 0 0 1 1.9-1.1l.3-2h3.6l.3 2a7.6 7.6 0 0 1 1.9 1.1l1.9-.7 1.8 3.1-1.6 1.3a7.6 7.6 0 0 1 0 2.9z"/>',
  palette: '<path d="M12 3a9 9 0 0 0 0 18c1.4 0 2-1 2-2 0-1.4-1.2-1.6-1.2-2.8 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4c0-4.2-4-7.5-9-7.5z"/><circle cx="7.6" cy="11.6" r="1.2"/><circle cx="10.4" cy="7.6" r="1.2"/><circle cx="15.2" cy="7.8" r="1.2"/>',
  cloud: '<path d="M7 18.5h10.5a4 4 0 0 0 .6-8 6 6 0 0 0-11.6-1.4A4.8 4.8 0 0 0 7 18.5z"/>',
  sync: '<path d="M4.5 12a7.5 7.5 0 0 1 13-5.1L19.5 9M19.5 12a7.5 7.5 0 0 1-13 5.1L4.5 15"/><path d="M19.5 4.5V9H15M4.5 19.5V15H9"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
  upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8.5-8.5M16.5 6.5l2.5 2.5M14 9l2 2"/>',
  logout: '<path d="M14 4.5H7.5a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3H14M10.5 12h9.5M16.5 8.5L20 12l-3.5 3.5"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  bolt: '<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>',
  watch: '<rect x="6" y="6" width="12" height="12" rx="3.5"/><path d="M9 6l.8-3.5h4.4L15 6M9 18l.8 3.5h4.4L15 18M12 9.5V12l1.6 1"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 1.8H4.4z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>',
  more: '<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>',
  star: '<path d="M12 3.2l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.1l-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3.5 3.5 0 0 0 3.8 4M16 6h3.5a3.5 3.5 0 0 1-3.8 4M12 13v4M8.5 20.5h7M10 17h4l.5 3.5h-5z"/>',
  info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.5M12 7.6v.2"/>',
  share: '<circle cx="6.5" cy="12" r="2.5"/><circle cx="17.5" cy="6" r="2.5"/><circle cx="17.5" cy="18" r="2.5"/><path d="M8.7 10.8l6.6-3.6M8.7 13.2l6.6 3.6"/>',
  flag: '<path d="M6 20.5V4.5M6 5h10.5l-2 3.8 2 3.7H6"/>',
  volume: '<path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  calendar: '<rect x="3.5" y="4.5" width="17" height="16" rx="4"/><path d="M3.5 9.5h17M8 2.8v3.4M16 2.8v3.4"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3 2"/>',
  text: '<path d="M5 6.5h14M5 11h14M5 15.5h9"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  bookmark: '<path d="M6.5 3.5h11v17L12 16.5l-5.5 4z"/>',
  history: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3L4.5 9"/><path d="M4.5 4.5V9H9M12 8v4.5l3 1.8"/>',
  mountain: '<path d="M2.5 19.5l6.5-11 4 6.5 2.5-3.5 6 8z"/>',
  shoe: '<path d="M3.5 15.5V9.5l4 1.5 2-3 3.5 3.5c2.5 1.5 5 1.5 7 2.5a2 2 0 0 1 .5 3.5H5a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M3.5 18h17"/>',
};
export const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

// Fitnie the mochi runner (original character): a round mochi with a sweatband in the theme colour.
export function mascot(pose = 'happy', cls = '') {
  const ink = '#3f3440';
  const eyes = {
    happy: `<ellipse cx="46" cy="66" rx="4.4" ry="5.4" fill="${ink}"/><ellipse cx="74" cy="66" rx="4.4" ry="5.4" fill="${ink}"/><circle cx="47.6" cy="64" r="1.7" fill="#fff"/><circle cx="75.6" cy="64" r="1.7" fill="#fff"/>`,
    smile: `<path d="M41 67q5-6 10 0M69 67q5-6 10 0" stroke="${ink}" stroke-width="3.4" fill="none" stroke-linecap="round"/>`,
    sleep: `<path d="M41 66q5 4.5 10 0M69 66q5 4.5 10 0" stroke="${ink}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`,
    wow: `<circle cx="46" cy="66" r="5.8" fill="${ink}"/><circle cx="74" cy="66" r="5.8" fill="${ink}"/><circle cx="48" cy="63.6" r="2.2" fill="#fff"/><circle cx="76" cy="63.6" r="2.2" fill="#fff"/>`,
    fire: `<path d="M40 63l10 4-10 4M80 63l-10 4 10 4" stroke="${ink}" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    love: `<path d="M46 71c-3-2.6-6.5-4.2-6.5-7.4 0-2 1.4-3.4 3.2-3.4 1.4 0 2.6.8 3.3 2 .7-1.2 1.9-2 3.3-2 1.8 0 3.2 1.4 3.2 3.4 0 3.2-3.5 4.8-6.5 7.4z" fill="#ff5f8f"/><path d="M74 71c-3-2.6-6.5-4.2-6.5-7.4 0-2 1.4-3.4 3.2-3.4 1.4 0 2.6.8 3.3 2 .7-1.2 1.9-2 3.3-2 1.8 0 3.2 1.4 3.2 3.4 0 3.2-3.5 4.8-6.5 7.4z" fill="#ff5f8f"/>`,
  }[pose] || '';
  const mouth = pose === 'wow' ? `<ellipse cx="60" cy="78" rx="4" ry="4.6" fill="${ink}"/>`
    : pose === 'sleep' ? `<path d="M56 77q4 2.6 8 0" stroke="${ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`
    : pose === 'fire' ? `<path d="M53 75q7 8 14 0z" fill="${ink}"/>`
    : `<path d="M54 75q3 3.6 6 0q3 3.6 6 0" stroke="${ink}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const extra = pose === 'sleep' ? `<text x="92" y="30" font-size="15" font-weight="700" fill="${ink}" opacity=".7">z</text><text x="102" y="19" font-size="11" font-weight="700" fill="${ink}" opacity=".5">z</text>`
    : pose === 'fire' || pose === 'wow' ? `<path d="M12 70h12M9 80h14M14 90h10" stroke="var(--pri,#ff6f9f)" stroke-width="3.4" stroke-linecap="round" opacity=".6"/>`
    : pose === 'love' ? `<path d="M100 26l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fill="var(--acc,#ffc56e)"/>` : '';
  return `<svg class="mascot ${cls}" viewBox="0 0 120 120" aria-hidden="true">
    ${extra}
    <path d="M60 22c28 0 48 20 48 49 0 25-20 37-48 37S12 96 12 71c0-29 20-49 48-49z" fill="#fff" stroke="${ink}" stroke-width="3.2"/>
    <path d="M17 52c12-9 27-13 43-13s31 4 43 13l-2.5 9C89 53 75 49 60 49s-29 4-40.5 12z" fill="var(--pri,#ff6f9f)" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M100 50l12-7-3 12 9 4-12 3" fill="var(--pri,#ff6f9f)" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/>
    <ellipse cx="60" cy="108" rx="30" ry="3" fill="${ink}" opacity=".07"/>
    <ellipse cx="33" cy="78" rx="7.5" ry="4.6" fill="#ff9eb8" opacity=".75"/><ellipse cx="87" cy="78" rx="7.5" ry="4.6" fill="#ff9eb8" opacity=".75"/>
    ${eyes}${mouth}
  </svg>`;
}

// ---------- bottom sheet / dialog ----------
let sheetStack = [];
export function sheet(html, { cls = '', onClose, dismiss = true } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-bg"></div><div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="sheet-grip"></div>${html}</div>`;
  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));
  const el = wrap.querySelector('.sheet');
  let closed = false;
  const close = (val) => {
    if (closed) return; closed = true;
    sheetStack = sheetStack.filter(s => s !== api);
    wrap.classList.remove('open');
    wrap.classList.add('closing');
    setTimeout(() => wrap.remove(), 260);
    onClose && onClose(val);
  };
  const api = { el, close };
  sheetStack.push(api);
  if (dismiss) wrap.querySelector('.sheet-bg').addEventListener('click', () => close());
  el.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  // drag the grip down to close (phones)
  const grip = wrap.querySelector('.sheet-grip');
  let y0 = null;
  grip.addEventListener('pointerdown', e => { y0 = e.clientY; grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointermove', e => { if (y0 != null) el.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; });
  grip.addEventListener('pointerup', e => { if (y0 != null && e.clientY - y0 > 80 && dismiss) close(); el.style.transform = ''; y0 = null; });
  return api;
}
export const topSheet = () => sheetStack[sheetStack.length - 1];
document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetStack.length) topSheet().close(); });

export function confirmBox(text, { ok = 'ตกลง', cancel = 'ยกเลิก', danger = false, pose = 'wow' } = {}) {
  return new Promise(res => {
    const s = sheet(`<div class="dlg">${mascot(pose, 'dlg-m')}<p>${text}</p>
      <div class="row gap"><button class="btn" data-v="0">${cancel}</button><button class="btn ${danger ? 'danger' : 'pri'}" data-v="1">${ok}</button></div></div>`,
      { cls: 'small', onClose: v => res(!!v) });
    s.el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) s.close(b.dataset.v === '1'); });
  });
}
export function promptBox(title, value = '', { placeholder = '', ok = 'บันทึก' } = {}) {
  return new Promise(res => {
    const s = sheet(`<div class="dlg"><h3>${title}</h3><input class="inp" value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="60">
      <div class="row gap"><button class="btn" data-close>ยกเลิก</button><button class="btn pri" data-ok>${ok}</button></div></div>`,
      { cls: 'small', onClose: v => res(v ?? null) });
    const inp = s.el.querySelector('input');
    setTimeout(() => inp.focus(), 250);
    const done = () => s.close(inp.value.trim());
    s.el.querySelector('[data-ok]').onclick = done;
    inp.onkeydown = e => { if (e.key === 'Enter') done(); };
  });
}

let toastBox;
export function toast(text, st = '') {
  if (!toastBox) { toastBox = document.createElement('div'); toastBox.className = 'toasts'; document.body.appendChild(toastBox); }
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `${st}<span>${text}</span>`;
  toastBox.appendChild(t);
  setTimeout(() => t.classList.add('out'), 2300);
  setTimeout(() => t.remove(), 2700);
}

// little burst of hearts and stars
export function confetti(x, y, n = 14) {
  const colors = ['var(--pri)', 'var(--acc)', '#ff9eb8', '#ffd36e', '#9ad0ff', '#b5ead7'];
  const shapes = ['♥', '★', '✦', '●'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('span');
    p.className = 'confetti';
    p.textContent = shapes[i % shapes.length];
    const a = (Math.PI * 2 * i) / n + Math.random() * .5, d = 40 + Math.random() * 50;
    p.style.cssText = `left:${x}px;top:${y}px;color:${colors[i % colors.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 20}px;--r:${Math.random() * 360}deg;font-size:${10 + Math.random() * 9}px`;
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 900);
  }
}

// ---------- tiny sounds (Web Audio, no files) ----------
let actx;
function tone(freq, t0, dur, vol = .12, type = 'sine') {
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, actx.currentTime + t0);
  g.gain.linearRampToValueAtTime(vol, actx.currentTime + t0 + .02);
  g.gain.exponentialRampToValueAtTime(.0001, actx.currentTime + t0 + dur);
  o.connect(g).connect(actx.destination);
  o.start(actx.currentTime + t0); o.stop(actx.currentTime + t0 + dur + .05);
}
export function sound(kind) {
  if (document.documentElement.dataset.sound === 'off') return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    if (kind === 'pop') { tone(880, 0, .12, .08); tone(1320, .05, .14, .06); }
    else if (kind === 'chime') { [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * .14, .5, .11)); }
    else if (kind === 'tap') tone(660, 0, .06, .04, 'triangle');
  } catch {}
}
