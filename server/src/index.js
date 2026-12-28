// Fitnie server (Cloudflare Worker + D1, fits the free plan).
// Accounts + sync work like Plannie: the app sends a PBKDF2-stretched key (never the password), the server stores
// SHA-256(salt + key); every doc has updatedAt and the newest write wins; accepted writes get a per-user sequence
// number inside the same transaction so devices can ask "what changed since N".
// Extra: food photo / label / text -> calories with Claude (daily limits per user), barcode lookup (Open Food Facts
// + products people added, shared by everyone).
import { analyze, AiError } from './ai.js';
import { lookupBarcode, saveProduct, cleanCode } from './food.js';

const DOC_TYPES = new Set(['profile', 'set', 'food', 'water', 'body', 'act', 'myfood', 'gym', 'day', 'supp']);
const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8' };
const te = new TextEncoder();
const MAX_BODY = 1_600_000;      // sync / normal requests
const MAX_AI_BODY = 2_600_000;   // a photo (base64) + a few fields
const PAGE = 150;                // docs per sync download page

export class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
export const json = (obj, status = 200) => new Response(JSON.stringify({ ...obj, time: Date.now() }), { status, headers: JSON_HEADERS });
const b64u = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const rand = n => b64u(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s))));
function sameStr(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
// the user's calendar day (quotas reset at their midnight)
function dayIn(tz, t = Date.now()) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t); }
  catch { return new Date(t + 7 * 3600e3).toISOString().slice(0, 10); }
}

function corsHeaders(origin, env) {
  const ok = origin && (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean).some(p => {
    if (p === '*') return true;
    if (!p.includes('*')) return p === origin;
    return new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*') + '$').test(origin);
  });
  return ok ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : { Vary: 'Origin' };
}

export default {
  async fetch(req, env, ctx) {
    const cors = corsHeaders(req.headers.get('Origin') || '', env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    let res;
    try { res = await route(req, new URL(req.url), env, ctx); }
    catch (e) {
      const known = e instanceof HttpError || e instanceof AiError;
      if (!known) console.error(e);
      res = json({ error: known ? e.message : 'server error' }, known ? e.status : 500);
    }
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  },
};

async function body(req, max = MAX_BODY) {
  const len = Number(req.headers.get('Content-Length') || 0);
  if (len > max) throw new HttpError(413, 'request too big');
  const txt = await req.text();
  if (txt.length > max) throw new HttpError(413, 'request too big');
  try { return JSON.parse(txt || '{}'); } catch { throw new HttpError(400, 'bad json'); }
}
const aiReady = env => !!env.ANTHROPIC_API_KEY || env.AI_MOCK === '1';

async function route(req, url, env, ctx) {
  const p = url.pathname;
  if (p === '/' || p === '/api/health') return json({ ok: true, app: 'fitnie' });
  if (p === '/api/config') return json({ ai: aiReady(env), model: env.AI_MODEL || 'claude-opus-5-6' });
  if (req.method !== 'POST') throw new HttpError(405, 'use POST');
  if (p === '/api/signup') return signup(await body(req), env);
  if (p === '/api/login') return login(await body(req), env);
  const user = await authUser(req, env);
  const b = await body(req, p.startsWith('/api/ai/') ? MAX_AI_BODY : MAX_BODY);
  switch (p) {
    case '/api/logout':
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(user.tokenHash).run();
      return json({ ok: true });
    case '/api/sync': return sync(user, b, env);
    case '/api/me': {
      const [dev, ai] = await env.DB.batch([
        env.DB.prepare('SELECT device, last_seen FROM sessions WHERE user_id = ? ORDER BY last_seen DESC LIMIT 20').bind(user.id),
        env.DB.prepare('SELECT n FROM ai_usage WHERE user_id = ? AND day = ?').bind(user.id, dayIn(user.tz)),
      ]);
      return json({ user: { id: user.id, username: user.username }, devices: dev.results.map(r => ({ device: r.device, lastSeen: r.last_seen })),
        ai: { used: ai.results[0]?.n || 0, limit: aiLimit(user, env), ready: aiReady(env) } });
    }
    case '/api/account/update': return updateAccount(user, b, env);
    case '/api/account/logout-others':
      await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(user.id, user.tokenHash).run();
      return json({ ok: true });
    case '/api/account/delete':
      await checkPassword(env, user, b.key);
      await env.DB.batch(['docs', 'sessions', 'ai_usage'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(user.id))
        .concat(env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id)));
      return json({ ok: true });
    case '/api/ai/food': return aiCall(user, env, b.image ? 'photo' : 'text', b);
    case '/api/ai/label': return aiCall(user, env, 'label', b);
    case '/api/ai/quota': {
      const r = await env.DB.prepare('SELECT n FROM ai_usage WHERE user_id = ? AND day = ?').bind(user.id, dayIn(user.tz)).first();
      return json({ used: r?.n || 0, limit: aiLimit(user, env), ready: aiReady(env) });
    }
    case '/api/food/barcode': {
      const code = cleanCode(b.code);
      if (!code) throw new HttpError(400, 'bad barcode');
      return json(await lookupBarcode(env, code));
    }
    case '/api/food/product': return json(await saveProduct(env, user, b));
  }
  throw new HttpError(404, 'not found');
}

// ---------------- accounts ----------------
function checkCreds(b) {
  const username = String(b.username || '').trim().toLowerCase();
  const key = String(b.key || '');
  if (!/^[a-z0-9_.@-]{3,40}$/.test(username)) throw new HttpError(400, 'bad username');
  if (!/^[A-Za-z0-9_-]{43}$/.test(key)) throw new HttpError(400, 'bad key');
  return { username, key, device: String(b.device || '').slice(0, 60), tz: validTz(b.tz) };
}
function validTz(tz) { try { if (tz && typeof tz === 'string' && tz.length < 60) { new Intl.DateTimeFormat('en', { timeZone: tz }); return tz; } } catch {} return 'Asia/Bangkok'; }
async function newSession(env, userId, device) {
  const token = rand(32);
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, device, created, last_seen) VALUES (?, ?, ?, ?, ?)').bind(await sha(token), userId, device, Date.now(), Date.now()).run();
  return token;
}
async function signup(b, env) {
  const { username, key, device, tz } = checkCreds(b);
  const id = 'u_' + rand(12);
  const salt = rand(16);
  try {
    await env.DB.prepare('INSERT INTO users (id, username, salt, hash, tz, created) VALUES (?, ?, ?, ?, ?, ?)').bind(id, username, salt, await sha(salt + key), tz, Date.now()).run();
  } catch (e) {
    if (String(e.message || e).includes('UNIQUE')) throw new HttpError(409, 'username taken');
    throw e;
  }
  return json({ token: await newSession(env, id, device), user: { id, username } });
}
async function wrongKey(env, u, status, msg) {
  const fails = u.fails + 1, now = Date.now();
  await env.DB.prepare('UPDATE users SET fails = ?, lock_until = ? WHERE id = ?').bind(fails >= 8 ? 0 : fails, fails >= 8 ? now + 10 * 60000 : 0, u.id).run();
  throw new HttpError(status, msg);
}
async function login(b, env) {
  const { username, key, device, tz } = checkCreds(b);
  const u = await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
  if (!u) { await sha('x' + key); throw new HttpError(401, 'wrong username or password'); }
  if (u.lock_until > Date.now()) throw new HttpError(429, 'too many attempts');
  if (!sameStr(await sha(u.salt + key), u.hash)) await wrongKey(env, u, 401, 'wrong username or password');
  await env.DB.prepare('UPDATE users SET fails = 0, tz = ? WHERE id = ?').bind(tz, u.id).run();
  return json({ token: await newSession(env, u.id, device), user: { id: u.id, username: u.username } });
}
// current password check for account changes. Wrong password = 403 (not 401, which would log the app out).
async function checkPassword(env, u, key) {
  key = String(key || '');
  if (!/^[A-Za-z0-9_-]{43}$/.test(key)) throw new HttpError(400, 'bad key');
  if (u.lock_until > Date.now()) throw new HttpError(429, 'too many attempts');
  if (!sameStr(await sha(u.salt + key), u.hash)) await wrongKey(env, u, 403, 'wrong password');
}
async function updateAccount(user, b, env) {
  await checkPassword(env, user, b.key);
  const username = String(b.newUsername || user.username).trim().toLowerCase();
  const newKey = String(b.newKey || '');
  if (!/^[a-z0-9_.@-]{3,40}$/.test(username)) throw new HttpError(400, 'bad username');
  if (!/^[A-Za-z0-9_-]{43}$/.test(newKey)) throw new HttpError(400, 'bad key');
  const salt = rand(16);
  try {
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET username = ?, salt = ?, hash = ?, fails = 0 WHERE id = ?').bind(username, salt, await sha(salt + newKey), user.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(user.id, user.tokenHash),
    ]);
  } catch (e) {
    if (String(e.message || e).includes('UNIQUE')) throw new HttpError(409, 'username taken');
    throw e;
  }
  return json({ ok: true, user: { id: user.id, username } });
}
async function authUser(req, env) {
  const m = (req.headers.get('Authorization') || '').match(/^Bearer ([A-Za-z0-9_-]{20,100})$/);
  if (!m) throw new HttpError(401, 'login required');
  const th = await sha(m[1]);
  const row = await env.DB.prepare('SELECT u.*, s.last_seen AS seen FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').bind(th).first();
  if (!row) throw new HttpError(401, 'login required');
  if (Date.now() - row.seen > 3600e3) await env.DB.prepare('UPDATE sessions SET last_seen = ? WHERE token_hash = ?').bind(Date.now(), th).run();
  return { ...row, tokenHash: th };
}

// ---------------- sync ----------------
async function sync(user, b, env) {
  const cursor = Math.max(0, Math.floor(Number(b.cursor)) || 0);
  const changes = Array.isArray(b.changes) ? b.changes : [];
  if (changes.length > 400) throw new HttpError(400, 'too many changes');
  const clean = [];
  for (const d of changes) {
    if (!d || typeof d !== 'object' || typeof d.id !== 'string' || !d.id || d.id.length > 120 || !DOC_TYPES.has(d.type) || !Number.isFinite(d.updatedAt)) throw new HttpError(400, 'bad doc');
    d.updatedAt = Math.round(d.updatedAt);
    const data = d.deleted ? '{}' : JSON.stringify(d);
    if (data.length > 64000) throw new HttpError(413, 'doc too big');
    clean.push({ d, data });
  }
  const stmts = [];
  const tz = validTz(b.tz || user.tz);
  if (tz !== user.tz) stmts.push(env.DB.prepare('UPDATE users SET tz = ? WHERE id = ?').bind(tz, user.id));
  if (clean.length) {
    // reserve n sequence numbers and write the docs in ONE transaction, so seq order = commit order
    const n = clean.length;
    stmts.push(env.DB.prepare('UPDATE users SET seq = seq + ? WHERE id = ?').bind(n, user.id));
    const ins = env.DB.prepare(`INSERT INTO docs (user_id, id, type, data, updated_at, deleted, seq)
      VALUES (?, ?, ?, ?, ?, ?, (SELECT seq FROM users WHERE id = ?) - ?)
      ON CONFLICT(user_id, id) DO UPDATE SET type = excluded.type, data = excluded.data, updated_at = excluded.updated_at,
        deleted = excluded.deleted, seq = excluded.seq
      WHERE excluded.updated_at > docs.updated_at`);
    clean.forEach((c, i) => stmts.push(ins.bind(user.id, c.d.id, c.d.type, c.data, c.d.updatedAt, c.d.deleted ? 1 : 0, user.id, n - 1 - i)));
  }
  if (stmts.length) await env.DB.batch(stmts);
  const rows = (await env.DB.prepare('SELECT id, type, data, updated_at, deleted, seq FROM docs WHERE user_id = ? AND seq > ? ORDER BY seq LIMIT ?').bind(user.id, cursor, PAGE).all()).results;
  // stored data already is the JSON the client sent (with the same updatedAt), so no parse/stringify round trip
  const docs = rows.map(r => r.deleted ? JSON.stringify({ id: r.id, type: r.type, deleted: true, updatedAt: r.updated_at }) : r.data);
  const next = rows.length ? rows[rows.length - 1].seq : cursor;
  return new Response(`{"docs":[${docs.join(',')}],"cursor":${next},"more":${rows.length === PAGE},"time":${Date.now()}}`, { headers: JSON_HEADERS });
}

// ---------------- AI (with daily limits) ----------------
function aiLimit(user, env) {
  const vip = (env.AI_VIP || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  return Number(vip.includes(user.username) ? env.AI_VIP_LIMIT || 100 : env.AI_PER_USER || 25);
}
async function aiCall(user, env, kind, b) {
  if (!aiReady(env)) throw new HttpError(503, 'ai not configured');
  let image = null, mediaType = 'image/jpeg';
  if (kind !== 'text') {
    image = String(b.image || '').replace(/^data:image\/[a-z]+;base64,/, '');
    const mt = String(b.mediaType || 'image/jpeg');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mt)) throw new HttpError(400, 'bad image type');
    mediaType = mt;
    if (image.length < 200 || image.length > 2_400_000 || !/^[A-Za-z0-9+/]+=*$/.test(image)) throw new HttpError(400, 'bad image');
  }
  const text = String(b.text || '').trim().slice(0, 600);
  if (kind === 'text' && text.length < 2) throw new HttpError(400, 'describe the food');
  const hint = String(b.hint || '').trim().slice(0, 300);
  const context = String(b.context || '').trim().slice(0, 300);

  const day = dayIn(user.tz), limit = aiLimit(user, env);
  const [mine, all] = await env.DB.batch([
    env.DB.prepare('SELECT n FROM ai_usage WHERE user_id = ? AND day = ?').bind(user.id, day),
    env.DB.prepare('SELECT COALESCE(SUM(n), 0) AS n FROM ai_usage WHERE day = ?').bind(day), // everyone together (protects the credit)
  ]);
  if ((mine.results[0]?.n || 0) >= limit) throw new HttpError(429, 'daily ai limit');
  if (all.results[0].n >= Number(env.AI_TOTAL || 300)) throw new HttpError(429, 'ai busy');
  // reserve the call first so parallel requests can't go over the limit
  const bump = (n, i, o) => env.DB.prepare(`INSERT INTO ai_usage (user_id, day, n, in_tok, out_tok) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(user_id, day) DO UPDATE SET n = n + excluded.n, in_tok = in_tok + excluded.in_tok, out_tok = out_tok + excluded.out_tok`).bind(user.id, day, n, i, o).run();
  await bump(1, 0, 0);
  try {
    const out = await analyze(env, kind, { image, mediaType, text, hint, context });
    await bump(0, out.usage.input, out.usage.output);
    return json({ kind, result: out.result, used: (mine.results[0]?.n || 0) + 1, limit, model: out.model });
  } catch (e) {
    // our side / Anthropic outage: give the call back. A refusal or "not food" still counts.
    if (!(e instanceof AiError && e.status === 422)) await bump(-1, 0, 0);
    throw e;
  }
}
