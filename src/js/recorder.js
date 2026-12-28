// GPS workout recorder (no DOM): filters noisy fixes, counts distance, moving time, auto-pause, km splits.
// It survives the app being killed: state is saved to localStorage and can be resumed.
import { haversine, elevationGain } from './calc.js';

const KEY = 'fitnie.rec';
// max believable speed (m/s) and the speed under which we call it "stopped" (auto-pause)
const LIMITS = { run: [9, 0.7], walk: [4, 0.35], hike: [4, 0.3], ride: [25, 1.4] };

export function savedRecording() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.v === 1 && Date.now() - (s.lastTick || s.start) < 12 * 3600e3) return s;
  } catch {}
  return null;
}
export const clearSaved = () => localStorage.removeItem(KEY);

export function createRecorder({ sport = 'run', autoPause = true, resume = null, now = () => Date.now() } = {}) {
  const [vMax, vStop] = LIMITS[sport] || LIMITS.run;
  const s = resume || {
    v: 1, sport, autoPause, status: 'ready', start: 0, lastTick: 0, moving: 0, elapsed: 0, distance: 0,
    points: [], alts: [], splits: [], nextSplit: 1000, splitStart: 0, rejects: 0, slowSince: 0, last: null, best: { acc: 999 },
  };
  if (resume) { s.status = s.status === 'rec' || s.status === 'auto' ? 'paused' : s.status; s.last = null; }
  const listeners = new Set();
  const emit = ev => listeners.forEach(f => f(ev, s));
  let saveT = 0;
  const persist = force => {
    if (!force && now() - saveT < 4000) return;
    saveT = now();
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
  };

  function tick() {
    const t = now();
    if (s.status === 'ready' || s.status === 'done') return;
    const dt = Math.max(0, Math.min(30000, t - (s.lastTick || t))) / 1000;
    s.lastTick = t;
    s.elapsed += dt;
    if (s.status === 'rec') s.moving += dt;
    persist();
  }

  function fix(p) {
    // p = { lat, lng, acc, alt, speed, t }
    if (p.acc != null && p.acc < s.best.acc) s.best = { acc: p.acc };
    emit({ type: 'gps', p });
    if (s.status !== 'rec' && s.status !== 'auto') { s.lastSeen = p; return; }
    tick();
    if (p.acc != null && p.acc > 35) return; // too vague
    const cur = [p.lat, p.lng];
    if (!s.last) {
      s.last = { ...p };
      s.points.push([+p.lat.toFixed(6), +p.lng.toFixed(6), Math.round((p.t - s.start) / 1000)]);
      if (p.alt != null) s.alts.push(p.alt);
      return;
    }
    const d = haversine([s.last.lat, s.last.lng], cur);
    const dt = Math.max(0.5, (p.t - s.last.t) / 1000);
    const v = d / dt;
    if (v > vMax) {
      // a jump: ignore, but if it keeps happening the earlier point was the bad one
      if (++s.rejects > 4) { s.last = { ...p }; s.rejects = 0; }
      return;
    }
    s.rejects = 0;
    const speed = p.speed != null && p.speed >= 0 ? p.speed : v;
    // auto-pause / resume
    if (s.autoPause) {
      if (speed < vStop) {
        if (!s.slowSince) s.slowSince = p.t;
        if (s.status === 'rec' && p.t - s.slowSince > 6000) { s.status = 'auto'; emit({ type: 'auto', on: true }); }
      } else {
        s.slowSince = 0;
        if (s.status === 'auto') { s.status = 'rec'; s.lastTick = now(); emit({ type: 'auto', on: false }); }
      }
    }
    const minStep = Math.max(3, Math.min(p.acc || 5, 20) * 0.5);
    if (d < minStep || s.status !== 'rec') return;
    const before = s.distance;
    s.distance += d;
    s.last = { ...p };
    s.points.push([+p.lat.toFixed(6), +p.lng.toFixed(6), Math.round((p.t - s.start) / 1000)]);
    if (p.alt != null && (p.acc || 99) < 25) s.alts.push(p.alt);
    // km splits (time interpolated to the exact km mark)
    while (s.distance >= s.nextSplit) {
      const frac = (s.nextSplit - before) / (s.distance - before);
      const at = s.moving - (1 - frac) * Math.min(dt, 30);
      const sec = Math.max(1, at - s.splitStart);
      s.splits.push(Math.round(sec));
      s.splitStart = at;
      emit({ type: 'split', km: s.splits.length, sec: Math.round(sec) });
      s.nextSplit += 1000;
    }
    persist();
  }

  const api = {
    state: s,
    on: f => { listeners.add(f); return () => listeners.delete(f); },
    fix, tick,
    start() { s.status = 'rec'; s.start = s.start || now(); s.lastTick = now(); persist(true); emit({ type: 'status' }); },
    pause() { tick(); s.status = 'paused'; s.last = null; s.slowSince = 0; persist(true); emit({ type: 'status' }); },
    resume() { s.status = 'rec'; s.lastTick = now(); s.last = null; s.slowSince = 0; persist(true); emit({ type: 'status' }); },
    finish() {
      tick();
      s.status = 'done';
      persist(true);
      emit({ type: 'status' });
      return api.summary();
    },
    discard() { s.status = 'done'; clearSaved(); },
    summary() {
      const gain = elevationGain(s.alts);
      return { sport: s.sport, start: s.start, moving: Math.round(s.moving), elapsed: Math.round(s.elapsed), distance: Math.round(s.distance), gain, splits: s.splits.slice(), points: s.points };
    },
    pace() { return s.distance > 20 ? s.moving / (s.distance / 1000) : 0; },
    // pace over roughly the last 400 m (current pace)
    recentPace() {
      const pts = s.points;
      if (pts.length < 3) return 0;
      let d = 0, i = pts.length - 1;
      while (i > 0 && d < 400) { d += haversine(pts[i - 1], pts[i]); i--; }
      const dt = pts[pts.length - 1][2] - pts[i][2];
      return d > 50 && dt > 0 ? dt / (d / 1000) : 0;
    },
  };
  return api;
}
