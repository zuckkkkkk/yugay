// Birre Match e trasloco dal vecchio sito, senza rete.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createHub } from '../src/server/hub.mjs';
import { hashPassword } from '../src/server/auth.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yugay-'));
const hub = await createHub({ dir, secret: 'prova', adminUser: 'capo', adminPassword: 'password-capo' });
after(() => { hub.close(); fs.rmSync(dir, { recursive: true }); });
class Ws extends EventEmitter {
  readyState = 1; bufferedAmount = 0; all = [];
  send(s) { this.last = JSON.parse(s); this.all.push(this.last); } close(c) { if (this.readyState === 3) return; this.code = c; this.readyState = 3; this.emit('close'); } terminate() { this.close(); }
  say(o) { this.emit('message', JSON.stringify(o)); }
}
const giro = () => new Promise(r => setTimeout(r, 5));
const crea = async (id, birre) => { await hub.users.create({ id, pass: 'password-1' }); hub.db.kv.put('wallet:' + id, { beers: birre, xp: 0 }); const u = hub.users.get(id); return { id, name: u.name, ver: u.ver }; };
const entra = (me, code) => { const ws = new Ws; hub.connect(ws, me, code); return ws; };
const birre = u => hub.db.kv.get('wallet:' + u.id).beers;
const [a, b, c] = [await crea('anna', 10), await crea('bice', 10), await crea('carlo', 1)];

test('la posta si blocca quando la sfida è accettata e chi vince prende il piatto', async () => {
  await assert.rejects(hub.createRoom(a, { bet: { foe: 'carlo', beers: 4 } }), /abbastanza birre/);
  await assert.rejects(hub.createRoom(a, { bet: { foe: 'nessuno', beers: 4 } }), /giocatore registrato/);
  const code = await hub.createRoom(a, { bet: { foe: 'bice', beers: 4 } });
  assert.equal(hub.listRooms(b).length, 1); assert.equal(hub.listRooms(c).length, 0);
  const x = entra(a, code), z = entra(c, code), y = entra(b, code);
  z.say({ t: 'join' }); await giro(); assert.ok(z.all.some(m => /riservata/.test(m.msg))); assert.equal(birre(c), 1);
  y.say({ t: 'join' }); y.say({ t: 'join' }); await giro();
  assert.equal(x.last.status, 'playing'); assert.equal(birre(a) + birre(b), 12);
  x.say({ t: 'surrender' }); await giro();
  assert.equal(birre(a), 6); assert.equal(birre(b), 14); assert.equal(hub.db.room(code).bet.state, 'paid');
  x.say({ t: 'leave' }); y.say({ t: 'leave' }); await giro(); assert.equal(hub.db.room(code), null); assert.equal(birre(b), 14);
});
test('sfida rifiutata: nessuna birra si muove e chi ha sfidato sa perché', async () => {
  const code = await hub.createRoom(a, { bet: { foe: 'bice', beers: 2 } }), x = entra(a, code), y = entra(b, code);
  y.say({ t: 'decline' }); await giro(); assert.match(x.last.msg, /rifiutato/); assert.equal(birre(a), 6);
});
test('account eliminato a metà sfida: la posta torna all\'altro', async () => {
  const d = await crea('dino', 5), code = await hub.createRoom(d, { bet: { foe: 'anna', beers: 5 } }), x = entra(a, code);
  x.say({ t: 'join' }); await giro(); assert.equal(birre(a), 1);
  hub.users.remove('dino'); hub.kick(); await giro();
  assert.equal(birre(a), 6); assert.equal(x.last.t, 'deleted'); assert.equal(hub.db.kv.get('wallet:dino'), undefined);
});
test('trasloco dal vecchio sito: stesse password, dati uniti, si può rifare', async () => {
  const salt = 'sale', rep = { id: 'vecchio1', created: Date.now(), favCount: 1, solo: false, score: [1, 0], players: [{ id: 'elio', name: 'Elio' }, { id: 'anna', name: 'Anna' }], winner: 0, decks: [[], []], actions: [] };
  const dati = { v: 1, users: { elio: { name: 'Elio', salt, hash: await hashPassword('corta', salt, 100000) }, anna: { name: 'Altra', salt, hash: 'x' } }, kv: {
    'wallet:elio': { beers: 7, xp: 70, owned: { '01': { ur: 2 } } }, 'wallet:anna': { beers: 3, xp: 0 }, 'prof:elio': { avatar: '01', cover: '', motto: 'ciao' }, 'decks:elio': [{ id: 'm1', name: 'Uno', main: [], extra: [] }],
    'ul:elio': [{ id: 'vecchio1', fav: true, own: true, added: 1 }, { id: 'sparito', added: 2 }], 'ul:anna': [{ id: 'vecchio1', fav: false, own: true, added: 1 }], 'rep:vecchio1': rep,
    'bet:q': { state: 'held', stake: 2, ids: ['elio', 'anna'] }, 'altro:x': 1 } };
  for (let i = 0; i < 2; i++) await hub.importa(structuredClone(dati));
  assert.ok(await hub.login('elio', 'corta')); assert.ok(await hub.login('anna', 'password-1')); // chi c'era tiene la sua
  assert.equal(birre({ id: 'elio' }), 9); assert.equal(birre(a), 5); assert.equal(hub.db.kv.get('altro:x'), undefined);
  const e = { id: 'elio', name: 'Elio' }, L = (await hub.data(e, 'GET', '/api/replays'))[1].replays;
  assert.deepEqual(L.map(r => r.id), ['vecchio1']); assert.equal(hub.db.kv.get('rep:vecchio1').favCount, 1);
  assert.equal((await hub.data(e, 'GET', '/api/decks'))[1].decks.length, 1);
  await assert.rejects(hub.importa({ ciao: 1 }), /esportazione/);
});
