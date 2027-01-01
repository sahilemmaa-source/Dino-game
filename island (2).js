'use strict';
/* DinoIsland: the Social Island screen (your friends). Also builds the full-screen frame that race.js uses. */
(() => {
const PX = window.DinoPix, NET = window.DinoNet;
function screen(id, name, title) {
  const s = document.createElement('section'); s.id = id; s.className = 'scr'; s.setAttribute('aria-label', title);
  s.innerHTML = `<div class="lh"><button class="x" aria-label="Close"><canvas class="ic" data-i="x" data-k="3"></canvas></button><canvas class="pt" data-t="${title}" data-k="3"></canvas></div><div class="bdy"></div>`;
  const css = document.createElement('style');
  css.textContent = `#app[data-s=${name}] #${id}{display:flex;flex-direction:column;z-index:30;background:#fff;color:#141413}#${id} .bdy{flex:1;overflow:auto;padding:12px;text-align:center}`;
  document.head.append(css); document.getElementById('app').append(s);
  s.querySelector('.x').onclick = () => window.DinoNav.close();
  return s.querySelector('.bdy');
}
const body = screen('isl', 'island', 'Island');
let seq = 0;
const line = text => { const p = document.createElement('p'); p.textContent = text; body.append(p) };
async function load() {
  const mine = ++seq; body.textContent = ''; line('Loading…');
  const r = await NET.friends(); if (mine !== seq) return;
  body.textContent = '';
  if (!r) line('Offline. Friends need the server.');
  else if (!r.friends.length) line('No friends yet.');
  else r.friends.forEach(p => {
    const row = document.createElement('div'), av = document.createElement('div'), nm = document.createElement('canvas');
    row.className = 'lrw pr'; av.className = 'av'; window.DinoBoard.avatar(av, p); PX.ptf(nm, p.name, 2, '#141413', 200);
    row.append(av, nm); body.append(row);
  });
  const b = document.createElement('button'); b.textContent = 'Find friends';
  b.style.cssText = 'margin-top:16px;padding:12px 24px;border:2px solid #141413;border-radius:24px;background:#fff;color:#141413;font-weight:700';
  b.onclick = () => window.DinoNav.open('search'); body.append(b);
}
window.DinoIsland = { screen };
window.DinoNav.register('island', { open() { PX.pixAll(); load() }, close() { seq++ } });
})();
