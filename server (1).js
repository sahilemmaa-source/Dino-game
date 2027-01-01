'use strict';
/* Dino Run - server v3.  One dependency-free Node (18+) process that serves the game AND the hidden API under /api,
   so every player on every phone lands in the same leaderboard. The page only draws; every score, name, photo and
   congratulation goes through here and is checked here.

     node server/server.js        env: PORT (8787) HOST SITE DATA_DIR ORIGINS TRUST_PROXY MAX_ACCOUNTS
*/
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORT = +process.env.PORT || 8787, HOST = process.env.HOST || '0.0.0.0';
const ROOT = path.resolve(process.env.SITE || path.join(__dirname, '..'));
const DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const ORIGINS = (process.env.ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
const TRUST = process.env.TRUST_PROXY === '1', TEST = process.env.DINO_TEST === '1';
const MAXACC = +process.env.MAX_ACCOUNTS || 5e6;
const H24 = 864e5, H5 = 18e6;
const log = (...a) => { try { console.log(new Date().toISOString(), ...a) } catch (e) { } };

/* ---------- accounts, ranking, names and friends (see store.js and social.js) ---------- */
const store = require('./store')({ dir: DATA, max: MAXACC, log });
const social = require('./social')(store, pk => online.has(pk));
const online = new Set();                           // public keys of players connected to the live rooms
setInterval(() => store.flush(false), 2000).unref();

/* ---------- small helpers ---------- */
const NAME = /^@[a-z0-9_.]{1,13}$/, ID = /^[A-Za-z0-9_-]{8,40}$/, PICH = /^[a-f0-9]{24}$/, PK = /^[a-f0-9]{12}$/;
const row = (k, a, me) => ({ k: k.slice(0, 12), name: a.n, pic: store.picUrl(a), total: a.t, me: me ? 1 : 0 });

/* ---------- limits ---------- */
const buckets = new Map();
function allow(key, cap, per, t) {
  let b = buckets.get(key);
  if (!b) { if (buckets.size > 2e5) buckets.delete(buckets.keys().next().value); b = { n: cap, s: t }; buckets.set(key, b) }
  else { b.n = Math.min(cap, b.n + (t - b.s) / per * cap); b.s = t }
  if (b.n < 1) return false; b.n -= 1; return true;
}
setInterval(() => { const t = Date.now(); for (const [k, b] of buckets) if (t - b.s > 120000) buckets.delete(k) }, 60000).unref();

/* ---------- http plumbing ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
let CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
try { const m = /^\s*Content-Security-Policy:\s*(.+)$/im.exec(fs.readFileSync(path.join(ROOT, '_headers'), 'utf8')); if (m) CSP = m[1].trim() } catch (e) { }
const SEC = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-resource-policy': 'same-origin', 'x-frame-options': 'DENY' };
function hdr(req, extra) {
  const h = Object.assign({ 'content-security-policy': CSP }, SEC, extra);
  if (TRUST && req.headers['x-forwarded-proto'] === 'https') h['strict-transport-security'] = 'max-age=63072000; includeSubDomains';
  return h;
}
function send(req, res, code, obj, extra) {
  const b = Buffer.from(JSON.stringify(obj));
  res.writeHead(code, hdr(req, Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': b.length }, extra)));
  res.end(req.method === 'HEAD' ? undefined : b);
}
function body(req, limit) {
  return new Promise((ok, no) => {
    let n = 0; const a = []; let done = 0;
    req.on('data', c => { if (done) return; n += c.length; if (n > limit) { done = 1; no({ code: 413 }); req.resume(); return } a.push(c) });
    req.on('end', () => { if (!done) { done = 1; ok(Buffer.concat(a).toString('utf8')) } });
    req.on('error', () => { if (!done) { done = 1; no({ code: 400 }) } });
  });
}
const clientIp = req => { if (TRUST) { const f = req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(); if (f) return f } return req.socket.remoteAddress || '?' };

/* ---------- the API ---------- */
async function api(req, res, u, t, cors) {
  const ip = clientIp(req), p = u.pathname, ex = cors ? { 'access-control-allow-origin': cors, vary: 'Origin' } : {};
  const S = (c, o) => send(req, res, c, o, ex);
  if (req.method === 'OPTIONS') { res.writeHead(204, hdr(req, cors ? { 'access-control-allow-origin': cors, 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600', vary: 'Origin' } : {})); return res.end() }
  if (!allow('g' + ip, 160, 10000, t)) return send(req, res, 429, { error: 'slow down' }, Object.assign({ 'retry-after': '5' }, ex));
  if (p === '/api/ping' && (req.method === 'GET' || req.method === 'HEAD')) return S(200, { ok: 1, t });
  if (p === '/api/lb' && req.method === 'GET') {
    const lim = Math.max(1, Math.min(100, Math.floor(+u.searchParams.get('limit')) || 100)), off = Math.max(0, Math.min(1e7, Math.floor(+u.searchParams.get('offset')) || 0)), id = u.searchParams.get('id') || '';
    const mk = ID.test(id) ? store.sha('dino|' + id, 32) : '', rows = store.page(off, lim).map(([k, a]) => row(k, a, k === mk));
    const a = mk && store.get(mk), me = a ? Object.assign(row(mk, a, 1), { rank: store.rankOf(mk) }) : null;
    return S(200, { rows, total: store.count(), me: me && me.rank ? me : null });
  }
  if (p.startsWith('/api/pic/') && (req.method === 'GET' || req.method === 'HEAD')) {
    const h = p.slice(9).replace(/\.jpg$/, ''); if (!PICH.test(h)) return S(404, { error: 'not found' });
    let b; try { b = fs.readFileSync(path.join(PICS, h + '.jpg')) } catch (e) { return S(404, { error: 'not found' }) }
    res.writeHead(200, hdr(req, Object.assign({ 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'content-length': b.length }, ex, { 'cross-origin-resource-policy': 'cross-origin' })));
    return res.end(req.method === 'HEAD' ? undefined : b);
  }
  if (req.method !== 'POST') return S(404, { error: 'not found' });
  if (!/^application\/json/i.test(req.headers['content-type'] || '')) return S(415, { error: 'json only' });
  let j; try { j = JSON.parse(await body(req, p === '/api/profile' ? 65536 : 2048)) } catch (e) { return S(e && e.code === 413 ? 413 : 400, { error: e && e.code === 413 ? 'too large' : 'bad json' }) }
  if (!j || typeof j !== 'object' || typeof j.id !== 'string' || !ID.test(j.id)) return S(400, { error: 'bad id' });
  const who = () => { const r = store.acct(j.id, t, true); if (!r) S(503, { error: 'full' }); return r };
  if (p === '/api/lb') {
    const r = who(); if (!r) return; const [k, a] = r;
    if (typeof j.name === 'string' && NAME.test(j.name)) store.rename(k, j.name);
    const want = Math.max(0, Math.min(2e9, Math.floor(+j.total || 0)));
    if (t - a.lp >= 1000) {                                             // at most one score update a second per account
      const dt = Math.min(Math.max(0, t - a.ls), 30 * H24) / 1000, room = a.lp ? 59 * dt + 120 : 5000 + 59 * dt;   // nobody scores faster than ~59 a second
      if (want > a.t) { const g = Math.min(want - a.t, Math.floor(room)); if (g < want - a.t) a.s++; store.setTotal(k, a.t + g) }
      a.lp = t; a.ls = t; store.touch();
    }
    return S(200, { ok: 1, total: a.t, name: a.n });
  }
  if (p === '/api/profile') {
    if (!allow('p' + ip, 6, 60000, t)) return S(429, { error: 'slow down' });
    if (typeof j.name === 'string' && j.name !== '' && !NAME.test(j.name)) return S(400, { error: 'bad name' });
    let hash = null, buf = null;
    if (typeof j.pic === 'string' && j.pic !== '') {
      const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(j.pic); if (!m || m[1].length > 56000) return S(400, { error: 'bad photo' });
      buf = Buffer.from(m[1], 'base64'); if (buf.length < 100 || buf.length > 40960 || buf[0] !== 0xFF || buf[1] !== 0xD8 || buf[2] !== 0xFF || buf[buf.length - 2] !== 0xFF || buf[buf.length - 1] !== 0xD9) return S(400, { error: 'bad photo' });
      hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 24);
    }
    const r = who(); if (!r) return; const [k, a] = r;
    if (typeof j.name === 'string' && j.name !== '') store.rename(k, j.name);
    if (hash) { try { store.setPic(k, buf, hash) } catch (e) { return S(500, { error: 'could not save' }) } }
    store.touch(); return S(200, { ok: 1, name: a.n, pic: store.picUrl(a) });
  }
  if (p === '/api/celebrate') {
    if (!allow('c' + ip, 10, 60000, t)) return S(429, { error: 'slow down' });
    const r = who(); if (!r) return; const [, a] = r;
    a.ce = (a.ce || []).filter(x => x > t - H24 && x <= t + 6e4);
    const last = a.ce.length ? a.ce[a.ce.length - 1] : 0;
    if (a.ce.length >= 2 || (last && t - last < H5)) return S(200, { ok: false, wait: Math.max(a.ce.length >= 2 ? a.ce[0] + H24 - t : 0, last ? last + H5 - t : 0) });
    a.ce.push(t); store.touch(); return S(200, { ok: true });
  }
  if (p === '/api/search') {
    if (!allow('q' + ip, 40, 10000, t)) return S(429, { error: 'slow down' });
    const r = who(); if (!r) return; const [k, a] = r;
    return S(200, { rows: social.search(k, a, typeof j.q === 'string' ? j.q : '') });
  }
  if (p === '/api/friends' || p === '/api/friends/inbox') {
    const r = who(); if (!r) return; const [k, a] = r;
    return S(200, p === '/api/friends' ? social.friends(k, a) : { rows: social.inbox(a) });
  }
  if (p === '/api/friends/request' || p === '/api/friends/respond') {
    if (!allow('f' + ip, 30, 60000, t)) return S(429, { error: 'slow down' });
    if (typeof j.k !== 'string' || !PK.test(j.k)) return S(400, { error: 'bad player' });
    const r = who(); if (!r) return; const [k, a] = r;
    const out = p === '/api/friends/request' ? social.request(k, a, j.k, t) : social.respond(k, a, j.k, j.accept === true, t);
    return S(out.code || 200, out.code ? { error: out.error } : out);
  }
  return S(404, { error: 'not found' });
}

/* ---------- the game files (and nothing else: no /server, no data, no dotfiles, no json, no notes) ---------- */
function stat(req, res, u) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, hdr(req, { allow: 'GET, HEAD' })); return res.end() }
  let p; try { p = decodeURIComponent(u.pathname) } catch (e) { res.writeHead(400, hdr(req)); return res.end() }
  if (p.includes('\0') || p.includes('\\')) { res.writeHead(400, hdr(req)); return res.end() }
  if (p.endsWith('/')) p += 'index.html';
  const parts = p.split('/').filter(Boolean);
  if (parts.some(s => s === '..' || s.startsWith('.') || s.startsWith('_') || /^(server|functions|data|node_modules|test|tools)$/i.test(s) || /^(readme|changelog|package|architecture)/i.test(s)) || /\.(json|map|log|bak|tmp)$/i.test(p)) { res.writeHead(404, hdr(req)); return res.end() }
  const f = path.join(ROOT, ...parts); if (!f.startsWith(ROOT + path.sep) && f !== ROOT) { res.writeHead(403, hdr(req)); return res.end() }
  fs.stat(f, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404, hdr(req, { 'content-type': 'text/plain; charset=utf-8' })); return res.end('Not found') }
    const ext = path.extname(f).toLowerCase(), cache = /\.(png|jpg|ico|woff2)$/.test(ext) ? 'public, max-age=86400' : 'no-cache';
    res.writeHead(200, hdr(req, { 'content-type': MIME[ext] || 'application/octet-stream', 'content-length': st.size, 'cache-control': cache, 'last-modified': st.mtime.toUTCString() }));
    if (req.method === 'HEAD') return res.end();
    const s = fs.createReadStream(f); s.on('error', () => res.destroy()); s.pipe(res);
  });
}

async function handle(req, res) {
  let t = Date.now(); if (TEST && req.headers['x-test-now']) t = +req.headers['x-test-now'] || t;
  let u; try { u = new URL(req.url, 'http://x') } catch (e) { res.writeHead(400, hdr(req)); return res.end() }
  if (u.pathname === '/api' || u.pathname.startsWith('/api/')) {
    const o = req.headers.origin; let cors = '', same = !o;
    if (o) { const hh = (TRUST && req.headers['x-forwarded-host']) || req.headers.host; try { same = new URL(o).host === hh } catch (e) { } if (ORIGINS.includes('*') || ORIGINS.includes(o)) cors = o }
    if (!same && !cors && req.method !== 'GET' && req.method !== 'HEAD') return send(req, res, 403, { error: 'origin' });
    return api(req, res, u, t, cors);
  }
  if (!allow('s' + clientIp(req), 300, 10000, Date.now())) { res.writeHead(429, hdr(req, { 'retry-after': '5' })); return res.end() }
  return stat(req, res, u);
}

store.load();
const srv = http.createServer((req, res) => {
  handle(req, res).catch(e => { log('error', e && e.stack || e); try { if (!res.headersSent) send(req, res, 500, { error: 'server error' }); else res.destroy() } catch (_) { } });
});
require('./rooms')(srv, store, online, ORIGINS, TRUST);
srv.requestTimeout = 15000; srv.headersTimeout = 10000; srv.keepAliveTimeout = 5000; srv.maxHeadersCount = 50;
srv.on('clientError', (e, s) => { try { s.destroy() } catch (_) { } });
process.on('uncaughtException', e => log('uncaught', e && e.stack || e));
process.on('unhandledRejection', e => log('unhandled', e && e.stack || e));
let closing = 0;
function bye() { if (closing) return; closing = 1; log('shutting down'); try { srv.close() } catch (e) { } store.flush(true); process.exit(0) }
process.on('SIGTERM', bye); process.on('SIGINT', bye);
srv.listen(PORT, HOST, () => log('Dino Run on http://' + (HOST === '0.0.0.0' ? 'localhost' : HOST) + ':' + PORT + '  (site: ' + ROOT + ', data: ' + DATA + ')'));
