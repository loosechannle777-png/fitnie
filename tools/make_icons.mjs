// Render Fitnie's app icons (mascot inside a neon progress ring) with headless Chrome.
//   node tools/make_icons.mjs
// Writes src/icons/*.png for the PWA, and - when android/ exists - the launcher mipmaps,
// the adaptive-icon foreground, the notification icon and the launch splash images.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, serve, sleep } from './chrome.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, '..', 'src');
const res = path.resolve(here, '..', 'android', 'app', 'src', 'main', 'res');
const BG = '#0b0f14';

const server = await serve(src);
const chrome = await launch();
const p = await chrome.page({ width: 1200, height: 1200, dpr: 1, mobile: false });
await p.goto(`http://127.0.0.1:${server.port}/css/fonts.css`);
await p.cdp('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });

// kind: icon | maskable | apple | round | fg | stat | splash ; w,h = canvas size in CSS px
const draw = (kind, w = 512, h = 512) => `(async () => {
  const { mascot } = await import('/js/ui.js');
  const kind = ${JSON.stringify(kind)}, W = ${w}, H = ${h};
  document.documentElement.style.cssText = '--pri:#c6ff3d;--acc:#3dffb5;background:transparent';
  document.body.style.cssText = 'margin:0;background:transparent';
  const S = Math.min(W, H) / 512;                       // scale everything to the short side
  const cfg = { icon: [200, 26, 338], maskable: [158, 22, 256], apple: [192, 26, 326], round: [184, 24, 310],
    fg: [138, 18, 220], splash: [120, 16, 190] }[kind];
  let html = '';
  if (kind === 'stat') {
    // notification icon: white silhouette (Android keeps only the alpha), eyes + band cut out
    html = '<svg viewBox="0 0 120 120" width="' + W + '" height="' + H + '"><path fill="#fff" fill-rule="evenodd" d="' +
      'M60 14c31 0 52 22 52 54 0 28-22 42-52 42S8 96 8 68c0-32 21-54 52-54z' +
      'M14 50c13-10 29-14 46-14s33 4 46 14l-1 9c-12-8-28-12-45-12s-33 4-45 12z' +
      'M46 60a6 7 0 1 0 .01 0zM74 60a6 7 0 1 0 .01 0z"/></svg>';
  } else {
    const [r, sw, ms] = cfg.map(v => v * S);
    const cx = W / 2, cy = H / 2, C = 2 * Math.PI * r;
    const bg = kind === 'fg' ? '' : 'background:radial-gradient(circle at 50% 40%,#1c2a10 0,${BG} 64%);';
    const clip = kind === 'icon' ? 'border-radius:' + 112 * S + 'px;' : kind === 'round' ? 'border-radius:50%;' : '';
    html = '<div id="ic" style="position:relative;width:' + W + 'px;height:' + H + 'px;overflow:hidden;' + bg + clip + '">' +
      '<svg width="' + W + '" height="' + H + '" style="position:absolute;inset:0"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#c6ff3d"/><stop offset="1" stop-color="#3dffb5"/></linearGradient></defs>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="#c6ff3d" stroke-opacity=".12" stroke-width="' + sw + '"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="url(#g)" stroke-width="' + sw + '" stroke-linecap="round"' +
      ' stroke-dasharray="' + (C * 0.74) + ' ' + C + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/></svg>' +
      '<div style="position:absolute;left:' + (cx - ms / 2) + 'px;top:' + (cy - ms / 2 + ms * 0.02) + 'px;width:' + ms + 'px;height:' + ms + 'px;' +
      'filter:drop-shadow(0 ' + 8 * S + 'px ' + 18 * S + 'px rgba(198,255,61,.28))">' + mascot('fire') + '</div></div>';
  }
  document.body.innerHTML = html;
  await new Promise(r => setTimeout(r, 250));
})()`;

async function render(kind, file, px, w = 512, h = 512) {
  await p.ev(draw(kind, w, h));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const scale = typeof px === 'number' ? px / Math.max(w, h) : 1;
  await p.shot(file, { clip: { x: 0, y: 0, width: w, height: h, scale } });
}

const pwa = [['icon', 'icon-512.png', 512], ['icon', 'icon-192.png', 192], ['maskable', 'maskable-512.png', 512],
  ['apple', 'apple-touch-icon.png', 180], ['icon', 'favicon-64.png', 64]];
for (const [kind, name, px] of pwa) { await render(kind, path.join(src, 'icons', name), px); console.log('wrote icons/' + name); }

if (fs.existsSync(res)) {
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    await render('icon', path.join(res, `mipmap-${d}`, 'ic_launcher.png'), 48 * k);
    await render('round', path.join(res, `mipmap-${d}`, 'ic_launcher_round.png'), 48 * k);
    await render('fg', path.join(res, `mipmap-${d}`, 'ic_launcher_foreground.png'), 108 * k);
    await render('stat', path.join(res, `drawable-${d}`, 'ic_stat_fitnie.png'), 24 * k);
  }
  // launch splash: redraw every splash.png the template ships, at its own size
  const splashes = [];
  for (const dir of fs.readdirSync(res)) {
    const f = path.join(res, dir, 'splash.png');
    if (fs.existsSync(f)) { const b = fs.readFileSync(f); splashes.push([f, b.readUInt32BE(16), b.readUInt32BE(20)]); }
  }
  await p.cdp('Emulation.setDeviceMetricsOverride', { width: 2800, height: 2800, deviceScaleFactor: 1, mobile: false });
  for (const [f, w, h] of splashes) await render('splash', f, 'native', w, h);
  // background colour for the adaptive icon
  const bgXml = path.join(res, 'values', 'ic_launcher_background.xml');
  fs.writeFileSync(bgXml, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`);
  console.log('android: mipmaps x5, notification icon x5, splash x' + splashes.length);
}
if (p.errors.length) console.log('errors:', p.errors);
p.close(); await chrome.close(); server.close();
await sleep(100);
