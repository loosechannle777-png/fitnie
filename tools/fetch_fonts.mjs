// Download the Google Fonts used by the 4 moods into src/fonts and write src/css/fonts.css
// (fonts are served from the app itself so it works offline).  usage: node tools/fetch_fonts.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/fonts');
const PLANNIE = path.resolve(ROOT, '../Plannie/web');
fs.mkdirSync(OUT, { recursive: true });
const KEEP = new Set(['thai', 'latin', 'latin-ext']);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const FAMILIES = ['Kanit:ital,wght@0,400;0,600;0,800;1,800', 'Prompt:wght@400;600', 'IBM+Plex+Sans+Thai+Looped:wght@400;600'];

const out = ['/* Google Fonts (SIL Open Font License 1.1): Mali, Kanit, Prompt, IBM Plex Sans Thai Looped */'];
let n = 0;
for (const fam of FAMILIES) {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${fam}&display=swap`, { headers: { 'User-Agent': UA } })).text();
  for (const [, subset, block] of css.matchAll(/\/\* ([\w-]+) \*\/\s*(@font-face \{[\s\S]*?\})/g)) {
    if (!KEEP.has(subset)) continue;
    const family = block.match(/font-family: '([^']+)'/)[1];
    const style = block.match(/font-style: (\w+)/)[1];
    const wt = block.match(/font-weight: (\d+)/)[1];
    const url = block.match(/url\((https:[^)]+)\)/)[1];
    const name = `${family.toLowerCase().replace(/\s+/g, '-')}-${style === 'italic' ? 'i' : 'n'}-${wt}-${subset}.woff2`;
    const dst = path.join(OUT, name);
    if (!fs.existsSync(dst)) fs.writeFileSync(dst, Buffer.from(await (await fetch(url)).arrayBuffer()));
    out.push(block.replace(url, '../fonts/' + name));
    n++;
  }
}
// Mali comes from the Plannie project (same licence), weights 400/600/700
const pcss = fs.readFileSync(path.join(PLANNIE, 'css/fonts.css'), 'utf8');
for (const block of pcss.match(/@font-face \{[\s\S]*?\}/g)) {
  if (!/font-family: 'Mali'/.test(block)) continue;
  const wt = block.match(/font-weight: (\d+)/)[1];
  if (!['400', '600', '700'].includes(wt)) continue;
  const file = block.match(/url\(\.\.\/fonts\/([^)]+)\)/)[1];
  fs.copyFileSync(path.join(PLANNIE, 'fonts', file), path.join(OUT, file));
  out.push(block);
  n++;
}
fs.writeFileSync(path.join(ROOT, 'src/css/fonts.css'), out.join('\n') + '\n');
const size = fs.readdirSync(OUT).reduce((s, f) => s + fs.statSync(path.join(OUT, f)).size, 0);
console.log('font faces:', n, '· files:', fs.readdirSync(OUT).length, '· total', (size / 1024).toFixed(0), 'KB');
