// Phone features. In the Android app (Capacitor) these use native plugins; in a browser / iPhone PWA
// they fall back to web APIs, so the same code runs everywhere.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Camera } from '@capacitor/camera';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { LocalNotifications } from '@capacitor/local-notifications';

export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform(); // android | ios | web
const ua = navigator.userAgent;
export const isIOS = platform === 'ios' || /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
export const isAndroid = platform === 'android' || /Android/i.test(ua);
export const isStandalone = isNative || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

let hapticsOn = true;
export const setHaptics = v => { hapticsOn = !!v; };
export function tap(kind = 'light') {
  if (!hapticsOn) return;
  try {
    if (isNative) {
      if (kind === 'success') Haptics.notification({ type: NotificationType.Success });
      else Haptics.impact({ style: kind === 'heavy' ? ImpactStyle.Heavy : kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
    } else if (navigator.vibrate) navigator.vibrate(kind === 'heavy' ? 30 : kind === 'success' ? [12, 60, 12] : 8);
  } catch {}
}

// ---------- photos ----------
// returns a File/Blob or null (cancelled)
function pickFile(capture) {
  return new Promise(res => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    if (capture) inp.setAttribute('capture', 'environment');
    inp.style.display = 'none';
    let done = false;
    const finish = v => { if (done) return; done = true; inp.remove(); res(v); };
    inp.onchange = () => finish(inp.files && inp.files[0] || null);
    inp.addEventListener('cancel', () => finish(null));
    document.body.appendChild(inp);
    inp.click();
  });
}
export async function getPhoto(source = 'camera') {
  if (isNative) {
    try {
      const opts = { quality: 85, targetWidth: 1600, targetHeight: 1600, correctOrientation: true };
      const r = source === 'gallery'
        ? (await Camera.chooseFromGallery({ ...opts, mediaType: 0, limit: 1, allowMultipleSelection: false })).results[0]
        : await Camera.takePhoto({ ...opts, editable: 'no', saveToGallery: false });
      if (!r) return null;
      if (r.webPath) return await (await fetch(r.webPath)).blob();
      if (r.thumbnail) return await (await fetch('data:image/jpeg;base64,' + r.thumbnail)).blob();
      return null;
    } catch (e) {
      if (/cancel/i.test(e && e.message || '')) return null;
      throw e;
    }
  }
  return pickFile(source === 'camera');
}

// shrink to <= max px on the long side, JPEG -> { dataUrl, base64, w, h }
export async function shrink(blob, max = 1024, quality = 0.82) {
  let img;
  try { img = await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
  catch {
    img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(blob); });
  }
  const w0 = img.width, h0 = img.height, k = Math.min(1, max / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  const dataUrl = c.toDataURL('image/jpeg', quality);
  return { dataUrl, base64: dataUrl.split(',')[1], w, h };
}

// ---------- barcode (native: Google code scanner, no camera permission needed) ----------
let BarcodeScanner = null;
async function mlkit() {
  if (!BarcodeScanner) BarcodeScanner = (await import('@capacitor-mlkit/barcode-scanning')).BarcodeScanner;
  return BarcodeScanner;
}
export async function scanNative(onProgress) {
  const BS = await mlkit();
  try {
    const { available } = await BS.isGoogleBarcodeScannerModuleAvailable();
    if (!available) {
      onProgress && onProgress('กำลังโหลดตัวสแกนของ Google (ครั้งแรกครั้งเดียว)…');
      await new Promise((res, rej) => {
        let h;
        BS.addListener('googleBarcodeScannerModuleInstallProgress', e => {
          if (e.state === 4) { h && h.remove(); res(); }
          if (e.state === 3 || e.state === 5) { h && h.remove(); rej(new Error('ติดตั้งตัวสแกนไม่สำเร็จ ลองต่อเน็ตแล้วลองใหม่')); }
          if (e.progress != null) onProgress && onProgress(`กำลังโหลดตัวสแกน ${e.progress}%`);
        }).then(x => { h = x; });
        BS.installGoogleBarcodeScannerModule().catch(rej);
      });
    }
  } catch (e) { if (e && e.message && /ติดตั้ง/.test(e.message)) throw e; }
  try {
    const { barcodes } = await BS.scan({ formats: ['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E', 'CODE_128', 'QR_CODE', 'ITF'] });
    const b = barcodes && barcodes[0];
    return b ? { value: b.rawValue || b.displayValue, format: b.format } : null;
  } catch (e) {
    if (/cancel/i.test(e && e.message || '')) return null;
    throw e;
  }
}

// ---------- GPS ----------
// cb({ lat, lng, acc, alt, speed, t }) ; returns stop()
export async function watchGPS(cb, onError, { message = 'กำลังบันทึกเส้นทาง', title = 'Fitnie' } = {}) {
  if (isNative) {
    const BG = registerPlugin('BackgroundGeolocation');
    // Android 13+: the 'recording' notification of the foreground service needs this permission
    try { await LocalNotifications.requestPermissions(); } catch {}
    const id = await BG.addWatcher({ backgroundMessage: message, backgroundTitle: title, requestPermissions: true, stale: false, distanceFilter: 0 },
      (loc, err) => {
        if (err) { onError && onError(err.code === 'NOT_AUTHORIZED' ? 'denied' : err.message || 'gps'); return; }
        if (loc) cb({ lat: loc.latitude, lng: loc.longitude, acc: loc.accuracy, alt: loc.altitude, speed: loc.speed, t: loc.time || Date.now() });
      });
    return () => BG.removeWatcher({ id }).catch(() => {});
  }
  if (!navigator.geolocation) { onError && onError('unsupported'); return () => {}; }
  const id = navigator.geolocation.watchPosition(
    p => cb({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, alt: p.coords.altitude, speed: p.coords.speed, t: p.timestamp || Date.now() }),
    e => onError && onError(e.code === 1 ? 'denied' : e.code === 3 ? 'timeout' : 'gps'),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  return () => navigator.geolocation.clearWatch(id);
}
export async function openLocationSettings() {
  if (isNative) try { await registerPlugin('BackgroundGeolocation').openSettings(); } catch {}
}

// ---------- voice ----------
let thVoice = null;
function pickVoice() {
  if (!('speechSynthesis' in window)) return null;
  const vs = speechSynthesis.getVoices();
  return vs.find(v => /th(-|_)?TH/i.test(v.lang)) || vs.find(v => /^th/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { thVoice = pickVoice(); };
export async function say(text) {
  try {
    if (isNative) { await TextToSpeech.speak({ text, lang: 'th-TH', rate: 1.0, pitch: 1.0, volume: 1.0, category: 'playback' }); return; }
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    thVoice = thVoice || pickVoice();
    if (thVoice) u.voice = thVoice;
    u.lang = 'th-TH';
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch {}
}

// ---------- screen on ----------
let lock = null, wantAwake = false;
export async function keepAwake(on) {
  wantAwake = on;
  try {
    if (isNative) { on ? await KeepAwake.keepAwake() : await KeepAwake.allowSleep(); return; }
    if (!('wakeLock' in navigator)) return;
    if (on && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
    if (!on && lock) { await lock.release(); lock = null; }
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && wantAwake && !lock && !isNative) keepAwake(true); });

// ---------- reminders (Android app only) ----------
export const canRemind = isNative;
export async function scheduleReminders(r) {
  if (!isNative) return false;
  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map(n => ({ id: n.id })) });
    if (!r || !r.on) return true;
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return false;
    const list = [];
    const at = (id, hour, minute, title, body) => list.push({ id, title, body, schedule: { on: { hour, minute }, repeats: true, allowWhileIdle: true } });
    if (r.meals) { at(101, 8, 0, 'มื้อเช้าวันนี้กินอะไร', 'ถ่ายรูปให้ Fitnie ช่วยนับแคลได้เลย'); at(102, 12, 30, 'มื้อกลางวันแล้ว', 'อย่าลืมจดมื้อนี้นะ'); at(103, 19, 0, 'มื้อเย็นเป็นยังไงบ้าง', 'จดไว้ก่อนลืม'); }
    if (r.water) [10, 13, 16, 19].forEach((h, i) => at(201 + i, h, 0, 'ดื่มน้ำหน่อย', 'แก้วนี้เพื่อสุขภาพ'));
    if (r.weigh) at(301, 7, 0, 'ชั่งน้ำหนักตอนเช้า', 'หลังตื่นนอน ก่อนกินอะไร ค่าจะนิ่งที่สุด');
    if (list.length) await LocalNotifications.schedule({ notifications: list });
    return true;
  } catch { return false; }
}

// ---------- status bar + back button ----------
export async function nativeChrome(dark, bg) {
  if (!isNative) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
    try { await StatusBar.setBackgroundColor({ color: bg }); } catch {}
  } catch {}
}
export async function onBack(handler) {
  if (!isNative) return;
  const { App } = await import('@capacitor/app');
  App.addListener('backButton', () => { if (!handler()) App.minimizeApp(); });
}
export async function onResume(fn) {
  if (!isNative) return;
  const { App } = await import('@capacitor/app');
  App.addListener('appStateChange', s => { if (s.isActive) fn(); });
}

// ---------- share a link (invite friends) ----------
// The Android WebView has no navigator.share, so the app uses the native share sheet.
// Returns 'shared' | 'cancel' | 'copied' | 'fail'.
export async function shareLink({ title, text, url }) {
  try {
    if (isNative) {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title, text, url, dialogTitle: title });
      return 'shared';
    }
    if (navigator.share) { await navigator.share({ title, text, url }); return 'shared'; }
  } catch (e) {
    if (e && (e.name === 'AbortError' || /cancel/i.test(e.message || ''))) return 'cancel';
  }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); return 'copied'; } catch { return 'fail'; }
}
