// Partite casuali per scovare errori del motore. uso: node strumenti/fuzz.mjs [partite] [seme iniziale]
import { Duel, DECK_TELETUBBYLANDIA } from '../public/shared/engine.mjs';
import { CARDS } from '../public/carddata.mjs';
// metà delle partite con le staple aggiunte al mazzo (2 copie ciascuna)
const STAPLE_DECK = [...DECK_TELETUBBYLANDIA, ...Object.values(CARDS).filter(c => c.set === 'staple').map(c => [c.num, 2])];
const N = +process.argv[2] || 200, S0 = +process.argv[3] || 1;
let errors = 0, ends = {}, totalActs = 0, setpicks = 0, undos = 0;
function rnd(n, r) { return Math.floor(r() * n); }
for (let s = S0; s < S0 + N; s++) {
  let seed = s * 7919; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let d, steps = 0, idleCount = 0, lastTurn = 0;
  try {
    const decks = s % 2 ? [STAPLE_DECK, STAPLE_DECK] : undefined;
    d = new Duel({ seed: s, names: ['A', 'B'], decks, rv: [1, 2, 2.5, 3, 4, 5, 5, 5][s % 8] });
    while (d.pending && steps < 3000 && d.turnCount < 40) {
      steps++;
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
