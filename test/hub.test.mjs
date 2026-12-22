// Prove del cuore del server senza rete: limiti per account, replay, stanze.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createHub } from '../src/server/hub.mjs';
import { openDb } from '../src/server/db.mjs';
import { userStore } from '../src/server/users.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yugay-'));
const hub = await createHub({ dir, secret: 'prova', adminUser: 'capo', adminPassword: 'password-capo' });
after(() => { hub.close(); fs.rmSync(dir, { recursive: true }); });
class Ws extends EventEmitter {
  readyState = 1; bufferedAmount = 0;
  send(s) { this.last = JSON.parse(s); }
  close(code) { if (this.readyState === 3) return; this.code = code; this.readyState = 3; this.emit('close'); }
  terminate() { this.close(1006); }
  say(o) { this.emit('message', JSON.stringify(o)); }
}
const crea = async id => { await hub.users.create({ id, pass: 'password-1' }); const u = hub.users.get(id); return { id, name: u.name, ver: u.ver }; };
const entra = (me, code) => { const ws = new Ws; hub.connect(ws, me, code); return ws; };
const data = async (me, method, p, body) => (await hub.data(me, method, p, body))[1];

test('oltre 200 replay escono i più vecchi, mai i preferiti, e il disco non cresce', async t => {
  const a = await crea('anna'), ws = entra(a, hub.createRoom(a, { solo: true }));
  ws.say({ t: 'start' }); ws.say({ t: 'surrender' });
  const id = (await data(a, 'GET', '/api/replays')).replays[0].id;
  await data(a, 'POST', '/api/replays/' + id + '/fav', { fav: true });
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  for (let i = 0; i < 220; i++) { t.mock.timers.tick(1100); ws.say({ t: 'rematch' }); ws.say({ t: 'surrender' }); }
  const { replays } = await data(a, 'GET', '/api/replays');
  assert.equal(replays.length, 200); assert.ok(replays.some(r => r.id === id));
  assert.equal(hub.db.replays().length, 200);
  await data(a, 'DELETE', '/api/replays/' + replays[0].id);
  assert.equal(hub.db.replays().length, 199);
  for (const r of replays.slice(1, 100)) await hub.data(a, 'POST', '/api/replays/' + r.id + '/fav', { fav: true });
  assert.equal((await hub.data(a, 'POST', '/api/replays/' + replays[100].id + '/fav', { fav: true }))[0], 400);
});
test('le partite finite e lasciate non contano come stanze aperte', async () => {
  const a = await crea('bice'), b = await crea('carlo');
  for (let i = 0; i < 21; i++) {
    const code = hub.createRoom(a, {}), x = entra(a, code), y = entra(b, code);
    y.say({ t: 'join' }); y.say({ t: 'surrender' }); x.say({ t: 'leave' }); x.close(); y.close();
  }
  for (let i = 0; i < 20; i++) hub.createRoom(a, {});
  assert.throws(() => hub.createRoom(a, {}), /troppe stanze/);
});
test('i doppioni in una risposta non vengono salvati', async t => {
  const a = await crea('dino'), code = hub.createRoom(a, { solo: true }), ws = entra(a, code);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  ws.say({ t: 'start' });
  let gonfie = 0;
  for (let i = 0; i < 400 && ws.last.status === 'playing' && !gonfie; i++) {
    t.mock.timers.tick(1100);
    const p = ws.last.views.find(v => v.prompt).prompt;
    if (p.type === 'select' && p.cards.length) { gonfie++; ws.say({ t: 'answer', a: [...Array(5000).fill(p.cards[0].uid), ...p.cards.slice(0, Math.max(1, p.min)).map(c => c.uid)] }); assert.notEqual(ws.last.t, 'error'); }
    else ws.say({ t: 'answer', a: p.type === 'setpick' ? p.sets[0] : 0 });
  }
  assert.equal(gonfie, 1);
  assert.ok(JSON.stringify(hub.db.room(code)).length < 5000);
});
test('connessioni: tetto per account e chi non legge viene chiuso', async () => {
  const a = await crea('elio'), code = hub.createRoom(a, { solo: true });
  const all = Array.from({ length: 25 }, () => entra(a, code));
  assert.equal(all.filter(w => w.readyState === 1).length, 20); assert.equal(all[24].readyState, 1);
  all[24].bufferedAmount = 5 * 1024 * 1024; all[23].say({ t: 'start' });
  assert.equal(all[24].readyState, 3); assert.equal(all[23].last.status, 'playing');
});
test('modifiche da riga di comando con l\'app accesa', async () => {
  const a = await crea('fabio'), b = await crea('gina'), code = hub.createRoom(a, {}), x = entra(a, code), y = entra(b, code);
  y.say({ t: 'join' });
  const db = openDb(dir), cli = userStore(db); // come strumenti/utenti.mjs
  await cli.update('gina', { pass: 'password-2' }); hub.kick();
  assert.equal(y.code, 4001); assert.equal(x.readyState, 1);
  cli.remove('gina'); db.close(); x.say({ t: 'surrender' }); hub.kick();
  assert.equal(x.last.t, 'deleted'); assert.equal(hub.db.room(code), null);
});
