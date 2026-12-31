// Prove su stanze e mazzi con messaggi ostili e uscite/rivincite. uso: node test/stanze.mjs
import { RoomCore, replayDuel } from '../public/shared/room.mjs';
import { STARTER, cleanDeck, deckProblems, maxCopies } from '../public/shared/decks.mjs';
let fails = 0;
const check = (name, ok) => { console.log((ok ? 'OK  ' : 'NO  ') + name); if (!ok) fails++; };
const throws = f => { try { f(); return null; } catch (e) { return e; } };
const A = { id: 'a', name: 'Anna' }, B = { id: 'b', name: 'Bea' }, X = { id: 'x', name: 'Estraneo' };
const user = s => [A, B][s];
function newRoom(format = 'single') { const r = RoomCore.create('AAAA', A, false, format, null); r.handle(B, { t: 'join' }); return r; }
// una risposta semplice per la scelta in corso; idle = cosa fare nel menu
function reply(pr, idle) {
  if (pr.type === 'select') return pr.cards.slice(0, Math.max(1, pr.min)).map(c => c.uid);
  if (pr.type === 'setpick') return pr.sets[0];
  if (pr.type === 'idle') return idle ? idle(pr) : pr.options.at(-1).id;
  return pr.pass ? -1 : 0;
}
const step = (r, idle) => { const pr = r.duel.pending; r.handle(user(pr.player), { t: 'answer', a: reply(pr, idle), n: r.duel.actions.length }); };

// ---- mazzi ----
for (const k of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
  check('mazzo di "' + k + '" rifiutato', deckProblems({ main: Array(40).fill(k), extra: [] }).length > 0 && maxCopies(k) === 0);
}
check('mazzo di "constructor" non entra in una stanza', !!throws(() => RoomCore.create('AAAA', A, false, 'single', { main: Array(40).fill('toString'), extra: [] })));
for (const h of [null, undefined, 5, 'x', [], { main: 'abc' }, { main: {}, extra: 7 }, { main: [{ toString: 1 }, null, [1]], extra: [{}] }, { name: { toString: 1 }, id: [], cover: {} }, { main: Array(1e5).fill('01') }]) {
  const e = throws(() => { const d = cleanDeck(h); if (d.main.length > 80 || !deckProblems(d).length) throw new Error('accettato'); });
  check('cleanDeck regge ' + JSON.stringify(h)?.slice(0, 50), !e);
}
check('il mazzo base resta valido', deckProblems(cleanDeck(STARTER)).length === 0);
check('Temporale su Bologna: massimo 2 copie, come dice la carta', maxCopies('S13') === 2);

// ---- messaggi ostili ----
{
  const r = newRoom(); step(r);
  const before = JSON.stringify(r.duel.view(0));
  for (const m of [{}, { t: null }, { t: 'answer' }, { t: 'answer', a: { surrender: true } }, { t: 'answer', a: [], n: null }, { t: 'answer', a: 0, n: -1 }, { t: '__proto__' }, { t: 'start' }, { t: 'next' }, { t: 'delete' }, { t: 'leave' }]) for (const u of [A, B, X]) throws(() => r.handle(u, m));
  check('messaggi ostili: stanza intatta', r.d.status === 'playing' && !r.deleteMe && JSON.stringify(r.duel.view(0)) === before);
  check('un estraneo non può rispondere, arrendersi o annullare', ['answer', 'surrender', 'undo', 'leave'].every(t => throws(() => r.handle(X, { t, a: 0 }))));
  check('un estraneo non riceve viste', !(r.viewsFor('x', true).views || []).length);
}

// ---- informazioni nascoste ----
{
  // con il mazzo base la carta non si deve ricavare dalla posizione dell'uid nell'elenco del mazzo
  const list = [...STARTER.main, ...STARTER.extra]; let hit = 0, tot = 0;
  for (let i = 0; i < 20; i++) { const r = newRoom(); step(r); const v = r.viewsFor('a').views[0]; for (const h of v.players[1].hand) { tot++; if (Object.keys(h).join() !== 'uid') hit = 1e9; if (r.duel.cards[h.uid].code === list[h.uid - 1 - list.length]) hit++; } }
  check('la mano avversaria non si ricava dagli uid (' + hit + '/' + tot + ')', hit < tot / 2);
}

// ---- annulla ----
{
  const r = newRoom(); while (r.duel.pending.type !== 'idle') step(r);
  const go = () => { const pr = r.duel.pending, o = pr.options.find(o => o.k === 'ns') || pr.options.find(o => o.k === 'setst'); r.handle(user(pr.player), { t: 'answer', a: o.id }); };
  const n = r.d.actions.length; go();
  const p = r.duel.pending.player;
  check('l\'avversario non può annullare la mia azione', !!throws(() => r.handle(user(1 - p), { t: 'undo' })));
  check('annulla torna al menu', r.handle(user(p), { t: 'undo' }) && r.duel.pending.type === 'idle' && r.d.actions.length === n);
  let refused = 0; for (let i = 0; i < 30; i++) { if (r.duel.pending.type === 'idle') go(); if (throws(() => r.handle(user(p), { t: 'undo' }))) refused++; }
  check('annulla a raffica viene frenato', refused > 0 && r.d.status === 'playing');
}

// ---- match, resa, rivincita, uscita ----
{
  const r = newRoom('bo3');
  r.handle(A, { t: 'surrender' });
  check('bo3: dopo il primo duello si continua', r.d.status === 'between' && r.d.score.join() === '0,1' && !r.handle(A, { t: 'leave' }) && !r.handle(A, { t: 'surrender' }));
  r.handle(A, { t: 'next' }); r.handle(A, { t: 'next' });
  check('bo3: un solo giocatore non fa partire il secondo duello', r.d.status === 'between');
  r.handle(B, { t: 'next' });
  check('bo3: chi ha perso sceglie chi inizia', r.d.status === 'playing' && r.duel.pending.player === 0);
  step(r); const again = new RoomCore(JSON.parse(JSON.stringify(r.d)));
  check('stanza ricaricata identica', JSON.stringify(again.duel.view(0)) === JSON.stringify(r.duel.view(0)));
  r.handle(A, { t: 'surrender' });
  check('bo3: finito 0-2, due replay riproducibili', r.d.status === 'ended' && r.outReplays.length === 2 && r.outReplays.every(x => replayDuel(x).winner === 1));
  // chi ha chiesto la rivincita e poi esce non ci viene trascinato dentro
  r.handle(A, { t: 'rematch' }); r.handle(A, { t: 'leave' }); r.handle(B, { t: 'rematch' });
  check('rivincita: non parte con chi è uscito', r.d.status === 'ended');
  // chi è uscito, torna e chiede la rivincita conta di nuovo come presente
  r.handle(A, { t: 'rematch' });
  check('rivincita: riparte quando torna', r.d.status === 'playing' && r.d.score.join() === '0,0');
  r.handle(B, { t: 'surrender' }); r.handle(A, { t: 'next' }); r.handle(B, { t: 'next' }); r.handle(B, { t: 'surrender' });
  r.handle(A, { t: 'leave' }); r.handle(A, { t: 'rematch' }); r.handle(B, { t: 'leave' });
  check('la stanza non si cancella con un giocatore tornato dentro', !r.deleteMe);
  r.handle(A, { t: 'leave' });
  check('la stanza si cancella quando sono usciti tutti', r.deleteMe);
}
console.log(fails ? fails + ' PROVE FALLITE' : 'Tutte le prove passate');
if (fails) process.exit(1);
