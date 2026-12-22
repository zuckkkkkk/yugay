// Prove di regole su situazioni preparate a mano. uso: node strumenti/scenari.mjs
import { Duel, DECK_TELETUBBYLANDIA } from '../public/shared/engine.mjs';
import { RoomCore } from '../public/shared/room.mjs';
import { STARTER } from '../public/shared/decks.mjs';
let fails = 0;
function setup(seed = 5) {
  const d = new Duel({ seed, names: ['T', 'O'], rv: 2 });
  return d;
}
function toHand(d, p, code) { const c = [...d.P[p].deck, ...d.P[p].extra].find(x => x.code === code); d.removeCard(c); c.loc = 'hand'; d.P[p].hand.push(c); return c; }
function clearHand(d, p) { for (const c of [...d.P[p].hand]) { d.removeCard(c); c.loc = 'deck'; d.P[p].deck.unshift(c); } }
function pick(d, re, p) { const pr = d.pending; if (!pr) throw new Error('nessun prompt'); let o = pr.options.findIndex(o => re.test(o.label) && !/Posiziona/.test(o.label)); if (o < 0) o = pr.options.findIndex(o => o.uid && re.test(d.name(d.cards[o.uid])) && !/Posiziona|Evoca normalmente/.test(o.label)); if (o < 0) throw new Error('opzione non trovata ' + re + ' in ' + JSON.stringify(pr.options.map(o => o.label + (o.uid ? '/' + d.name(d.cards[o.uid]) : '')))); d.answer(pr.player, o); while (d.pending && d.pending.type === "zone" && d.pending.zones[0].loc === "s") d.answer(d.pending.player, 0); }
function pickCard(d, re) { const pr = d.pending; const c = pr.cards.find(c => re.test(d.name(d.cards[c.uid]))); if (!c) throw new Error('carta non trovata ' + re + ' tra ' + pr.cards.map(c => d.name(d.cards[c.uid]))); d.answer(pr.player, [c.uid]); }
function pass(d) { d.answer(d.pending.player, -1); }
function check(name, ok, d) { console.log((ok ? 'OK  ' : 'NO  ') + name); if (!ok) { fails++; console.log(d.logs.slice(-14).map(l => '   | ' + l.t).join('\n')); } }
function untilSelect(d) { for (let i = 0; i < 10 && d.pending.type !== 'select'; i++) { if (idleOf(d)) throw new Error('arrivato a idle senza selezione: ' + d.logs.slice(-5).map(l=>l.t).join(' / ')); auto(d, 1); } }
function idleOf(d) { return d.pending && d.pending.type === 'idle'; }
function auto(d, max = 30) { // risponde in automatico a scelte semplici finché non arriva un idle
  for (let i = 0; i < max && d.pending && !idleOf(d); i++) {
    const pr = d.pending;
    if (pr.type === 'zone') d.answer(pr.player, 0);
    else if (pr.type === 'select') d.answer(pr.player, pr.cards.slice(0, Math.max(pr.min, 1)).map(c => c.uid));
    else if (pr.type === 'setpick') d.answer(pr.player, pr.sets[0]);
    else if (pr.type === 'option') d.answer(pr.player, 0);
    else d.answer(pr.player, -1);
  }
}


// Versione pulita: costruiamo un generatore "Main Phase" su uno stato preparato
function stage(seed, prep, decks) {
  const d = new Duel({ seed, names: ['T', 'O'], rv: 2, decks });
  while (d.pending && d.pending.type === 'option') d.answer(d.pending.player, 0);
  const T = d.tp, O = 1 - T; clearHand(d, T); clearHand(d, O);
  prep(d, T, O);
  d.turnCount = 3; d.gen = (function* () { try { d.setPhase('main1'); const nx = yield* d.mainPhase(); if (nx === 'battle') { d.setPhase('battle'); yield* d.battlePhase(); } } catch (e) { if (e.constructor.name !== 'GameOver') throw e; } })(); d.advance(undefined);
  return { d, T, O };
}
function fieldMon(d, p, code, pos = 'atk') { const c = [...d.P[p].deck, ...d.P[p].extra, ...d.P[p].gy].find(x => x.code === code); d.removeCard(c); const z = d.P[p].m.indexOf(null); c.loc = 'm'; c.seq = z; c.ctrl = p; c.faceup = true; c.pos = pos; c.fid = ++d.fieldIdc; c.summonTurn = 0; c.attacks = []; d.P[p].m[z] = c; return c; }
function fieldST(d, p, code, faceup) { const c = [...d.P[p].deck].find(x => x.code === code); d.removeCard(c); if (d.data(c).prop === 'terreno') { c.loc = 'f'; d.P[p].f = c; } else { const z = d.P[p].s.indexOf(null); c.loc = 's'; c.seq = z; d.P[p].s[z] = c; } c.ctrl = p; c.faceup = !!faceup; c.setTurn = 0; c.fid = ++d.fieldIdc; return c; }

// A) Cesco (avversario) contro Jacopo evocato da Si Esce Stasera?
try {
  const { d, T, O } = stage(21, (d, T, O) => { toHand(d, T, '06'); toHand(d, O, '13'); });
  pick(d, /Si Esce/);
  // scelta del mostro dal Deck
  untilSelect(d);
  pickCard(d, /Jacopo/);
  while (d.pending.type === 'zone' || d.pending.type === 'option') d.answer(d.pending.player, 0);
  // ora trigger: Jacopo obbligatorio va da solo; l'avversario sceglie Cesco
  check('A: all\'avversario viene proposto Cesco', d.pending.type === 'trigger' && d.pending.player === O, d);
  pick(d, /Cesco/);
  auto(d, 10);
  const catta = d.P[T].hand.some(c => c.code === '11');
  check('A: Jacopo annullato da Cesco (Catta NON aggiunta)', !catta, d);
  check('A: Cesco al Cimitero', d.P[O].gy.some(c => c.code === '13'), d);
} catch (e) { fails++; console.log('ERR ', 'A) Cesco (avversario) contro Jacopo evocato da Si Esce Stasera?', e.message); }

// B) Bestemmia in Chat annulla una Magia
try {
  const { d, T, O } = stage(22, (d, T, O) => { toHand(d, T, '03'); fieldST(d, O, '01', false); fieldMon(d, O, '15'); });
  pick(d, /Chat del Gruppo/);
  check('B: l\'avversario può rispondere con Bestemmia', d.pending.type === 'chain' && d.pending.player === O, d);
  pick(d, /Bestemmia/); auto(d, 10);
  check('B: La Chat del Gruppo annullata e al Cimitero', d.P[T].gy.some(c => c.code === '03') && !d.P[T].hand.some(c => ['12', '25'].includes(c.code)), d);
} catch (e) { fails++; console.log('ERR ', 'B) Bestemmia in Chat annulla una Magia', e.message); }

// C) Mondox immune a effetti non bersaglio (Guardiani del Red)
try {
  const { d, T, O } = stage(23, (d, T, O) => { fieldMon(d, T, '17'); fieldMon(d, O, '27'); });
  pick(d, /Schitarrata/); untilSelect(d);
  const m = d.pending.cards.find(c => d.cards[c.uid].code === '27'); d.answer(d.pending.player, [m.uid]); auto(d, 5);
  check('C: Mondox non viene distrutto (effetto non bersaglio)', d.P[O].m.some(c => c && c.code === '27'), d);
} catch (e) { fails++; console.log('ERR ', 'C) Mondox immune a effetti non bersaglio (Guardiani del Red)', e.message); }

// D) Zucco CEO bersaglia Mondox e ne prende il controllo
try {
  const { d, T, O } = stage(24, (d, T, O) => { const z = fieldMon(d, T, '33'); fieldMon(d, O, '27'); });
  pick(d, /Assunto/); pickCard(d, /Mondox/); auto(d, 5);
  check('D: Zucco CEO prende Mondox (bersaglio)', d.P[T].m.some(c => c && c.code === '27'), d);
} catch (e) { fails++; console.log('ERR ', 'D) Zucco CEO bersaglia Mondox e ne prende il controllo', e.message); }

// E) Tortellino Man annulla un effetto che lo bersaglia
try {
  const { d, T, O } = stage(25, (d, T, O) => { fieldMon(d, T, '28'); fieldMon(d, O, '35'); toHand(d, O, '03'); });
  pick(d, /Parme canta/); pickCard(d, /Tortellino/);
  check('E: Tortellino può rispondere', d.pending.type === 'chain' && d.pending.player === O, d);
  pick(d, /Tortellino/); auto(d, 6);
  check('E: Tortellino resta, Parme distrutto', d.P[O].m.some(c => c && c.code === '35') && d.P[T].gy.some(c => c.code === '28'), d);
} catch (e) { fails++; console.log('ERR ', 'E) Tortellino Man annulla un effetto che lo bersaglia', e.message); }

// F) Catta distrutta da Jacopo distrugge un'altra carta
try {
  const { d, T, O } = stage(26, (d, T, O) => { fieldMon(d, T, '22'); fieldMon(d, T, '11'); fieldMon(d, O, '34'); fieldMon(d, O, '15'); });
  pick(d, /Distruggi Catta/); pickCard(d, /Catta/); pickCard(d, /Zucco/); untilSelect(d);
  pickCard(d, /Fede/); auto(d, 6);
  check('F: Zucco e Fede distrutti, Catta al Cimitero', d.P[O].gy.some(c => c.code === '34') && d.P[O].gy.some(c => c.code === '15') && d.P[T].gy.some(c => c.code === '11'), d);
} catch (e) { fails++; console.log('ERR ', "F) Catta distrutta da Jacopo distrugge un'altra carta", e.message); }

// G) Asche: evocazione quando un'altra carta Teletubbylandia! viene bandita (Mirco va a Montombraro)
try {
  const { d, T, O } = stage(27, (d, T, O) => { toHand(d, T, '09'); const f = d.P[T].deck.find(c => c.code === '25'); d.removeCard(f); f.loc = 'gy'; d.P[T].gy.push(f); const j = d.P[T].deck.find(c => c.code === '22'); d.removeCard(j); j.loc = 'gy'; d.P[T].gy.push(j); });
  pick(d, /Montombraro/); untilSelect(d);
  pickCard(d, /Jacopo/);
  while (d.pending.type === 'zone' || d.pending.type === 'option') d.answer(d.pending.player, 0);
  // trigger: Jacopo (obbligatorio) + Asche (facoltativo) dalla mano
  let sawAsche = false;
  for (let i = 0; i < 12 && d.pending && d.pending.type !== 'idle'; i++) {
    const pr = d.pending;
    if (pr.type === 'trigger' && pr.options.some(o => /Asche/.test(o.label))) { sawAsche = true; pick(d, /Evoca Asche/); }
    else auto(d, 1);
  }
  check('G: Asche si evoca quando Mirco viene bandito', sawAsche && d.monsters(T).some(c => c.code === '09'), d);
} catch (e) { fails++; console.log('ERR ', "G) Asche: evocazione quando un'altra carta Teletubbylandia! viene bandita (Mirco va a Montombraro)", e.message); }

// H) Danno perforante con Tortellino Man
try {
  const { d, T, O } = stage(28, (d, T, O) => { fieldMon(d, T, '35'); fieldMon(d, T, '17'); fieldMon(d, O, '28', 'def'); });
  pick(d, /Battle Phase/); while (d.pending.type === 'chain') pass(d);
  const pr = d.pending; if (pr.type !== 'idle') throw new Error('atteso idle in BP: ' + pr.type); const i = pr.options.findIndex(o => o.k === 'atk' && d.cards[o.uid].code === '17'); d.answer(T, i); auto(d, 6);
  check('H: perforante 2700-2600 = 100 danni', d.P[O].lp === 7900, d);
} catch (e) { fails++; console.log('ERR ', 'H) Danno perforante con Tortellino Man', e.message); }
// I) Asche bandita insieme ad altre carte (costo di Mondox): si aggiunge alla mano, non si evoca
try {
  const { d, T, O } = stage(29, (d, T, O) => { toHand(d, T, '27'); for (const k of ['09', '25', '22']) { const x = d.P[T].deck.find(c => c.code === k); d.removeCard(x); x.loc = 'gy'; d.P[T].gy.push(x); } });
  pick(d, /bandendo 3/);
  let offered = [];
  for (let i = 0; i < 15 && d.pending && d.pending.type !== 'idle'; i++) { const pr = d.pending; if (pr.type === 'trigger') { offered.push(...pr.options.map(o => o.label)); const k = pr.options.findIndex(o => /Aggiungi Asche/.test(o.label)); d.answer(pr.player, k >= 0 ? k : -1); } else auto(d, 1); }
  check('I: non propone di evocare Asche, solo di aggiungerla', !offered.some(l => /Evoca Asche/.test(l)) && offered.some(l => /Aggiungi Asche/.test(l)), d);
  check('I: Asche in mano', d.P[T].hand.some(c => c.code === '09'), d);
} catch (e) { fails++; console.log('ERR I', e.message); }
// L) Screenshot! (v2.3) sceglie come bersaglio il mostro evocato dall'avversario
try {
  const { d, T, O } = stage(31, (d, T, O) => { toHand(d, T, '23'); fieldST(d, O, '05', true); fieldMon(d, O, '15'); });
  pick(d, /Evoca normalmente/);
  let sawTarget = false;
  for (let i = 0; i < 20 && d.pending && d.pending.type !== 'idle'; i++) {
    const pr = d.pending;
    if ((pr.type === 'trigger' || pr.type === 'chain') && pr.player === O) { const k = pr.options.findIndex(o => o.uid && d.cards[o.uid].code === '05'); d.answer(O, k >= 0 ? pr.options[k].id : -1); }
    else if (pr.type === 'select' && pr.player === O && /bersaglio/.test(pr.title)) { sawTarget = true; d.answer(O, [pr.cards[0].uid]); }
    else auto(d, 1);
  }
  const lombu = d.P[T].m.find(c => c && c.code === '23');
  check('L: Screenshot! chiede il bersaglio', sawTarget, d);
  check('L: Lombu ha gli effetti annullati', lombu && d.isNegated(lombu), d);
} catch (e) { fails++; console.log('ERR L', e.message); }

// M) Parola Proibita: annulla, blocca l'attacco e protegge il bersaglio; nessun effetto di mostro in risposta
try {
  const DK = [...DECK_TELETUBBYLANDIA, ['S16', 1]];
  let mon;
  const { d, T, O } = stage(31, (d, T, O) => { toHand(d, T, 'S16'); mon = fieldMon(d, O, '27'); toHand(d, O, '13'); }, [DK, DK]);
  pick(d, /Parola Proibita/);
  let sawT = false; for (let i = 0; i < 6 && d.pending.type !== 'idle'; i++) { const pr = d.pending; if (pr.type === 'select' && /Parola Proibita/.test(pr.title)) { sawT = true; d.answer(pr.player, [mon.uid]); } else if (pr.type === 'chain') { check('M: in risposta niente effetti di mostri', !pr.options.some(o => o.uid && d.isMonsterCard(d.cards[o.uid])), d); d.answer(pr.player, -1); } else auto(d, 1); }
  check('M: Parola Proibita sceglie il bersaglio', sawT, d);
  check('M: effetti annullati e mostro bloccato', d.isNegated(mon) && d.ppLocked(mon) && !d.canAttack(mon) && d.indestructibleByEffect(mon), d);
} catch (e) { fails++; console.log('ERR M', e.message); }
// N) rarità: ognuno vede tutte le proprie, dell'avversario solo quelle delle carte già comparse
try {
  const rar = Object.fromEntries([...new Set([...STARTER.main, ...STARTER.extra])].map(k => [k, 'gh'])), deck = { name: 'Prova', main: STARTER.main, extra: STARTER.extra, rar };
  const room = RoomCore.create('AAAA', { id: 'a', name: 'A' }, false, 'single', deck); room.join({ id: 'b', name: 'B' }, deck);
  const v0 = room.viewsFor('a'), n = Object.keys(rar).length;
  check('N: all\'inizio si vedono solo le proprie rarità', Object.keys(v0.rar[0]).length === n && Object.keys(v0.rar[1]).length === 0, room.duel);
  let ok = true, most = 0;
  for (let i = 0; i < 160 && room.duel.pending; i++) {
    const pr = room.duel.pending, first = pr.options && pr.options.find(o => o.k !== 'phase' && o.k !== 'pos');
    room.duel.answer(pr.player, pr.type === 'select' ? pr.cards.slice(0, Math.max(pr.min, 1)).map(c => c.uid) : pr.type === 'setpick' ? pr.sets[0] : pr.type === 'zone' || pr.type === 'option' ? 0 : pr.type === 'idle' ? (i % 9 < 7 && first ? first : pr.options.find(o => o.k === 'phase') || pr.options[0]).id : pr.pass ? -1 : 0);
    const s = room.viewsFor('a'), got = Object.keys(s.rar[1]), txt = JSON.stringify(s.views); most = Math.max(most, got.length);
    if (got.length === n || got.some(k => !txt.includes(`"code":"${k}"`))) ok = false;
  }
  check('N: poi arrivano solo quelle delle carte viste (' + most + ' su ' + n + ')', ok && most > 0, room.duel);
} catch (e) { fails++; console.log('ERR N', e.message); }
console.log(fails ? fails + ' PROVE FALLITE' : 'Tutte le prove passate');
