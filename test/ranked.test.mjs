// Classificata: punti, serie, tetto giornaliero, abbandoni, gioca subito.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createHub } from '../src/server/hub.mjs';
import { CLAIM_MS } from '../src/game/room.mjs';
import { levelOf } from '../src/server/ranked.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yugay-'));
const hub = await createHub({ dir, secret: 'prova', adminUser: 'capo', adminPassword: 'password-capo' });
after(() => { hub.close(); fs.rmSync(dir, { recursive: true }); });
class Ws extends EventEmitter {
  readyState = 1; bufferedAmount = 0;
  send(s) { this.last = JSON.parse(s); } close() { if (this.readyState === 3) return; this.readyState = 3; this.emit('close'); } terminate() { this.close(); }
  say(o) { this.emit('message', JSON.stringify(o)); }
}
const crea = async id => { await hub.users.create({ id, pass: 'password-1' }); const u = hub.users.get(id); return { id, name: u.name, ver: u.ver }; };
const entra = (me, code) => { const ws = new Ws; hub.connect(ws, me, code); return ws; };
const [a, b, c] = [await crea('anna'), await crea('bice'), await crea('carlo')];
const gioca = (win, lose) => {
  const code = hub.createRoom(win, { ranked: true }), x = entra(win, code), y = entra(lose, code);
  y.say({ t: 'join' }); y.say({ t: 'surrender' });
  const r = [x.last.rank, y.last.rank]; x.say({ t: 'leave' }); y.say({ t: 'leave' }); x.close(); y.close(); return r;
};
const pts = u => hub.standings(u).me.pts;

test('chi vince prende quello che l\'altro perde, e dalla quarta al giorno punti fermi', () => {
  const [w, l] = gioca(a, b);
  assert.equal(w.delta, 20); assert.equal(l.delta, -20); assert.equal(w.pos, 1); assert.equal(w.streak, 1);
  gioca(a, b); gioca(a, b);
  const prima = pts(a); assert.equal(gioca(a, b)[0].delta, 0); assert.equal(pts(a), prima);
  assert.equal(pts(a) + pts(b), 2000); assert.equal(hub.standings(a).me.streak, 4);
  assert.deepEqual({ ...hub.standings(b).rivals[0] }, { name: 'anna', w: 0, l: 4 });
});
test('battere chi sta sopra vale di più e spezza la serie', () => {
  const [w, l] = gioca(c, a);
  assert.ok(w.delta > 20); assert.equal(l.broke, 4); assert.equal(hub.standings(a).me.streak, 0);
});
test('la partita libera dà esperienza ma non tocca la classifica', () => {
  const prima = pts(a), code = hub.createRoom(a, {}), x = entra(a, code), y = entra(c, code);
  const lv = hub.db.ranked.level('anna'); y.say({ t: 'join' }); y.say({ t: 'surrender' });
  assert.equal(pts(a), prima); assert.equal(x.last.rank, undefined); assert.notDeepEqual(hub.db.ranked.level('anna'), lv);
  assert.deepEqual(levelOf(0), { level: 1, xp: 0 }); assert.equal(levelOf(100).level, 2);
});
test('gioca subito: entra da chi è collegato, non da chi ha chiuso la pagina', () => {
  const s = hub.playRanked(a, {}); assert.notEqual(hub.playRanked(b, {}), s); // anna non è collegata
  const s2 = hub.playRanked(a, {}), x = entra(a, s2);
  assert.equal(hub.playRanked(b, {}), s2);
  const y = entra(b, s2); y.say({ t: 'join' });
  assert.equal(x.last.status, 'playing'); assert.equal(hub.playRanked(a, {}), s2); // partita aperta: si rientra
  y.say({ t: 'surrender' });
});
test('chi sparisce perde solo dopo il tempo, e chi deve muovere non può reclamare', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const code = hub.createRoom(b, { ranked: true }), x = entra(b, code), y = entra(c, code); y.say({ t: 'join' });
  const tocca = x.last.views[0].prompt ? x : y, aspetta = tocca === x ? y : x;
  aspetta.say({ t: 'claim' }); assert.equal(aspetta.last.status, 'playing');
  t.mock.timers.tick(CLAIM_MS + 1000);
  tocca.say({ t: 'claim' }); assert.equal(tocca.last.status, 'playing');
  aspetta.say({ t: 'claim' }); assert.equal(aspetta.last.status, 'ended'); assert.ok(aspetta.last.rank.delta > 0);
});
test('la rivincita conta come partita nuova e un account eliminato sparisce dalla classifica', async () => {
  const code = hub.createRoom(a, { ranked: true }), x = entra(a, code), y = entra(c, code);
  y.say({ t: 'join' }); y.say({ t: 'surrender' }); const n = hub.standings(a).me.w;
  x.say({ t: 'rematch' }); y.say({ t: 'rematch' }); assert.equal(x.last.rank, undefined);
  y.say({ t: 'surrender' }); assert.equal(hub.standings(a).me.w, n + 1);
  hub.users.remove('carlo'); const s = hub.standings(a);
  assert.ok(!s.table.some(r => r.id === 'carlo')); assert.ok(!s.rivals.some(r => r.name === 'carlo'));
});
