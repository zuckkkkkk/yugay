// Prove di accessi e abusi sul server vero (serve "npm run build" prima).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import WebSocket from 'ws';

const root = path.join(import.meta.dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yugay-'));
const PORT = 4000 + process.pid % 90, B = 'http://127.0.0.1:' + PORT;
const USERS = JSON.stringify({ vecchio: { name: 'Vecchio', salt: 'a', hash: 'b' } });
let proc, log = '', capo;
async function start() {
  proc = spawn('node', ['server.mjs'], { cwd: root, env: { ...process.env, NODE_ENV: 'production', PORT, DATA_DIR: dir, ADMIN_USER: 'capo', ADMIN_PASSWORD: 'password-capo', USERS }, stdio: ['ignore', 'ignore', 'pipe'] });
  proc.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(B + '/api/health')).ok) return; } catch {} await wait(100); }
  throw new Error('il server non parte');
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const stop = async () => { const e = once(proc, 'exit'); proc.kill('SIGTERM'); await e; };
async function call(p, { method, body, cookie } = {}) {
  const r = await fetch(B + p, { method: method || (body ? 'POST' : 'GET'), headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body && JSON.stringify(body) });
  return { status: r.status, j: await r.json(), cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const login = async (user, pass) => (await call('/api/login', { body: { user, pass } })).cookie;
const crea = async (id, pass) => { assert.equal((await call('/api/admin/users', { cookie: capo, body: { id, pass } })).status, 200); return login(id, pass); };
const elimina = async id => assert.equal((await call('/api/admin/users/' + id, { method: 'DELETE', cookie: capo })).status, 200);
async function raw(text) {
  const s = net.connect(PORT, '127.0.0.1'); s.on('error', () => {}); s.text = ''; s.on('data', d => { s.text += d; });
  await once(s, 'connect'); s.write(text); return s;
}
before(async () => { await start(); capo = await login('capo', 'password-capo'); });
after(async () => { await stop(); fs.rmSync(dir, { recursive: true }); });

test('un dato WebSocket non valido senza login non arriva al processo', async () => {
  const s = await raw(`GET /ws/ABCD HTTP/1.1\r\nHost: 127.0.0.1:${PORT}\r\nOrigin: ${B}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${'A'.repeat(22)}==\r\n\r\n`);
  s.write(Buffer.from([0xff, 0xff, 0xff, 0xff])); await wait(400); s.destroy();
  assert.match(s.text, /101 Switching/); assert.doesNotMatch(log, /uncaughtException|RangeError/);
});
test('solo JSON vero nelle richieste', async () => {
  const r = await fetch(B + '/api/rooms', { method: 'POST', headers: { cookie: capo, 'content-type': 'text/plain; x=application/json' }, body: '{}' });
  assert.equal(r.status, 415);
  const m = await call('/api/decks/rotto', { method: 'PUT', cookie: capo, body: { main: 5 } });
  assert.equal(m.status, 200); assert.equal(m.j.deck.valid, false); // ripulito: si salva vuoto, non ci si gioca
});
test('niente ottimizzazione immagini senza login', async () => {
  assert.equal((await fetch(B + '/_next/image?url=%2Fimg%2F27.webp&w=3840&q=75')).status, 404);
});
test('un nome utente di soli punti non sarebbe più eliminabile', async () => {
  assert.equal((await call('/api/admin/users', { cookie: capo, body: { id: '..', pass: 'password-1' } })).status, 400);
});
test('chi riusa un nome eliminato non eredita mazzi, replay e stanze', async () => {
  let ugo = await crea('ugo', 'password-1');
  await call('/api/decks/a', { method: 'PUT', cookie: ugo, body: { name: 'Segreto' } });
  const { code } = (await call('/api/rooms', { cookie: ugo, body: { solo: true } })).j;
  const ws = new WebSocket(B.replace('http', 'ws') + '/ws/' + code, { origin: B, headers: { cookie: ugo } });
  await once(ws, 'message'); ws.send('{"t":"start"}'); await once(ws, 'message'); ws.send('{"t":"surrender"}'); await once(ws, 'message');
  assert.equal((await call('/api/replays', { cookie: ugo })).j.replays.length, 1);
  await elimina('ugo');
  ugo = await crea('ugo', 'password-2');
  assert.equal((await call('/api/decks', { cookie: ugo })).j.decks.length, 0);
  assert.equal((await call('/api/replays', { cookie: ugo })).j.replays.length, 0);
  assert.equal((await call('/api/rooms', { cookie: ugo })).j.rooms.length, 0);
});
test('account eliminato durante un invio lento: la richiesta non passa', async () => {
  const lento = await crea('lento', 'password-1'), body = '{"name":"Zombie"}';
  const s = await raw(`PUT /api/decks/z HTTP/1.1\r\nHost: x\r\nCookie: ${lento}\r\nContent-Type: application/json\r\nContent-Length: ${body.length}\r\n\r\n${body.slice(0, 5)}`);
  await wait(300); await elimina('lento');
  s.write(body.slice(5)); await wait(300); s.destroy();
  assert.match(s.text, /^HTTP\/1.1 401/);
});
test('i login riusciti non consumano i tentativi', async () => {
  for (let i = 0; i < 41; i++) assert.equal((await call('/api/login', { body: { user: 'capo', pass: 'password-capo' } })).status, 200);
});
test('USERS non riporta in vita un account eliminato; secret.txt vuoto si rigenera', async () => {
  await elimina('vecchio');
  await stop(); fs.writeFileSync(path.join(dir, 'secret.txt'), ''); await start();
  capo = await login('capo', 'password-capo'); assert.ok(capo);
  assert.ok(!(await call('/api/admin/users', { cookie: capo })).j.users.some(u => u.id === 'vecchio'));
});
