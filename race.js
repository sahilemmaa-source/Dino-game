'use strict';
/* DinoRace: live race against another player (the server decides), or against a bot when nobody is there. */
(() => {
const PX = window.DinoPix, LIVE = window.DinoLive, NET = window.DinoNet, { HX, STEP, course, runner, act, step, distAt, speedAt, crowLift, frameOf, spriteOf, scoreAt } = window.DinoCore;
const body = window.DinoIsland.screen('rc', 'race', 'Race'), W = 300, H = 240, LAG = 60;
const cv = document.createElement('canvas'), g = cv.getContext('2d'), cache = new Map();
cv.style.cssText = 'width:100%;max-width:600px;image-rendering:pixelated'; body.append(cv); body.style.touchAction = 'none';
let mode = '', crs, me, foe, n = 0, fn = 0, t0 = 0, until = 0, raf, over = '', overAt = 0, seen, lead, who = '', q = [], seq = 0;
const img = s => {
  let c = cache.get(s); if (c) return c;
  c = document.createElement('canvas'); c.width = s.w; c.height = s.h; const x = c.getContext('2d'); x.fillStyle = '#141413';
  s.m.forEach((v, i) => { if (v) x.fillRect(i % s.w, i / s.w | 0, 1, 1) }); cache.set(s, c); return c;
};
const reset = seed => { crs = course(seed); me = runner(); foe = runner(); n = fn = 0; over = ''; seen = null; q = [] };
const bot = () => { mode = 'bot'; who = 'BOT'; reset(Date.now()); t0 = performance.now() + 1500 };
function search() {
  const mine = ++seq; mode = 'find'; until = performance.now() + 8000;
  NET.init().then(up => { if (mine !== seq || mode !== 'find') return; if (!up) return bot(); LIVE.start(); LIVE.send('find') });
}
const finish = text => { over = text; overAt = performance.now() };
LIVE.on('open', () => { if (mode === 'find') LIVE.send('find') });
LIVE.on('start', m => { if (mode !== 'find') { LIVE.send('leave'); return } mode = 'live'; reset(m.seed); who = String(m.foe).replace('@', ''); t0 = performance.now() + m.wait });
LIVE.on('foe', m => q.push(m));
LIVE.on('over', m => { if (mode === 'live' && !over) finish(m.win === null ? 'DRAW' : m.win ? 'YOU WIN' : 'YOU LOSE') });
LIVE.on('close', () => { if (mode === 'live' && !over) finish('CONNECTION LOST') });
function think() {
  const t = n * STEP, d = distAt(t), v = speedAt(t), o = crs.upto(d + 900).find(o => o.d - d > -spriteOf(o, t).w), a = o.d - d;
  if (o !== seen) { seen = o; lead = Math.random() < .06 ? .3 : 1 }
  const duck = !!(o.k && o.l === 1 && a < v * .3 * lead + 40);
  if (duck !== !!foe.duck) act(foe, duck ? 'd' : 'u');
  if (!(o.k && o.l) && a > 0 && a <= ((32 - spriteOf(o, t).w) / 2 + v * .36) * lead) act(foe, 'j');
}
const text = (s, y, k, col) => PX.pdraw(g, s, W / 2, y, k, col || '#141413', 'c');
function lane(r, y, name, now) {
  const tick = r.dead >= 0 ? r.dead : now, t = tick * STEP, d = distAt(t), s = frameOf(r, t);
  g.fillStyle = '#141413'; g.fillRect(0, y, W, 1); g.drawImage(img(s), HX, Math.round(y - s.h - r.dy));
  for (const o of crs.upto(d + 900)) {
    const a = o.d - d; if (a < -90 || a > W) continue;
    const b = spriteOf(o, t); g.drawImage(img(b), Math.round(HX + a), Math.round(y - b.h - (o.k ? crowLift(o, a, speedAt(t)) : 0)));
  }
  PX.pdraw(g, name + ' ' + scoreAt(tick), W - 4, y - 92, 2, '#141413', 'r');
}
function loop() {
  raf = requestAnimationFrame(loop);
  const now = performance.now();
  if (mode === 'find' && now > until) { LIVE.send('leave'); bot() }
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  if (mode === 'find') return text('FINDING PLAYER', 110, 2);
  const target = Math.max(0, Math.floor((now - t0) / 1000 / STEP));
  if (mode === 'bot' && target - n > 30) { t0 += (target - n - 1) * STEP * 1000; return }
  while (!over && n < target) {
    n++; step(me, crs, n);
    if (mode === 'bot') { think(); step(foe, crs, n); if (me.dead >= 0 || foe.dead >= 0) finish(me.dead < 0 ? 'YOU WIN' : foe.dead < 0 ? 'BOT WINS' : 'DRAW') }
  }
  if (mode === 'live') while (!over && fn < target - LAG && foe.dead < 0) { fn++; while (q.length && q[0].n <= fn) act(foe, q.shift().a); step(foe, crs, fn) }
  lane(me, 100, 'YOU', n); lane(foe, 220, who, mode === 'bot' ? n : fn);
  if (over) text(over, 106, 3, '#5f28f1');
  else if (now < t0) text('READY ' + Math.ceil((t0 - now) / 1000), 106, 3, '#5f28f1');
}
function input(a) {
  if ((mode !== 'bot' && mode !== 'live') || over || performance.now() < t0) return;
  if ((a === 'u' && !me.duck) || (a === 'd' && me.duck)) return;
  if (act(me, a) && mode === 'live') LIVE.send('in', { a, n: n + 1 });
}
const jump = () => { if (!over) input('j'); else if (performance.now() - overAt > 600) search() };
body.onpointerdown = e => { e.preventDefault(); if (!over && e.clientY > innerHeight * .65) input('d'); else jump() };
body.onpointerup = body.onpointercancel = () => input('u');
const key = e => {
  const down = e.type === 'keydown';
  if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); if (down && !e.repeat) jump() }
  else if (e.code === 'ArrowDown') input(down ? 'd' : 'u');
};
window.DinoNav.register('race', {
  open() {
    PX.pixAll(); const K = Math.max(1, Math.round(Math.min(innerWidth, 600) * devicePixelRatio / W));
    cv.width = W * K; cv.height = H * K; g.setTransform(K, 0, 0, K, 0, 0); g.imageSmoothingEnabled = false;
    reset(1); search(); raf = requestAnimationFrame(loop); addEventListener('keydown', key); addEventListener('keyup', key);
  },
  close() { if (mode !== 'bot') LIVE.send('leave'); mode = ''; seq++; cancelAnimationFrame(raf); removeEventListener('keydown', key); removeEventListener('keyup', key) }
});
})();
