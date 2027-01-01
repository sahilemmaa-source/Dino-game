'use strict';
/* Server behaviour end to end: scores, ranking pages, profile, search, mailbox, friends and what must stay private. */
const test = require('node:test'), assert = require('node:assert'), path = require('path'), fs = require('fs'), os = require('os');
const { spawn } = require('child_process');

const PORT = 20000 + Math.floor(Math.random() * 20000), BASE = 'http://127.0.0.1:' + PORT;
let srv, dir, clock = Date.now();
const post = async (p, body, extra) => { const r = await fetch(BASE + p, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json', 'x-test-now': String(clock += 1500) }, extra), body: JSON.stringify(body) }); return { s: r.status, b: await r.json() } };
const get = async p => { const r = await fetch(BASE + p, { headers: { 'x-test-now': String(clock) } }); const t = await r.text(); let b = t; try { b = JSON.parse(t) } catch (e) { } return { s: r.status, b } };
const id = n => 'player-' + n + '-secret-0001';
async function player(n, name, total) {
  await post('/api/profile', { id: id(n), name });
  if (total) await post('/api/lb', { id: id(n), name, total });
  return (await get('/api/lb?id=' + id(n) + '&limit=1')).b.me;
}

test.before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dino-'));
  srv = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], { env: Object.assign({}, process.env, { PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dir, DINO_TEST: '1' }), stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, no) => { srv.stdout.on('data', d => { if (String(d).includes('Dino Run on')) ok() }); srv.on('exit', () => no(new Error('server stopped'))) });
});
test.after(() => { srv.kill('SIGTERM'); fs.rmSync(dir, { recursive: true, force: true }) });

test('ping answers', async () => { assert.strictEqual((await get('/api/ping')).b.ok, 1) });

test('ranking is paged, counts every ranked player and knows my place', async () => {
  for (let i = 0; i < 60; i++) { const n = 'r' + i; await post('/api/lb', { id: id(n), name: '@rank' + i, total: 100 + i * 10 }) }
  const a = (await get('/api/lb?offset=0&limit=50&id=' + id('r0'))).b;
  assert.strictEqual(a.total, 60); assert.strictEqual(a.rows.length, 50); assert.strictEqual(a.rows[0].name, '@rank59'); assert.strictEqual(a.me.rank, 60);
  const b = (await get('/api/lb?offset=50&limit=50')).b; assert.strictEqual(b.rows.length, 10); assert.strictEqual(b.rows[9].name, '@rank0');
});

test('a score cannot jump faster than the game can earn it', async () => {
  await post('/api/lb', { id: id('cheat'), name: '@cheat', total: 10 });
  const r = (await post('/api/lb', { id: id('cheat'), name: '@cheat', total: 1e9 })).b;
  assert.ok(r.total < 1000, 'capped, got ' + r.total);
});

test('search finds names by their start, never yourself, and shows what is pending', async () => {
  const me = await player('s1', '@rexy', 50), other = await player('s2', '@rexo', 60);
  const r = (await post('/api/search', { id: id('s1'), q: 'rex' })).b.rows;
  assert.deepStrictEqual(r.map(x => x.name), ['@rexo']); assert.strictEqual(r[0].k, other.k); assert.strictEqual(r[0].state, 'none');
  assert.ok(!('total' in r[0]) && !('rank' in r[0]), 'no rank in search results'); assert.ok(me.k);
});

test('request, mailbox, accept and reject', async () => {
  const a = await player('a', '@anna', 10), b = await player('b', '@bob', 20), c = await player('c', '@cara', 30);
  assert.strictEqual((await post('/api/friends/request', { id: id('a'), k: b.k })).b.state, 'sent');
  assert.strictEqual((await post('/api/friends/request', { id: id('c'), k: b.k })).b.state, 'sent');
  const box = (await post('/api/friends/inbox', { id: id('b') })).b.rows;
  assert.deepStrictEqual(box.map(x => x.name), ['@cara', '@anna']);
  assert.strictEqual((await post('/api/friends/respond', { id: id('b'), k: a.k, accept: true })).b.state, 'friend');
  assert.strictEqual((await post('/api/friends/respond', { id: id('b'), k: c.k, accept: false })).b.state, 'none');
  const fb = (await post('/api/friends', { id: id('b') })).b, fa = (await post('/api/friends', { id: id('a') })).b;
  assert.deepStrictEqual(fb.friends.map(x => x.name), ['@anna']); assert.strictEqual(fb.inbox, 0); assert.deepStrictEqual(fa.friends.map(x => x.name), ['@bob']);
  assert.strictEqual((await post('/api/search', { id: id('c'), q: 'bob' })).b.rows[0].state, 'none');
});

test('asking back someone who asked you makes friends at once; asking yourself is refused', async () => {
  const x = await player('x', '@xeno', 5), y = await player('y', '@yuri', 5);
  await post('/api/friends/request', { id: id('x'), k: y.k });
  assert.strictEqual((await post('/api/friends/request', { id: id('y'), k: x.k })).b.state, 'friend');
  assert.strictEqual((await post('/api/friends/request', { id: id('x'), k: x.k })).s, 400);
  assert.strictEqual((await post('/api/friends/request', { id: id('x'), k: 'zz' })).s, 400);
});

test('secret ids are never shown, and server files are never served', async () => {
  const all = JSON.stringify((await get('/api/lb?limit=100')).b); assert.ok(!all.includes('secret'));
  for (const p of ['/server/server.js', '/server/store.js', '/test/server.test.js', '/package.json', '/README.txt', '/ARCHITECTURE.md', '/server/data/db.json', '/..%2fserver%2fserver.js'])
    assert.strictEqual((await get(p)).s, 404, p);
  assert.strictEqual((await get('/core/sim.js')).s, 200);
});
