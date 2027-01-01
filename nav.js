'use strict';
/* DinoNav: the home screen's furniture (the leaderboard capsule with the daily gift, the four worlds at the bottom, gear and
   help), which screen is open, and the back button. */
(() => {
const PX = window.DinoPix, { pdraw, idraw, ic, KD, DPR, IC, pixAll } = PX, G = window.DinoGame, NET = window.DinoNet;
const $ = s => document.querySelector(s), app = $('#app'), screens = {};
let cur = '';

function open(name) {
  if (cur === name) return; if (cur) close();
  const s = screens[name]; if (!s) return;
  G.pause(); cur = name; app.dataset.s = name; s.open(); mark();
}
function close() { if (!cur) return; const s = screens[cur]; cur = ''; app.dataset.s = ''; if (s && s.close) s.close(); mark() }
function mark() { document.querySelectorAll('#nav button').forEach(b => { const on = b.dataset.go === cur; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current') }) }
const register = (name, api) => { screens[name] = api };
register('board', window.DinoBoard); register('search', window.DinoSocial);

/* ---------- the capsule: a daily gift, and the word that opens the leaderboard ---------- */
const COLS = ['#5f28f1', '#e0407a', '#f08a00', '#138a7a', '#1e78d6'];
function drawCap() {
  const t = 'LEADERBOARD', c = $('#capt'), w = $('#capb').clientWidth || 220, k = Math.max(2, Math.min(3, (w - 20) / (t.length * 6 - 1))), kd = KD(k);
  c.width = (t.length * 6 - 1) * kd; c.height = 5 * kd; c.style.width = c.width / DPR() + 'px'; c.style.height = c.height / DPR() + 'px';
  const g = c.getContext('2d'); [...t].forEach((ch, i) => pdraw(g, ch, i * 6 * kd, 0, kd, COLS[i % COLS.length]));
}
function drawGift() {
  const c = $('#gfc'), kd = KD(2.4); c.width = 13 * kd; c.height = 11 * kd; c.style.width = c.width / DPR() + 'px'; c.style.height = c.height / DPR() + 'px';
  const g = c.getContext('2d'); idraw(g, 'gbox', 0, 0, kd, '#e0407a'); idraw(g, 'grib', 0, 0, kd, '#ffb000');
}
const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
const freshGift = () => (G.P.gift | 0) !== today();
const giftMark = () => app.classList.toggle('gift', freshGift());
$('#gift').onclick = () => {
  const b = $('#gift'), FX = window.DinoFX;
  if (freshGift() && FX && !FX.busy()) { const v = FX.nextVariant(G.P); if (FX.play(v)) { G.P.gift = today(); window.DinoAudio.au(); window.DinoAudio.blip(520, 1560, .22, .06); window.DinoAudio.vib(20) } G.prefs(); giftMark() }
  else { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no') }
};
$('#capb').onclick = () => open('board');
$('#lbx').onclick = close;

/* ---------- the four worlds at the bottom ---------- */
document.querySelectorAll('#nav button').forEach(b => {
  b.onclick = () => { const s = b.dataset.go; if (cur === s) { close(); return } if (screens[s]) { open(s); return } b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump') };
});

/* ---------- settings and how-to ---------- */
$('#gear').onclick = () => window.DinoPanels.open('set');
$('#pset').onclick = () => window.DinoPanels.open('set');
const tu = $('#tut'); let ty = null;
tu.addEventListener('pointerdown', e => { ty = e.clientY });
tu.addEventListener('pointermove', e => { if (ty !== null && ty - e.clientY > 14) { ty = null; window.DinoPanels.open('help') } });
tu.addEventListener('pointerup', () => { ty = null });
tu.onclick = () => window.DinoPanels.open('help');

/* ---------- multiverse: a door that is still being built - stepping in shows the swirl between worlds ---------- */
let mvRaf = 0;
const mvc = $('#mvc');
function portal(t) {
  mvRaf = requestAnimationFrame(portal);
  const W = mvc.width, H = mvc.height, g = mvc.getContext('2d'), cx = W / 2, cy = H / 2, R = Math.hypot(cx, cy), T = t / 1000;
  g.fillStyle = '#0d0b1e'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { const q = ((i * .6180339) % 1), a = i * 2.39996 + T * (.15 + q * .3), r = ((q + T * .06 * (1 + (i % 3))) % 1) * R; g.fillStyle = i % 7 ? '#6d5cff' : '#ffffff'; g.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1) }
  const C = ['#2a1b6b', '#4527a0', '#6c3cf0', '#a34bff', '#e14fd0', '#ff8ac6', '#ffd1f0'];
  for (let k = 0; k < 7; k++) { const rad = Math.min(W, H) * (.36 - k * .044), n = 40 + k * 4, spin = T * (.5 + k * .22) * (k % 2 ? -1 : 1); g.fillStyle = C[k]; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + spin, wob = 1 + .08 * Math.sin(a * 3 + T * 3 + k); g.fillRect(Math.round(cx + Math.cos(a) * rad * wob) - 1, Math.round(cy + Math.sin(a) * rad * wob * .92) - 1, 3, 3) } }
  const d = window.DinoCore.SPR.dino[(T * 6 | 0) % 2], z = .5 + .42 * Math.sin(T * 1.3), dw = d.w * z, dh = d.h * z;
  if (d.c) { g.imageSmoothingEnabled = false; g.save(); g.translate(cx, cy); g.rotate(Math.sin(T * .8) * .6); g.filter = 'invert(1)'; g.drawImage(d.c, -dw / 2, -dh / 2, dw, dh); g.restore() }
}
register('multi', {
  open() { const k = Math.max(2, Math.round(Math.min(innerWidth, innerHeight) / 150)); mvc.width = Math.ceil(innerWidth / k); mvc.height = Math.ceil(innerHeight / k); mvRaf = requestAnimationFrame(portal) },
  close() { cancelAnimationFrame(mvRaf) }
});
mvc.addEventListener('click', close);

/* ---------- back button and Escape: step out one level at a time ---------- */
function back() {
  if (app.dataset.p) { window.DinoPanels.close(); return }
  if (cur) { const s = screens[cur]; if (s.back && s.back()) return; close(); return }
  if (G.state === 'run') G.pause(); else if (G.state === 'pause' || G.state === 'over') G.toHome();
}
try { history.replaceState({ g: 0 }, ''); history.pushState({ g: 1 }, '') } catch (e) { }
addEventListener('popstate', () => { back(); try { history.pushState({ g: 1 }, '') } catch (e) { } });
addEventListener('keydown', e => { if (e.code === 'Escape') back() });

/* ---------- start ---------- */
const paintChrome = () => { pixAll(); drawCap(); drawGift(); giftMark() };
addEventListener('resize', paintChrome);
window.DinoNav = { open, close, register, get screen() { return cur } };
G.start();
paintChrome();
window.DinoSocial.start();
})();
