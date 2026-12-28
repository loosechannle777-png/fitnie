// Barcode / QR scanning + product lookup.
// Android app: Google code scanner (ML Kit). Browser / iPhone: camera + BarcodeDetector, or zxing-wasm as a fallback.
import * as sync from './sync.js';
import { isNative, scanNative } from './native.js';
import { icon, esc } from './ui.js';

// GS1 Digital Link QR (https://id.example.com/01/08850000000017) -> GTIN; plain digits pass through
export function cleanCode(v) {
  let s = String(v || '').trim();
  const m = s.match(/\/01\/(\d{8,14})/);
  if (m) s = m[1];
  else if (/^\(01\)\d{14}/.test(s)) s = s.slice(4, 18);
  else if (/^01\d{14}/.test(s)) s = s.slice(2, 16);
  s = s.replace(/\D/g, '');
  if (!/^\d{6,14}$/.test(s)) return '';
  return s.length === 14 && s.startsWith('0') ? s.slice(1) : s;
}

// ---------- scanning ----------
// resolves { value, format } or null
export async function scan(onMsg) {
  if (isNative) return scanNative(onMsg);
  return webScan();
}

let zx = null;
async function zxing() {
  if (!zx) {
    zx = await import('zxing-wasm/reader');
    zx.prepareZXingModule({
      overrides: { locateFile: (path, prefix) => path.endsWith('.wasm') ? new URL('zxing/zxing_reader.wasm', document.baseURI).href : prefix + path },
      fireImmediately: true,
    });
  }
  return zx;
}

function webScan() {
  return new Promise(async resolve => {
    const box = document.createElement('div');
    box.className = 'scanner';
    box.innerHTML = `<video playsinline muted></video><div class="frame"></div>
      <div class="msg">เล็งบาร์โค้ดหรือ QR ให้อยู่ในกรอบ</div>
      <div class="bar"><button class="btn" data-x>${icon('close')} ปิด</button><button class="btn" data-torch hidden>${icon('bolt')} ไฟฉาย</button></div>`;
    document.body.appendChild(box);
    const video = box.querySelector('video'), msg = box.querySelector('.msg');
    let stream = null, stop = false, timer = 0;
    const done = v => {
      if (stop) return; stop = true;
      clearTimeout(timer);
      if (stream) stream.getTracks().forEach(t => t.stop());
      box.remove();
      resolve(v);
    };
    box.querySelector('[data-x]').onclick = () => done(null);
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch (e) {
      msg.textContent = 'เปิดกล้องไม่ได้ — อนุญาตการใช้กล้องในการตั้งค่าเบราว์เซอร์ หรือพิมพ์เลขบาร์โค้ดแทน';
      setTimeout(() => done(null), 3500);
      return;
    }
    video.srcObject = stream;
    await video.play().catch(() => {});
    const track = stream.getVideoTracks()[0];
    try {
      if (track.getCapabilities && track.getCapabilities().torch) {
        const b = box.querySelector('[data-torch]');
        b.hidden = false;
        let on = false;
        b.onclick = () => { on = !on; track.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); };
      }
    } catch {}
    let detector = null;
    if ('BarcodeDetector' in window) {
      try {
        const fm = await BarcodeDetector.getSupportedFormats();
        const want = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code', 'itf'].filter(f => fm.includes(f));
        if (want.length) detector = new BarcodeDetector({ formats: want });
      } catch {}
    }
    const lib = detector ? null : await zxing().catch(() => null);
    if (!detector && !lib) { msg.textContent = 'เครื่องนี้สแกนไม่ได้ พิมพ์เลขบาร์โค้ดแทนได้'; return; }
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const loop = async () => {
      if (stop) return;
      try {
        if (video.readyState >= 2) {
          if (detector) {
            const r = await detector.detect(video);
            if (r && r[0]) return done({ value: r[0].rawValue, format: r[0].format });
          } else {
            // centre crop: faster and closer to what the user aims at
            const vw = video.videoWidth, vh = video.videoHeight;
            const cw = Math.round(vw * 0.8), ch = Math.round(vh * 0.5);
            canvas.width = cw; canvas.height = ch;
            ctx.drawImage(video, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, cw, ch);
            const r = await lib.readBarcodes(ctx.getImageData(0, 0, cw, ch), { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE', 'Code128', 'QRCode', 'ITF'], tryHarder: true, maxNumberOfSymbols: 1 });
            const ok = r.find(x => x.isValid);
            if (ok) return done({ value: ok.text, format: ok.format });
          }
        }
      } catch {}
      timer = setTimeout(loop, detector ? 120 : 180);
    };
    loop();
  });
}

// ---------- lookup ----------
// product = { code, name, brand, serving, serving_g, kcal, protein, carb, fat, sugar, sodium, image, source }
export async function lookup(code) {
  if (sync.getSession() && sync.available()) {
    try { return await sync.call('/api/food/barcode', { code }, { timeout: 15000 }); }
    catch (e) { if (e.status === 400) return { found: false }; }
  }
  return lookupOFF(code);
}

// straight to Open Food Facts (used when there is no account / server)
async function lookupOFF(code) {
  const fields = 'product_name,product_name_th,product_name_en,generic_name,brands,serving_size,serving_quantity,nutriments,image_front_small_url';
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${fields}`, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return { found: false };
    const j = await r.json();
    if (j.status !== 1 || !j.product) return { found: false };
    const pr = j.product, n = pr.nutriments || {};
    const num = v => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? x : 0; };
    const sq = num(pr.serving_quantity);
    const per = key => {
      const s = n[key + '_serving'];
      if (sq && s !== undefined && s !== '' && Number.isFinite(Number(s))) return num(s);
      const h = n[key + '_100g'];
      if (h !== undefined && h !== '' && Number.isFinite(Number(h))) return sq ? num(h) * sq / 100 : num(h);
      return 0;
    };
    let kcal = per('energy-kcal');
    if (!kcal) { const kj = per('energy'); if (kj) kcal = kj / 4.184; }
    const name = (pr.product_name_th || pr.product_name || pr.product_name_en || pr.generic_name || '').trim();
    if (!name && !kcal) return { found: false };
    const r1 = v => Math.round(v * 10) / 10;
    return { found: true, product: { code, name: name || 'สินค้า ' + code, brand: String(pr.brands || '').split(',')[0].trim(),
      serving: sq ? String(pr.serving_size || `${sq} g`) : '100 g', serving_g: sq || 100, kcal: Math.round(kcal), protein: r1(per('proteins')),
      carb: r1(per('carbohydrates')), fat: r1(per('fat')), sugar: r1(per('sugars')), sodium: Math.round(per('sodium') * 1000),
      image: pr.image_front_small_url || '', source: 'off' } };
  } catch { return { found: false, error: 'network' }; }
}

// share a product so the next person who scans it finds it (needs an account)
export async function share(p) {
  if (!sync.getSession() || !sync.available()) return null;
  try { return (await sync.call('/api/food/product', p)).product; } catch { return null; }
}
export const describe = p => esc([p.brand, p.serving].filter(Boolean).join(' · '));
