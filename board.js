'use strict';
/* DinoBoard: the leaderboard - every player, loaded page by page as you scroll (only the rows on screen exist in the page) -
   and the banner where this player's own photo and name are edited in place, at the very size everyone sees them. */
(() => {
const PX = window.DinoPix, { ptx, ptf, idraw, ic, KD, DPR, IC } = PX, NET = window.DinoNet, me = NET.me, FX = window.DinoFX;
const $ = s => document.querySelector(s), app = $('#app');
const ROW = 66, PITCH = 74, PAGE = 50, MIN = 50;
const lr = $('#lr'), lv = $('#lv'), ban = $('#me');
let pages = new Map(), total = 0, offline = 0, timer = 0, open = 0, gen = 0, skin = 0, rank = 1, sharedSig = '';
const live = new Map(), loading = new Set(), shown = {};

/* a round picture: the player's photo, or the first letter on their own colour */
function avatar(el, r) {
  el.textContent = ''; el.style.backgroundImage = ''; el.style.backgroundColor = '';
  const pic = r.pic && /^(data:image\/|https?:\/\/|\/api\/)/.test(r.pic) ? r.pic : '';
  if (pic) { el.style.backgroundImage = 'url("' + pic + '")'; return }
  const nm = r.name || '@?', hu = [...nm].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
  el.style.backgroundColor = 'hsl(' + (Math.abs(hu) % 360) + ',70%,82%)';
  const c = document.createElement('canvas'); ptx(c, nm.replace('@', '')[0] || '?', el.clientWidth > 50 ? 4 : 2.2, '#141413', 0); el.append(c);
}
const selfRow = () => ({ k: 'me', name: me.name, pic: me.pic, total: me.total, me: 1 });
function rowData(i) {
  if (offline) return i === 0 ? selfRow() : null;
  if (i >= total) return null;
  const p = pages.get(Math.floor(i / PAGE));
  if (!p) return 'load';
  const r = p[i % PAGE]; if (!r) return null;
  return r.me ? Object.assign({}, r, { name: me.name, pic: me.pic || r.pic, total: Math.max(r.total, me.total) }) : r;
}
/* the first three places are pixel-art gold, silver and oak plates (painted once in fx.js), with a slow light and twinkles */
function plates() {
  if (skin || !FX || !FX.plate) return; skin = 1;
  try { ['gold', 'silver', 'wood'].forEach((k, i) => lr.style.setProperty('--tx' + (i + 1), 'url(' + FX.plate(k, 52, 40, [17, 29, 43][i]).toDataURL() + ')')) } catch (e) { }
}
function star(c, k, col) { const r = IC.spk, kd = KD(k), g = (c.width = r[0].length * kd, c.height = r.length * kd, c.getContext('2d')); c.style.width = c.width / DPR() + 'px'; c.style.height = c.height / DPR() + 'px'; r.forEach((q, j) => { for (let i = 0; i < q.length; i++) if (q[i] === '#') { g.fillStyle = (i === 3 && j >= 2 && j <= 4) || (j === 3 && i >= 2 && i <= 4) ? '#fff' : col; g.fillRect(i * kd, j * kd, kd, kd) } }) }
const STARS = [[[9, 0, 2.2, 0, 2.6, '#ffe27a'], [33, 1, 1.8, .9, 3.1, '#fff0a6'], [60, 0, 2, 1.6, 2.8, '#ffe27a'], [86, 1, 2.2, .4, 3.3, '#fff0a6']], [[14, 1, 1.8, 0, 3.4, '#aeb8c8'], [47, 0, 2, 1.3, 3.8, '#cdd5e1'], [81, 1, 1.8, 2.1, 3.5, '#aeb8c8']], [[22, 0, 1.6, 0, 4.2, '#ffd9a0'], [74, 1, 1.6, 2, 4.6, '#ffd9a0']]];
function sparkle(n) {
  const f = document.createElement('div'); f.className = 'fx';
  STARS[n - 1].forEach(q => { const c = document.createElement('canvas'); c.className = 'gs'; star(c, q[2], q[5]); c.style[q[1] ? 'bottom' : 'top'] = '3px'; c.style.left = q[0] + '%'; c.style.setProperty('--dl', q[3] + 's'); c.style.setProperty('--d', q[4] + 's'); f.append(c) });
  if (n === 1) for (let i = 0; i < 9; i++) { const u = document.createElement('i'); u.className = 'gd'; u.style.left = (6 + i * 10.5) + '%'; u.style.setProperty('--dl', ((i * .67) % 3.1).toFixed(2) + 's'); u.style.setProperty('--d', (2.4 + (i % 4) * .55).toFixed(2) + 's'); u.style.setProperty('--dx', ((i % 3) - 1) * 5 + 'px'); f.append(u) }
  return f;
}
function countUp(c, from, to) {
  const t0 = performance.now(), d = Math.min(1200, 300 + Math.abs(to - from) * 4);
  const f = n => { const p = Math.min(1, (n - t0) / d); ptx(c, String(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3)))), 2, '#141413', 0); if (p < 1 && c.isConnected) requestAnimationFrame(f) };
  requestAnimationFrame(f);
}
const INK = '95,40,241';
function row(i, r) {
  const d = document.createElement('div'), top = r && r !== 'load' && i < 3, tint = r && r !== 'load' && i > 2 && i < 10;
  d.className = 'lrw' + (top ? ' r' + (i + 1) : '') + (tint ? ' tr' : '') + (r && r.me ? ' me' : '') + (!r ? ' em' : r === 'load' ? ' sk' : '');
  let rk;
  if (tint) { const a = .2 - (i - 3) * .025; d.style.setProperty('--ta', 'rgba(' + INK + ',' + a.toFixed(3) + ')'); d.style.setProperty('--tb', 'rgba(' + INK + ',' + (a + .22).toFixed(3) + ')') }
  if (top) { const pl = document.createElement('div'); pl.className = 'pl'; d.append(pl); rk = document.createElement('div'); rk.className = 'bg b' + (i + 1); const c = document.createElement('canvas'); ptx(c, String(i + 1), 2, ['#4a2e00', '#222a36', '#fff0d6'][i], 0); rk.append(c) }
  else { rk = document.createElement('canvas'); const n = String(i + 1); ptx(rk, n, n.length > 3 ? 1.5 : 2, tint ? 'rgb(' + INK + ')' : '#9aa0a8', 0) }
  const av = document.createElement('div'); av.className = 'av';
  if (r && r !== 'load') {
    avatar(av, r); const nm = document.createElement('canvas'), sc = document.createElement('canvas'), key = r.me ? 'me' : r.k;
    ptf(nm, r.name || '@guest', 2, '#141413', Math.max(70, lv.clientWidth - 128 - String(r.total).length * 12));
    const from = shown[key] === undefined ? r.total : shown[key]; shown[key] = r.total;
    if (from !== r.total) countUp(sc, from, r.total); else ptx(sc, String(r.total), 2, '#141413', 0);
    d.append(rk, av, nm, sc); if (top) d.append(sparkle(i + 1));
  } else {
    const b1 = document.createElement('div'); b1.className = 'bar'; const b2 = document.createElement('div'); b2.className = 'bar s'; d.append(rk, av, b1, b2);
  }
  return d;
}
function render() {
  if (!open) return;
  const n = Math.max(MIN, offline ? 1 : total); lv.style.height = (n * PITCH - (PITCH - ROW)) + 'px';
  const top = lr.scrollTop, first = Math.max(0, Math.floor(top / PITCH) - 4), last = Math.min(n - 1, Math.ceil((top + lr.clientHeight) / PITCH) + 4);
  for (const [i, el] of live) if (i < first || i > last) { el.remove(); live.delete(i) }
  for (let i = first; i <= last; i++) {
    const r = rowData(i); if (r === 'load') fetchPage(Math.floor(i / PAGE));
    const sig = r === 'load' ? 'L' : r ? [r.k, r.name, r.total, r.me, r.pic.length].join('|') : 'E';
    let el = live.get(i); if (el && el._sig === sig) continue;
    const ne = row(i, r); ne._sig = sig; ne.style.transform = 'translateY(' + i * PITCH + 'px)';
    if (el) el.replaceWith(ne); else lv.appendChild(ne); live.set(i, ne);
  }
}
async function fetchPage(p, again) {
  if (loading.has(p) || (!again && pages.has(p))) return; loading.add(p); const g = gen;
  const res = await NET.page(p * PAGE, PAGE); loading.delete(p);
  if (g !== gen || !open) return;
  if (!res) { if (!pages.size) { offline = 1; total = 1; render(); prepShare() } return }
  offline = 0; total = res.total; rank = res.me ? res.me.rank : total + 1; pages.set(p, res.rows); render(); if (p === 0) prepShare();
}
function prepShare() {
  const first = offline ? [selfRow()] : (pages.get(0) || []).slice(0, 3);
  const top = first.map(r => r.me ? Object.assign({}, r, { name: me.name, total: Math.max(r.total, me.total) }) : r);
  const sig = JSON.stringify([top.map(r => [r.name, r.total]), me.name, me.total, rank]); if (sig === sharedSig) return; sharedSig = sig;
  if (window.DinoShare) window.DinoShare.prepareBoard(top, { name: me.name, total: me.total }, offline ? 1 : rank);
}
function refresh() {
  if (!open) return;
  const a = Math.max(0, Math.floor(lr.scrollTop / PITCH / PAGE)), b = Math.floor((lr.scrollTop + lr.clientHeight) / PITCH / PAGE);
  NET.init().then(up => { if (!open) return; if (!up) { offline = 1; total = 1; render(); prepShare(); return } for (const p of new Set([0, a, b])) fetchPage(p, true) });
}
lr.addEventListener('scroll', () => requestAnimationFrame(render), { passive: true });
addEventListener('resize', () => { if (open) { live.forEach(e => e.remove()); live.clear(); render() } });
const renderMe = () => { avatar($('#mav'), me); ptf($('#mn'), me.name, innerWidth < 400 ? 2 : 2.5, '#141413', Math.max(90, ban.clientWidth - 170)) };
function openBoard() {
  open = 1; gen++; pages = new Map(); total = 0; offline = 0; sharedSig = ''; live.forEach(e => e.remove()); live.clear(); loading.clear(); lr.scrollTop = 0;
  plates(); PX.pixAll(); renderMe(); render();
  NET.init().then(async up => { if (!open) return; if (!up) { offline = 1; total = 1; render(); prepShare(); return } await NET.sync(); fetchPage(0, true) });
  clearInterval(timer); timer = setInterval(refresh, 4000);
}
function closeBoard() { open = 0; clearInterval(timer); if (ed) edit(0) }

/* ---------- edit in the banner: drag / pinch the photo where it is, type the name where it is ---------- */
const pcv = $('#pc'), pcx = pcv.getContext('2d'), pnEl = $('#pn'), peic = $('#peic'), NMAX = 13;
const pnc = $('#pnc'); let pnBlink = 1, pnTm = 0;
/* the name you type is drawn with the game's own pixel letters, like the search bar */
function drawName() {
  const box = pnc.parentElement, d = PX.DPR(); pnc.width = Math.max(1, Math.round(box.clientWidth * d)); pnc.height = Math.max(1, Math.round(box.clientHeight * d));
  const g = pnc.getContext('2d'), k = PX.KD(2.2), cw = 6 * k, y = Math.round((pnc.height - 5 * k) / 2), max = Math.max(1, Math.floor(pnc.width / cw)),
    v = pnEl.value, pos = pnEl.selectionStart === null ? v.length : pnEl.selectionStart, from = Math.max(0, pos - max + 1);
  if (v) PX.pdraw(g, v.slice(from, from + max), 0, y, k, '#141413');
  if (document.activeElement === pnEl && pnBlink) { g.fillStyle = '#5f28f1'; g.fillRect(Math.max(0, (pos - from) * cw - k), y - k, Math.max(1, k), 7 * k) }
}
let ed = 0, pfImg = null, pfZ = 1, pfX = 0, pfY = 0, pfDirty = 0, pfPin = null, moved = 0, redT = 0, idleT = 0; const pfP = new Map();
const nmClean = s => String(s).toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, NMAX);
const cover = z => { const b = Math.max(1 / pfImg.width, 1 / pfImg.height) * z; return [pfImg.width * b, pfImg.height * b] };
function clampPf() { const [w, h] = cover(pfZ); pfX = Math.max(1 - w, Math.min(0, pfX)); pfY = Math.max(1 - h, Math.min(0, pfY)) }
function pDraw() {
  const N = pcv.width; pcx.fillStyle = '#e9e9e4'; pcx.fillRect(0, 0, N, N);
  if (!pfImg) { const k = Math.max(2, Math.round(N / 22)); idraw(pcx, 'cam', (N - IC.cam[0].length * k) / 2, (N - IC.cam.length * k) / 2, k, '#9a9a94'); return }
  clampPf(); const [w, h] = cover(pfZ); pcx.imageSmoothingQuality = 'high'; pcx.drawImage(pfImg, pfX * N, pfY * N, w * N, h * N);
}
function pLoad(src, done, bad) {
  const im = new Image(); im.crossOrigin = 'anonymous';
  im.onload = () => { const m = Math.max(im.naturalWidth, im.naturalHeight) || 1, k = Math.min(1, 1280 / m), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); try { c.getContext('2d').drawImage(im, 0, 0, c.width, c.height) } catch (e) { if (bad) bad(); return } pfImg = c; pfZ = 1; const [w, h] = cover(1); pfX = (1 - w) / 2; pfY = (1 - h) / 2; pDraw(); if (done) done() };
  im.onerror = () => { if (bad) bad() }; im.src = src;
}
function pZoom(nz, mx, my) { nz = Math.max(1, Math.min(5, nz)); const [w0, h0] = cover(pfZ), u = (mx - pfX) / w0, v = (my - pfY) / h0; pfZ = nz; const [w, h] = cover(pfZ); pfX = mx - u * w; pfY = my - v * h; pfDirty = 1; pDraw() }
function pExport() { const N = 160, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); clampPf(); const [w, h] = cover(pfZ); g.imageSmoothingQuality = 'high'; g.drawImage(pfImg, pfX * N, pfY * N, w * N, h * N); return c.toDataURL('image/jpeg', .84) }
function red(m) { const c = $('#pr'); ptx(c, m, 1.5, '#e05555', 0); ban.classList.add('err'); clearTimeout(redT); redT = setTimeout(() => ban.classList.remove('err'), 1600) }
function edit(on) {
  ed = on; ban.classList.toggle('ed', !!on); peic.dataset.i = on ? 'ok' : 'pen'; peic.dataset.c = on ? '#1f7a45' : '#141413'; ic(peic, peic.dataset.i, 3, peic.dataset.c);
  if (!on) { pnEl.blur(); clearTimeout(idleT); clearInterval(pnTm); pfImg = null; pfP.clear(); renderMe(); return }
  pnEl.value = me.name.replace('@', '').slice(0, NMAX); pfImg = null; pfDirty = 0; pfZ = 1; pnBlink = 1; drawName(); clearInterval(pnTm); pnTm = setInterval(() => { pnBlink ^= 1; drawName() }, 500);
  const n = Math.round(pcv.getBoundingClientRect().width * Math.min(DPR(), 3)) || 216; pcv.width = pcv.height = n; pDraw();
  if (me.pic) pLoad(me.pic, () => { pfDirty = 0 });
}
const celebrate = async () => { try { if (!FX) return; const ok = await NET.celebrate(); if (ok === false) return; FX.cheer(window.DinoGame.P, { force: ok === true, save: window.DinoGame.prefs }) } catch (e) { } };
function commit() {
  const nm = nmClean(pnEl.value), old = me.name, oldPic = me.pic;
  if (nm) me.name = '@' + nm;
  if (pfImg && pfDirty) { try { me.pic = pExport() } catch (e) { } }
  const changed = me.name !== old || me.pic !== oldPic; NET.saveMe(); edit(0);
  if (changed) { NET.saveProfile().then(() => NET.push()).then(refresh); live.forEach(e => e.remove()); live.clear(); render(); prepShare(); setTimeout(celebrate, 320) }
}
$('#pe').onclick = () => { if (ed) commit(); else { edit(1) } };
$('#pcam').onclick = () => $('#pf').click();
$('#pf').onchange = e => {
  const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
  if (!/^image\//.test(f.type) || f.size > 25e6) { red('NOT ALLOWED'); return }
  const u = URL.createObjectURL(f); pLoad(u, () => { pfDirty = 1; URL.revokeObjectURL(u) }, () => { URL.revokeObjectURL(u); red('NOT ALLOWED') });
};
const box = () => pcv.getBoundingClientRect();
pcv.addEventListener('pointerdown', e => {
  e.preventDefault(); try { pcv.setPointerCapture(e.pointerId) } catch (_) { } pfP.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pfP.size === 1) moved = 0;
  if (pfP.size === 2 && pfImg) { const [a, b] = [...pfP.values()], R = box(), mx = ((a.x + b.x) / 2 - R.left) / R.width, my = ((a.y + b.y) / 2 - R.top) / R.height, [w, h] = cover(pfZ); pfPin = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: pfZ, u: (mx - pfX) / w, v: (my - pfY) / h } }
});
pcv.addEventListener('pointermove', e => {
  const p = pfP.get(e.pointerId); if (!p) return; const R = box();
  moved += Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y);
  if (!pfImg) { p.x = e.clientX; p.y = e.clientY; return }
  if (pfP.size >= 2 && pfPin) { p.x = e.clientX; p.y = e.clientY; const [a, b] = [...pfP.values()]; pfZ = Math.max(1, Math.min(5, pfPin.z * (Math.hypot(a.x - b.x, a.y - b.y) || 1) / pfPin.d)); const [w, h] = cover(pfZ); pfX = ((a.x + b.x) / 2 - R.left) / R.width - pfPin.u * w; pfY = ((a.y + b.y) / 2 - R.top) / R.height - pfPin.v * h; pfDirty = 1 }
  else { pfX += (e.clientX - p.x) / R.width; pfY += (e.clientY - p.y) / R.height; if (moved > 4) pfDirty = 1; p.x = e.clientX; p.y = e.clientY }
  pDraw();
});
const pEnd = e => { if (e.type === 'pointerup' && pfP.size === 1 && moved < 6) $('#pf').click(); pfP.delete(e.pointerId); if (pfP.size < 2) pfPin = null };
pcv.addEventListener('pointerup', pEnd); pcv.addEventListener('pointercancel', pEnd);
pcv.addEventListener('wheel', e => { if (!pfImg) return; e.preventDefault(); const R = box(); pZoom(pfZ * Math.exp(-e.deltaY * .0018), (e.clientX - R.left) / R.width, (e.clientY - R.top) / R.height) }, { passive: false });
/* the name: at most 13 of a-z 0-9 _ . - Done or Enter saves */
function idle() { clearTimeout(idleT); if (document.activeElement === pnEl && pnEl.value.length >= 6) idleT = setTimeout(() => pnEl.blur(), 5000) }
['input', 'keyup', 'focus'].forEach(n => pnEl.addEventListener(n, idle));
['input', 'keyup', 'focus', 'blur', 'click'].forEach(n => pnEl.addEventListener(n, () => { pnBlink = 1; drawName() }));
pnEl.addEventListener('input', () => { const raw = pnEl.value, cl = nmClean(raw); if (cl !== raw.toLowerCase()) red('NOT ALLOWED'); if (cl !== raw) pnEl.value = cl; drawName() });
pnEl.addEventListener('beforeinput', e => { if (e.data && !e.isComposing && pnEl.value.length >= NMAX && pnEl.selectionStart === pnEl.selectionEnd) red('NOT ALLOWED') });
pnEl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit() } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); edit(0) } });

$('#lsh').onclick = () => { if (window.DinoShare) window.DinoShare.shareBoard() };

window.DinoBoard = { open: openBoard, close: closeBoard, avatar, back: () => { if (ed) { edit(0); return true } return false }, renderMe };
})();
