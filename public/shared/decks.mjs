import { cleanRar } from './rarity.mjs';
// Regole di costruzione dei mazzi (uguali per client e server).
import { CARDS } from '../carddata.mjs';
import { BANLIST } from '../banlist.mjs';

export const MAIN_MIN = 40, MAIN_MAX = 60, EXTRA_MAX = 15;

// mazzo base Teletubbylandia (40 + 15), sempre disponibile per tutti
export const STARTER = (() => {
  const main = [], extra = [];
  for (const c of Object.values(CARDS)) if (c.set === 'teletubbylandia') for (let i = 0; i < c.copies; i++) (c.zone === 'extra' ? extra : main).push(c.num);
  return { id: 'starter', name: 'Teletubbylandia (base)', main, extra, cover: '32', starter: true };
})();

// solo codici veri: 'constructor' e simili esistono su ogni oggetto ma non sono carte
const card = k => Object.hasOwn(CARDS, k) ? CARDS[k] : null;

// copie massime consentite di una carta
export function maxCopies(code) {
  const c = card(code); if (!c || c.set === 'token') return 0;
  if (BANLIST.proibite.includes(code)) return 0;
  let n = 3;
  if (c.limit) n = Math.min(n, c.limit);
  if (BANLIST.limitate.includes(code)) n = Math.min(n, 1);
  if (BANLIST.semilimitate.includes(code)) n = Math.min(n, 2);
  return n;
}

// ritorna l'elenco dei problemi (vuoto = mazzo valido)
export function deckProblems(d) {
  const errs = [];
  if (!d || !Array.isArray(d.main) || !Array.isArray(d.extra)) return ['Mazzo non valido'];
  if (d.main.length < MAIN_MIN) errs.push(`Il Main Deck ha ${d.main.length} carte: ne servono almeno ${MAIN_MIN}.`);
  if (d.main.length > MAIN_MAX) errs.push(`Il Main Deck ha ${d.main.length} carte: massimo ${MAIN_MAX}.`);
  if (d.extra.length > EXTRA_MAX) errs.push(`L'Extra Deck ha ${d.extra.length} carte: massimo ${EXTRA_MAX}.`);
  const count = {};
  for (const k of d.main) { const c = card(k); if (!c) { errs.push('Carta sconosciuta: ' + k); continue; } if (c.zone === 'extra') errs.push(c.name + ' va nell\'Extra Deck.'); count[k] = (count[k] || 0) + 1; }
  for (const k of d.extra) { const c = card(k); if (!c) { errs.push('Carta sconosciuta: ' + k); continue; } if (c.zone !== 'extra') errs.push(c.name + ' va nel Main Deck.'); count[k] = (count[k] || 0) + 1; }
  for (const [k, n] of Object.entries(count)) {
    const m = maxCopies(k);
    if (n > m) errs.push(m === 0 ? CARDS[k].name + ' è proibita.' : `${CARDS[k].name}: massimo ${m} ${m === 1 ? 'copia' : 'copie'} (ne hai ${n}).`);
  }
  return errs;
}

// formato per il motore: [[codice, quante], ...]
export function deckForEngine(d) {
  const m = new Map();
  for (const k of [...d.main, ...d.extra]) m.set(k, (m.get(k) || 0) + 1);
  return [...m];
}
// copia pulita (solo i campi che servono) di un mazzo arrivato dal client
export function cleanDeck(d) {
  const o = d && typeof d === 'object' ? d : {};
  const str = (x, n) => (typeof x === 'string' || typeof x === 'number' ? String(x) : '').slice(0, n);
  const list = (a, n) => (Array.isArray(a) ? a : []).slice(0, n).map(x => str(x, 10));
  const out = { id: str(o.id, 40), name: str(o.name, 40) || 'Mazzo', main: list(o.main, 80), extra: list(o.extra, 30), cover: str(o.cover, 10) };
  const rar = cleanRar(o.rar, [...out.main, ...out.extra]); if (Object.keys(rar).length) out.rar = rar;
  return out;
}
