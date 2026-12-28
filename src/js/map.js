// MapLibre + OpenFreeMap (free, no API key). Loaded only when a map is shown.
import { MAP_STYLE } from './themes.js';

let ml = null;
async function lib() {
  if (ml) return ml;
  if (!document.querySelector('link[data-ml]')) {
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = 'vendor/maplibre-gl.css'; l.dataset.ml = '1';
    document.head.appendChild(l);
  }
  ml = await import(/* @vite-ignore */ new URL('vendor/maplibre-gl.mjs', document.baseURI).href);
  return ml;
}

export async function createMap(el, { center = [100.5018, 13.7563], zoom = 15, interactive = true, style = 'liberty' } = {}) {
  const m = await lib();
  const map = new m.Map({
    container: el, style: MAP_STYLE(style), center, zoom, interactive, attributionControl: { compact: true },
    pitchWithRotate: false, dragRotate: false, fadeDuration: 0,
  });
  map.touchZoomRotate && map.touchZoomRotate.disableRotation();
  await new Promise(res => { map.once('load', res); setTimeout(res, 6000); });
  return map;
}

const pri = () => getComputedStyle(document.documentElement).getPropertyValue('--pri').trim() || '#ff5a1f';
function ensureRoute(map) {
  if (map.getSource('route')) return;
  map.addSource('route', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'LineString', coordinates: [] } } });
  map.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 8, 'line-opacity': .9 } });
  map.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': pri(), 'line-width': 5 } });
}
// points = [[lat, lng], ...]
export function setRoute(map, points, { fit = false } = {}) {
  if (!map) return;
  // style still loading (slow network): draw once it is ready, with the newest points
  if (!map.isStyleLoaded()) {
    map._pending = { points, fit: fit || (map._pending && map._pending.fit) };
    if (!map._waiting) { map._waiting = true; map.once('idle', () => { map._waiting = false; const q = map._pending; map._pending = null; if (q) setRoute(map, q.points, { fit: q.fit }); }); }
    return;
  }
  try {
    ensureRoute(map);
    map.getSource('route').setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: points.map(p => [p[1], p[0]]) } });
    if (fit && points.length > 1) {
      let a = [Infinity, Infinity], b = [-Infinity, -Infinity];
      for (const [lat, lng] of points) { a = [Math.min(a[0], lng), Math.min(a[1], lat)]; b = [Math.max(b[0], lng), Math.max(b[1], lat)]; }
      map.fitBounds([a, b], { padding: 40, duration: 0, maxZoom: 17 });
    }
  } catch {}
}
let dotEl = null;
export async function setMe(map, lat, lng, follow = true) {
  const m = await lib();
  if (!map._me) {
    dotEl = document.createElement('div');
    dotEl.style.cssText = 'width:18px;height:18px;border-radius:50%;background:#2f80ff;border:3px solid #fff;box-shadow:0 0 0 6px rgba(47,128,255,.25)';
    map._me = new m.Marker({ element: dotEl }).setLngLat([lng, lat]).addTo(map);
  } else map._me.setLngLat([lng, lat]);
  if (follow) map.easeTo({ center: [lng, lat], duration: 600 });
}
export function pins(map, points) {
  if (!ml || points.length < 2) return;
  const mk = color => { const e = document.createElement('div'); e.style.cssText = `width:14px;height:14px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)`; return e; };
  new ml.Marker({ element: mk('#22c55e') }).setLngLat([points[0][1], points[0][0]]).addTo(map);
  const e = points[points.length - 1];
  new ml.Marker({ element: mk('#ef4444') }).setLngLat([e[1], e[0]]).addTo(map);
}
