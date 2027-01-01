'use strict';
/* DinoSocial: find players by name, send friend requests and answer the ones in your mailbox. The game stays visible behind,
   softly blurred; a tap on the empty part starts running. */
(() => {
const PX = window.DinoPix, { ptf, ic, KD, DPR, pdraw } = PX, NET = window.DinoNet;
const $ = s => document.querySelector(s), app = $('#app');
const sr = $('#sr'), list = $('#srl'), inp = $('#sq'), qc = $('#sqc'), mbx = $('#mbx');
let open = 0, mode = 'find', seq = 0, tm = 0, blink = 0, blinkT = 0, friends = [], pending = 0, pollT = 0;
const clean = s => String(s).toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 13);

/* the search bar draws what you type in the game's own pixel letters, with a blinking block cursor */
function drawQuery() {
  const box = qc.parentElement, d = DPR(); qc.width = Math.round(box.clientWidth * d); qc.height = Math.round(box.clientHeight * d);
  const g = qc.getContext('2d'), k = KD(2.5), cw = 6 * k, y = Math.round((qc.height - 5 * k) / 2), max = Math.max(1, Math.floor(qc.width / cw) - 1),
    v = inp.value, pos = inp.selectionStart === null ? v.length : inp.selectionStart, from = Math.max(0, pos - max);
  if (v) pdraw(g, v.slice(from, from + max + 1), 0, y, k, '#141413'); else pdraw(g, '@', 2 * k, y, k, '#b7b7b0');
  if (document.activeElement === inp && blink) { g.fillStyle = '#5f28f1'; g.fillRect(Math.max(0, (pos - from) * cw - k), y - k, Math.max(1, k), 7 * k) }
}
function badge(n) { pending = n | 0; app.classList.toggle('mail', pending > 0) }

/* one row: picture, name and what you can do with this player */
function actionButton(icon, color, label, cls) {
  const b = document.createElement('button'); b.className = 'act ' + (cls || ''); b.setAttribute('aria-label', label);
  const c = document.createElement('canvas'); ic(c, icon, 2.4, color); b.append(c); return b;
}
function personRow(p, kind) {
  const d = document.createElement('div'); d.className = 'lrw pr';
  const av = document.createElement('div'); av.className = 'av'; window.DinoBoard.avatar(av, p);
  const nm = document.createElement('canvas'); ptf(nm, p.name, 2, '#141413', Math.max(70, Math.min(440, innerWidth - 44) - (kind === 'inbox' ? 180 : 130)));
  const acts = document.createElement('div'); acts.className = 'acts';
  d.append(av, nm, acts);
  if (kind === 'inbox') {
    const yes = actionButton('ok', '#1f7a45', 'Accept', 'yes'), no = actionButton('x', '#c23b3b', 'Reject', 'no');
    const answer = async v => { yes.disabled = no.disabled = true; const s = await NET.respond(p.k, v); if (s === null) { yes.disabled = no.disabled = false; offline(); return } d.classList.add('gone'); setTimeout(() => { d.remove(); if (!list.children.length) empty() }, 260); badge(Math.max(0, pending - 1)); if (v) friends.unshift(p) };
    yes.onclick = () => answer(true); no.onclick = () => answer(false); acts.append(no, yes);
  } else {
    const set = state => {
      acts.textContent = '';
      if (state === 'friend') { const b = actionButton('friend', '#1f7a45', 'Friend', 'st'); b.disabled = true; acts.append(b) }
      else if (state === 'sent') { const b = actionButton('sent', '#8a8a85', 'Request sent', 'st'); b.disabled = true; acts.append(b) }
      else if (state === 'incoming') { const b = actionButton('ok', '#1f7a45', 'Accept', 'yes'); b.onclick = async () => { b.disabled = true; const s = await NET.respond(p.k, true); if (s === null) { b.disabled = false; offline(); return } badge(Math.max(0, pending - 1)); set('friend') }; acts.append(b) }
      else { const b = actionButton('addf', '#5f28f1', 'Send friend request', 'add'); b.onclick = async () => { set('sent'); const s = await NET.request(p.k); if (s === null) { set('none'); offline(); return } set(s); if (navigator.vibrate) window.DinoAudio.vib(12) }; acts.append(b) }
    };
    set(kind === 'friends' ? 'friend' : p.state);
  }
  return d;
}
function empty() { list.textContent = '' }
function show(rows, kind) { list.textContent = ''; rows.forEach(p => list.append(personRow(p, kind))); list.scrollTop = 0 }
let offT = 0;
function offline() { if (performance.now() - offT < 4000) return; offT = performance.now(); window.DinoGame.toast('OFFLINE') }

async function showFriends() {
  const s = ++seq; show(friends, 'friends');
  const r = await NET.friends(); if (s !== seq || !open || mode !== 'find') return;
  if (!r) { offline(); return } friends = r.friends; badge(r.inbox); show(friends, 'friends');
}
function onType() {
  const v = clean(inp.value); if (v !== inp.value) inp.value = v; drawQuery(); clearTimeout(tm);
  if (mode !== 'find') setMode('find', true);
  if (!v) { showFriends(); return }
  const s = ++seq;
  tm = setTimeout(async () => { const r = await NET.search(v); if (s !== seq || !open || mode !== 'find') return; if (r === null) { offline(); return } show(r, 'find') }, 180);
}
async function setMode(m, quiet) {
  mode = m; mbx.classList.toggle('on', m === 'inbox');
  if (quiet) return;
  if (m === 'inbox') { inp.blur(); const s = ++seq; list.textContent = ''; const r = await NET.inbox(); if (s !== seq || !open) return; if (r === null) { offline(); return } badge(r.length); show(r, 'inbox') }
  else if (clean(inp.value)) onType(); else showFriends();
}
const keyboardPad = () => { const vv = window.visualViewport; list.style.paddingBottom = (vv ? Math.max(0, innerHeight - vv.height) : 0) + 90 + 'px' };
if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { if (open) keyboardPad() });
function openS() {
  open = 1; mode = 'find'; mbx.classList.remove('on'); inp.value = ''; list.textContent = ''; keyboardPad();
  blink = 1; drawQuery(); inp.focus({ preventScroll: true });
  clearInterval(blinkT); blinkT = setInterval(() => { blink ^= 1; drawQuery() }, 500);
  NET.init().then(up => { if (!open) return; if (!up) { offline(); return } showFriends() });
}
function closeS() { open = 0; seq++; clearTimeout(tm); clearInterval(blinkT); inp.blur() }

inp.addEventListener('input', onType);
['focus', 'blur', 'keyup', 'click'].forEach(n => inp.addEventListener(n, () => { blink = 1; drawQuery() }));
inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); inp.blur() } if (e.key === 'Escape') { e.preventDefault(); window.DinoNav.close() } });
mbx.onclick = () => setMode(mode === 'inbox' ? 'find' : 'inbox');
sr.addEventListener('click', e => { if (e.target === sr || e.target === list) { window.DinoNav.close(); window.DinoGame.go() } });

/* the little dot on the mailbox: asked now and then while you are on the home screen or searching */
function poll() {
  clearTimeout(pollT); pollT = setTimeout(poll, 20000);
  if (document.hidden || (window.DinoGame.state === 'run')) return;
  NET.init().then(async up => { if (!up) return; const r = await NET.friends(); if (r) { friends = r.friends; badge(r.inbox) } });
}
window.DinoSocial = { open: openS, close: closeS, start: poll, friends: () => friends };
})();
