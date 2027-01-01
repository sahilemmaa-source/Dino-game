'use strict';
/* Live rooms on /api/live (plain WebSocket, no packages): pairs two players, relays their moves and replays them with DinoCore to decide who really crashed. */
const crypto = require('crypto'), Core = require('../core/sim');
const WAIT = 3000, SLACK = 1000;
module.exports = function rooms(srv, store, online, origins, trust) {
  let waiting = null; const seen = new Map();
  const count = (pk, d) => { const c = (seen.get(pk) || 0) + d; if (c > 0) { seen.set(pk, c); online.add(pk) } else { seen.delete(pk); online.delete(pk) } };
  const send = (p, m) => { if (!p.sock.writable) return; const b = Buffer.from(JSON.stringify(m)); p.sock.write(Buffer.concat([Buffer.from(b.length < 126 ? [0x81, b.length] : [0x81, 126, b.length >> 8, b.length & 255]), b])) };
  function end(R, winner) {
    clearInterval(R.timer);
    R.p.forEach((p, i) => { p.room = null; send(p, { t: 'over', win: winner === null ? null : winner === i }) });
  }
  function leave(p) { if (waiting === p) waiting = null; if (p.room) end(p.room, p.room.p[0] === p ? 1 : 0) }
  function judge(R) {
    const to = Math.floor((Date.now() - R.start - SLACK) / 1000 / Core.STEP);
    while (R.tick < to) {
      R.tick++;
      const [a, b] = R.run.map((r, i) => { const q = R.q[i]; while (q.length && q[0].n <= R.tick) Core.act(r, q.shift().a); return Core.step(r, R.crs, R.tick) });
      if (a || b) return end(R, a && b ? null : a ? 1 : 0);
    }
  }
  function begin(x, y) {
    const seed = crypto.randomInt(1, 2 ** 31), R = { p: [x, y], crs: Core.course(seed), start: Date.now() + WAIT, tick: 0, run: [Core.runner(), Core.runner()], q: [[], []] };
    R.p.forEach((p, i) => { p.room = R; send(p, { t: 'start', seed, wait: WAIT, foe: R.p[1 - i].name }) });
    R.timer = setInterval(() => judge(R), 100);
  }
  function message(p, m) {
    if (m.t === 'hello') {
      if (p.pk || typeof m.id !== 'string' || !/^[A-Za-z0-9_-]{8,40}$/.test(m.id)) return;
      const r = store.acct(m.id, Date.now(), true); if (!r) return;
      p.pk = r[0].slice(0, 12); p.name = r[1].n; count(p.pk, 1);
    } else if (!p.pk) return;
    else if (m.t === 'find') { leave(p); if (waiting && waiting.sock.writable) { const a = waiting; waiting = null; begin(a, p) } else waiting = p }
    else if (m.t === 'leave') leave(p);
    else if (m.t === 'in' && p.room && ['j', 'd', 'u'].includes(m.a) && Number.isInteger(m.n)) {
      const R = p.room, i = R.p.indexOf(p), n = Math.max(m.n, R.tick + 1);
      if (R.q[i].length < 200) { R.q[i].push({ a: m.a, n }); send(R.p[1 - i], { t: 'foe', a: m.a, n }) }
    }
  }
  function read(p, data) {
    p.buf = Buffer.concat([p.buf, data]);
    while (p.buf.length >= 6) {
      const op = p.buf[0] & 15; let len = p.buf[1] & 127, at = 2;
      if (!(p.buf[1] & 128) || len === 127) return p.sock.destroy();
      if (len === 126) { len = p.buf.readUInt16BE(2); at = 4 }
      if (len > 1024) return p.sock.destroy();
      if (p.buf.length < at + 4 + len) return;
      const mask = p.buf.subarray(at, at + 4), body = Buffer.from(p.buf.subarray(at + 4, at + 4 + len));
      for (let i = 0; i < len; i++) body[i] ^= mask[i & 3];
      p.buf = p.buf.subarray(at + 4 + len);
      if (op === 8) return p.sock.end();
      if (op !== 1) continue;
      const t = Date.now(); if (t - p.since > 1000) { p.since = t; p.msgs = 0 }
      if (++p.msgs > 40) return p.sock.destroy();
      try { message(p, JSON.parse(body.toString())) } catch (e) { }
    }
  }
  srv.on('upgrade', (req, sock) => {
    const key = req.headers['sec-websocket-key'], o = req.headers.origin;
    let ok = !o; try { ok = ok || origins.includes('*') || origins.includes(o) || new URL(o).host === ((trust && req.headers['x-forwarded-host']) || req.headers.host) } catch (e) { }
    if (!/^\/api\/live(\?|$)/.test(req.url) || !key || !ok) return sock.destroy();
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
    const p = { sock, pk: '', name: '', room: null, buf: Buffer.alloc(0), msgs: 0, since: 0 };
    const ping = setInterval(() => sock.writable && sock.write(Buffer.from([0x89, 0])), 20000);
    sock.setTimeout(60000, () => sock.destroy());
    sock.on('error', () => { }); sock.on('data', d => read(p, d)); sock.on('end', () => sock.end());
    sock.on('close', () => { clearInterval(ping); leave(p); if (p.pk) count(p.pk, -1) });
  });
};
