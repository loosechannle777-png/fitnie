// Energy maths + GPS geometry. All pure functions (unit-tested in tools/test_calc.mjs).

// Daily life without workouts. Workouts are logged separately and added on top.
export const ACTIVITY = [
  { id: 'sit', name: 'นั่งเป็นส่วนใหญ่', hint: 'เรียน/ทำงานกับคอม เดินน้อย', f: 1.2 },
  { id: 'light', name: 'เดินบ้าง ยืนบ้าง', hint: 'เดินไปเรียน/ทำงาน ขึ้นลงบันได', f: 1.3 },
  { id: 'move', name: 'ยืนเดินทั้งวัน', hint: 'ค้าขาย พนักงานบริการ ครู', f: 1.45 },
  { id: 'hard', name: 'ใช้แรงเยอะทั้งวัน', hint: 'งานก่อสร้าง ยกของ ส่งของเดินเท้า', f: 1.65 },
];
export const GOALS = [
  { id: 'lose', name: 'ลดน้ำหนัก' }, { id: 'keep', name: 'คงน้ำหนัก' }, { id: 'gain', name: 'เพิ่มกล้าม/น้ำหนัก' },
];
export const KCAL_PER_KG = 7700;

export const ageOf = p => p.birthYear ? Math.max(10, new Date().getFullYear() - p.birthYear) : (p.age || 25);
export const bmi = (kg, cm) => kg && cm ? kg / ((cm / 100) ** 2) : 0;
export function bmiLabel(v) {
  // Asian cut-offs (WHO Western Pacific)
  if (!v) return '';
  return v < 18.5 ? 'น้ำหนักน้อย' : v < 23 ? 'สมส่วน' : v < 25 ? 'น้ำหนักเกิน' : v < 30 ? 'อ้วนระดับ 1' : 'อ้วนระดับ 2';
}

// Mifflin-St Jeor; Katch-McArdle when body fat % is known
export function bmr(p, weight = p.weight) {
  if (!weight || !p.height) return 0;
  if (p.bodyFat > 3 && p.bodyFat < 60) return 370 + 21.6 * weight * (1 - p.bodyFat / 100);
  return 10 * weight + 6.25 * p.height - 5 * ageOf(p) + (p.sex === 'f' ? -161 : 5);
}

// Everything the diary needs for one person. weight = latest logged weight (falls back to the profile).
export function targets(p, weight = p.weight) {
  const b = bmr(p, weight);
  const act = ACTIVITY.find(a => a.id === p.activity) || ACTIVITY[1];
  const tdee = b * act.f;
  const rate = Math.max(0, Math.min(1, Number(p.rate) || 0)); // kg per week
  let delta = 0;
  if (p.goal === 'lose') delta = -rate * KCAL_PER_KG / 7;
  if (p.goal === 'gain') delta = rate * KCAL_PER_KG / 7;
  const floor = p.sex === 'f' ? 1200 : 1500;
  let kcal = p.kcalOverride > 0 ? p.kcalOverride : Math.max(floor, Math.min(tdee + delta, 6000));
  kcal = Math.round(kcal / 10) * 10;
  const proteinPerKg = p.proteinPerKg || (p.goal === 'keep' ? 1.4 : 1.8);
  const protein = Math.round(p.proteinOverride > 0 ? p.proteinOverride : proteinPerKg * (weight || 60));
  const fatPct = (p.fatPct || 27) / 100;
  const fat = Math.round(kcal * fatPct / 9);
  const carb = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const water = p.waterGoal > 0 ? p.waterGoal : Math.round(Math.min(4500, Math.max(1500, (weight || 60) * 33)) / 250) * 250;
  return { bmr: Math.round(b), tdee: Math.round(tdee), kcal, protein, fat, carb, water, floored: !p.kcalOverride && kcal === floor && tdee + delta < floor, delta: Math.round(delta) };
}

// weeks to reach the target weight at the chosen rate
export function weeksToGoal(p, weight) {
  if (!p.targetWeight || !weight || p.goal === 'keep' || !(p.rate > 0)) return 0;
  const diff = p.goal === 'lose' ? weight - p.targetWeight : p.targetWeight - weight;
  return diff > 0 ? Math.ceil(diff / p.rate) : 0;
}

// ---------- workouts ----------
export const SPORTS = [
  { id: 'run', name: 'วิ่ง', st: 'person_running', gps: true },
  { id: 'walk', name: 'เดิน', st: 'person_walking', gps: true },
  { id: 'ride', name: 'ปั่นจักรยาน', st: 'person_biking', gps: true },
  { id: 'hike', name: 'เดินป่า/เดินเขา', st: 'hiking_boot', gps: true },
  { id: 'gym', name: 'เวทเทรนนิ่ง', st: 'person_lifting_weights', met: 5 },
  { id: 'hiit', name: 'HIIT / คาร์ดิโอ', st: 'high_voltage', met: 8 },
  { id: 'swim', name: 'ว่ายน้ำ', st: 'person_swimming', met: 6 },
  { id: 'yoga', name: 'โยคะ/ยืดเหยียด', st: 'person_in_lotus_position', met: 2.5 },
  { id: 'ball', name: 'ฟุตบอล/บาส/วอลเลย์', st: 'soccer_ball', met: 7 },
  { id: 'racket', name: 'แบด/เทนนิส/ปิงปอง', st: 'badminton', met: 5.5 },
  { id: 'dance', name: 'เต้น/แอโรบิก', st: 'person_cartwheeling', met: 5.5 },
  { id: 'box', name: 'มวย/ศิลปะการต่อสู้', st: 'boxing_glove', met: 7.8 },
  { id: 'other', name: 'อื่นๆ', st: 'flexed_biceps', met: 4 },
];
export const sport = id => SPORTS.find(s => s.id === id) || SPORTS[SPORTS.length - 1];

function rideMet(kmh) { return kmh < 16 ? 4 : kmh < 19 ? 6.8 : kmh < 22 ? 8 : kmh < 25 ? 10 : 12; }
// Net kcal (on top of resting) so it can be added to the day's budget without double counting.
// run/walk: ACSM equations -> net 1.0 (run) / 0.5 (walk) kcal per kg per km, plus climbing.
export function workoutKcal({ type, distance = 0, moving = 0, gain = 0 }, weight = 60) {
  const kmD = distance / 1000, hours = moving / 3600;
  if (type === 'run') return Math.round(weight * (kmD * 1.0 + 0.0045 * Math.max(0, gain)));
  if (type === 'walk') return Math.round(weight * (kmD * 0.5 + 0.009 * Math.max(0, gain)));
  if (type === 'hike') return Math.round(weight * (kmD * 0.6 + 0.009 * Math.max(0, gain)));
  if (type === 'ride') return Math.round((rideMet(hours ? kmD / hours : 0) - 1) * weight * hours);
  const met = sport(type).met || 4;
  return Math.round((met - 1) * weight * hours);
}

// ---------- GPS geometry ----------
const R = 6371008.8;
const rad = d => d * Math.PI / 180;
export function haversine(a, b) {
  const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Google encoded polyline (precision 5): ~5 bytes per point
export function encode(points) {
  let out = '', pl = 0, pg = 0;
  const enc = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
  for (const [lat, lng] of points) {
    const a = Math.round(lat * 1e5), b = Math.round(lng * 1e5);
    out += enc(a - pl) + enc(b - pg);
    pl = a; pg = b;
  }
  return out;
}
export function decode(str) {
  const pts = [];
  let i = 0, lat = 0, lng = 0;
  while (i < (str || '').length) {
    for (const k of [0, 1]) {
      let shift = 0, res = 0, b;
      do { b = str.charCodeAt(i++) - 63; res |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20 && i < str.length);
      const d = res & 1 ? ~(res >> 1) : res >> 1;
      if (k === 0) lat += d; else lng += d;
    }
    pts.push([lat / 1e5, lng / 1e5]);
  }
  return pts;
}

// Douglas-Peucker in metres (local flat projection is fine at route scale)
export function simplify(points, tol = 3) {
  if (points.length < 3) return points.slice();
  const lat0 = rad(points[0][0]);
  const xy = points.map(p => [rad(p[1]) * R * Math.cos(lat0), rad(p[0]) * R]);
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    const [x1, y1] = xy[s], [x2, y2] = xy[e];
    const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
    let best = -1, bi = -1;
    for (let i = s + 1; i < e; i++) {
      const [x, y] = xy[i];
      let t = len2 ? ((x - x1) * dx + (y - y1) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol) { keep[bi] = 1; stack.push([s, bi], [bi, e]); }
  }
  return points.filter((_, i) => keep[i]);
}

// route -> SVG path inside a w x h box (for thumbnails)
export function routePath(points, w = 100, h = 100, padPx = 6) {
  if (!points || points.length < 2) return '';
  const lat0 = rad(points[0][0]);
  const xy = points.map(p => [p[1] * Math.cos(lat0), -p[0]]);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of xy) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const sw = maxX - minX || 1e-9, sh = maxY - minY || 1e-9;
  const k = Math.min((w - 2 * padPx) / sw, (h - 2 * padPx) / sh);
  const ox = (w - sw * k) / 2, oy = (h - sh * k) / 2;
  return xy.map(([x, y], i) => `${i ? 'L' : 'M'}${(ox + (x - minX) * k).toFixed(1)} ${(oy + (y - minY) * k).toFixed(1)}`).join('');
}

// sum of positive altitude changes, smoothed so GPS noise does not add fake climbing
export function elevationGain(alts, step = 4) {
  let gain = 0, ref = null;
  for (const a of alts) {
    if (a == null || !isFinite(a)) continue;
    if (ref == null) { ref = a; continue; }
    if (a - ref >= step) { gain += a - ref; ref = a; } else if (ref - a >= step) ref = a;
  }
  return Math.round(gain);
}
