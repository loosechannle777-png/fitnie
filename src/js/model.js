// App data helpers on top of store.js (each account / device has its own profile and numbers)
import * as store from './store.js';
import { uid } from './ui.js';
import { today, addD, dayOfTs } from './dates.js';
import { targets, workoutKcal } from './calc.js';

export const DEFAULT_PROFILE = {
  id: 'profile', type: 'profile', name: '', avatar: '', sex: 'm', birthYear: 0, height: 0, weight: 0, bodyFat: 0,
  activity: 'light', goal: 'lose', rate: 0.5, targetWeight: 0, proteinPerKg: 0, fatPct: 27, kcalOverride: 0,
  proteinOverride: 0, waterGoal: 0, eatBack: 50, setup: false, startWeight: 0, startDate: '',
};
export const profile = () => ({ ...DEFAULT_PROFILE, ...(store.get('profile') || {}) });
export const saveProfile = fields => store.patch('profile', 'profile', { ...profile(), ...fields });

export const DEFAULT_SETTINGS = {
  id: 'settings', type: 'set', theme: 'neon', sound: true, haptics: true, voice: true, cueKm: 1, autoPause: true,
  keepAwake: true, lastSport: 'run', remind: { on: false, meals: true, water: false, weigh: false },
};
export const settings = () => ({ ...DEFAULT_SETTINGS, ...(store.get('settings') || {}) });
export const saveSettings = fields => store.patch('settings', 'set', { ...settings(), ...fields });

// ---------- meals ----------
export const MEALS = [
  { id: 'b', name: 'มื้อเช้า', st: 'sunrise' },
  { id: 'l', name: 'มื้อกลางวัน', st: 'sun' },
  { id: 'd', name: 'มื้อเย็น', st: 'crescent_moon' },
  { id: 's', name: 'ของว่าง', st: 'cookie' },
];
export const meal = id => MEALS.find(m => m.id === id) || MEALS[3];
export function mealNow(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60;
  return h < 4 ? 's' : h < 10.5 ? 'b' : h < 14.5 ? 'l' : h < 17 ? 's' : h < 21.5 ? 'd' : 's';
}

// ---------- food diary ----------
// food doc: { id, type:'food', date, meal, name, portion, grams, qty, kcal, protein, carb, fat, st, src, ref?, code?, grp?, thumb?, at }
export const foodsOn = date => store.all('food').filter(f => f.date === date).sort((a, b) => (a.at || 0) - (b.at || 0));
export function addFood(f) {
  const doc = {
    id: 'fd:' + uid(), type: 'food', date: f.date || today(), meal: f.meal || mealNow(), name: String(f.name || 'อาหาร').slice(0, 80),
    portion: f.portion || '', grams: +f.grams || 0, qty: +f.qty || 1, kcal: Math.round(+f.kcal || 0), protein: round1(f.protein), carb: round1(f.carb),
    fat: round1(f.fat), st: f.st || 'fork_and_knife_with_plate', src: f.src || 'quick', at: f.at || Date.now(),
  };
  for (const k of ['ref', 'code', 'grp', 'thumb', 'brand', 'conf', 'note']) if (f[k]) doc[k] = f[k];
  store.put(doc);
  return doc;
}
export const updateFood = (id, fields) => { const d = store.get(id); if (d) store.put({ ...d, ...fields }); };
export const removeFood = id => store.remove(id);
const round1 = v => Math.round((+v || 0) * 10) / 10;

// recently eaten foods (distinct by name), newest first; used for one-tap re-logging
export function recentFoods(limit = 30) {
  const seen = new Map();
  const list = store.all('food').sort((a, b) => (b.at || 0) - (a.at || 0));
  for (const f of list) {
    const key = f.name + '|' + f.kcal;
    if (seen.has(key)) { seen.get(key).times++; continue; }
    seen.set(key, { ...f, times: 1, src: 'recent' });
    if (seen.size >= limit) break;
  }
  return [...seen.values()];
}
export const myFoods = () => store.all('myfood').sort((a, b) => a.name.localeCompare(b.name, 'th'));
export function saveMyFood(f) {
  const id = f.id && f.id.startsWith('mf:') ? f.id : 'mf:' + uid();
  const doc = { id, type: 'myfood', name: f.name, portion: f.portion || '1 ที่', grams: +f.grams || 0, kcal: Math.round(+f.kcal || 0),
    protein: round1(f.protein), carb: round1(f.carb), fat: round1(f.fat), st: f.st || 'fork_and_knife_with_plate', src: 'my' };
  if (f.code) doc.code = f.code;
  if (f.brand) doc.brand = f.brand;
  store.put(doc);
  return doc;
}

// ---------- water ----------
export const waterOn = date => (store.get('w:' + date) || {}).ml || 0;
export function addWater(date, ml) {
  const cur = waterOn(date);
  store.put({ id: 'w:' + date, type: 'water', date, ml: Math.max(0, Math.min(10000, cur + ml)) });
}

// ---------- body ----------
export const bodyLogs = () => store.all('body').sort((a, b) => a.date < b.date ? -1 : 1);
export function logBody(date, fields) {
  const cur = store.get('b:' + date) || { id: 'b:' + date, type: 'body', date };
  store.put({ ...cur, ...fields });
}
// latest weight on or before a date
export function weightOn(date = today()) {
  const logs = bodyLogs().filter(b => b.date <= date && b.weight > 0);
  return logs.length ? logs[logs.length - 1].weight : profile().weight || 0;
}

// ---------- activities ----------
// act doc: { id, type:'act', sport, start, date, moving, elapsed, distance, gain, kcal, poly, splits, title, note, src, feel? }
export const acts = () => store.all('act').sort((a, b) => b.start - a.start);
export const actsOn = date => acts().filter(a => a.date === date);
export function saveAct(a) {
  const doc = { type: 'act', src: 'gps', ...a, id: a.id || 'a:' + uid() };
  doc.date = doc.date || dayOfTs(doc.start || Date.now());
  if (doc.kcal == null) doc.kcal = workoutKcal({ type: doc.sport, distance: doc.distance, moving: doc.moving, gain: doc.gain }, weightOn(doc.date));
  store.put(doc);
  return doc;
}

// ---------- one day at a glance ----------
export function daySummary(date) {
  const p = profile();
  const t = targets(p, weightOn(date));
  const foods = foodsOn(date);
  const sum = { kcal: 0, protein: 0, carb: 0, fat: 0 };
  const byMeal = Object.fromEntries(MEALS.map(m => [m.id, { kcal: 0, items: [] }]));
  for (const f of foods) {
    for (const k of Object.keys(sum)) sum[k] += +f[k] || 0;
    (byMeal[f.meal] || byMeal.s).items.push(f);
    (byMeal[f.meal] || byMeal.s).kcal += +f.kcal || 0;
  }
  const dayActs = actsOn(date);
  const burned = dayActs.reduce((s, a) => s + (+a.kcal || 0), 0);
  const bonus = Math.round(burned * (p.eatBack ?? 50) / 100);
  const budget = t.kcal + bonus;
  return { date, t, sum, byMeal, foods, acts: dayActs, burned, bonus, budget, left: Math.round(budget - sum.kcal), water: waterOn(date) };
}

// days in a row with at least one food or workout logged (today counts once something is logged)
export function streak() {
  const days = new Set([...store.all('food').map(f => f.date), ...store.all('act').map(a => a.date)]);
  let d = today(), n = 0;
  if (!days.has(d)) d = addD(d, -1);
  while (days.has(d)) { n++; d = addD(d, -1); }
  return n;
}
