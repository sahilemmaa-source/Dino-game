'use strict';
/* DinoPanels: the two bottom sheets - Settings and How to play (with live demos drawn by the game's own painter). */
(() => {
const PX = window.DinoPix, { pdraw, idraw, pixAll, IC } = PX, G = window.DinoGame, UI = window.DinoUI, Core = window.DinoCore, { SPR, HX, GRAV, JV } = Core;
const $ = s => document.querySelector(s), app = $('#app'), SH = { set: $('#set'), help: $('#help') }, hb = $('#hb');
const wide = () => innerWidth > innerHeight * 1.1;
const SNAPS = { set: (H, F) => wide() ? [H * .7, F] : [Math.min(Math.max(H * .38, 280), H * .56), F], help: (H, F) => wide() ? [H * .72, F] : [H * .64, F] };
const SHT = {}; for (const id in SH) SHT[id] = UI.sheet(SH[id], { snaps: SNAPS[id], onclose: () => closeP() });
UI.scrim(app, $('#scrim'));
const BARS = [UI.scrollbar(hb, SH.help), UI.scrollbar($('#set .bd'), SH.set)];
function openP(id) { G.pause(); pixAll(); app.dataset.p = id; SHT[id].open(0); setTimeout(() => BARS.forEach(b => b.flash()), 420); if (id === 'set') sync(); if (id === 'help') startDemos() }
function closeP() { const id = app.dataset.p; app.dataset.p = ''; if (SHT[id]) SHT[id].close() }
Object.values(SH).forEach(s => { s.querySelector('.x').onclick = closeP });
$('#scrim').addEventListener('pointerdown', closeP);

/* ---------- settings ---------- */
function sync() {
  document.querySelectorAll('#th button').forEach((b, i) => b.classList.toggle('on', i === (G.P.th | 0)));
  const r = $('#rot'); r.classList.toggle('on', !!G.P.rot); r.setAttribute('aria-checked', !!G.P.rot);
}
$('#rot').onclick = () => { G.P.rot = G.P.rot ? 0 : 1; G.prefs(); try { if (G.P.rot) screen.orientation.unlock(); else screen.orientation.lock(screen.orientation.type).catch(() => { }) } catch (e) { } sync() };
document.querySelectorAll('#th button').forEach((b, i) => { b.onclick = () => { G.P.th = i; G.prefs(); G.tint(); sync() } });

/* ---------- how to play: each demo is a pure function of its own clock; hold it to pause, slide it to scrub ---------- */
const DM = [...document.querySelectorAll('.dm')], W = 230, H = 120, GY = 100, clock = DM.map(() => 1000), held = DM.map(() => 0), visible = DM.map(() => 1);
const BG = { jump: '#fff0e0', duck: '#e4f2ff', fly: '#efe6ff', share: '#e3f7ec', board: '#f3e8ff', profile: '#e8f6ff', search: '#fff0f5', settings: '#fff6d6', music: '#ffe4ee' };
const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x) };
const finger = (g, x, y, r) => { g.strokeStyle = '#ff6b6b'; g.fillStyle = 'rgba(255,107,107,.28)'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke() };
const box = (g, x, y, w, h, fill, line) => { g.fillStyle = fill; g.fillRect(x, y, w, h); if (line) { g.strokeStyle = line; g.lineWidth = 2; g.strokeRect(x, y, w, h) } };
const run = (g, t, d) => G.paint(g, Object.assign({ clk: t, time: t, scroll: 150 * t, sky: 0, wt: t * 1.3, x: HX, dy: 0, duck: 0, obs: [], home: false }, d), W, H, GY);
const DEMO = {
  jump(g, t) {
    const c = (t % 2 + 2) % 2, tj = (W + 10 - 93) / 150; let dy = 0, tap = 0;
    if (c >= tj) { const u = c - tj; dy = Math.max(0, JV * u - GRAV / 2 * u * u); tap = Math.max(0, .35 - u) }
    run(g, t, { dy, obs: [{ k: 0, v: 1, l: 0, p: 0, x: W + 10 - 150 * c }] }); if (tap > 0) finger(g, 196, 64, 8 + (.35 - tap) * 60);
  },
  duck(g, t) {
    const c = (t % 2 + 2) % 2, ox = W + 10 - 150 * c, duck = ox - (HX + 44) < 70 && ox + 36 > HX - 12 ? 1 : 0;
    run(g, t, { duck, obs: [{ k: 1, v: 0, l: 1, p: 0, x: ox }] }); if (duck) finger(g, 196, 108, 12);
  },
  fly(g, t) {
    const c = (t % 7 + 7) % 7, r = 4.8, h0 = 64 + Math.sin(r * 2.2) * 3, x0 = HX + 18 + Math.sin(r * 1.4) * 8; let dy = 0, x = HX, drag = 0;
    if (c >= 1 && c < 2.3) { drag = 1; dy = 64 * (.5 - .5 * Math.cos(Math.PI * (c - 1) / 1.3)); x = HX + (c - 1) * 14 } else if (c >= 2.3 && c < r) { drag = 1; dy = 64 + Math.sin(c * 2.2) * 3; x = HX + 18 + Math.sin(c * 1.4) * 8 } else if (c >= r) { const u = c - r; dy = Math.max(0, h0 - GRAV / 2 * u * u); x = HX + (x0 - HX) * Math.exp(-3 * u) }
    const sky = c < 1 ? 0 : c < 2.4 ? smooth((c - 1) / 1.4) : c < r ? 1 : c < 5.8 ? 1 - smooth((c - r) / 1) : 0;
    run(g, t, { dy, x, sky }); if (drag) finger(g, x + 16, GY - dy - 18, 13);
  },
  share(g, t) {
    const q = (t % 4) / 4, up = smooth(q / .18);
    g.save(); g.translate(115, 52); g.rotate(-.09 * up); g.scale(.6 + .4 * up, .6 + .4 * up); box(g, -56, -40, 112, 80, '#fff', '#141413'); box(g, -50, -34, 100, 60, '#d9ecff');
    g.fillStyle = '#141413'; g.fillRect(-50, 18, 100, 1); g.drawImage(SPR.dino[0].c, -34, -14, 32, 36); g.drawImage(SPR.cac[1].c, 14, -18); pdraw(g, '00420', 44, -30, 1.4, '#141413', 'r'); g.restore();
    if (q > .45) { g.globalAlpha = smooth((q - .45) / .15); box(g, 98, 97, 34, 20, '#8c9299', '#141413'); idraw(g, 'shr', 150, 98, 2, '#1d4fb8'); g.globalAlpha = 1 }
    if (q > .7 && q < .85) finger(g, 159, 107, 6 + (q - .7) * 40);
  },
  board(g, t) {
    box(g, 40, 6, 150, 18, '#fff', '#141413'); ['#5f28f1', '#e0407a', '#f08a00', '#138a7a', '#1e78d6'].forEach((c, i) => box(g, 82 + i * 16, 12, 12, 6, c)); box(g, 47, 10, 11, 10, '#e0407a');
    const B = [['#ffe27a', '#d9a40a'], ['#dde3ec', '#8e99ab'], ['#f0d6bb', '#bf8f5f']];
    B.forEach((b, r) => { const y = 32 + r * 28; box(g, 30, y, 170, 22, b[0], b[1]); g.fillStyle = b[1]; g.fillRect(36, y + 4, 14, 14); pdraw(g, String(r + 1), 40, y + 8, 1.6, '#fff'); g.fillStyle = '#fff'; g.beginPath(); g.arc(66, y + 11, 7, 0, 7); g.fill(); g.strokeStyle = '#141413'; g.lineWidth = 1.4; g.stroke(); g.fillStyle = '#9d9d96'; g.fillRect(80, y + 8, 48, 6); pdraw(g, String([4210, 3580, 2950][r] + Math.floor((t % 20) * (9 - r * 2))), 192, y + 7, 1.8, '#141413', 'r'); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(((t * 60 + r * 50) % 220) + 10, y, 9, 22) });
  },
  profile(g, t) {
    const q = (t % 5) / 5; box(g, 24, 30, 182, 60, '#fff', '#141413'); g.save(); g.beginPath(); g.arc(58, 60, 22, 0, 7); g.clip(); box(g, 36, 38, 44, 44, '#d9ecff'); const dx = q < .3 ? Math.sin(q * 20) * 6 : 0; g.drawImage(SPR.dino[0].c, 42 + dx, 42, 32, 36); g.restore(); g.strokeStyle = '#141413'; g.lineWidth = 2.4; g.beginPath(); g.arc(58, 60, 22, 0, 7); g.stroke();
    const name = '@PLAYER1', n = Math.max(0, Math.min(name.length, Math.floor((q - .3) * 2.4 * name.length))); box(g, 88, 50, 80, 20, '#fff', '#5f28f1'); pdraw(g, q < .3 ? name : name.slice(0, n), 93, 55, 1.8, '#141413'); box(g, 174, 48, 24, 24, '#fff6d6', '#141413'); idraw(g, q > .75 ? 'ok' : 'pen', 177, 51, 2, q > .75 ? '#1f7a45' : '#141413'); if (q < .3) finger(g, 58 + dx, 60, 9);
  },
  search(g, t) {
    const q = (t % 5) / 5, name = '@REX', n = Math.max(0, Math.min(name.length, Math.floor(q * 3 * name.length))); box(g, 46, 10, 160, 22, '#fff', '#141413'); box(g, 16, 10, 22, 22, '#ebe3ff', '#141413'); idraw(g, 'mail', 20, 16, 1.1, '#141413'); idraw(g, 'search', 52, 15, 1, '#8a8a85'); pdraw(g, name.slice(0, n), 70, 17, 1.8, '#141413');
    if (q > .34) { box(g, 16, 44, 190, 30, '#fff', '#d8d8d2'); g.drawImage(SPR.dino[0].c, 22, 47, 22, 25); pdraw(g, '@REXY', 52, 55, 2, '#141413'); box(g, 172, 48, 26, 22, '#fff', '#141413'); idraw(g, q > .66 ? 'sent' : 'addf', q > .66 ? 176 : 175, q > .66 ? 52 : 51, q > .66 ? 2 : 1.5, q > .66 ? '#8a8a85' : '#5f28f1'); if (q > .58 && q < .72) finger(g, 185, 59, 5 + (q - .58) * 60) }
  },
  settings(g, t) {
    const on = Math.floor(t / 2) % 2 === 0; box(g, 88, 22, 54, 26, on ? '#c5efd3' : '#f7c9c9', on ? '#4fb26f' : '#e06666'); box(g, on ? 119 : 93, 27, 18, 16, on ? '#4fb26f' : '#e06666');
    const hl = Math.floor(t * 1.2) % 6; G.THM.forEach((T, i) => { const x = 20 + i * 33; box(g, x, 72, 26, 12, 'rgb(' + T[0] + ')'); box(g, x, 84, 26, 10, 'rgb(' + T[1] + ')'); box(g, x, 94, 26, 8, 'rgb(' + T[2] + ')'); if (i === hl) { g.strokeStyle = '#141413'; g.lineWidth = 2; g.strokeRect(x - 2, 70, 30, 34) } });
  },
  music(g, t) {
    const dy = 26 + 40 * (.5 - .5 * Math.cos(t * .9)), sky = Math.max(0, Math.min(1, (dy - 26) / 30)); run(g, t, { x: 50, dy, sky, wt: t * 1.4 });
    for (let i = 0; i < 3; i++) { const q = (t * .45 + i / 3) % 1; g.globalAlpha = Math.sin(q * Math.PI); idraw(g, 'note', 150 + i * 24, 92 - q * 84, 2, '#141413') } g.globalAlpha = 1;
  }
};
/* ---------- the list scrolls by itself, waits while you touch it, and starts over from the top ---------- */
let auto = 1, pos = 0, idle = 0, atEnd = 0, on = 0, lastT = 0;
function scroll(dt, now) {
  const m = hb.scrollHeight - hb.clientHeight; if (m <= 2) return;
  if (!auto) { if (now - idle > 3000) { auto = 1; pos = hb.scrollTop } return }
  if (pos >= m - .5) { if (!atEnd) atEnd = now; else if (now - atEnd > 2500) { atEnd = 0; auto = 0; idle = now - 2100; hb.scrollTo({ top: 0, behavior: 'smooth' }) } return }
  pos = Math.min(m, pos + 46 * dt); hb.scrollTop = pos;
}
['pointerdown', 'pointerup', 'wheel', 'touchstart', 'touchend'].forEach(n => hb.addEventListener(n, () => { auto = 0; atEnd = 0; idle = performance.now() }, { passive: true }));
function loop(now) {
  if (app.dataset.p !== 'help') { on = 0; return } requestAnimationFrame(loop);
  const dt = Math.min(.05, (now - (lastT || now)) / 1000); lastT = now; scroll(dt, now);
  DM.forEach((c, i) => {
    if (!held[i]) clock[i] += dt; if (!visible[i]) return;
    const name = c.dataset.d, g = c.getContext('2d'), k = c.width / W; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = BG[name] || '#fff'; g.fillRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, 0, 0); g.imageSmoothingEnabled = false;
    if (DEMO[name]) DEMO[name](g, clock[i]);
  });
}
function startDemos() { auto = 1; pos = 0; atEnd = 0; hb.scrollTop = 0; lastT = 0; if (!on) { on = 1; requestAnimationFrame(loop) } }
if (window.IntersectionObserver) { const io = new IntersectionObserver(es => es.forEach(e => { visible[DM.indexOf(e.target)] = e.isIntersecting ? 1 : 0 }), { root: hb }); DM.forEach(c => io.observe(c)) }
DM.forEach((c, i) => {
  let p = null; const end = e => { if (p && (!e || e.pointerId === p.id)) { p = null; held[i] = 0 } };
  c.addEventListener('pointerdown', e => { p = { id: e.pointerId, x: e.clientX, t: clock[i] }; held[i] = 1; try { c.setPointerCapture(e.pointerId) } catch (_) { } });
  c.addEventListener('pointermove', e => { if (p && e.pointerId === p.id) clock[i] = p.t - (e.clientX - p.x) / Math.max(1, c.getBoundingClientRect().width) * 2.4 });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => c.addEventListener(n, end));
});
window.DinoPanels = { open: openP, close: closeP, demos: DEMO, canvases: DM };
})();
