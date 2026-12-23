// Prova del tutorial "a caso": un giocatore che sceglie a caso fra tutto quello che la lezione gli permette
// deve arrivare sempre in fondo, senza mai restare senza mosse. uso: node strumenti/tutorial-fuzz.mjs [partite] [lezione]
import { LocalGame } from '../public/tutorial/runner.mjs';
import { LESSONS } from '../public/tutorial/lessons.mjs';
const N = +process.argv[2] || 60, only = process.argv[3]; let bad = 0;
for (const L of LESSONS) {
  if (L.soon || L.exam || (only && L.id !== only)) continue; const errs = {}; let ko = 0, back = 0;
  for (let n = 1; n <= N; n++) {
    let s = n * 7919; const rnd = k => { s = (s * 16807) % 2147483647; return s % k; };
    const g = new LocalGame(L); let err = null, guard = 0;
    while (!g.done && !g.failed && !err) {
      if (guard++ > 300) { err = 'giro infinito'; break; }
      const st = g.step; if (st.say) { g.ack(); continue; }
      if (rnd(12) === 0) { g.uiEvent(['detail', 'extra', 'gy'][rnd(3)]); continue; }
      if (rnd(15) === 0 && g.undo()) continue; if (g.retry && rnd(40) === 0) { g.retry(); continue; }
      const p = g.view().prompt; if (!p) { err = 'nessuna scelta'; break; }
      let a; if (p.options && ['idle', 'chain', 'trigger'].includes(p.type)) { const k = p.options.length + (p.pass ? 1 : 0); if (!k) { if (st.ui) { g.uiEvent(['detail', 'extra', 'gy'][rnd(3)]); continue; } err = 'nessuna mossa (' + p.type + ')'; break; } const i = rnd(k); a = i < p.options.length ? p.options[i].id : -1; }
      else if (p.type === 'select') { const c = p.cards.map(x => x.uid).sort(() => rnd(3) - 1), k = p.min + rnd(Math.min(p.max, c.length) - p.min + 1); a = c.slice(0, k); }
      else if (p.type === 'setpick') a = p.sets[rnd(p.sets.length)]; else a = rnd((p.options || p.zones || [0]).length);
      if (process.env.V) console.log(g.stepIdx, p.type, p.title, JSON.stringify(a));
      if (!g.answer(a) && guard > 290) err = 'risposta sempre rifiutata (' + p.type + ')';
    }
    if (g.forced) { back += g.forced; } if (g.failed) err = 'fallita'; if (err) { ko++; const k = err + ' al passo ' + g.stepIdx + ': ' + (g.step && g.step.goal); errs[k] = (errs[k] || 0) + 1; }
  }
  if (ko) bad++; console.log((ko ? 'ERR ' : 'OK  ') + L.id.padEnd(11) + (ko ? ko + '/' + N + ' ' : '') + (back ? '(tornata indietro da sola ' + back + ' volte) ' : '') + Object.entries(errs).map(([k, v]) => '\n      ' + v + '× ' + k).join(''));
}
console.log(bad ? bad + ' lezioni si possono bloccare' : 'Nessuna lezione si blocca'); process.exit(bad ? 1 : 0);
