import { ARCHETYPES, topRarity, canHave } from '../public/shared/rarity.mjs';
// Prove di regole su situazioni preparate a mano. uso: node strumenti/scenari.mjs
import { Duel, DECK_TELETUBBYLANDIA } from '../public/shared/engine.mjs';
import { RoomCore } from '../public/shared/room.mjs';
import { STARTER } from '../public/shared/decks.mjs';
import { RAR, OVER, PACKS, grant, openPack, packRates } from '../public/shared/rarity.mjs';
import { handleData, addReplay } from '../src/server/store.mjs';
import { XP_BEER, needXp, levelOf } from '../public/shared/level.mjs';
import { betOp, readBet, playersFor, runMsg, settleBet } from '../src/server/bets.mjs';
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
// N) rarità: arrivano solo quelle delle carte che si vedono, copia per copia
try {
  const rar = Object.fromEntries([...new Set([...STARTER.main, ...STARTER.extra])].map(k => [k, ['gh']])), deck = { name: 'Prova', main: STARTER.main, extra: STARTER.extra, rar };
  const room = RoomCore.create('AAAA', { id: 'a', name: 'A' }, false, 'single', deck); room.join({ id: 'b', name: 'B' }, deck);
  const cards = room.duel.cards, v0 = room.viewsFor('a');
  check('N: all\'inizio nessuna rarità dell\'avversario', !Object.keys(v0.rar).some(u => cards[u].owner === 1), room.duel);
  let ok = true, most = 0;
  for (let i = 0; i < 160 && room.duel.pending; i++) {
    const pr = room.duel.pending, first = pr.options && pr.options.find(o => o.k !== 'phase' && o.k !== 'pos');
    room.duel.answer(pr.player, pr.type === 'select' ? pr.cards.slice(0, Math.max(pr.min, 1)).map(c => c.uid) : pr.type === 'setpick' ? pr.sets[0] : pr.type === 'zone' || pr.type === 'option' ? 0 : pr.type === 'idle' ? (i % 9 < 7 && first ? first : pr.options.find(o => o.k === 'phase') || pr.options[0]).id : pr.pass ? -1 : 0);
    const s = room.viewsFor('a'), seen = new Set(), walk = o => { if (o && typeof o === 'object') { if (o.code && o.uid) seen.add(o.uid); Object.values(o).forEach(walk); } }; walk(s.views);
    const got = Object.keys(s.rar).map(Number), n = {}; most = Math.max(most, got.filter(u => cards[u].owner === 1).length);
    for (const u of got) { const k = cards[u].owner + cards[u].code; n[k] = (n[k] || 0) + 1; if (!seen.has(u) || n[k] > 1) ok = false; }
  }
  check('N: poi solo quelle delle carte viste, una copia ciascuna (' + most + ' dell\'avversario)', ok && most > 0, room.duel);
} catch (e) { fails++; console.log('ERR N', e.message); }

// O) birre, buste, frammenti e ticket
try {
  const ck = (n, ok) => check('O: ' + n, ok, { logs: [] }), db = new Map(), kv = { get: async k => structuredClone(db.get(k)), put: async (k, v) => { db.set(k, structuredClone(v)); }, delete: async k => { db.delete(k); } };
  const me = { id: 'a', name: 'A' }, call = async (path, body, m = 'POST') => handleData(kv, me, m, path, body), wal = () => db.get('wallet:a');
  await call('/api/wallet/claim', { lessons: ['campo', 'fasi', 'inventata', 'campo'] }); const c2 = await call('/api/wallet/claim', { lessons: ['campo', 'esame'] });
  ck('5 birre a tutorial, una volta sola', c2[1].beers === 15 && c2[1].gained === 5);
  // partite vere: singola, da soli, al meglio di 3
  const play = async (solo, format, again, min = 5) => { const r = RoomCore.create('BBBB', me, solo, format, null); if (solo) r.startMatch(); else r.join({ id: 'b', name: 'B' }, null); r.d.started -= min * 60000 + (min < 5 ? 59000 : 0); for (let i = 0; i < again; i++) { if (i) r.startDuel(0); r.handle({ id: solo ? 'a' : 'b' }, { t: 'surrender' }); for (const x of r.outReplays.splice(0)) { await addReplay(kv, x); await addReplay(kv, x); } } };
  await play(false, 'single', 1); ck('3 birre a chi vince (una volta per partita)', wal().beers === 18 && !db.get('wallet:b'));
  await play(false, 'single', 1, 4); ck('niente birre sotto i 5 minuti', wal().beers === 18);
  { const r = RoomCore.create('CCCC', me, false, 'single', null); r.join({ id: 'b', name: 'B' }, null); r.d.started -= 400000; r.handle({ id: 'b' }, { t: 'surrender' }); const p1 = r.viewsFor('a').paid; r.handle(me, { t: 'rematch' }); r.handle({ id: 'b' }, { t: 'rematch' }); r.handle({ id: 'b' }, { t: 'surrender' }); ck('la rivincita riparte da zero', p1 && !r.viewsFor('a').paid); }
  await play(true, 'single', 1); ck('niente birre da soli', wal().beers === 18);
  await play(false, 'bo3', 1); ck('nel match al meglio di 3 niente dopo un duello solo', wal().beers === 18);
  await play(false, 'bo3', 2); ck('3 birre a match vinto', wal().beers === 21);
  const op = await call('/api/wallet/open', { pack: 'staple', n: 10 }); ck('10 buste = 10 birre, 8 carte foil l\'una, solo staple', op[0] === 200 && wal().beers === 11 && op[1].opened.length === 10 && op[1].opened.every(p => p.length === 8 && p.every(g => g.r !== 'c' && g.code[0] === 'S')));
  ck('senza birre non si apre', (await call('/api/wallet/open', { pack: 'staple', n: 10 }))[0] === 200 && (await call('/api/wallet/open', { pack: 'staple', n: 2 }))[0] === 400 && (await call('/api/wallet/open', { pack: 'boh', n: 1 }))[0] === 400);
  // compra, copie massime, frammenti, ticket
  db.set('wallet:a', { beers: 500, frags: { gh: 95 } }); for (let i = 0; i < 3; i++) await call('/api/wallet/buy', { code: '22', rarity: 'gh' });
  ck('si comprano al massimo 3 copie', wal().owned['22'].gh === 3 && wal().beers === 500 - 3 * RAR.gh.cost && (await call('/api/wallet/buy', { code: '22', rarity: 'gh' }))[0] === 400);
  const w = wal(), g = grant(w, '22', 'gh'); db.set('wallet:a', w); ck('la quarta copia diventa 20 frammenti', g.frag === 20 && w.frags.gh === 115 && w.owned['22'].gh === 3);
  await call('/api/wallet/ticket', { rarity: 'gh' }); ck('100 frammenti = 1 ticket', wal().frags.gh === 15 && wal().tickets.gh === 1 && (await call('/api/wallet/ticket', { rarity: 'gh' }))[0] === 400);
  await call('/api/wallet/redeem', { code: 'S01', rarity: 'gh' }); ck('il ticket dà la carta scelta', wal().owned.S01.gh === 1 && wal().tickets.gh === 0 && (await call('/api/wallet/redeem', { code: 'S01', rarity: 'gh' }))[0] === 400);
  ck('Overframe e Starlight solo dove c\'è l\'overframe', (await call('/api/wallet/buy', { code: 'S01', rarity: 'an' }))[0] === 400 && (await call('/api/wallet/buy', { code: '35', rarity: 'cr' }))[0] === 200);
  const d = await call('/api/decks/x', { name: 'x', main: [...STARTER.main, 'S01', 'S01'], extra: STARTER.extra, rar: { S01: ['gh', 'gh'], 35: ['cr'], 22: ['pl'] } }, 'PUT'); ck('nel mazzo solo le copie possedute', JSON.stringify(d[1].deck.rar) === '{"35":["cr"],"S01":["gh"]}');
  // probabilità e garanzie su tante buste
  let s = 7; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
  const N = 40000, T = { owned: {}, frags: {}, pity: {} }, n = {}, gap = { an: 0, cr: 0 }, worst = { an: 0, cr: 0 }, sum = { an: 0, cr: 0 }; let bad = 0;
  for (let i = 0; i < N; i++) { const p = openPack(T, 'teletubbylandia', rnd); for (const x of p) { n[x.r] = (n[x.r] || 0) + 1; if (RAR[x.r].over && !OVER.includes(x.code)) bad++; } for (const k of ['an', 'cr']) { gap[k]++; if (p.some(x => x.r === k)) { worst[k] = Math.max(worst[k], gap[k]); sum[k]++; gap[k] = 0; } } }
  const off = packRates('teletubbylandia').filter(([k, p]) => !RAR[k].pity && Math.abs(n[k] / N / 8 * 100 - p) > Math.max(.06, p * .06) + .35 * (k === 'r'));
  ck('probabilità come da tabella ' + (off.length ? JSON.stringify(off.map(([k, p]) => [k, p, n[k] / N / 8 * 100])) : ''), !off.length && !bad);
  ck(`garanzie: Overframe entro ${worst.an} (in media ${(N / sum.an).toFixed(1)}), Starlight entro ${worst.cr} (in media ${(N / sum.cr).toFixed(1)})`, worst.an === 50 && worst.cr === 100);
  ck('le probabilità fanno 100 in ogni busta', PACKS.every(p => Math.abs(packRates(p.id).reduce((a, x) => a + x[1], 0) - 100) < 1e-9) && !packRates('staple').some(([k]) => RAR[k].over));
} catch (e) { fails++; console.log('ERR O', e.stack); }
// P) Effetti rapidi in Draw, Standby ed End Phase (rv 3): prima chi ha il turno, poi l'avversario
{
  const turn = (prep, rv = 3) => {
    const d = new Duel({ seed: 21, names: ['T', 'O'], rv });
    while (d.pending && d.pending.type === 'option') d.answer(d.pending.player, 0);
    const T = d.tp, O = 1 - T; clearHand(d, T); clearHand(d, O); prep(d, T, O);
    d.turnCount = 3; d.events = []; d.gen = (function* () { yield* d.turn(); })(); d.pending = null; d.advance(undefined);
    return { d, T, O };
  };
  const at = (d, ph, p) => d.phase === ph && d.pending.type === 'chain' && d.pending.player === p;
  const can = (d, code) => d.pending.options.some(o => d.cards[o.uid].code === code);
  const setST = (d, p, code) => { const c = fieldST(d, p, code, false); c.setTurn = 1; return c; };
  const test = (name, fn) => { try { fn(); } catch (e) { fails++; console.log('ERR P', name, e.stack); } };
  test('mano', () => {
    const { d, T } = turn((d, T) => toHand(d, T, '06'));
    check('P: Si Esce Stasera? dalla mano nella propria Draw Phase', at(d, 'draw', T) && can(d, '06'), d); pass(d);
    check('P: e nella propria Standby Phase', at(d, 'standby', T) && can(d, '06'), d);
    pick(d, /Si Esce/); auto(d);
    check('P: attivata in Standby, il mostro è sul Terreno e si arriva in Main Phase', d.monsters(T).length === 1 && idleOf(d) && d.phase === 'main1', d);
  });
  test('avversario', () => {
    const { d, T, O } = turn((d, T, O) => { setST(d, O, '06'); setST(d, T, '06'); });
    const seq = []; for (let i = 0; i < 12 && !(idleOf(d) && seq.push('main')); i++) { seq.push(d.phase + (d.pending.player === T ? 'T' : 'O')); pass(d); }
    check('P: Magia Rapida coperta: Draw e Standby per tutti e due, prima chi ha il turno (' + seq.join(' ') + ')', seq.join(' ') === 'drawT drawO standbyT standbyO main', d);
    pick(d, /Fine turno/); const end = []; for (let i = 0; i < 6 && d.pending && d.pending.type === 'chain'; i++) { end.push(d.phase + (d.pending.player === T ? 'T' : 'O')); pass(d); }
    check('P: End Phase per tutti e due (' + end.join(' ') + ')', end.join(' ') === 'main1O endT endO', d);
  });
  test('risposta', () => {
    const { d, T, O } = turn((d, T, O) => { setST(d, O, '06'); setST(d, T, '06'); });
    pass(d); pick(d, /Si Esce/); // l'avversario attiva nella Draw Phase
    check('P: chi ha il turno può rispondere in catena', d.pending.type !== 'idle' && d.phase === 'draw', d);
    for (let i = 0; i < 12 && !(d.pending.type === 'chain' && d.pending.player === T && !d.chain.length); i++) { if (d.pending.type === 'chain' || d.pending.type === 'trigger') pass(d); else { const pr = d.pending; d.answer(pr.player, pr.type === 'select' ? [pr.cards[0].uid] : 0); } }
    check('P: dopo la catena la parola torna a chi ha il turno, ancora in Draw Phase', at(d, 'draw', T), d);
  });
  test('limiti', () => {
    const { d, T } = turn((d, T, O) => { toHand(d, O, '06'); const c = setST(d, T, '06'); c.setTurn = 3; });
    check('P: niente finestra per la mano dell\'avversario o per una carta posizionata in questo turno', idleOf(d) && d.phase === 'main1', d);
  });
  test('vecchi replay', () => { const { d } = turn((d, T) => toHand(d, T, '06'), 2); check('P: con le regole vecchie (rv 2) nulla cambia', idleOf(d) && d.phase === 'main1', d); });
}
// T) Trigger dalla mano (rv 4): al massimo 1 per giocatore per catena, anche se nascono da eventi diversi
{
  // T Evoca Specialmente Mondox mentre O aggiunge Catta alla mano: Parme e Catta si attiverebbero insieme
  const both = (rv, also) => {
    const d = new Duel({ seed: 31, names: ['T', 'O'], rv }); while (d.pending && d.pending.type === 'option') d.answer(d.pending.player, 0);
    const T = d.tp, O = 1 - T; clearHand(d, T); clearHand(d, O); toHand(d, O, '28'); if (also) also(d, T, O);
    const mon = toHand(d, T, '27'), catta = d.P[O].deck.find(c => c.code === '11'); d.turnCount = 3; d.events = []; d.pending = null;
    d.gen = (function* () { d.setPhase('main1'); yield* d.specialSummon([mon], T, { pos: 'atk' }); d.addToHand([catta], O); yield* d.settle(); yield* d.mainPhase(); })(); d.advance(undefined);
    while (d.pending.type !== 'trigger' || d.pending.player !== O) { if (idleOf(d)) throw new Error('nessun trigger'); auto(d, 1); }
    return { d, T, O };
  };
  const hand = (d, O, codes) => d.pending && d.pending.type === 'trigger' && d.pending.player === O && d.pending.options.some(o => codes.includes(d.cards[o.uid].code));
  for (const [first, other] of [['28', '11'], ['11', '28']]) try {
    const { d, O } = both(4), i = d.pending.options.findIndex(o => d.cards[o.uid].code === first);
    check('T: si può scegliere tra Catta e Parme', hand(d, O, [first]) && hand(d, O, [other]), d);
    d.answer(O, i); let again = false; for (let k = 0; k < 20 && !idleOf(d); k++) { if (hand(d, O, [other])) again = true; auto(d, 1); }
    check('T: attivato ' + d.name(d.monsters(O)[0]) + ', l\'altro resta in mano', !again && d.monsters(O).length === 1 && d.monsters(O)[0].code === first && d.P[O].hand.some(c => c.code === other), d);
  } catch (e) { fails++; console.log('ERR T', e.stack); }
  try {
    const { d, O } = both(3); d.answer(O, d.pending.options.findIndex(o => d.cards[o.uid].code === '28'));
    check('T: i vecchi replay (rv 3) restano com\'erano', hand(d, O, ['11']), d);
  } catch (e) { fails++; console.log('ERR T', e.stack); }
}
// U) evocazioni dall'Extra Deck: la rarità del mostro si conosce già durante la scena, prima che scelga la zona (Fusione)
try {
  const { d, T, O } = stage(41, (d, T) => { toHand(d, T, '19'); fieldMon(d, T, '15'); fieldMon(d, T, '22'); }), x = d.P[T].extra.find(c => c.code === '10');
  const rar = v => RoomCore.prototype.rarFor.call({ duel: d, d: { players: [0, 1].map(() => ({ deck: { rar: { 10: ['cr', 'cr', 'cr'] } } })) } }, [v]);
  check('U: prima della scena l\'avversario non sa nulla dell\'Extra Deck', !d.view(O).summing && !rar(d.view(O))[x.uid], d);
  pick(d, /Patto della Cena/); for (let i = 0; i < 12 && !d.summing; i++) { const pr = d.pending, k = pr.type === 'option' ? pr.options.findIndex(o => /Bitch/.test(o.label || o)) : -1; if (k >= 0) d.answer(pr.player, k); else auto(d, 1); }
  check('U: durante la Fusione tutti e due vedono quale copia arriva e la sua rarità', !d.monsters(T).some(m => m.code === '10') && [T, O].every(p => d.view(p).summing.code === '10' && rar(d.view(p))[d.view(p).summing.uid] === 'cr'), d);
} catch (e) { fails++; console.log('ERR U', e.stack); }
// Q) Birre Match: posta bloccata all'accettazione, piatto pagato una volta sola, rimborso, attesa troppo lunga
try {
  const ck = (n, ok) => check('Q: ' + n, ok, { logs: [] }), db = new Map(), kv = { get: async k => structuredClone(db.get(k)), put: async (k, v) => { db.set(k, structuredClone(v)); }, delete: async k => { db.delete(k); } };
  const users = { a: { name: 'A' }, b: { name: 'B' }, c: { name: 'C' } }, U = id => ({ id, name: users[id].name }), call = b => betOp(kv, b), B = id => db.get('wallet:' + id).beers;
  const bad = async f => { try { await f(); return false; } catch { return true; } };
  const set = (a, b) => { db.set('wallet:a', { beers: a }); db.set('wallet:b', { beers: b }); db.set('wallet:c', { beers: 50 }); };
  const room = (n = 10) => RoomCore.create('QQQQ', U('a'), false, 'single', null, readBet({ foe: 'b', beers: n }, U('a'), users));
  set(30, 20);
  ck('si sfidano solo giocatori registrati, mai se stessi', await bad(() => readBet({ foe: 'zz', beers: 1 }, U('a'), users)) && await bad(() => readBet({ foe: 'a', beers: 1 }, U('a'), users)) && await bad(() => readBet({ foe: 'constructor', beers: 1 }, U('a'), users)) && playersFor(users, U('a')).map(x => x.id).join() === 'b,c');
  let posta = true; for (const n of [0, -5, 1.5, NaN, 1e9, 'x']) if (!await bad(() => readBet({ foe: 'b', beers: n }, U('a'), users))) posta = false; ck('posta solo intera e positiva', posta);
  ck('niente sfida se uno dei due non ha le birre', !!(await call({ op: 'check', stake: 25, host: U('a'), foe: U('b') })).error && !!(await call({ op: 'check', stake: 25, host: U('b'), foe: U('a') })).error && (await call({ op: 'check', stake: 20, host: U('a'), foe: U('b') })).ok);
  let r = room();
  ck('la sfida la vede solo lo sfidato', RoomCore.listed(r.summary(), 'a') && RoomCore.listed(r.summary(), 'b') && !RoomCore.listed(r.summary(), 'c'));
  ck('un altro giocatore non può entrare', await bad(() => runMsg(r, U('c'), { t: 'join' }, call)) && B('c') === 50 && B('a') === 30);
  const two = await Promise.allSettled([runMsg(r, U('b'), { t: 'join' }, call), runMsg(r, U('b'), { t: 'join' }, call)]);
  ck('accettando si bloccano 10 birre a testa, una volta sola', two.filter(x => x.status === 'fulfilled').length === 1 && r.d.status === 'playing' && B('a') === 20 && B('b') === 10);
  ck('il piatto non si tocca durante la partita', !(await settleBet(r, call)) && B('a') === 20);
  await runMsg(r, U('a'), { t: 'surrender' }, call); const copy = new RoomCore(structuredClone(r.d)); await settleBet(r, call); await settleBet(copy, call); await settleBet(r, call);
  ck('chi vince prende tutto (20), una volta sola', B('b') === 30 && B('a') === 20);
  ck('replay con la posta', r.outReplays[0].bet === 10); ck('niente rivincita automatica', await bad(() => runMsg(r, U('a'), { t: 'rematch' }, call)));
  set(30, 20); r = room(); db.get('wallet:a').beers = 5;
  ck('se intanto chi sfida ha speso le birre non si parte e nessuno paga', await bad(() => runMsg(r, U('b'), { t: 'join' }, call)) && r.d.status === 'waiting' && B('a') === 5 && B('b') === 20);
  await runMsg(r, U('b'), { t: 'decline' }, call); ck('la sfida si può rifiutare', r.deleteMe && /B ha rifiutato/.test(r.deleteWhy));
  set(30, 20); r = room(); await runMsg(r, U('b'), { t: 'join' }, call); r.d.status = 'broken'; await settleBet(r, call); await settleBet(r, call); ck('se la partita si rompe tornano le poste', B('a') === 30 && B('b') === 20);
  r = room(); await runMsg(r, U('b'), { t: 'join' }, call); const P = r.duel.pending.player, on = U('ab'[P]), off = U('ab'[1 - P]);
  const early = await bad(() => runMsg(r, off, { t: 'claim' }, call)); r.d.last -= 31 * 60000; const mine = await runMsg(r, on, { t: 'claim' }, call);
  ck('il piatto si reclama solo dopo 30 minuti e solo se tocca all\'altro', early && !mine && r.d.status === 'playing' && await runMsg(r, off, { t: 'claim' }, call) && r.duel.winner === 1 - P);
  await settleBet(r, call); ck('e va a chi aspettava', B(off.id) === { a: 40, b: 30 }[off.id]);
  const again = new RoomCore(structuredClone(r.d)); ck('la partita reclamata si ricostruisce uguale', again.duel.winner === 1 - P && /non ha più giocato/.test(again.duel.winReason));
} catch (e) { fails++; console.log('ERR Q', e.stack); }
// R) esperienza e livelli: guadagni, storico recuperato una volta sola, poste escluse
try {
  const ck = (n, ok) => check('R: ' + n, ok, { logs: [] }), db = new Map(), kv = { get: async k => structuredClone(db.get(k)), put: async (k, v) => { db.set(k, structuredClone(v)); }, delete: async k => { db.delete(k); } };
  const call = (id, path, body, m = 'POST') => handleData(kv, { id, name: id }, m, path, body), xp = async id => (await call(id, '/api/wallet', null, 'GET'))[1].xp;
  let up = true, tot = 0; for (let l = 1; l < 60; l++) { if (needXp(l + 1) <= needXp(l)) up = false; const a = levelOf(tot + needXp(l) - 1), b = levelOf(tot += needXp(l)); if (a.level !== l || b.level !== l + 1 || b.cur) up = false; }
  ck('ogni livello chiede più esperienza del precedente', up && levelOf(0).level === 1 && levelOf(undefined).level === 1);
  await call('a', '/api/wallet/claim', { lessons: ['campo', 'fasi'] }); await call('a', '/api/wallet/claim', { lessons: ['campo'] }); ck('un tutorial = 5 birre = 50 EXP, una volta sola', await xp('a') === 10 * XP_BEER);
  const rep = (id, w, o = {}) => ({ id, created: Date.now(), format: 'single', solo: false, duelNo: 1, score: [1, 0], players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], winner: w, prize: w === null ? null : 'ab'[w], actions: [], ...o });
  await addReplay(kv, rep('r1', 0)); await addReplay(kv, rep('r1', 0)); ck('una vittoria = 3 birre = 30 EXP, una volta sola', await xp('a') === 130 && await xp('b') === 0);
  await call('a', '/api/wallet/open', { pack: 'staple', n: 5 }); ck('spendere birre non toglie esperienza', await xp('a') === 130);
  // account di prima: nessun campo xp
  db.clear(); db.set('wallet:a', { beers: 4, claimed: ['campo', 'fasi', 'magie'], owned: { 22: { r: 3 } }, frags: {} }); await kv.put('ul:a', ['p1', 'p2', 'p3', 'p4'].map(id => ({ id })));
  for (const [id, w, o] of [['p1', 0], ['p2', 0], ['p3', 1], ['p4', 0, { prize: null }]]) db.set('rep:' + id, rep(id, w, o));
  ck('storico: 3 tutorial e 2 vittorie pagate = 21 birre = 210 EXP', await xp('a') === 210); db.delete('ul:a'); ck('lo storico si conta una volta sola', await xp('a') === 210);
  db.set('wallet:b', { beers: 16, claimed: ['campo'], owned: { 22: { r: 3 }, 23: { r: 3 }, '01': { sr: 2 } }, frags: {} }); ck('storico con i replay cancellati: dalle birre rimaste e spese (17 → 5 + 4 vittorie)', await xp('b') === 170);
  db.set('wallet:c', { beers: 25, claimed: ['campo'] }); db.set('ul:c', [{ id: 'z' }]); db.set('rep:z', rep('z', 1, { players: [{ id: 'a', name: 'A' }, { id: 'c', name: 'C' }], bet: 20, prize: null })); ck('le birre vinte con le poste non contano', await xp('c') === 50);
  await betOp(kv, { op: 'hold', id: 'x', stake: 4, host: { id: 'a', name: 'A' }, foe: { id: 'b', name: 'B' } }); await betOp(kv, { op: 'settle', id: 'x', winner: 'a' }); ck('un Birre Match non cambia l\'esperienza', await xp('a') === 210 && await xp('b') === 170 && db.get('wallet:a').beers === 8);
} catch (e) { fails++; console.log('ERR R', e.stack); }
// S) profilo e album
try {
  const ck = (n, ok) => check('S: ' + n, ok, { logs: [] }), db = new Map(), kv = { get: async k => structuredClone(db.get(k)), put: async (k, v) => { db.set(k, structuredClone(v)); }, delete: async k => { db.delete(k); } };
  const call = async (id, path, body) => (await handleData(kv, { id, name: id }, body ? 'POST' : 'GET', path, body || {}))[1];
  ck('profilo vuoto', (await call('a', '/api/profile')).avatar === '');
  await call('a', '/api/profile', { avatar: '27', cover: '12', motto: '  ciao   a tutti ' + 'x'.repeat(90) }); const o = await call('b', '/api/profile/a'); ck('gli altri vedono immagine e frase (massimo 60 caratteri)', o.avatar === '27' && o.cover === '12' && o.motto.startsWith('ciao a tutti') && o.motto.length === 60);
  const z = await call('b', '/api/profile', { avatar: 'constructor', cover: 'T01', motto: null }); ck('immagini non valide rifiutate', z.avatar === '' && z.cover === '' && z.motto === ''); ck('si cambia solo il proprio profilo', (await call('b', '/api/profile/a')).avatar === '27');
  ck('album: solo archetipi, niente staple né token', ARCHETYPES.length === 1 && ARCHETYPES[0].id === 'teletubbylandia' && ARCHETYPES[0].cards.length === 35);
  ck('rarità massima: Starlight con la overframe, se no Platinum', topRarity('27') === 'cr' && topRarity('01') === 'pl' && ARCHETYPES[0].cards.every(c => canHave(c, topRarity(c))));
} catch (e) { fails++; console.log('ERR S', e.stack); }
// V) premio di accesso: 1 birra al giorno, il giorno cambia a mezzanotte in Italia
try {
  const ck = (n, ok) => check('V: ' + n, ok, { logs: [] }), db = new Map(), kv = { get: async k => structuredClone(db.get(k)), put: async (k, v) => { db.set(k, structuredClone(v)); }, delete: async k => { db.delete(k); } }, vero = Date.now;
  const entra = async t => { Date.now = () => Date.parse(t); try { return (await handleData(kv, { id: 'a', name: 'a' }, 'POST', '/api/wallet/daily', {}))[1]; } finally { Date.now = vero; } };
  let w = await entra('2026-12-25T22:59:00Z'); ck('prima volta: 1 birra e 10 EXP', w.gained === 1 && w.beers === 1 && w.xp === XP_BEER);
  w = await entra('2026-12-25T22:59:50Z'); ck('stesso giorno: niente', w.gained === 0 && w.beers === 1);
  w = await entra('2026-12-25T23:00:10Z'); ck('passata la mezzanotte italiana: di nuovo', w.gained === 1 && w.beers === 2);
  w = await entra('2026-12-24T12:00:00Z'); ck('orologio indietro: niente', w.gained === 0);
  w = (await handleData(kv, { id: 'a', name: 'a' }, 'POST', '/api/wallet/claim', { lessons: ['campo'] }))[1]; ck('un altro guadagno non cancella il giorno', w.day === '2026-12-26' && w.beers === 7);
} catch (e) { fails++; console.log('ERR V', e.stack); }
// W) replay: privati finché non si decide, etichette e carte solo valide, ognuno ha la sua scheda
try {
  const ck = (n, ok) => check('W: ' + n, ok, { logs: [] }), db = new Map(), kv = { get: async k => structuredClone(db.get(k)), put: async (k, v) => { db.set(k, structuredClone(v)); }, delete: async k => { db.delete(k); } };
  const call = async (id, path, body) => handleData(kv, { id, name: id }, body ? 'POST' : 'GET', path, body), lista = async (id, di) => (await call(id, '/api/replays' + (di ? '/di/' + di : '')))[1].replays;
  await addReplay(kv, { id: 'rrrr1', created: Date.now(), format: 'single', solo: false, duelNo: 1, score: [1, 0], players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], winner: 0, prize: null, first: 1, decks: [[['01', 2], ['27', 1], ['35', 1]], [['02', 1]]], actions: [] });
  let r = (await lista('a'))[0]; ck('nasce privato, senza etichette, con tre carte rappresentative', !r.pub && !r.tags.length && r.reps[0].length === 3 && r.first === 1 && (await lista('b', 'a')).length === 0);
  const [st, x] = await call('a', '/api/replays/rrrr1/scheda', { pub: true, tags: ['Epico', 'Inventata', 'Epico', 'OTK'], reps: ['35', '02', '01'] }); ck('etichette e carte non valide scartate', st === 200 && x.entry.pub && x.entry.tags.join() === 'Epico,OTK' && x.entry.reps[0].join() === '35,01');
  const v = await lista('b', 'a'); ck('pubblico: si vede dal profilo di chi lo ha scelto e non da quello dell’altro', v.length === 1 && v[0].tags.join() === 'Epico,OTK' && !v[0].own && (await lista('a', 'b')).length === 0);
  r = (await lista('b'))[0]; ck('la scheda dell’altro giocatore non cambia', !r.pub && !r.tags.length); ck('un duello di altri non si rende pubblico', (await call('c', '/api/replays/rrrr1/scheda', { pub: true }))[0] === 404 && (await call('c', '/api/replays/rrrr1'))[0] === 200 && (await call('c', '/api/replays/rrrr1/scheda', { pub: true }))[0] === 400);
} catch (e) { fails++; console.log('ERR W', e.stack); }
console.log(fails ? fails + ' PROVE FALLITE' : 'Tutte le prove passate');
