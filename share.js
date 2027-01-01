'use strict';
/* DinoShare: the pictures that leave the game and the one system share that sends them.
   After a crash two pictures are made at once - upright 9:16 and wide 16:9 - so a tap shares both together with the link. */
(() => {
const PX = window.DinoPix, NET = window.DinoNet;
const link = () => { try { const c = document.querySelector('link[rel=canonical]'); if (c && /^https?:/.test(c.href)) return c.href; if (window.DINO_PUBLIC_URL) return String(window.DINO_PUBLIC_URL); if (/^https?:$/.test(location.protocol)) return location.origin + location.pathname } catch (e) { } return '' };
const shortLink = () => link().replace(/^https?:\/\//, '').replace(/index\.html$/, '').replace(/\/$/, '');
const mk = (W, H) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g] };
const fit = (t, w, k) => Math.max(1, Math.min(k, Math.floor(w / Math.max(1, t.length * 6 - 1))));
/* a white label with a dark rim, so text stays readable over any sky */
function plate(g, x, y, w, h) { g.fillStyle = '#141413'; g.fillRect(x + 6, y, w - 12, h); g.fillRect(x, y + 6, w, h - 12); g.fillStyle = '#fff'; g.fillRect(x + 12, y + 6, w - 24, h - 12); g.fillRect(x + 6, y + 12, w - 12, h - 24) }
function story(s, W, H) {
  const tall = H > W, [c, g] = mk(W, H);
  g.drawImage(window.DinoGame.photoOf(s, W, H, tall ? 176 : 330), 0, 0);
  const score = window.DinoGame.pad(s.sc | 0), ks = tall ? 24 : 18, kt = tall ? 10 : 8;
  PX.pdraw(g, 'DINO RUN', W / 2, tall ? H * .055 : H * .06, kt, '#141413', 'c');
  PX.pdraw(g, score, W / 2, tall ? H * .11 : H * .16, ks, '#141413', 'c');
  const name = NET.me.name, T = shortLink(), fh = tall ? 190 : 132;
  plate(g, 40, H - fh - 40, W - 80, fh);
  PX.pdraw(g, name, W / 2, H - fh - 40 + (tall ? 34 : 24), fit(name, W - 200, tall ? 9 : 7), '#141413', 'c');
  if (T) PX.pdraw(g, T, W / 2, H - (tall ? 96 : 76), fit(T, W - 200, tall ? 6 : 5), '#6b6b66', 'c');
  return c;
}
/* the leaderboard card: top three plates and this player's place */
function boardCard(top, mine, rank) {
  const W = 1080, H = 1920, [c, g] = mk(W, H), FX = window.DinoFX, SP = window.DinoCore.SPR.dino[0];
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#d9ecff'; g.fillRect(0, 0, W, 640);
  PX.pdraw(g, 'DINO RUN', W / 2, 84, 16, '#141413', 'c');
  const s = Math.max(1, Math.floor(320 / SP.w)); if (SP.c) g.drawImage(SP.c, Math.round((W - SP.w * s) / 2), 560 - SP.h * s, SP.w * s, SP.h * s);
  g.fillStyle = '#141413'; g.fillRect(90, 560, W - 180, 10);
  const tt = String(mine.total | 0), rk = String(rank || 1), k1 = Math.min(fit(tt, 640, 20), fit(rk, 250, 20));
  PX.pdraw(g, rk, 90, 700, k1, '#5f28f1'); PX.pdraw(g, tt, W - 90, 700, k1, '#141413', 'r'); PX.pdraw(g, mine.name, W / 2, 860, fit(mine.name, 940, 9), '#4a4a46', 'c');
  const KIND = ['gold', 'silver', 'wood'], INK = ['#4a2e00', '#222a36', '#fff0d6'], x0 = 90, w = W - 180;
  top.slice(0, 3).forEach((r, i) => {
    const y = 1000 + i * 210, h = 180, sc = String(r.total | 0), ks = fit(sc, 330, 10), kn = fit(r.name, Math.max(60, w - 220 - (sc.length * 6 - 1) * ks - 40), 10);
    g.save(); g.beginPath(); g.rect(x0, y, w, h); g.clip();
    try { const pl = FX.plate(KIND[i], 52, 40, [17, 29, 43][i]); for (let x = x0; x < x0 + w; x += 260) g.drawImage(pl, x, y - 10, 260, 200) } catch (e) { g.fillStyle = ['#e9b92a', '#cdd5e1', '#aa7740'][i]; g.fillRect(x0, y, w, h) }
    g.restore(); g.strokeStyle = '#141413'; g.lineWidth = 10; g.strokeRect(x0 + 5, y + 5, w - 10, h - 10); if (r.me) g.strokeRect(x0 - 14, y - 14, w + 28, h + 28);
    PX.pdraw(g, String(i + 1), x0 + 44, y + 60, 12, INK[i]); PX.pdraw(g, r.name, x0 + 150, y + Math.round((h - 5 * kn) / 2), kn, INK[i]); PX.pdraw(g, sc, x0 + w - 44, y + Math.round((h - 5 * ks) / 2), ks, INK[i], 'r');
  });
  const T = shortLink(); if (T) PX.pdraw(g, T, W / 2, H - 96, fit(T, 960, 8), '#6b6b66', 'c');
  return c;
}
function toFile(c, name) {
  return new Promise(res => { try { c.toBlob(b => res(b ? new File([b], name, { type: 'image/png' }) : null), 'image/png') } catch (e) { res(null) } });
}
function toFileNow(c, name) {
  try { const d = atob(c.toDataURL('image/png').split(',')[1]), u = new Uint8Array(d.length); for (let i = 0; i < d.length; i++) u[i] = d.charCodeAt(i); return new File([u], name, { type: 'image/png' }) } catch (e) { return null }
}
function save(files) { for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) } }
async function system(files, message) {
  const url = link(), text = message + (url ? '\n' + url : ''), n = navigator;
  try {
    if (n.share) {
      for (const set of [files, files.slice(0, 1)]) if (set.length && n.canShare && n.canShare({ files: set })) { await n.share({ files: set, text, title: 'Dino Run' }); return }
      await n.share(url ? { text: message, url, title: 'Dino Run' } : { text: message, title: 'Dino Run' }); return;
    }
  } catch (e) { if (e && e.name === 'AbortError') return }
  save(files); try { await n.clipboard.writeText(text) } catch (e) { }
  window.DinoGame.toast('SAVED');
}
let shot = null, files = null, made = 0, board = null;
const NAMES = ['dino-run-9x16.png', 'dino-run-16x9.png'], SIZES = [[1080, 1920], [1920, 1080]];
window.DinoShare = {
  link,
  /* called when the photo on the game-over screen changes: the two pictures are made in the background */
  prepare(s) {
    shot = s; files = null; const my = ++made;
    setTimeout(async () => { if (my !== made) return; const out = await Promise.all(SIZES.map(([w, h], i) => toFile(story(s, w, h), NAMES[i]))); if (my === made) files = out.filter(Boolean) }, 120);
  },
  share() {
    if (!shot) return;
    const f = files || SIZES.map(([w, h], i) => toFileNow(story(shot, w, h), NAMES[i])).filter(Boolean);
    system(f, 'Dino Run ' + window.DinoGame.pad(shot.sc | 0));
  },
  prepareBoard(top, mine, rank) {
    const my = {}; board = my;
    setTimeout(async () => { if (board !== my) return; const f = await toFile(boardCard(top, mine, rank), 'dino-run-leaderboard.png'); if (board === my) { my.f = f; my.total = mine.total } }, 200);
    my.args = [top, mine, rank];
  },
  shareBoard() {
    if (!board) return; const f = board.f || toFileNow(boardCard(...board.args), 'dino-run-leaderboard.png');
    system(f ? [f] : [], 'Dino Run ' + (board.args[1].total | 0));
  }
};
})();
