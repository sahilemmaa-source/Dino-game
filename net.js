'use strict';
/* Dino Run - the page's only line to the server ("/api" on the same address, or DINO_LB_URL), plus this player's identity.
   Nothing here can throw: without a server every call answers null and the game plays on its own. */
(() => {
  const O = String(window.DINO_LB_URL || '').replace(/\/+$/, ''), ROOT = /^https?:\/\//i.test(O) ? O : '', B = ROOT + '/api';
  let up = 0, upAt = 0, fails = 0, hold = 0, pend = 0, busy = 0, initP = null, loopP = null;

  /* who is playing: a random secret id kept on this phone; the server only ever shows a hash of it */
  const MEK = 'dino-run.me.v1'; let me = null; try { me = JSON.parse(localStorage.getItem(MEK) || 'null') } catch (e) { }
  const randId = () => { try { const a = new Uint8Array(18); crypto.getRandomValues(a); return 'u' + Array.from(a, x => (x % 36).toString(36)).join('') } catch (e) { return 'u' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36) } };
  if (!me || typeof me.id !== 'string' || typeof me.name !== 'string') me = { id: randId(), name: '@guest' + (1000 + Math.floor(Math.random() * 9000)), pic: '', total: 0 };
  me.total = Math.max(0, me.total | 0); me.pic = typeof me.pic === 'string' ? me.pic : '';
  const saveMe = () => { try { localStorage.setItem(MEK, JSON.stringify(me)) } catch (e) { } };
  saveMe();

  async function call(path, o, ms) {
    if (Date.now() < hold) return null;
    const c = typeof AbortController === 'function' ? new AbortController() : null, tm = setTimeout(() => { try { c && c.abort() } catch (e) { } }, ms || 5000);
    try {
      const r = await fetch(B + path, Object.assign({ cache: 'no-store', credentials: 'omit', signal: c ? c.signal : undefined }, o));
      clearTimeout(tm); let b = null; try { b = await r.json() } catch (e) { }
      if (r.status >= 500 || !b) throw 0; fails = 0; return { s: r.status, b };
    } catch (e) { clearTimeout(tm); if (++fails >= 3) { hold = Date.now() + 15000; fails = 0 } return null }
  }
  const post = (path, obj) => call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ id: me.id }, obj)) });
  const ok = r => r && r.s === 200 ? r.b : null;
  const absPic = p => p && /^\/api\/pic\/[a-f0-9]{24}\.jpg$/.test(p) ? ROOT + p : (p && /^data:image\//.test(p) ? p : '');
  const person = x => ({ k: String(x.k || ''), name: String(x.name || '@guest'), pic: absPic(x.pic), total: x.total | 0, me: x.me ? 1 : 0, state: String(x.state || ''), rank: x.rank | 0, online: x.online ? 1 : 0 });
  const people = a => Array.isArray(a) ? a.slice(0, 200).map(person) : [];

  const N = {
    me, saveMe, absPic,
    get on() { return !!up },
    /* is there a server behind /api? (asked at most every 15 s) */
    init() {
      if (initP) return initP;
      if (upAt && Date.now() - upAt < 15000) return Promise.resolve(!!up);
      initP = call('/ping', null, 3000).then(r => { up = r && r.s === 200 && r.b && r.b.ok === 1 ? 1 : 0; upAt = Date.now(); initP = null; return !!up }).catch(() => { initP = null; return false });
      return initP;
    },
    /* the banked total goes up; one request at a time, the newest numbers always go last */
    async push() {
      try {
        if (!up && !(await N.init())) return;
        pend = 1; if (busy) return loopP; busy = 1;
        loopP = (async () => {
          try { while (pend) { pend = 0; const b = ok(await post('/lb', { name: me.name, total: me.total | 0 })); if (b && (b.total | 0) > me.total) { me.total = b.total | 0; saveMe() } } }
          finally { busy = 0; loopP = null }
        })();
        await loopP;
      } catch (e) { busy = 0 }
    },
    sync() { return loopP || Promise.resolve() },
    /* a slice of the leaderboard: rows from `offset`, the number of ranked players, and my own place */
    async page(offset, limit) {
      const r = ok(await call('/lb?offset=' + (offset | 0) + '&limit=' + (limit | 0) + '&id=' + encodeURIComponent(me.id)));
      if (!r || !Array.isArray(r.rows)) return null;
      return { rows: people(r.rows), total: Math.max(0, r.total | 0), me: r.me ? person(r.me) : null };
    },
    async saveProfile() {
      const r = ok(await post('/profile', { name: me.name, pic: /^data:/.test(me.pic) ? me.pic : '' }));
      return r && r.ok ? { name: r.name, pic: r.pic } : null;
    },
    /* true = the server allows a congratulation now (and has counted it), false = not yet, null = no server */
    async celebrate() { const r = ok(await post('/celebrate', {})); return r ? r.ok === true : null },
    async search(q) { const r = ok(await post('/search', { q })); return r ? people(r.rows) : null },
    async friends() { const r = ok(await post('/friends', {})); return r ? { friends: people(r.friends), inbox: r.inbox | 0 } : null },
    async inbox() { const r = ok(await post('/friends/inbox', {})); return r ? people(r.rows) : null },
    async request(k) { const r = await post('/friends/request', { k }); return r && r.b && r.b.ok ? String(r.b.state || 'sent') : null },
    async respond(k, accept) { const r = ok(await post('/friends/respond', { k, accept: !!accept })); return r && r.ok ? String(r.state || 'none') : null },
    wsUrl() { const u = new URL((ROOT || location.origin) + '/api/live'); u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'; return u.href }
  };
  window.DinoNet = N;
})();
