// Prove del server vero (serve "npm run build" prima): account, stanze, partita a due, riavvio, permessi.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import WebSocket from 'ws';

const root = path.join(import.meta.dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yugay-'));
const PORT = 3900 + process.pid % 90, B = 'http://127.0.0.1:' + PORT;
let proc;
async function start() {
  proc = spawn('node', ['server.mjs'], { cwd: root, env: { ...process.env, NODE_ENV: 'production', PORT, DATA_DIR: dir, ADMIN_USER: 'Capo', ADMIN_PASSWORD: 'password-capo' }, stdio: ['ignore', 'inherit', 'inherit'] });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(B + '/api/health')).ok) return; } catch {} await new Promise(r => setTimeout(r, 100)); }
  throw new Error('il server non parte');
}
const stop = async () => { const e = once(proc, 'exit'); proc.kill('SIGTERM'); return (await e)[0]; };
before(start); after(async () => { await stop(); fs.rmSync(dir, { recursive: true }); });

async function call(p, { method, body, cookie } = {}) {
  const r = await fetch(B + p, { method: method || (body ? 'POST' : 'GET'), headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, j: await r.json(), cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const login = async (user, pass) => (await call('/api/login', { body: { user, pass } })).cookie;
function join(code, cookie, origin = B) {
  const ws = new WebSocket(B.replace('http', 'ws') + '/ws/' + code, { origin, headers: { cookie } });
  const q = [], w = []; ws.on('message', m => { m = JSON.parse(m); w.length ? w.shift()(m) : q.push(m); });
  ws.on('error', () => {});
  ws.next = () => q.length ? Promise.resolve(q.shift()) : new Promise(r => w.push(r));
  ws.say = o => ws.send(JSON.stringify(o));
  return ws;
}
let capo, ospite, code;

test('senza login non si entra', async () => {
  for (const p of ['/api/me', '/api/rooms', '/api/decks', '/api/replays', '/api/admin/users']) assert.equal((await call(p)).status, 401, p);
  assert.equal((await call('/api/me', { cookie: 'yugay_s=a.b' })).status, 401);
  const ws = join('ABCD', ''); assert.equal((await once(ws, 'close'))[0], 4001);
});
test('l\'amministratore crea gli account, gli altri no', async () => {
  capo = await login('capo', 'password-capo');
  assert.equal((await call('/api/admin/users', { cookie: capo, body: { id: 'x', pass: 'corta' } })).status, 400);
  assert.equal((await call('/api/admin/users', { cookie: capo, body: { id: 'Ospite', name: 'Ospite', pass: 'password-ospite' } })).status, 200);
  ospite = await login('ospite', 'password-ospite');
  assert.equal((await call('/api/admin/users', { cookie: ospite })).status, 403);
  assert.ok(!JSON.stringify((await call('/api/admin/users', { cookie: capo })).j).includes('hash'));
});
test('partita a due: mosse, replay, ripresa dopo il riavvio', async () => {
  code = (await call('/api/rooms', { cookie: capo, body: { format: 'single' } })).j.code;
  let a = join(code, capo), b = join(code, ospite);
  assert.equal((await a.next()).status, 'waiting'); await b.next();
  b.say({ t: 'join' });
  let sa = await a.next(); const sb = await b.next();
  assert.equal(sa.status, 'playing'); assert.deepEqual(sa.seats, [0]); assert.deepEqual(sb.seats, [1]);
  const who = sa.views[0].prompt ? a : b;
  assert.ok(sa.views[0].prompt || sb.views[0].prompt);
  for (const bad of ['null', '[]', '3', 'xx']) who.send(bad);
  a.say({ t: 'ping' }); assert.equal((await a.next()).t, 'pong');
  a.close(); b.close();
  assert.equal(await stop(), 0); await start();
  a = join(code, capo); b = join(code, ospite);
  sa = await a.next(); await b.next();
  assert.equal(sa.status, 'playing');
  b.say({ t: 'surrender' });
  sa = await a.next(); assert.equal(sa.status, 'ended'); assert.deepEqual(sa.score, [1, 0]);
  await b.next();
  const { replays } = (await call('/api/replays', { cookie: capo })).j;
  assert.equal(replays.length, 1);
  assert.equal((await call('/api/replays/' + replays[0].id, { cookie: capo })).status, 200);
  a.say({ t: 'leave' }); await a.next(); b.say({ t: 'leave' });
  assert.equal((await call('/api/rooms', { cookie: capo })).j.rooms.length, 0);
  a.close(); b.close();
});
test('mazzi salvati', async () => {
  assert.equal((await call('/api/decks/prova', { method: 'PUT', cookie: ospite, body: { name: 'Prova', main: [], extra: [] } })).status, 200);
  assert.equal((await call('/api/decks', { cookie: ospite })).j.decks.length, 1);
  assert.equal((await call('/api/decks', { cookie: capo })).j.decks.length, 0);
});
test('WebSocket rifiutato da altri siti', async () => {
  const ws = join('ABCD', capo, 'https://altrove.example'); const [e] = await once(ws, 'unexpected-response').then(x => [x[1].statusCode]); assert.equal(e, 403);
});
test('eliminare un account lo scollega subito', async () => {
  const c = (await call('/api/rooms', { cookie: ospite, body: {} })).j.code;
  const ws = join(c, ospite); await ws.next();
  const closed = once(ws, 'close');
  assert.equal((await call('/api/admin/users/ospite', { method: 'DELETE', cookie: capo })).status, 200);
  assert.equal((await closed)[0], 4001);
  assert.equal((await call('/api/me', { cookie: ospite })).status, 401);
  assert.equal((await call('/api/admin/users/capo', { method: 'DELETE', cookie: capo })).status, 400);
});
test('troppi tentativi di login', async () => {
  let s; for (let i = 0; i < 9; i++) s = (await call('/api/login', { body: { user: 'capo', pass: 'no' } })).status;
  assert.equal(s, 429);
});
