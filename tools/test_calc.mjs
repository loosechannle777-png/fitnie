// Unit tests for the energy maths, GPS geometry and the run recorder (no browser needed).
//   node tools/test_calc.mjs
import assert from 'node:assert/strict';

globalThis.localStorage = { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, String(v)); }, removeItem(k) { this._m.delete(k); } };
const C = await import('../src/js/calc.js');
const { createRecorder, savedRecording, clearSaved } = await import('../src/js/recorder.js');

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('  ✓', msg); };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg} (${typeof a === 'number' ? +a.toFixed(3) : a} ≈ ${b})`);

console.log('energy');
const me = { sex: 'm', birthYear: new Date().getFullYear() - 22, height: 177, weight: 93, bodyFat: 0, activity: 'light', goal: 'lose', rate: 0.5 };
near(C.bmr(me), 10 * 93 + 6.25 * 177 - 5 * 22 + 5, 0.01, 'Mifflin-St Jeor, man 22 y 177 cm 93 kg');
near(C.bmr({ ...me, bodyFat: 25 }), 370 + 21.6 * 93 * 0.75, 0.01, 'Katch-McArdle when body fat is known');
near(C.bmr({ ...me, sex: 'f' }), 10 * 93 + 6.25 * 177 - 5 * 22 - 161, 0.01, 'women: -161');
let t = C.targets(me);
near(t.tdee, C.bmr(me) * 1.3, 1, 'TDEE = BMR x 1.3 (light)');
near(t.delta, -550, 0, '0.5 kg/week = -550 kcal/day');
ok(t.kcal % 10 === 0 && Math.abs(t.kcal - (t.tdee - 550)) <= 5, `daily kcal ${t.kcal} = TDEE - 550, rounded to 10`);
near(t.protein, 167, 0, 'protein 1.8 g/kg');
near(t.fat, Math.round(t.kcal * 0.27 / 9), 0, 'fat 27 % of kcal');
near(t.protein * 4 + t.fat * 9 + t.carb * 4, t.kcal, 6, 'macros add up to the kcal');
near(t.water, 3000, 0, 'water 33 ml/kg rounded to 250 ml');
t = C.targets({ ...me, sex: 'f', weight: 45, height: 150, rate: 1, activity: 'sit' });
ok(t.kcal === 1200 && t.floored, 'never below 1200 kcal (women) - flagged');
ok(C.targets({ ...me, kcalOverride: 1800 }).kcal === 1800, 'manual kcal override wins');
ok(C.targets({ ...me, goal: 'keep' }).delta === 0 && C.targets({ ...me, goal: 'keep' }).protein === Math.round(1.4 * 93), 'keep weight: no deficit, protein 1.4 g/kg');
ok(C.targets({ ...me, goal: 'gain', rate: 0.25 }).delta === 275, 'gain 0.25 kg/week = +275');
ok(C.weeksToGoal({ ...me, targetWeight: 70 }, 93) === 46, '93 -> 70 kg at 0.5 kg/week = 46 weeks');
ok(C.bmiLabel(C.bmi(93, 177)) === 'อ้วนระดับ 1' && C.bmiLabel(22) === 'สมส่วน' && C.bmiLabel(24) === 'น้ำหนักเกิน', 'BMI with Asian cut-offs');

console.log('workouts');
ok(C.workoutKcal({ type: 'run', distance: 10000 }, 70) === 700, 'run 10 km at 70 kg = 700 kcal net');
ok(C.workoutKcal({ type: 'walk', distance: 4000 }, 70) === 140, 'walk 4 km at 70 kg = 140 kcal net');
ok(C.workoutKcal({ type: 'run', distance: 5000, gain: 100 }, 60) === Math.round(60 * (5 + 0.45)), 'climbing adds to running');
ok(C.workoutKcal({ type: 'ride', distance: 20000, moving: 3600 }, 70) === Math.round((8 - 1) * 70), 'ride 20 km/h = MET 8');
ok(C.workoutKcal({ type: 'gym', moving: 3600 }, 80) === Math.round((5 - 1) * 80), 'gym 1 h = (MET 5 - 1) x kg');
ok(C.sport('nope').id === 'other', 'unknown sport -> other');

console.log('geometry');
near(C.haversine([0, 0], [1, 0]), 111195, 5, '1° of latitude ≈ 111.2 km');
near(C.haversine([13.7563, 100.5018], [13.7563, 100.5118]), 1080.4, 2, '0.01° of longitude in Bangkok ≈ 1.08 km');
ok(C.encode([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]) === '_p~iF~ps|U_ulLnnqC_mqNvxq`@', 'polyline encode matches Google\'s example');
const route = Array.from({ length: 200 }, (_, i) => [13.75 + i * 0.0001 + Math.sin(i / 9) * 0.0002, 100.5 + i * 0.00013]);
const back = C.decode(C.encode(route));
ok(back.length === 200 && back.every((p, i) => Math.abs(p[0] - route[i][0]) < 6e-6 && Math.abs(p[1] - route[i][1]) < 6e-6), 'polyline round trip within 1 m');
const line = Array.from({ length: 50 }, (_, i) => [13.75 + i * 0.0001, 100.5]);
ok(C.simplify(line, 3).length === 2, 'straight line simplifies to 2 points');
ok(C.simplify(route, 3).length < 120 && C.simplify(route, 3).length > 10, 'curvy route keeps its shape: ' + C.simplify(route, 3).length + ' points');
ok(/^M[\d.]+ [\d.]+(L[\d.]+ [\d.]+)+$/.test(C.routePath(line.slice(0, 5), 80, 60)), 'route -> SVG path');
ok(C.elevationGain([10, 11, 10, 12, 11, 10, 15, 20, 19, 25]) === 15, 'elevation gain ignores small GPS noise');

console.log('recorder');
let T = Date.now();   // a real time: saved recordings older than 12 h are dropped
const clock = () => T;
const rec = createRecorder({ sport: 'run', now: clock });
let lat = 13.75, lng = 100.5;
const step = 3.5 / 111195;               // 3.5 m north per second
const fix = (acc = 5) => rec.fix({ lat, lng, acc, alt: 5, speed: null, t: T });
const splits = [];
rec.on(ev => { if (ev.type === 'split') splits.push(ev.sec); });
fix(); rec.start();
for (let i = 0; i < 600; i++) { T += 1000; lat += step; fix(); }     // 2.1 km in 10 min
near(rec.state.distance, 2100, 15, '600 fixes at 3.5 m/s = 2.1 km');
ok(splits.length === 2 && splits.every(s => Math.abs(s - 285.7) <= 2), 'km splits ≈ 4:46 each: ' + splits.join(', ') + ' s');
near(rec.state.moving, 600, 1, 'moving time 10:00');
// a GPS jump of 400 m is ignored
const d0 = rec.state.distance;
T += 1000; lat += 400 / 111195; fix(); lat -= 400 / 111195;
T += 1000; lat += step; fix();
ok(rec.state.distance - d0 < 10, 'single 400 m GPS jump ignored');
// vague fixes (accuracy 60 m) are ignored
const d1 = rec.state.distance;
for (let i = 0; i < 5; i++) { T += 1000; lat += step * 3; fix(60); }
ok(rec.state.distance === d1, 'fixes with 60 m accuracy ignored');
// standing still -> auto pause, moving time stops
const mv = rec.state.moving;
for (let i = 0; i < 20; i++) { T += 1000; fix(); }
ok(rec.state.status === 'auto', 'standing still 20 s -> auto pause');
ok(rec.state.moving - mv <= 9, 'moving time stopped during auto pause (+' + Math.round(rec.state.moving - mv) + ' s)');
for (let i = 0; i < 5; i++) { T += 1000; lat += step; fix(); }
ok(rec.state.status === 'rec', 'moving again -> recording resumes');
// manual pause: the gap is not counted
rec.pause(); T += 120000; lat += 500 / 111195; rec.resume();
const d2 = rec.state.distance;
T += 1000; fix(); T += 1000; lat += step; fix();
ok(rec.state.distance - d2 < 8, 'distance during a manual pause is not counted');
ok(savedRecording() && savedRecording().status === 'rec', 'recording saved to storage (survives an app restart)');
const sum = rec.finish();
ok(sum.distance > 2100 && sum.points.length > 500 && sum.splits.length === 2, 'summary: distance, points, splits');
ok(Math.abs(rec.pace() - 285.7) < 15, 'average pace ≈ 4:46 /km');
clearSaved();
ok(savedRecording() === null, 'clearSaved');

console.log(`\n${n} checks passed`);
