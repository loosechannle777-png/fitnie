// Dates are local 'YYYY-MM-DD' strings. Durations are seconds, distances metres.
export const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
export const MONTHS_S = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export const DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
export const DAYS_S = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const today = () => ymd(new Date());
export const addD = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
export const dow = s => parse(s).getDay();
export const dayOfTs = ts => ymd(new Date(ts));
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
// Monday of the week that holds s
export const weekStart = s => addD(s, -((dow(s) + 6) % 7));
export const monthStart = s => s.slice(0, 8) + '01';

export function thaiDate(s, { year = false, weekday = false, short = true } = {}) {
  const d = parse(s);
  const t = `${d.getDate()} ${(short ? MONTHS_S : MONTHS)[d.getMonth()]}${year ? ' ' + (d.getFullYear() + 543) : ''}`;
  return weekday ? `${short ? DAYS_S[d.getDay()] + '.' : 'วัน' + DAYS[d.getDay()]} ${t}` : t;
}
export function relDay(s) {
  const n = diffDays(s, today());
  if (n === 0) return 'วันนี้';
  if (n === 1) return 'เมื่อวาน';
  if (n === -1) return 'พรุ่งนี้';
  return thaiDate(s, { weekday: true, year: s.slice(0, 4) !== today().slice(0, 4) });
}
export const clock = ts => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

// 3725 -> "1:02:05", 185 -> "3:05"
export function dur(sec, { long = false } = {}) {
  sec = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  if (long) return h ? `${h} ชม. ${m} นาที` : m ? `${m} นาที${s && m < 10 ? ` ${s} วิ` : ''}` : `${s} วินาที`;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
// seconds per km -> "5:42"
export const pace = secPerKm => (!secPerKm || !isFinite(secPerKm) || secPerKm > 5999) ? '–:––' : `${Math.floor(secPerKm / 60)}:${pad(Math.round(secPerKm % 60) % 60)}`;
export const km = (m, digits = 2) => (m / 1000).toFixed(digits);
export const kmh = (m, sec) => sec > 0 ? (m / sec * 3.6).toFixed(1) : '0.0';

export function partOfDay(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? 'ดึก' : h < 11 ? 'เช้า' : h < 13 ? 'กลางวัน' : h < 17 ? 'บ่าย' : h < 19 ? 'เย็น' : 'ค่ำ';
}
export function greet() {
  const h = new Date().getHours();
  return h < 5 ? 'ดึกแล้วนะ พักผ่อนด้วย' : h < 11 ? 'อรุณสวัสดิ์' : h < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น';
}
