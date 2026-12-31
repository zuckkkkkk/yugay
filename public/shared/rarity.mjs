// Rarità delle carte, birre (la valuta del gioco) e buste. Regole uguali per client e server.
// Grafica: colori di nome, stelle e attributo in public/rarbase.js, effetti animati in public/rarityfx.js.
import { CARDS } from '../carddata.mjs';

// dalla più comune alla più rara. cost = birre per sbloccarla direttamente su una carta scelta;
// rate = probabilità per carta nelle buste (%). over = solo per le carte che hanno la versione overframe.
// Le buste sono tutte foil: il 46,25% che nella tabella era delle Comuni va alle Rare (22 + 46,25), il resto è com'era.
export const RARITIES = [
  { id: 'c', name: 'Comune', cost: 0, rate: 0 },
  { id: 'r', name: 'Rara', cost: 2, rate: 68.25 },
  { id: 'sr', name: 'Super Rara', cost: 4, rate: 11.5 },
  { id: 'ur', name: 'Ultra Rara', cost: 6, rate: 7 },
  { id: 'shr', name: 'Shatterfoil Rara', cost: 9, rate: 4 },
  { id: 'stf', name: 'Starfoil Rara', cost: 12, rate: 2.8 },
  { id: 'scr', name: 'Segreta Rara', cost: 18, rate: 2 },
  { id: 'pr', name: 'Prismatica Rara', cost: 25, rate: 1.4 },
  { id: 'ult', name: 'Ultimate Rara', cost: 35, rate: 1 },
  { id: 'gr', name: 'Gold Rara', cost: 40, rate: .8 },
  { id: 'gh', name: 'Ghost Rara', cost: 55, rate: .6 },
  { id: 'pl', name: 'Platinum Rara', cost: 80, rate: .4 },
  { id: 'an', name: 'Overframe', cost: 110, rate: .15, over: true, pity: 50 },
  { id: 'cr', name: 'Starlight', cost: 200, rate: .1, over: true, pity: 100 },
];
export const RAR = Object.fromEntries(RARITIES.map(r => [r.id, r]));
export const isRarity = id => !!RAR[id] && id !== 'c';
// carte che hanno la versione overframe (immagini in public/img/over, fatte da strumenti/build_over.py)
export const OVER = ['09', '10', '11', '12', '13', '15', '16', '21', '22', '23', '25', '27', '28', '31', '33', '34', '35'];
export const canHave = (code, r) => r === 'c' || (!!CARDS[code] && isRarity(r) && (!RAR[r].over || OVER.includes(code)));

// ---- birre ----
export const LESSON_BEERS = 5; // per ogni tutorial completato, una volta sola
export const DAILY_BEERS = 1;  // al primo accesso di ogni giorno (giorno italiano, lo decide il server)
export const WIN_BEERS = 3;    // per ogni partita 1 contro 1 vinta (singola o match al meglio di 3), mai da soli
export const MAX_BET = 999;     // posta massima di un Birre Match
export const AFK_MINUTES = 30; // Birre Match: dopo questa attesa si può reclamare la vittoria se l'altro non gioca
export const CLAIM_MINUTES = 15; // Classificata: chi non muove per tutto questo tempo può perdere
export const MIN_MINUTES = 5;  // la partita deve durare almeno così, dall'inizio alla fine, per dare birre

// ---- buste ----
export const PACK_CARDS = 8, PACK_COST = 1, MAX_OPEN = 10;
export const PACKS = [
  { id: 'teletubbylandia', name: 'Teletubbylandia', sub: 'Zona Demilitarizzata' },
  { id: 'staple', name: 'Brutte Balotte', sub: 'Le staple per tutti i mazzi' },
];
export const packCards = pack => Object.values(CARDS).filter(c => c.set === pack).map(c => c.num);
// archetipi (le staple non lo sono): ognuno ha il suo album nel profilo. Un nuovo mazzo entra da solo, con il nome della sua busta
export const ARCHETYPES = [...new Set(Object.values(CARDS).map(c => c.set))].filter(s => s && s !== 'staple' && s !== 'token')
  .map(id => { const cards = packCards(id).sort(); return { id, name: (PACKS.find(p => p.id === id) || {}).name || id[0].toUpperCase() + id.slice(1), cards, cover: cards.find(c => OVER.includes(c)) || cards[0] }; });
// la rarità più alta che una carta può avere
export const topRarity = code => RARITIES.filter(r => r.id !== 'c' && canHave(code, r.id)).pop().id;
// probabilità di una busta: [[rarità, %], ...]. Dove mancano le overframe la loro quota va alla Platinum.
export function packRates(pack) {
  const over = packCards(pack).some(c => OVER.includes(c)); let extra = 0; const out = [];
  for (const r of RARITIES) if (r.rate) { if (r.over && !over) extra += r.rate; else out.push([r.id, r.rate]); }
  if (extra) out[out.length - 1][1] += extra;
  return out;
}
// ---- inventario ----
// owned[codice][rarità] = copie (massimo 3); ogni copia in più diventa 20 frammenti di quella rarità, e con 100 si prende
// un ticket che vale una copia a scelta di quella rarità.
export const MAX_COPIES = 3, FRAG_DUP = 20, FRAG_TICKET = 100;
export const ownedOf = (w, code, r) => (w.owned[code] || {})[r] || 0;
export function grant(w, code, r) {
  const n = ownedOf(w, code, r);
  if (n >= MAX_COPIES) { w.frags[r] = (w.frags[r] || 0) + FRAG_DUP; return { code, r, n, frag: FRAG_DUP }; }
  (w.owned[code] = w.owned[code] || {})[r] = n + 1; return { code, r, n: n + 1 };
}
// Apre una busta: 8 carte foil, dalla più comune alla più rara. w = portafoglio (viene aggiornato), rnd = () => [0, 1).
// Garanzia: una rarità con pity: N esce al più tardi alla N-esima busta dall'ultima volta.
export function openPack(w, pack, rnd) {
  const rates = packRates(pack), cards = packCards(pack), pity = w.pity[pack] = w.pity[pack] || {}, order = RARITIES.map(r => r.id), byRar = (a, b) => order.indexOf(a) - order.indexOf(b);
  const pick = () => { let x = rnd() * 100; for (const [id, p] of rates) if ((x -= p) < 0) return id; return rates[0][0]; };
  const got = Array.from({ length: PACK_CARDS }, pick);
  for (const [id] of rates) {
    if (!RAR[id].pity) continue;
    if (!got.includes(id) && (pity[id] || 0) + 1 >= RAR[id].pity) { got.sort(byRar); got[0] = id; }
    pity[id] = got.includes(id) ? 0 : (pity[id] || 0) + 1;
  }
  return got.sort(byRar).map(r => { const can = cards.filter(c => canHave(c, r)); return grant(w, can[rnd() * can.length | 0], r); });
}

// ---- rarità nei mazzi ----
// rar[codice] = rarità di ogni copia, es. ['ur', 'c', 'gh']; le copie che mancano sono Comuni. n = quante copie ha il mazzo.
export function cleanRar(rar, cards) {
  const n = {}, out = {}; for (const c of cards) n[c] = (n[c] || 0) + 1;
  if (rar && typeof rar === 'object') for (const [k, v] of Object.entries(rar)) {
    if (!n[k] || !Array.isArray(v)) continue;
    const a = v.slice(0, n[k]).map(r => canHave(k, r) ? r : 'c'); while (a.length && a[a.length - 1] === 'c') a.pop();
    if (a.length) out[k] = a;
  }
  return out;
}
// quali carte del duello hanno una rarità: { uid: rarità }. cards = duel.cards, rars = le rar dei due mazzi
export function rarByUid(cards, rars) {
  const n = {}, out = {}; // nid = numero di creazione: gli uid si scambiano durante il duello, lui no
  for (const c of Object.values(cards).sort((a, b) => a.nid - b.nid)) { const k = c.owner + c.code, i = n[k] = (n[k] ?? -1) + 1, a = (rars[c.owner] || {})[c.code], r = Array.isArray(a) && a[i]; if (r && r !== 'c') out[c.uid] = r; }
  return out;
}
