// Prova automatica delle lezioni del tutorial: per ogni lezione gioca la "solution" e controlla che si arrivi alla fine.
import { LocalGame, matches } from '../public/tutorial/runner.mjs';
import { LESSONS } from '../public/tutorial/lessons.mjs';
import { LESSON_IDS } from '../public/tutorial/ids.mjs';
if (JSON.stringify(LESSONS.filter(l => !l.soon).map(l => l.id)) !== JSON.stringify(LESSON_IDS)) { console.log('ERR public/tutorial/ids.mjs non combacia con lessons.mjs'); process.exit(1); }

const only = process.argv[2];
let bad = 0;
for (const L of LESSONS) {
  if (L.soon || (only && L.id !== only)) continue;
  const g = new LocalGame(L);
  const sol = L.solution.flatMap(x => Array(x.n || 1).fill(x));
  let err = null, guard = 0;
  while (!g.done && !g.failed && guard++ < 400) {
    const st = g.step;
    if (st && st.say) { g.ack(); continue; }
    const nx = sol[0];
    if (nx && nx.ui) { sol.shift(); g.uiEvent(nx.ui); continue; }
    const pr = g.d.pending;
    if (!pr) { err = 'nessuna scelta in attesa'; break; }
    if (pr.player !== 0) { err = 'tocca al fantoccio ma è fermo'; break; }
    const v = g.view().prompt;
    if (nx && (nx.pick || nx.set || nx.option !== undefined) && pr.type === 'idle') { console.log('  ' + L.id + ': scelta non chiesta, salto ' + JSON.stringify(nx)); sol.shift(); continue; }
    let a;
    if (['idle', 'chain', 'trigger'].includes(pr.type)) {
      const i = nx && nx.opt ? v.options.findIndex(o => matches(g.d, o, nx.opt)) : -1;
      if (i >= 0) { a = v.options[i].id; sol.shift(); }
      else if (pr.type === 'idle') { err = 'menu senza la mossa attesa ' + JSON.stringify(nx) + ' — opzioni: ' + v.options.map(o => o.label + (o.uid ? ' ' + g.d.cards[o.uid].code : '')).join(', '); break; }
      else if (v.pass) a = -1;
      else a = 0;
    } else if (pr.type === 'select') {
      if (nx && nx.pick) { sol.shift(); a = nx.pick.map(code => { const c = pr.cards.find(x => x.code === code && !(a0 => 0)()); return c; }); a = []; for (const code of nx.pick) { const c = pr.cards.find(x => x.code === code && !a.includes(x.uid)); if (c) a.push(c.uid); } }
      else a = pr.cards.slice(0, Math.max(pr.min, 1)).map(c => c.uid);
    } else if (pr.type === 'setpick') {
      if (nx && nx.set) { sol.shift(); const want = [...nx.set].sort().join(); const s = pr.sets.find(s => s.map(u => g.d.cards[u].code).sort().join() === want); a = s || pr.sets[0]; if (!s) console.log('  (set non trovato, uso il primo)'); }
      else a = pr.sets[0];
    } else if (pr.type === 'option') { if (nx && nx.option !== undefined) { sol.shift(); a = nx.option; } else a = 0; }
    else if (pr.type === 'zone') a = 0;
    else a = 0;
    if (process.env.V) console.log("   ", g.stepIdx, pr.type, pr.title, JSON.stringify(a), (pr.options||[]).map(o => o.label).join(" / "));
    if (!g.answer(a)) { err = 'risposta rifiutata (' + pr.type + ' ' + JSON.stringify(a) + ') al passo ' + g.stepIdx + ' «' + (st && st.goal) + '»'; break; }
  }
  const ok = g.done && !err;
  if (!ok) bad++;
  console.log((ok ? 'OK  ' : 'ERR ') + L.id.padEnd(11) + (ok ? '' : (err || (g.failed ? 'lezione fallita' : 'bloccata')) + ' — passo ' + g.stepIdx + ': ' + JSON.stringify(g.step && (g.step.goal || g.step.say).slice(0, 60))));
  if (!ok) console.log('    ultimi log:', g.d.logs.slice(-6).map(l => l.t).join(' | '));
}
console.log(bad ? bad + ' lezioni con problemi' : 'Tutte le lezioni ok');
process.exit(bad ? 1 : 0);
