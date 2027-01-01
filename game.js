'use strict';
/* Dino Run - the run itself: state, physics, drawing, controls, the score header, the fly coach and the moment you are out.
   The rules (sprites, cacti, crows, collisions) are in core/sim.js, which the server also runs. Screens (leaderboard, search,
   sheets, island, race) live in their own files and talk to this one through window.DinoGame. */
(() => {
{ const A = window.DINO_ALLOWED; if (Array.isArray(A) && A.length && !A.some(h => location.hostname === h || location.hostname.endsWith('.' + h))) { document.body.textContent = ''; return } }
const Core = window.DinoCore, { SPR, FR, GRAV, JV, HX, STEP } = Core, PX = window.DinoPix, { ptx, idraw, KD, DPR, ring, IC } = PX,
  FX = window.DinoFX, Au = window.DinoAudio, NET = window.DinoNet;
const $ = s => document.querySelector(s), KR = 'dino-run.session.v3', KP = 'dino-run.prefs.v2';
const ST = { g: k => { try { return localStorage.getItem(k) } catch (e) { return null } }, s: (k, v) => { try { localStorage.setItem(k, v) } catch (e) { } }, d: k => { try { localStorage.removeItem(k) } catch (e) { } } };
let P = { rot: 1, th: 0, trk: 0 }; try { Object.assign(P, JSON.parse(ST.g(KP) || '{}')) } catch (e) { }
const prefs = () => ST.s(KP, JSON.stringify({ v: 2, rot: P.rot, th: P.th, trk: P.trk, runs: P.runs | 0, fd: P.fd | 0, cs: P.cs | 0, ce: (P.ce || []).slice(-2), cn: P.cn | 0, cq: P.cq >>> 0, cl: P.cl >= 0 ? P.cl : -1, gift: P.gift | 0 }));
Au.use(P, prefs);
const app = $('#app'), cv = $('#c'), cx = cv.getContext('2d', { alpha: false }), hud = $('#hud'), hsCv = $('#hs');
IC.chevup = IC.chev.slice().reverse();

/* ---------- sprites: the shared masks, painted with the chosen colour set ---------- */
const THM = [[[20, 20, 19], [20, 20, 19], [20, 20, 19]], [[255, 92, 138], [60, 199, 154], [108, 99, 255]], [[30, 136, 229], [0, 168, 150], [57, 73, 171]], [[255, 112, 67], [171, 71, 188], [92, 107, 192]], [[67, 160, 71], [124, 179, 66], [109, 76, 65]], [[249, 168, 37], [38, 166, 154], [69, 90, 100]]];
function paintSprite(o, k) {
  const c = o.c || document.createElement('canvas'); c.width = o.w; c.height = o.h;
  const g = c.getContext('2d'), d = g.createImageData(o.w, o.h);
  for (let i = 0; i < o.m.length; i++) if (o.m[i]) { d.data[i * 4] = k[0]; d.data[i * 4 + 1] = k[1]; d.data[i * 4 + 2] = k[2]; d.data[i * 4 + 3] = 255 }
  g.putImageData(d, 0, 0); o.c = c;
}
const tint = () => { const T = THM[P.th | 0] || THM[0];[[SPR.dino, T[0]], [SPR.duck, T[0]], [SPR.cac, T[1]], [SPR.crow, T[2]]].forEach(([a, k]) => a.forEach(o => paintSprite(o, k))) };
tint();

/* ---------- world / state ---------- */
let st = 'home', S = 1, vw = 280, vh = 600, gy = 420, land = 0;
let clk = 0, time = 0, dist = 0, speed = 135, scroll = 0, pscroll = 0, score = 0, since = 0, nextGap = 450, obs = [], skyT = 0, sky = 0, wt = 0, nextM = 350, banked = 0;
const D = { x: HX, px: HX, dy: 0, pdy: 0, vy: 0, drag: 0, duck: 0, pid: -1 };
const spd = () => Math.min(324, 135 + time * 1.9) * (land && P.rot ? 1.4 : 1);
/* one fixed game size: every phone shows the same number of game units across, in whole or half pixels so the art stays sharp */
function size() {
  const d = Math.min(devicePixelRatio || 1, 4), w = innerWidth, h = innerHeight;
  cv.width = Math.round(w * d); cv.height = Math.round(h * d); land = w > h * 1.1 ? 1 : 0;
  S = Math.max(1, Math.round(2 * (land ? Math.max(cv.height / 230, cv.width / 470) : cv.width / 280)) / 2);
  vw = cv.width / S; vh = cv.height / S; gy = Math.round(vh * (land ? .76 : .7));
}
const hash = n => { n = Math.imul(n ^ n >>> 15, 2246822519); n = Math.imul(n ^ n >>> 13, 3266489917); return (n ^ n >>> 16) >>> 0 };
const dspr = s => (s.duck ? SPR.duck : SPR.dino)[s.dy > 0 ? 0 : ((s.time * 11) | 0) % 2];
const curSpr = () => dspr({ duck: D.duck, dy: D.dy, time });
const osp = (o, t) => o.k ? SPR.crow[FR[((t * 10) | 0) % 4]] : SPR.cac[o.v];
const oTop = (o, b, hx, sp, ground) => ground - b.h - (o.k ? Core.crowLift(o, o.x - hx, sp) : 0);
function phys(d, dt) { if (!d.drag && (d.dy > 0 || d.vy > 0)) { d.vy -= GRAV * (d.duck ? 2.2 : 1) * dt; d.dy += d.vy * dt; if (d.dy <= 0) { d.dy = 0; d.vy = 0 } } }

/* ---------- flow ---------- */
const fs = () => { try { const e = document.documentElement, f = e.requestFullscreen || e.webkitRequestFullscreen; if (f && !document.fullscreenElement && !document.webkitFullscreenElement) { const r = f.call(e, { navigationUI: 'hide' }); if (r && r.catch) r.catch(() => { }) } } catch (e) { } };
let wantFs = 0;
['pointerup', 'touchend', 'click'].forEach(n => addEventListener(n, () => { if (wantFs) { wantFs = 0; fs() } }, true));
let gT = 0;
const guard = ms => { ms = ms || 450; gT = performance.now() + ms; app.dataset.g = '1'; setTimeout(() => { if (performance.now() >= gT - 5) delete app.dataset.g }, ms + 40) };
let shots = [], ringT = 0;
function reset() { banked = 0; time = 0; dist = 0; speed = 135; scroll = pscroll = 0; score = 0; obs = []; nextGap = 450; since = 330; skyT = 0; sky = 0; wt = 0; nextM = 350; shots = []; ringT = 0; Object.assign(D, { x: HX, px: HX, dy: 0, pdy: 0, vy: 0, drag: 0, duck: 0, pid: -1 }) }
function set(s) { st = s; app.dataset.st = s; if (s !== 'run') Au.music(0); if (s === 'run' || s === 'pause') guard(420); if (s === 'over') { guard(700); drawOver() } hl = -2 }
function go() { if (app.dataset.s) return; Au.au(); fs(); wantFs = 1; reset(); set('run'); Au.vib(18); coachStart() }
function jump() { if (st === 'run' && !D.drag && D.dy <= 0) { D.vy = JV; D.dy = .01; Au.blip(420, 880, .09, .06) } }
function bank() { const d = Math.floor(score) - banked; if (d > 0) { banked += d; NET.me.total += d; NET.saveMe(); NET.push() } }
function die() {
  shots.push(snapshot()); photos = shots.slice(-3); photo = photos.length - 1;
  set('over'); ST.d(KR); Au.vib(1000); Au.blip(220, 40, .5, .1); bank();
}
function save() { if (st !== 'run' && st !== 'pause') return; ST.s(KR, JSON.stringify({ v: 3, bk: banked, time, dist, scroll, since, gap: nextGap, x: D.x, dy: D.dy, vy: D.vy, o: obs.map(o => [o.k, o.x, o.l, o.v, o.p]) })) }
function pause() { if (st === 'run') { set('pause'); D.drag = 0; D.duck = 0; bank(); save() } }
function resume() { if (st === 'pause') { Au.au(); fs(); last = 0; set('run') } }
const clampI = (v, hi) => Math.max(0, Math.min(hi, v | 0));
function restore() {
  try {
    const r = JSON.parse(ST.g(KR) || 'null'); if (!r || r.v !== 3) return; reset();
    banked = +r.bk || 0; time = +r.time || 0; dist = +r.dist || 0; scroll = pscroll = +r.scroll || 0; since = +r.since || 0; nextGap = +r.gap || 300;
    D.x = D.px = +r.x || HX; D.dy = D.pdy = +r.dy || 0; D.vy = +r.vy || 0;
    obs = (r.o || []).filter(a => a && (a[0] === 0 || a[0] === 1)).map(a => ({ k: a[0], x: +a[1] || 0, px: +a[1] || 0, l: clampI(a[2], 2), v: clampI(a[3], SPR.cac.length - 1), p: clampI(a[4], 2) }));
    speed = spd(); score = Math.floor(dist * .1); nextM = 350; while (nextM <= score) nextM *= 2; set('pause');
  } catch (e) { ST.d(KR); reset(); set('home') }
}
function toHome() { bank(); ST.d(KR); reset(); set('home'); app.dataset.p = '' }
function spawn() { const o = Core.pick(Math.random, score); o.x = o.px = vw + 56; obs.push(o); nextGap = Core.gap(Math.random, speed) }
/* the sky wakes up while the dino is held high */
function flight(dt) {
  const mx = gy - curSpr().h - vh * .12, h0 = Math.min(64, mx * .62);
  skyT = D.drag ? Math.max(0, Math.min(1, (D.dy - h0) / Math.max(20, mx - h0))) : 0;
  if (sky > .1) wt += dt;
  if (D.drag && sky > .2) Au.music(1); else if (Au.playing() && skyT < .08) Au.music(0, 2.4);
}
function step(dt) {
  time += dt; speed = spd(); const v = speed * (1 + .3 * sky) * dt; dist += v; pscroll = scroll; scroll += v; score = Math.floor(dist * .1);
  if (score >= nextM) { nextM *= 2; Au.blip(660, 1320, .14, .05); hud.classList.remove('fl'); void hud.offsetWidth; hud.classList.add('fl') }
  D.px = D.x; D.pdy = D.dy; phys(D, dt); if (!D.drag) D.x += (HX - D.x) * Math.min(1, dt * 3);
  flight(dt);
  if (sky < .12) { since += v; if (since >= nextGap) { since = 0; spawn() } }
  for (const o of obs) { o.px = o.x; o.x -= v + (o.k ? 24 * dt : 0) }
  while (obs.length && obs[0].x < -90) obs.shift();
  const s = curSpr(), ax = Math.round(D.x), ay = Math.round(gy - s.h - D.dy);
  for (const o of obs) {
    if (o.x > ax + s.w + 2) continue;
    const b = osp(o, time); if (o.x + b.w < ax - 2) continue;
    if (Core.hit(s, ax, ay, b, Math.round(o.x), Math.round(oTop(o, b, HX, speed, gy)))) { die(); return }
  }
}
/* while the fly coach is up the world stands still (no obstacles, no score) - only the dino can move, so nothing can end the lesson */
function cStep(dt) { D.px = D.x; D.pdy = D.dy; pscroll = scroll; phys(D, dt); if (!D.drag) D.x += (HX - D.x) * Math.min(1, dt * 3); flight(dt) }

/* ---------- drawing: one paint() serves the game, the photos and the tutorial demos ---------- */
const smile = (C, x, y) => { C.fillStyle = '#fff'; C.fillRect(x + 24, y + 6, 2, 2); C.fillRect(x + 26, y + 8, 3, 2); C.fillRect(x + 29, y + 6, 2, 2) };
function paint(C, s, vw, vh, gy) {
  C.imageSmoothingEnabled = false;
  const sk = s.sky, clk = s.clk, snap = s.snap || Math.round, a = s.a;
  const mix = (p, c) => a === undefined || p === undefined ? c : p + (c - p) * a;
  if (sk > .01 && FX) FX.weather(C, s, vw, vh);
  const ga = Math.max(0, 1 - sk * 1.6);
  if (ga > .01) {
    C.globalAlpha = ga; C.fillStyle = '#141413'; C.fillRect(0, gy, vw, 1);
    const o0 = Math.floor(s.scroll), fx = o0 - s.scroll;
    for (let i = 0; i <= vw + 1; i++) {
      const h = hash(o0 + i);
      if (h % 9 === 0) { C.fillStyle = '#141413'; C.fillRect(i + fx, gy - 1, 1 + h % 3, 1) }
      if (h % 5 === 1) { C.fillStyle = '#8c8c8c'; C.fillRect(i + fx, gy + 3 + (h >> 3) % 6, 2 + (h >> 6) % 3, 1) }
    }
    if (!s.home) {
      const hx = s.hx === undefined ? HX : s.hx, sp = s.speed || 135;
      for (const o of s.obs) {
        const b = osp(o, s.time), ox = mix(o.px, o.x), y = oTop(o, b, hx, sp, gy);
        C.drawImage(b.c, snap(ox), snap(y));
        if (s.arrow && ox > vw - 2 && ((clk * 7) | 0) % 2) { const my = y + b.h / 2; C.fillStyle = '#141413'; C.beginPath(); C.moveTo(vw - 10, my); C.lineTo(vw - 3, my - 5); C.lineTo(vw - 3, my + 5); C.fill() }
      }
    }
    C.globalAlpha = 1;
  }
  if (s.home) homeArt(C, clk, vw, vh, gy);
  else { const p = dspr(s), x = snap(s.x), y = snap(gy - p.h - s.dy); C.drawImage(p.c, x, y); if (sk > .25 && !s.duck) smile(C, x, y) }
}
/* the home picture: a dino of a calm size, two cacti and three crows passing by */
function homeArt(C, clk, vw, vh, gy) {
  const port = vw < vh, d = SPR.dino[((clk * 6) | 0) % 2], k = Math.max(1.5, Math.floor(Math.min(vw * (port ? .34 : .18) / 32, (gy - vh * .24) / 36) * 2) / 2),
    dw = d.w * k, dh = d.h * k, x = Math.round(vw * (port ? .11 : .17)), y = Math.round(gy - dh), k2 = Math.max(1, Math.round(k * .7 * 2) / 2);
  [[SPR.cac[2], port ? .68 : .64, k2], [SPR.cac[1], port ? .83 : .74, Math.max(1, k2 - .5)]].forEach(([c, fx, q]) => C.drawImage(c.c, Math.round(vw * fx), Math.round(gy - c.h * q), c.w * q, c.h * q));
  C.fillStyle = 'rgba(20,20,19,.12)'; C.fillRect(x + dw * .08, gy, dw * .9, Math.max(2, k));
  C.drawImage(d.c, x, y, dw, dh);
  const ex = x + 20 * k, ey = y + 2 * k; C.fillStyle = '#141413';
  if ((clk % 4.3) < .14) C.fillRect(ex, ey, 2 * k, 2 * k); else C.fillRect(ex + (Math.sin(clk * .9) > 0 ? k : 0), ey + (Math.sin(clk * 1.3) > .3 ? k : 0), k, k);
  for (let i = 0; i < 3; i++) C.fillRect(x + (26 + i * 2) * k, y + 10 * k, k, k);
  for (let i = 0; i < (port ? 3 : 2); i++) {
    const r = SPR.crow[FR[((clk * (7 + i)) | 0) % 4]], q = [1.25, .95, .7][i] * Math.max(1, k * .34), w = vw + 160,
      bx = (((vw * (.5 + i * .22) - clk * (14 + i * 6)) % w) + w) % w - 80, by = gy - dh * (port ? 1.66 + i * .42 : 1.18 + i * .18) + Math.sin(clk * (1.6 + i * .4)) * 5;
    C.drawImage(r.c, Math.round(bx), Math.round(by), r.w * q, r.h * q);
  }
}
const snapshot = () => ({ clk, time, scroll, sky, wt, x: D.x, dy: D.dy, duck: D.duck, speed, sc: score, obs: obs.map(o => ({ k: o.k, v: o.v, l: o.l, p: o.p, x: o.x })) });
/* a picture of one moment, any size: ww = how many game units wide the picture shows, centred on the dino */
function photoOf(s, W, H, ww) {
  const wh = ww * H / W, k = W / ww, x0 = Math.max(-6, s.x - ww * .2), c = document.createElement('canvas');
  c.width = W; c.height = H; const g = c.getContext('2d'), ground = Math.max(Math.round(wh * .74), Math.round(s.dy + 60));
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.setTransform(k, 0, 0, k, 0, 0);
  paint(g, Object.assign({}, s, { x: s.x - x0, hx: HX - x0, scroll: s.scroll + x0, obs: s.obs.map(o => Object.assign({}, o, { x: o.x - x0 })), home: false, arrow: 0, snap: null }), ww, wh, ground);
  return c;
}
function draw(a) {
  const C = cx; C.setTransform(1, 0, 0, 1, 0, 0); C.fillStyle = '#fff'; C.fillRect(0, 0, cv.width, cv.height); C.setTransform(S, 0, 0, S, 0, 0);
  const run = st === 'run', lerp = (p, c) => run ? p + (c - p) * a : c;
  paint(C, { clk, time, scroll: lerp(pscroll, scroll), sky, wt, x: lerp(D.px, D.x), dy: lerp(D.pdy, D.dy), duck: D.duck, obs, a: run ? a : undefined, home: st === 'home', speed, arrow: 1, snap: v => Math.round(v * S) / S, wf: coach.on ? 0 : Math.min(1, (clk - coach.off) / .9) }, vw, vh, gy);
  if (coach.on && run) coachDraw(C);
}
let last = 0, acc = 0, hl = -2;
const pad = n => String(n).padStart(5, '0');
const header = () => ptx(hsCv, pad(score), Math.max(5, Math.min(9, Math.round(Math.min(innerWidth, innerHeight) / 50))), '#141413', 0);
function frame(t) {
  requestAnimationFrame(frame); if (!last) last = t; const d = Math.min(.1, (t - last) / 1000); last = t; clk += d;
  if (st === 'run') {
    acc += d; let n = 0;
    while (acc >= STEP && n++ < 40) { if (coach.on) cStep(STEP); else step(STEP); acc -= STEP; if (st !== 'run') { acc = 0; break } }
    if (st === 'run' && !coach.on && (ringT += d) >= .3) { ringT = 0; shots.push(snapshot()); if (shots.length > 2) shots.shift() }
  } else { acc = 0; if (st === 'home') { scroll += d * 60; pscroll = scroll } if (st === 'over') skyT = 0 }
  sky += (skyT - sky) * Math.min(1, d * 2.2); if (sky < .002 && skyT === 0) sky = 0;
  const scr = app.dataset.s; if (scr !== 'board' && scr !== 'island' && scr !== 'race') draw(acc / STEP);
  coachTick(); if (score !== hl) { hl = score; header() }
}

/* ---------- input ---------- */
const wp = e => ({ x: e.clientX * (cv.width / innerWidth) / S, y: e.clientY * (cv.height / innerHeight) / S });
function dragTo(p) { const h = curSpr().h; D.x = D.px = Math.max(2, Math.min(vw * .7, p.x - 18)); D.dy = D.pdy = Math.max(0, Math.min(gy - h - vh * .12, gy - p.y - h / 2)); D.vy = 0 }
let tp = null;
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); Au.au(); if (st === 'over' || st === 'pause' || app.dataset.p || app.dataset.s) return; const p = wp(e);
  if (st === 'home') go();
  const s = curSpr(), top = gy - s.h - D.dy;
  if (p.x > D.x - 10 && p.x < D.x + s.w + 10 && p.y > top - 10 && p.y < top + s.h + 10) { D.drag = 1; D.pid = e.pointerId; try { cv.setPointerCapture(e.pointerId) } catch (_) { } dragTo(p); return }
  if (p.y > gy) { tp = { id: e.pointerId, y: e.clientY }; D.duck = 1 } else jump();
});
cv.addEventListener('pointermove', e => { if (D.drag && e.pointerId === D.pid) dragTo(wp(e)); else if (tp && tp.id === e.pointerId && !tp.f && tp.y - e.clientY > 30) { tp.f = 1; D.duck = 0; jump() } });
const up = e => { if (D.drag && e.pointerId === D.pid) { D.drag = 0; D.pid = -1; D.vy = 0 } if (tp && tp.id === e.pointerId) { D.duck = 0; tp = null } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
addEventListener('contextmenu', e => { if (!/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) e.preventDefault() });
addEventListener('keydown', e => {
  const k = e.code; if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) || app.dataset.p || app.dataset.s) return;
  if (k === 'Space' || k === 'ArrowUp' || k === 'KeyW' || k === 'Enter') { if (e.target.tagName === 'BUTTON' && k !== 'ArrowUp' && k !== 'KeyW') return; e.preventDefault(); if (e.repeat) return; Au.au(); if (st === 'home' || st === 'over') { go(); jump() } else if (st === 'pause') resume(); else jump() }
  else if (k === 'ArrowDown' || k === 'KeyS') { e.preventDefault(); D.duck = 1 }
});
addEventListener('keyup', e => { if (e.code === 'ArrowDown' || e.code === 'KeyS') D.duck = 0 });

/* ---------- you are out: the tilted photo, replay and one share button ---------- */
let photos = [], photo = 0;
function drawOver() {
  const short = Math.min(innerWidth, innerHeight);
  ptx($('#gt'), 'GAME OVER', Math.max(2, Math.floor(Math.min(short * .72, 300) / 55)), '#3d3d3a', 0, 1);
  const NW = 37, NH = 25, kd = KD(Math.max(2, Math.floor(Math.min(short * .44, 190) / NW))), r = $('#ri'), g = (r.width = NW * kd, r.height = NH * kd, r.getContext('2d'));
  r.style.width = NW * kd / DPR() + 'px'; r.style.height = NH * kd / DPR() + 'px';
  const cut = (x, y, w2, h2, u) => { const ex = Math.min(x, w2 - 1 - x), ey = Math.min(y, h2 - 1 - y); return ex < u && ey < u && ex + ey < u };
  for (let y = 0; y < NH; y++) for (let x = 0; x < NW; x++) if (!cut(x, y, NW, NH, 3)) { g.fillStyle = '#141413'; g.fillRect(x * kd, y * kd, kd, kd) }
  for (let y = 1; y < NH - 1; y++) for (let x = 1; x < NW - 1; x++) if (!cut(x - 1, y - 1, NW - 2, NH - 2, 2)) { g.fillStyle = y > NH - 5 ? '#5f646b' : y === 1 ? '#c3c8ce' : '#8c9299'; g.fillRect(x * kd, y * kd, kd, kd) }
  ring(g, 19, kd, Math.floor((NW - 19) / 2) * kd, Math.floor((NH - 19) / 2) * kd, '#fff');
  showPhoto();
}
function showPhoto() {
  if (!photos.length) { $('#pol').hidden = true; return } $('#pol').hidden = false;
  const s = photos[photo], el = $('#shot'), lan = innerWidth > innerHeight, cssW = Math.round(lan ? Math.min(innerWidth * .42, innerHeight * .82, 420) : Math.min(innerWidth * .76, innerHeight * .46, 360)), cssH = Math.round(cssW * .75), d = Math.min(devicePixelRatio || 1, 3);
  const pic = photoOf(s, Math.round(cssW * d), Math.round(cssH * d), 165), g = (el.width = pic.width, el.height = pic.height, el.getContext('2d'));
  el.style.width = cssW + 'px'; el.style.height = cssH + 'px'; g.drawImage(pic, 0, 0);
  ptf(g, pad(s.sc), el.width - Math.round(10 * d), Math.round(10 * d), Math.max(2, Math.round(el.width / 110)));
  if (window.DinoShare) window.DinoShare.prepare(s);
}
const ptf = (g, t, right, y, k) => PX.pdraw(g, t, right, y, k, '#141413', 'r');
/* a swipe on the photo shows the moment just before */
const pol = $('#pol'); let sw = null;
pol.addEventListener('pointerdown', e => { sw = { x: e.clientX, id: e.pointerId }; try { pol.setPointerCapture(e.pointerId) } catch (_) { } });
pol.addEventListener('pointerup', e => { if (!sw || e.pointerId !== sw.id) return; const dx = e.clientX - sw.x; sw = null; if (Math.abs(dx) < 34 || photos.length < 2) return; photo = (photo + (dx > 0 ? -1 : 1) + photos.length) % photos.length; pol.classList.remove('sl'); void pol.offsetWidth; pol.classList.add('sl'); showPhoto() });
pol.addEventListener('pointercancel', () => { sw = null });

let tT = 0;
function toast(m) { const e = $('#toast'); ptx(e, m, 1.5, '#1d5bd6', 0); e.classList.add('on'); clearTimeout(tT); tT = setTimeout(() => e.classList.remove('on'), 2400) }

/* ---------- fly coach ---------- */
const coach = { on: 0, stage: 0, t: 0, s: 0, off: -9 };
const fcEl = $('#fc'), fmEl = $('#fm'), FM = ['HOLD THE DINO', 'NOW DRAG UP', 'NICE! DONE'];
const cheer = () => { try { if (FX) FX.cheer(P, { first: 1, save: prefs }) } catch (e) { } };
function coachMsg(i) { coach.stage = i; ptx(fmEl, FM[i], 2, '#141413', 0) }
function coachStart() { coachStop(); P.runs = (P.runs | 0) + 1; prefs(); if (!P.fd && P.runs >= 2 && (P.cs | 0) < 4) { P.cs = (P.cs | 0) + 1; prefs(); coach.on = 1; coach.s = clk; coachMsg(0); fcEl.classList.add('on') } }
function coachStop() { if (!coach.on) return; coach.on = 0; coach.off = clk; fcEl.classList.remove('on') }
$('#fx').onclick = coachStop;
/* the lesson, in pixels on the white game canvas: a ring presses the dino, a ghost dino rises (hold, then drag up); once the finger is on the dino, arrows flow upwards */
function coachDraw(C) {
  const p = curSpr(), w = p.w, h = p.h, mx = gy - h - vh * .12, h0 = Math.min(64, mx * .62), H = Math.round(h0 + .72 * (mx - h0)), R = Math.round(Math.max(w, h) * .62), OR = '#ff8a1e', ez = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x) },
    circle = (x, y, r, a) => { if (a <= .01) return; C.globalAlpha = a; C.fillStyle = OR; const q = Math.ceil(r) + 1, X = Math.round(x), Y = Math.round(y); for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const d = Math.hypot(i, j); if (d > r - .8 && d < r + .7) C.fillRect(X + i, Y + j, 1, 1) } },
    dot = (x, y, r, a) => { if (a <= .01) return; C.globalAlpha = a; C.fillStyle = OR; const q = Math.ceil(r), X = Math.round(x), Y = Math.round(y); for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) if (Math.hypot(i, j) <= r) C.fillRect(X + i, Y + j, 1, 1) };
  const cx0 = D.x + w / 2, top = gy - D.dy - h;
  if (coach.stage === 0 && !D.drag) {
    const T = (clk - coach.s) % 3.4, ap = ez(T / .5) * (1 - ez((T - 2.7) / .5)), pl = T > .5 && T < 1.3 ? .14 * Math.sin((T - .5) / .8 * Math.PI) : 0, up2 = ez((T - 1.3) / 1.2) * H, cy0 = gy - D.dy - h / 2 - up2;
    if (T > 1.3) { const g0 = dspr({ duck: 0, dy: 1, time: 0 }); C.globalAlpha = .4 * ap; C.drawImage(g0.c, Math.round(D.x), Math.round(gy - g0.h - D.dy - up2)); C.fillStyle = OR; C.globalAlpha = .55 * ap; for (let y = cy0 + h / 2 + 6; y < gy - D.dy - h / 2 - 2; y += 8) C.fillRect(Math.round(cx0) - 1, Math.round(y), 2, 2) }
    circle(cx0, cy0, R * (1 - pl), ap); if (T > .5) dot(cx0, cy0, 3, ap * .95);
  } else if (coach.stage < 2) {
    circle(cx0, gy - D.dy - h / 2, R * (1 + .06 * Math.sin(clk * 5)), 1); dot(cx0, gy - D.dy - h / 2, 3, 1);
    for (let i = 0; i < 3; i++) { const q = (clk * .9 + i / 3) % 1; C.globalAlpha = Math.sin(Math.PI * q) * .95; idraw(C, 'chevup', Math.round(cx0 - 9), Math.round(top - 14 - q * H * .55), 2, OR) }
  }
  C.globalAlpha = 1;
}
let lastBank = 0;
function coachTick() {
  if (st === 'run' && clk - lastBank > 5) { lastBank = clk; bank() }
  if (D.drag && sky > .5 && !P.fd) { P.fd = 1; prefs() }
  if (!coach.on) return; if (st === 'home' || st === 'over') { coachStop(); return } if (st !== 'run') return;
  if (coach.stage === 0 && D.drag) coachMsg(1); else if (coach.stage === 1 && !D.drag) { coachMsg(0); coach.s = clk }
  if (coach.stage === 1 && D.drag && sky > .45) { coachMsg(2); coach.t = clk; P.fd = 1; prefs(); cheer() }
  if (coach.stage === 2 && ((clk - coach.t > 1.8 && !(FX && FX.busy && FX.busy())) || clk - coach.t > 9)) coachStop();
}

/* ---------- buttons on the pause and game-over screens ---------- */
$('#play').onclick = resume; $('#retry').onclick = () => go(); $('#phome').onclick = toHome; $('#ox').onclick = toHome;
$('#osh').onclick = () => { if (window.DinoShare) window.DinoShare.share() };

/* ---------- lifecycle ---------- */
let ori = innerWidth >= innerHeight;
function onSize() { size(); hl = -2; const o = innerWidth >= innerHeight; if (o !== ori) { ori = o; if (P.rot && st === 'run') { pause(); Au.vib(70) } } if (st === 'over') drawOver(); draw(0) }
addEventListener('resize', onSize); addEventListener('orientationchange', () => setTimeout(onSize, 150));
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); save() } });
addEventListener('pagehide', () => { pause(); save() });
setInterval(() => { if (st === 'run') save() }, 2500);
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => { });

window.DinoGame = {
  get state() { return st }, P, prefs, go, pause, resume, toHome, bank, toast, paint, photoOf, tint, guard, pad, THM, snapshot,
  start() { size(); restore(); if (st === 'home') set('home'); requestAnimationFrame(frame) }
};
})();
