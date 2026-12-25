// Quello che server e client devono sapere allo stesso modo sui replay: le etichette e le carte rappresentative.
import { CARDS } from '../carddata.mjs';

export const TAGS = ['Epico', 'Rimonta', 'OTK', 'Combo', 'Topdeck', 'Handtrap', 'Testa a testa', 'Sfortuna', 'Balotta', 'Rosicata', 'Da rivedere', 'Torneo'];
export const MAX_TAGS = 4, MAX_REPS = 3;

export const forza = c => (CARDS[c].zone === 'extra' ? 1e5 : 0) + (CARDS[c].kind === 'monster' ? 1e4 : 0) + (CARDS[c].atk || 0);
// carte di quel giocatore che si sono viste: sul Terreno, al Cimitero o bandite
export function carteViste(duel, p) {
  const L = [...duel.emz]; for (const P of duel.P) L.push(...P.m, ...P.s, P.f, ...P.gy, ...P.ban);
  return [...new Set(L.filter(c => c && c.faceup && c.owner === p && CARDS[c.code].set !== 'token').map(c => c.code))];
}
// tre carte: la copertina del mazzo se è stata scelta, poi le più forti che si sono viste, poi le più forti del mazzo
export function rappresentative(deck, viste = [], cover) {
  const T = (deck || []).map(x => (Array.isArray(x) ? x[0] : x)).filter(c => CARDS[c]), L = [];
  for (const gruppo of [[cover], [...viste].sort((a, b) => forza(b) - forza(a)), [...T].sort((a, b) => forza(b) - forza(a))]) for (const c of gruppo) if (c && T.includes(c) && !L.includes(c) && L.length < MAX_REPS) L.push(c);
  return L;
}
export const chiInizia = d => (d.turnCount ? (d.turnCount % 2 ? d.tp : 1 - d.tp) : null);
