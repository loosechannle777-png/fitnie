// Open the built app (www/) on this computer:  node tools/serve.mjs [port]
// Run `npm run build` first. http://127.0.0.1 counts as a secure origin (camera, GPS, install work in Chrome/Edge).
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { serve } from './chrome.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'www');
const port = Number(process.argv[2]) || 5174;
const s = await serve(root, port);
const url = `http://127.0.0.1:${s.port}/`;
console.log(`Fitnie is running at ${url}  (close this window to stop)`);
if (process.platform === 'win32' && !process.env.NO_OPEN) exec(`start "" "${url}"`);
