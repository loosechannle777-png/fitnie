// Tiny SVG charts (no library)
let gid = 0;
// progress ring; value can go past max (shown in red by CSS class "over")
export function ring(value, max, { size = 156, stroke = 15 } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const f = max > 0 ? Math.min(1, value / max) : 0;
  const id = 'rg' + (++gid);
  return `<svg viewBox="0 0 ${size} ${size}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--pri)"/><stop offset="1" stop-color="var(--pri2)"/></linearGradient></defs>
    <circle class="trk" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${stroke}"/>
    <circle class="bar" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#${id})" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - f)).toFixed(1)}"/></svg>`;
}

// line chart of [{x: Date|number, y}] with an optional dashed target line
export function line(points, { w = 340, h = 170, target = 0, unit = '', digits = 1 } = {}) {
  if (!points.length) return '';
  const pad = { l: 34, r: 10, t: 12, b: 22 };
  const xs = points.map(p => +p.x), ys = points.map(p => p.y);
  let y0 = Math.min(...ys, target || Infinity), y1 = Math.max(...ys, target || -Infinity);
  if (y1 - y0 < 2) { y0 -= 1; y1 += 1; }
  const span = y1 - y0; y0 -= span * .12; y1 += span * .12;
  const x0 = Math.min(...xs), x1 = Math.max(...xs) === x0 ? x0 + 1 : Math.max(...xs);
  const X = x => pad.l + (x - x0) / (x1 - x0) * (w - pad.l - pad.r);
  const Y = y => pad.t + (1 - (y - y0) / (y1 - y0)) * (h - pad.t - pad.b);
  const id = 'cg' + (++gid);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(+p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join('');
  const area = `${d}L${X(+points[points.length - 1].x).toFixed(1)} ${h - pad.b}L${X(+points[0].x).toFixed(1)} ${h - pad.b}Z`;
  const grid = [0, .5, 1].map(f => { const v = y0 + (y1 - y0) * f; return `<line class="gl" x1="${pad.l}" x2="${w - pad.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="2" y="${Y(v) + 4}">${v.toFixed(digits)}</text>`; }).join('');
  const fmtX = x => { const d = new Date(x); return `${d.getDate()}/${d.getMonth() + 1}`; };
  const xl = points.length > 1 ? `<text x="${pad.l}" y="${h - 5}">${fmtX(x0)}</text><text x="${w - pad.r}" y="${h - 5}" text-anchor="end">${fmtX(x1)}</text>` : '';
  const tg = target ? `<line class="tg" x1="${pad.l}" x2="${w - pad.r}" y1="${Y(target)}" y2="${Y(target)}"/><text x="${w - pad.r}" y="${Y(target) - 4}" text-anchor="end">เป้า ${target}${unit}</text>` : '';
  const last = points[points.length - 1];
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--pri)" stop-opacity=".28"/><stop offset="1" stop-color="var(--pri)" stop-opacity="0"/></linearGradient></defs>
    ${grid}${tg}<path class="ar" d="${area}" style="fill:url(#${id})"/><path class="ln" d="${d}"/>
    <circle class="dot" cx="${X(+last.x)}" cy="${Y(last.y)}" r="4.5"/>${xl}</svg>`;
}
