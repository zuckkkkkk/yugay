// Partite casuali per scovare errori del motore. uso: node strumenti/fuzz.mjs [partite] [seme iniziale]
import { Duel, DECK_TELETUBBYLANDIA, PromptError } from '../src/game/engine.mjs';
import { CARDS } from '../src/game/carddata.mjs';
// metà delle partite con le staple aggiunte al mazzo (2 copie ciascuna)
const STAPLE_DECK = [...DECK_TELETUBBYLANDIA, ...Object.values(CARDS).filter(c => c.set === 'staple').map(c => [c.num, 2])];
const N = +process.argv[2] || 200, S0 = +process.argv[3] || 1;
let errors = 0, ends = {}, totalActs = 0, setpicks = 0, undos = 0;
// risposte malformate: nessuna deve passare né cambiare lo stato
const deep = JSON.parse('{"__proto__":{"length":1},"length":1,"0":1}');
const BAD = [undefined, NaN, Infinity, -2, 1.5, 1e9, '0', '', true, {}, deep, { surrender: true }, 'constructor', [[1]], [null], [NaN], ['1'], [-1], [1e9], [{}], ['__proto__'], Array.from({ length: 5000 }, (_, i) => i + 1e6)];
function tryBad(d) {
  const pr = d.pending, n = d.actions.length, before = JSON.stringify([d.view(0), d.view(1)]);
  for (const a of [...BAD, ...(pr.pass ? [] : [-1]), ...(pr.cancel ? [] : [null])]) {
    let ok = false; try { d.answer(pr.player, a); } catch (e) { ok = e instanceof PromptError; }
    if (!ok || d.pending !== pr || d.actions.length !== n) throw new Error('risposta malformata accettata o errore del motore: ' + pr.type + ' ' + JSON.stringify(a));
  }
  try { d.answer(1 - pr.player, 0); throw new Error('ha risposto chi non doveva'); } catch (e) { if (!(e instanceof PromptError)) throw e; }
  if (JSON.stringify([d.view(0), d.view(1)]) !== before) throw new Error('stato cambiato da una risposta malformata: ' + pr.type);
}
// nessuna carta nascosta deve arrivare a chi guarda con il suo codice (o dal Deck avversario anche solo con l'uid)
function audit(d, v) {
  const walk = o => {
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if (!o || typeof o !== 'object') return;
    const c = o.uid && d.cards[o.uid];
    if (c && c.owner !== v && c.ctrl !== v) {
      if (o.code && !d.chain.some(L => L.c === c) && ((d.onField(c) && !c.faceup) || (c.loc === 'ban' && c.bfd) || ['deck', 'extra', 'hand'].includes(c.loc))) throw new Error('carta nascosta visibile a ' + v + ': ' + d.name(c) + ' in ' + c.loc);
      if (c.loc === 'deck' || c.loc === 'extra') throw new Error('uid di una carta nel Deck visibile a ' + v);
    }
    Object.values(o).forEach(walk);
  };
  walk(d.view(v));
}
function rnd(n, r) { return Math.floor(r() * n); }
for (let s = S0; s < S0 + N; s++) {
  let seed = s * 7919; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let d, steps = 0, idleCount = 0, lastTurn = 0;
  try {
    const decks = s % 2 ? [STAPLE_DECK, STAPLE_DECK] : undefined;
    d = new Duel({ seed: s, names: ['A', 'B'], decks, rv: 3 - s % 3 });
    while (d.pending && steps < 3000 && d.turnCount < 40) {
      steps++;
      if (steps % 3 === 0) { audit(d, 0); audit(d, 1); }
      if (steps % 20 === 0) tryBad(d);
      if (d.canCancel() && r() < 0.25) {
        const n = d.idleMark.n, logLen = d.logs.length;
        d = Duel.replay({ seed: s, names: ['A', 'B'], decks, actions: d.actions.slice(0, n), rv: d.rv });
        if (!d.pending || d.pending.type !== 'idle' || d.logs.length !== logLen) { console.log('ANNULLA ROTTO seme', s); errors++; break; }
        undos++; continue;
      }
      const pr = d.pending; let a;
      if (d.turnCount !== lastTurn) { lastTurn = d.turnCount; idleCount = 0; }
      if (pr.type === 'select') {
        if (pr.cancel && r() < 0.2) a = null;
        else { const k = pr.min + rnd(pr.max - pr.min + 1, r); const ids = pr.cards.map(c => c.uid).sort(() => r() - 0.5); a = ids.slice(0, k); }
      } else if (pr.type === 'setpick') { setpicks++; a = pr.sets[rnd(pr.sets.length, r)].slice().reverse(); }
      else if (pr.type === 'option') a = rnd(pr.options.length, r);
      else if (pr.type === 'zone') a = rnd(pr.zones.length, r);
      else if (pr.type === 'idle') {
        idleCount++;
        const non = pr.options.filter(o => o.k !== 'phase' && o.k !== 'pos');
        if (non.length && idleCount < 25 && r() < 0.85) a = non[rnd(non.length, r)].id;
        else { const ph = pr.options.filter(o => o.k === 'phase'); a = ph[rnd(ph.length, r)].id; }
      } else { a = (r() < 0.6 || !pr.pass) ? rnd(pr.options.length, r) : -1; }
      d.answer(pr.player, a);
    }
    totalActs += d.actions.length;
    const k = d.winner !== null ? 'vittoria' : d.pending ? 'limite' : 'fine?';
    ends[k] = (ends[k] || 0) + 1;
    // verifica replay
    if (s % 10 === 0) { const d2 = Duel.replay({ seed: s, names: ['A', 'B'], decks, actions: d.actions, rv: d.rv }); if (JSON.stringify(d2.view(0)) !== JSON.stringify(d.view(0))) { console.log('REPLAY DIVERSO seme', s); errors++; } }
  } catch (e) {
    errors++; console.log('ERRORE seme', s, 'turno', d && d.turnCount, e.stack.split('\n').slice(0, 6).join('\n'));
    if (d) console.log(d.logs.slice(-8).map(l => l.t).join('\n'));
    if (errors > 5) break;
  }
}
console.log('partite', N, 'errori', errors, ends, 'azioni medie', Math.round(totalActs / N), 'scelte materiali', setpicks, 'annullate', undos);
if (errors) process.exit(1);
