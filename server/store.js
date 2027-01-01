'use strict';
/* The store: every account in memory, with a ranking and a name index kept sorted as things change, written to disk
   atomically. At crore scale swap this one file for Redis or Postgres - nothing else touches the disk. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const sha = (s, n) => crypto.createHash('sha256').update(s).digest('hex').slice(0, n);

module.exports = function createStore({ dir, max, log }) {
  const DBF = path.join(dir, 'db.json'), PICS = path.join(dir, 'pics');
  const A = new Map(), PR = new Map(), PK = new Map();   // accounts by hashed id, photo reference counts, public key -> hashed id
  const RANK = [], NAMES = [];                          // hashed ids best-first, and "name\0id" in name order
  let dirty = 0, writing = 0;

  const cmp = (x, y) => { if (x === y) return 0; const a = A.get(x), b = A.get(y); return b.t - a.t || a.ca - b.ca || (x < y ? -1 : 1) };
  const lower = (list, item, order) => { let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (order(list[m], item) < 0) lo = m + 1; else hi = m } return lo };
  const abc = (x, y) => x < y ? -1 : x > y ? 1 : 0;
  const nameKey = (k, a) => a.n + '\u0000' + k;
  const rankOut = k => { const a = A.get(k); if (!a || a.t <= 0) return; const i = lower(RANK, k, cmp); if (RANK[i] === k) RANK.splice(i, 1) };
  const rankIn = k => { const a = A.get(k); if (a && a.t > 0) RANK.splice(lower(RANK, k, cmp), 0, k) };
  const nameOut = (k, a) => { const s = nameKey(k, a), i = lower(NAMES, s, abc); if (NAMES[i] === s) NAMES.splice(i, 1) };
  const nameIn = (k, a) => { const s = nameKey(k, a); NAMES.splice(lower(NAMES, s, abc), 0, s) };
  const guest = () => '@guest' + (1000 + crypto.randomInt(9000));

  const S = {
    sha,
    load() {
      for (const f of [DBF, DBF + '.bak']) {
        try {
          const j = JSON.parse(fs.readFileSync(f, 'utf8'));
          for (const [k, v] of Object.entries(j.a || {})) {
            if (!v || typeof v.t !== 'number' || typeof v.n !== 'string') continue;
            A.set(k, v); PK.set(k.slice(0, 12), k); if (v.p) PR.set(v.p, (PR.get(v.p) || 0) + 1);
          }
          for (const [k, a] of A) { if (a.t > 0) RANK.push(k); NAMES.push(nameKey(k, a)) }
          RANK.sort(cmp); NAMES.sort(abc);
          log('loaded', A.size, 'accounts from', path.basename(f)); return;
        } catch (e) { if (e.code !== 'ENOENT') log('could not read', path.basename(f), e.message) }
      }
    },
    flush(sync) {
      if (!dirty || (writing && !sync)) return; dirty = 0;
      let s; try { s = JSON.stringify({ v: 1, a: Object.fromEntries(A) }) } catch (e) { dirty = 1; return }
      const tmp = DBF + '.tmp';
      try {
        fs.mkdirSync(dir, { recursive: true });
        if (sync) { fs.writeFileSync(tmp, s); try { fs.copyFileSync(DBF, DBF + '.bak') } catch (e) { } fs.renameSync(tmp, DBF); return }
        writing = 1;
        fs.writeFile(tmp, s, e => { if (e) { writing = 0; dirty = 1; return } fs.copyFile(DBF, DBF + '.bak', () => fs.rename(tmp, DBF, e2 => { writing = 0; if (e2) dirty = 1 })) });
      } catch (e) { writing = 0; dirty = 1; log('flush failed', e.message) }
    },
    touch() { dirty = 1 },
    /* the account behind a secret id; created on first sight when `create` */
    acct(id, t, create) {
      const k = sha('dino|' + id, 32); let a = A.get(k);
      if (!a && create) { if (A.size >= max) return null; a = { n: guest(), p: '', t: 0, ca: t, ls: t, lp: 0, ce: [], s: 0 }; A.set(k, a); PK.set(k.slice(0, 12), k); nameIn(k, a); dirty = 1 }
      return a ? [k, a] : null;
    },
    byPk(pk) { const k = PK.get(pk); const a = k && A.get(k); return a ? [k, a] : null },
    get(k) { return A.get(k) },
    rename(k, n) { const a = A.get(k); if (!a || a.n === n) return; nameOut(k, a); a.n = n; nameIn(k, a); dirty = 1 },
    setTotal(k, v) { const a = A.get(k); if (!a || a.t === v) return; rankOut(k); a.t = v; rankIn(k); dirty = 1 },
    count() { return RANK.length },
    page(offset, limit) { return RANK.slice(offset, offset + limit).map(k => [k, A.get(k)]) },
    rankOf(k) { const a = A.get(k); if (!a || a.t <= 0) return 0; const i = lower(RANK, k, cmp); return RANK[i] === k ? i + 1 : 0 },
    /* names that start with `prefix` (already cleaned, with its @), in name order */
    search(prefix, limit, skip) {
      const out = [];
      for (let i = lower(NAMES, prefix, abc); i < NAMES.length && out.length < limit; i++) {
        const s = NAMES[i]; if (!s.startsWith(prefix)) break;
        const k = s.slice(s.indexOf('\u0000') + 1); if (k !== skip) out.push([k, A.get(k)]);
      }
      return out;
    },
    picUrl: a => a.p ? '/api/pic/' + a.p + '.jpg' : '',
    picPath: h => path.join(PICS, h + '.jpg'),
    /* swap a player's photo; unused files are deleted */
    setPic(k, buf, hash) {
      const a = A.get(k); const nh = hash || ''; if (!a || nh === a.p) return;
      if (nh) { fs.mkdirSync(PICS, { recursive: true }); const f = path.join(PICS, nh + '.jpg'); if (!fs.existsSync(f)) fs.writeFileSync(f, buf); PR.set(nh, (PR.get(nh) || 0) + 1) }
      const old = a.p; a.p = nh; dirty = 1;
      if (old) { const n = (PR.get(old) || 0) - 1; if (n > 0) PR.set(old, n); else { PR.delete(old); try { fs.unlinkSync(path.join(PICS, old + '.jpg')) } catch (e) { } } }
    }
  };
  return S;
};
