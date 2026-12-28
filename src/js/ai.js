// Food photo / text / nutrition label -> Claude (through our server, which holds the API key and the daily limits)
import * as sync from './sync.js';
import { shrink } from './native.js';

let cfg = null;
export async function config(force = false) {
  if (!cfg || force) cfg = await sync.serverConfig();
  return cfg;
}
// 'ok' | 'login' (needs an account) | 'off' (no server / no key yet)
export async function state() {
  if (!sync.available()) return 'off';
  const c = await config();
  if (!c.ai) return 'off';
  return sync.getSession() ? 'ok' : 'login';
}

const MSG = {
  'daily ai limit': 'วันนี้ใช้ AI ครบโควตาแล้ว พรุ่งนี้มาใหม่นะ (ระหว่างนี้ค้นหาเมนู/สแกนบาร์โค้ดได้ตามปกติ)',
  'ai busy': 'AI มีคนใช้เยอะมาก ลองใหม่อีกสักครู่',
  'ai not configured': 'เซิร์ฟเวอร์ยังไม่ได้ใส่กุญแจ AI',
  'ai key invalid': 'กุญแจ AI ของเซิร์ฟเวอร์ใช้ไม่ได้',
  'ai credit low': 'เครดิต AI ของเซิร์ฟเวอร์หมด',
  'bad image': 'รูปนี้ใช้ไม่ได้ ลองถ่ายใหม่',
  timeout: 'AI ตอบช้าเกินไป ลองใหม่อีกครั้ง',
  network: 'ต่ออินเทอร์เน็ตไม่ได้',
};
export function errorText(e) {
  if (!e) return 'เกิดข้อผิดพลาด';
  if (e.status === 422) return 'AI ไม่สามารถวิเคราะห์รายการนี้ได้ ลองถ่ายให้เห็นอาหารชัด ๆ หรือพิมพ์บอกแทน';
  return MSG[e.message] || (e.status >= 500 ? 'AI ขัดข้องชั่วคราว ลองใหม่อีกครั้ง' : e.message || 'เกิดข้อผิดพลาด');
}

// returns { result, used, limit, thumb }
export async function photo(blob, { hint = '', context = '' } = {}) {
  const img = await shrink(blob, 1024, 0.82);
  const thumb = (await shrink(blob, 160, 0.6)).dataUrl;
  const r = await sync.call('/api/ai/food', { image: img.base64, mediaType: 'image/jpeg', hint, context }, { timeout: 150000 });
  return { ...r, thumb, preview: img.dataUrl };
}
export async function text(description, { context = '' } = {}) {
  return sync.call('/api/ai/food', { text: description, context }, { timeout: 150000 });
}
export async function label(blob) {
  const img = await shrink(blob, 1400, 0.85);
  const r = await sync.call('/api/ai/label', { image: img.base64, mediaType: 'image/jpeg' }, { timeout: 150000 });
  return { ...r, preview: img.dataUrl };
}
export async function quota() {
  try { return await sync.call('/api/ai/quota', {}); } catch { return null; }
}
