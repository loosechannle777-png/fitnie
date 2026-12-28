// 12 themes in 4 moods. Each mood changes more than colours: font, corner radius, shadows, glass.
// bg page, card surface, c2 soft surface, ink text, ink2 muted, line borders, pri main, pri2 gradient end,
// on = text on pri, soft = tint of pri, acc accent, p/c/f = protein/carb/fat colours, map = OpenFreeMap style
export const MOODS = [
  { id: 'cute', name: 'น่ารัก', font: 'Mali', hint: 'มน ๆ เด้ง ๆ มีน้องฟิตนี่' },
  { id: 'cool', name: 'เท่', font: 'Kanit', hint: 'ตัวหนา คม สปอร์ต' },
  { id: 'pretty', name: 'สวย', font: 'Prompt', hint: 'ไล่สี กระจกฝ้า หรูหรา' },
  { id: 'comfy', name: 'สบายตา', font: 'IBM Plex Sans Thai Looped', hint: 'สีอ่อนโยน อ่านง่าย' },
];

export const THEMES = [
  { id: 'strawberry', mood: 'cute', name: 'สตรอว์เบอร์รีมิลค์', st: 'strawberry', map: 'positron',
    c: { bg: '#fff0f5', card: '#ffffff', c2: '#fff6f9', ink: '#5a3a4a', ink2: '#a07788', line: '#f9d3e0', pri: '#ff6f9f', pri2: '#ff9fc0', on: '#ffffff', soft: '#ffe2ec', acc: '#ffb84d', p: '#ff6f9f', cb: '#ffb84d', f: '#6fb7ff' } },
  { id: 'mint', mood: 'cute', name: 'มินต์โซดา', st: 'tropical_drink', map: 'positron',
    c: { bg: '#e9fbf5', card: '#ffffff', c2: '#f3fdf9', ink: '#2f4d45', ink2: '#6f9188', line: '#c4eddf', pri: '#2fbf9b', pri2: '#7fe0c6', on: '#ffffff', soft: '#d3f4ea', acc: '#ff9fb5', p: '#2fbf9b', cb: '#ffb35c', f: '#ff8fae' } },
  { id: 'lavender', mood: 'cute', name: 'ลาเวนเดอร์ดรีม', st: 'sparkles', map: 'positron',
    c: { bg: '#f5f0ff', card: '#ffffff', c2: '#faf7ff', ink: '#4a3d66', ink2: '#8d80aa', line: '#e2d7f8', pri: '#9a7cf0', pri2: '#c6b3ff', on: '#ffffff', soft: '#ece3ff', acc: '#ffc94d', p: '#9a7cf0', cb: '#ffc94d', f: '#5cc8e8' } },

  { id: 'neon', mood: 'cool', dark: true, name: 'นีออนไนท์', st: 'high_voltage', map: 'dark',
    c: { bg: '#0b0f14', card: '#141a22', c2: '#1b232d', ink: '#eef3f8', ink2: '#8a97a6', line: '#253040', pri: '#c6ff3d', pri2: '#3dffb5', on: '#0b0f14', soft: '#212d14', acc: '#3dd6ff', p: '#c6ff3d', cb: '#3dd6ff', f: '#ff5fa2' } },
  { id: 'blaze', mood: 'cool', dark: true, name: 'เบลซไฟลุก', st: 'fire', map: 'dark',
    c: { bg: '#121212', card: '#1c1c1e', c2: '#242427', ink: '#f5f5f5', ink2: '#9a9a9f', line: '#2e2e33', pri: '#ff5a1f', pri2: '#ffb020', on: '#ffffff', soft: '#3a1f14', acc: '#ffd23f', p: '#ff5a1f', cb: '#ffd23f', f: '#4fc3ff' } },
  { id: 'mono', mood: 'cool', name: 'โมโนสปอร์ต', st: 'chequered_flag', map: 'positron',
    c: { bg: '#f1f2f4', card: '#ffffff', c2: '#f7f8f9', ink: '#0f1115', ink2: '#5d6470', line: '#dfe2e7', pri: '#111318', pri2: '#3a3f48', on: '#ffffff', soft: '#e6e8ec', acc: '#ff3b30', p: '#ff3b30', cb: '#111318', f: '#2f80ff' } },

  { id: 'aurora', mood: 'pretty', dark: true, glass: true, name: 'ออโรรา', st: 'milky_way', map: 'dark',
    grad: 'radial-gradient(120% 70% at 10% 0%, #3b1f8f 0%, transparent 60%), radial-gradient(90% 60% at 100% 30%, #0d5c6e 0%, transparent 65%), linear-gradient(170deg, #150d38 0%, #0b1530 60%, #061f2a 100%)',
    c: { bg: '#120c2e', card: 'rgba(255,255,255,.08)', c2: 'rgba(255,255,255,.06)', ink: '#f4f1ff', ink2: '#b3acd6', line: 'rgba(255,255,255,.14)', pri: '#b388ff', pri2: '#64ffda', on: '#140c33', soft: 'rgba(179,136,255,.18)', acc: '#64ffda', p: '#b388ff', cb: '#64ffda', f: '#ff8ac9' } },
  { id: 'rosegold', mood: 'pretty', glass: true, name: 'โรสโกลด์', st: 'rose', map: 'positron',
    grad: 'radial-gradient(100% 60% at 0% 0%, #ffe1d8 0%, transparent 60%), radial-gradient(80% 60% at 100% 20%, #f3dcf3 0%, transparent 60%), linear-gradient(180deg, #fdf3f0 0%, #f8eef3 100%)',
    c: { bg: '#fbf1ef', card: 'rgba(255,255,255,.72)', c2: 'rgba(255,255,255,.55)', ink: '#4b3036', ink2: '#9b7a80', line: 'rgba(201,135,122,.25)', pri: '#c9877a', pri2: '#e9b9a0', on: '#ffffff', soft: 'rgba(201,135,122,.16)', acc: '#a98bd6', p: '#c9877a', cb: '#e3a857', f: '#a98bd6' } },
  { id: 'ocean', mood: 'pretty', glass: true, name: 'โอเชียนบรีซ', st: 'water_wave', map: 'liberty',
    grad: 'radial-gradient(90% 60% at 0% 0%, #c7f0ff 0%, transparent 60%), radial-gradient(80% 60% at 100% 10%, #d4fff1 0%, transparent 60%), linear-gradient(180deg, #ecfbff 0%, #f2fffb 100%)',
    c: { bg: '#e9f9fd', card: 'rgba(255,255,255,.7)', c2: 'rgba(255,255,255,.5)', ink: '#12394a', ink2: '#5b8796', line: 'rgba(26,167,201,.2)', pri: '#1aa7c9', pri2: '#3ee0c0', on: '#ffffff', soft: 'rgba(26,167,201,.14)', acc: '#ff8a7a', p: '#1aa7c9', cb: '#ffb15c', f: '#ff8a7a' } },

  { id: 'matcha', mood: 'comfy', name: 'มัทฉะลาเต้', st: 'teacup_without_handle', map: 'positron',
    c: { bg: '#f1f5ea', card: '#fbfcf7', c2: '#f5f8ef', ink: '#3c4634', ink2: '#7a876c', line: '#dde6cf', pri: '#7a9e5f', pri2: '#a9c48f', on: '#ffffff', soft: '#e3ecd6', acc: '#d9a77c', p: '#7a9e5f', cb: '#d9a77c', f: '#8aa9c9' } },
  { id: 'oat', mood: 'comfy', name: 'โอ๊ตมิลค์', st: 'hot_beverage', map: 'positron',
    c: { bg: '#f6f0e8', card: '#fffaf3', c2: '#faf4ec', ink: '#4b3e33', ink2: '#92806f', line: '#e8dccd', pri: '#b08663', pri2: '#d1ad8a', on: '#ffffff', soft: '#efe3d5', acc: '#8fb3a8', p: '#b08663', cb: '#d9b25f', f: '#8fb3a8' } },
  { id: 'forest', mood: 'comfy', dark: true, name: 'ป่าสนยามค่ำ', st: 'evergreen_tree', map: 'dark',
    c: { bg: '#161f1a', card: '#1e2a23', c2: '#24322a', ink: '#e6efe8', ink2: '#93a69a', line: '#2e3d34', pri: '#8fcf9f', pri2: '#c7e6a3', on: '#10241a', soft: '#26392d', acc: '#e9c46a', p: '#8fcf9f', cb: '#e9c46a', f: '#e8998d' } },
];
export const theme = id => THEMES.find(t => t.id === id) || THEMES[0];
export const MAP_STYLE = id => `https://tiles.openfreemap.org/styles/${id}`;

let current = '';
export function applyTheme(id, { force = false } = {}) {
  const t = theme(id);
  if (current === t.id && !force) return t;
  current = t.id;
  const root = document.documentElement;
  for (const [k, v] of Object.entries(t.c)) root.style.setProperty('--' + k, v);
  root.style.setProperty('--grad', t.grad || 'none');
  root.dataset.mood = t.mood;
  root.dataset.dark = t.dark ? '1' : '0';
  root.dataset.glass = t.glass ? '1' : '0';
  root.dataset.theme = t.id;
  root.style.colorScheme = t.dark ? 'dark' : 'light';
  if (document.body) document.body.style.removeProperty('background');   // boot colour from index.html
  let m = document.querySelector('meta[name=theme-color]');
  if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m); }
  m.content = t.c.bg;
  window.dispatchEvent(new CustomEvent('fitnie-theme', { detail: t }));
  return t;
}
