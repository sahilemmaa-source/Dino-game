'use strict';
/* DinoCore - the rules of the game as plain data and pure functions.
   The page uses it to draw and play; the server loads the very same file to replay every multiplayer input and decide,
   on its own, who really crashed. No DOM, no timers and no Math.random in the race code: the same seed and the same inputs
   give the same result on every machine (only + - * / and Math.sqrt, which every engine rounds identically). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DinoCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const GRAV = 945, JV = 344, STEP = 1 / 120, HX = 34;
  const LANE = [3, 26, 56], FR = [0, 1, 2, 1];

  /* ---------- bitmaps: one cell = one world unit; a mask is both the picture and the collision shape ---------- */
  const rows = (r, w) => { const h = r.length, m = new Uint8Array(w * h); r.forEach((s, j) => { for (let i = 0; i < s.length; i++) if (s[i] === '#') m[j * w + i] = 1 }); return { w, h, m } };
  const rects = (w, h, fn) => { const m = new Uint8Array(w * h); fn((x, y, a, b) => { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) if (i >= 0 && i < w && j >= 0 && j < h) m[j * w + i] = 1 }); return { w, h, m } };
  const up2 = r => r.flatMap(s => { const t = [...s].map(c => c + c).join(''); return [t, t] });
  const cells = r => rects(r[0].length * 2, r.length * 2, f => r.forEach((s, y) => { for (let x = 0; x < s.length; x++) if (s[x] === '#') f(x * 2, y * 2, 2, 2) }));
  const squash = s => { const w = 44, h = 22, m = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) m[j * w + i] = s.m[((j * s.h / h) | 0) * s.w + ((i * s.w / w) | 0)]; return { w, h, m } };

  const BODY = ['.........######.', '........##.#####', '........########', '........########', '........########', '........#####...', '#......########.', '##....######....', '###..#######....', '##############..', '############.#..', '.###########....', '..#########.....', '...#######......'];
  const LA = ['....###.##......', '....##...#......', '....#....##.....', '....##..........'], LB = ['....###.##......', '.....##.##......', '......#..##.....', '........##......'];
  const CSR = ['.....###.....', '....#####....', '....##.##....', '...###.##....', '....##.##..#.', '....##.##.###', '....##.##.###', '.#..##.##.###', '###.##.##.###', '###.#########', '###.#########', '###.##.###...', '#########....', '#########....', '...###.##....', '....##.##....', '....##.###...', '....##.##....'];
  const TRUNK = '....##.##....';
  const MINI = CSR.filter((_, i) => ![3, 6, 10, 15, 17].includes(i));
  const MID = [...CSR.slice(0, 4), TRUNK, TRUNK, TRUNK, ...CSR.slice(4)];
  const TALL = [...CSR.slice(0, 4), ...Array(7).fill(TRUNK), ...CSR.slice(4)];
  const GROUP = TALL.map((r, y) => r + '.' + (y < 7 ? '.............' : CSR[y - 7]));
  const DUO = MINI.map(r => r + '.' + r);

  const dn = legs => rows(up2(BODY.concat(legs)), 32);
  const crow = n => {
    const s = rects(36, 26, f => {
      const g = (x, y, a, b) => f(x * 2, y * 2, a * 2, b * 2);
      g(4, 5, 9, 4); g(1, 3, 4, 4); g(0, 5, 2, 1); g(13, 6, 5, 2); g(14, 8, 4, 1);
      if (n === 0) { g(6, 0, 2, 5); g(8, 1, 3, 4) } else if (n === 1) g(6, 3, 7, 2); else { g(6, 9, 2, 4); g(8, 9, 3, 3) }
    });
    for (let j = 8; j < 10; j++) for (let i = 4; i < 6; i++) s.m[j * 36 + i] = 0;
    return s;
  };

  /* cactus variants, smallest first: 0 mini, 1 small, 2 middle, 3 tall, 4 tall + small group, 5 two minis */
  const SPR = {
    dino: [dn(LA), dn(LB)],
    duck: [squash(dn(LA)), squash(dn(LB))],
    cac: [cells(MINI), cells(CSR), cells(MID), cells(TALL), cells(GROUP), cells(DUO)],
    crow: [crow(0), crow(1), crow(2)]
  };

  function hit(a, ax, ay, b, bx, by) {
    const x0 = Math.max(ax, bx), x1 = Math.min(ax + a.w, bx + b.w), y0 = Math.max(ay, by), y1 = Math.min(ay + a.h, by + b.h);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (a.m[(y - ay) * a.w + x - ax] && b.m[(y - by) * b.w + x - bx]) return 1;
    return 0;
  }

  /* ---------- the course ---------- */
  /* one obstacle: k 0 = cactus (v = variant), k 1 = crow (l = lane, p = flight: 0 level, 1 swoops down, 2 climbs up) */
  function pick(r, score) {
    if (score > 200 && r() < .34) {
      const q = r(), l = q < .5 ? 1 : q < .75 ? 0 : 2, w = r();
      return { k: 1, v: 0, l, p: w < .45 ? 0 : (w < .75 || l === 0) ? 1 : 2 };
    }
    let q = r();
    if (score < 60) q *= .62;                       // the start only shows the three single, smaller cacti
    return { k: 0, v: q < .2 ? 0 : q < .42 ? 1 : q < .64 ? 2 : q < .8 ? 3 : q < .91 ? 5 : 4, l: 0, p: 0 };
  }
  const gap = (r, speed) => speed * .78 + 70 + r() * speed * .75;

  /* how high a crow's feet are above the ground while it is `ahead` units in front of the dino. A swooping or climbing crow
     always finishes its move well before it arrives (at least 0.6 s of level flight), so the player can read it */
  function crowLift(o, ahead, speed) {
    const base = LANE[o.l];
    if (!o.p) return base;
    const settle = Math.max(130, speed * .6), k = Math.max(0, Math.min(1, (ahead - settle) / 70)), e = k * k * (3 - 2 * k);
    return o.p === 1 ? base + 52 * e : base + (LANE[0] - base) * e;
  }

  /* ---------- race: one shared course and one physics for phone and server ---------- */
  const V0 = 135, ACC = 1.9, VMAX = 324, TCAP = (VMAX - V0) / ACC, DCAP = V0 * TCAP + ACC / 2 * TCAP * TCAP;
  const speedAt = t => Math.min(VMAX, V0 + ACC * t);
  const distAt = t => t <= TCAP ? V0 * t + ACC / 2 * t * t : DCAP + VMAX * (t - TCAP);
  const timeAt = d => d <= DCAP ? (Math.sqrt(V0 * V0 + 2 * ACC * d) - V0) / ACC : TCAP + (d - DCAP) / VMAX;
  const scoreAt = tick => Math.floor(distAt(Math.max(0, tick) * STEP) * .1);

  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } };

  function course(seed) {
    const r = rng(seed), list = [];
    let d = 560;                                    // a calm start: the first obstacle arrives after about four seconds
    return {
      list,
      upto(far) {
        while (d < far) { const o = pick(r, Math.floor(d * .1)); o.d = d; list.push(o); d += gap(r, speedAt(timeAt(d))) }
        return list;
      }
    };
  }

  const runner = () => ({ dy: 0, vy: 0, duck: 0, dead: -1, next: 0 });
  /* actions: 'j' jump, 'd' duck down, 'u' stand up */
  function act(rn, a) {
    if (rn.dead >= 0) return 0;
    if (a === 'j') { if (rn.dy > 0) return 0; rn.vy = JV; rn.dy = .01; return 1 }
    if (a === 'd' || a === 'u') { rn.duck = a === 'd' ? 1 : 0; return 1 }
    return 0;
  }
  const frameOf = (rn, t) => (rn.duck ? SPR.duck : SPR.dino)[rn.dy > 0 ? 0 : ((t * 11) | 0) % 2];
  const spriteOf = (o, t) => o.k ? SPR.crow[FR[((t * 10) | 0) % 4]] : SPR.cac[o.v];
  /* advance one runner to tick n; returns 1 on the tick it crashes */
  function step(rn, crs, n) {
    if (rn.dead >= 0) return 0;
    const t = n * STEP;
    if (rn.dy > 0 || rn.vy > 0) { rn.vy -= GRAV * (rn.duck ? 2.2 : 1) * STEP; rn.dy += rn.vy * STEP; if (rn.dy <= 0) { rn.dy = 0; rn.vy = 0 } }
    const dist = distAt(t), speed = speedAt(t), list = crs.upto(dist + 900), s = frameOf(rn, t), ay = Math.round(-s.h - rn.dy);
    while (rn.next < list.length && list[rn.next].d - dist < -90) rn.next++;
    for (let i = rn.next; i < list.length; i++) {
      const o = list[i], ahead = o.d - dist;
      if (ahead > 80) break;
      const b = spriteOf(o, t), by = o.k ? Math.round(-crowLift(o, ahead, speed) - b.h) : -b.h;
      if (hit(s, HX, ay, b, Math.round(HX + ahead), by)) { rn.dead = n; return 1 }
    }
    return 0;
  }

  return { GRAV, JV, STEP, HX, LANE, FR, SPR, hit, pick, gap, crowLift, speedAt, distAt, timeAt, scoreAt, rng, course, runner, act, step, frameOf, spriteOf };
});
