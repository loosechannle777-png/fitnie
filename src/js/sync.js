// Account + sync with the Fitnie server. The password never leaves the device:
// it is stretched with PBKDF2 here and only the derived key is sent.
import * as store from './store.js';
import { API_URL } from './config.js';

export const api = () => (localStorage.getItem('fitnie.api') || API_URL).replace(/\/$/, '');
export const available = () => !!api();
let session = null;
try { session = JSON.parse(localStorage.getItem('fitnie.session') || 'null'); } catch {}
export const getSession = () => session;
export const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Bangkok';

const listeners = new Set();
let status = { state: 'off', last: 0, error: '' };
export function onStatus(fn) { listeners.add(fn); fn(status); return () => listeners.delete(fn); }
function setStatus(p) { status = { ...status, ...p }; listeners.forEach(f => f(status)); }
export const getStatus = () => status;

const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function call(path, body, { auth = true, method = 'POST', timeout = 30000 } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && session) headers.Authorization = 'Bearer ' + session.token;
  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  let res;
  try {
    res = await fetch(api() + path, { method, headers, body: method === 'GET' ? undefined : JSON.stringify(body || {}), signal: ctl.signal });
  } catch (e) {
    const err = new Error(e.name === 'AbortError' ? 'timeout' : 'network');
    err.status = 0;
    throw err;
  } finally { clearTimeout(timer); }
  let data = null;
  try { data = await res.json(); } catch {}
  if (data && data.time) store.setSkew(Math.round(data.time - (t0 + Date.now()) / 2));
  if (!res.ok) {
    const err = new Error((data && data.error) || `HTTP ${res.status}`);
    err.status = res.status;
    if (res.status === 401 && auth && session) { session = null; localStorage.removeItem('fitnie.session'); setStatus({ state: 'off', error: 'กรุณาเข้าสู่ระบบอีกครั้ง' }); }
    throw err;
  }
  return data;
}

export const normUser = u => (u || '').trim().toLowerCase();
export function checkUser(u) {
  if (!/^[a-z0-9_.@-]{3,40}$/.test(u)) return 'ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 _ . - @ (3–40 ตัว)';
  return '';
}
async function deriveKey(username, password) {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('fitnie-v1:' + username), iterations: 150000 }, base, 256);
  return b64u(new Uint8Array(bits));
}
export function deviceName() {
  const ua = navigator.userAgent;
  const os = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'อุปกรณ์';
  const app = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? 'แอป Fitnie' : '';
  const br = app || (/Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '');
  return `${os}${br ? ' · ' + br : ''}`;
}

async function auth(kind, username, password) {
  const u = normUser(username);
  const key = await deriveKey(u, password);
  const data = await call(`/api/${kind}`, { username: u, key, device: deviceName(), tz: tz() }, { auth: false });
  session = { token: data.token, username: data.user.username, userId: data.user.id };
  localStorage.setItem('fitnie.session', JSON.stringify(session));
  store.setMeta('cursor', 0);
  setStatus({ state: 'idle', error: '' });
  return session;
}
export const signup = (u, p) => auth('signup', u, p);
export const login = (u, p) => auth('login', u, p);

function dropSession() {
  session = null;
  localStorage.removeItem('fitnie.session');
  setStatus({ state: 'off', last: 0, error: '' });
}
export async function logout(wipe) {
  try { if (session) await call('/api/logout', {}); } catch {}
  dropSession();
  if (wipe) await store.wipe();
  else { store.setMeta('cursor', 0); store.markAllDirty(); }
}

// upload in rounds: at most 400 docs and ~800 KB per request (server limit is 1.6 MB)
const MAX_BYTES = 800_000;
let running = null, again = false;
export function syncNow() {
  if (!session || !available()) return Promise.resolve(false);
  if (running) { again = true; return running; }
  running = (async () => {
    setStatus({ state: 'syncing' });
    try {
      for (let round = 0; round < 40; round++) {
        const sent = new Map();
        const changes = [];
        let bytes = 0;
        for (const id of store.dirtyIds()) {
          const d = store.getRaw(id);
          if (!d) continue;
          const size = JSON.stringify(d).length;
          if (changes.length && (bytes + size > MAX_BYTES || changes.length >= 400)) break;
          sent.set(id, d.updatedAt);
          changes.push(d);
          bytes += size;
        }
        const res = await call('/api/sync', { cursor: store.getMeta('cursor') || 0, changes, tz: tz() }, { timeout: 45000 });
        store.applyRemote(res.docs || []);
        store.clearDirty(sent);
        store.setMeta('cursor', res.cursor);
        if (!res.more && !store.dirtyIds().length) break;
      }
      setStatus({ state: 'ok', last: Date.now(), error: '' });
      return true;
    } catch (e) {
      const off = !navigator.onLine || e.message === 'network';
      setStatus({ state: off ? 'offline' : 'error', error: off ? 'ออฟไลน์อยู่ จะซิงค์ให้เมื่อต่อเน็ต' : e.message });
      return false;
    } finally {
      running = null;
      if (again) { again = false; setTimeout(syncNow, 300); }
    }
  })();
  return running;
}

let timer = 0, started = false;
export function start() {
  if (started) return;
  started = true;
  if (session) setStatus({ state: 'idle' });
  const soon = () => { clearTimeout(timer); timer = setTimeout(syncNow, 1500); };
  store.on(info => { if (info.local && session) soon(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
  window.addEventListener('online', () => syncNow());
  setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 30000);
  syncNow();
}
export const me = () => call('/api/me', {});
export async function serverConfig() {
  if (!available()) return { ai: false };
  try { return await call('/api/config', null, { auth: false, method: 'GET', timeout: 8000 }); } catch { return { ai: false, down: true }; }
}

// ---- account changes (current password is always required; checked by the server) ----
function saveSession(p) { session = { ...session, ...p }; localStorage.setItem('fitnie.session', JSON.stringify(session)); setStatus({}); }
export async function changeAccount(currentPassword, newUsername, newPassword) {
  const u = session.username, nu = normUser(newUsername || u);
  const key = await deriveKey(u, currentPassword);
  const newKey = await deriveKey(nu, newPassword || currentPassword);
  const r = await call('/api/account/update', { key, newUsername: nu, newKey });
  saveSession({ username: r.user.username });
  return r;
}
export const logoutOthers = () => call('/api/account/logout-others', {});
export async function deleteAccount(password) {
  const key = await deriveKey(session.username, password);
  await call('/api/account/delete', { key });
  dropSession();
  store.setMeta('cursor', 0); store.markAllDirty();
}
