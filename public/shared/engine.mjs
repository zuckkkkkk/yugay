// Motore regole del simulatore di duelli. Gira sul server (autoritativo).
// Lo stato avanza con un generatore: quando serve una scelta di un giocatore
// il generatore "chiede" (yield) un prompt e riparte con la risposta.
// Tutto il caso passa da un RNG con seme: rigiocando seme + risposte si
// ricostruisce la partita identica (serve per salvare/ripristinare le stanze).
import { CARDS } from '../carddata.mjs';
import { SCRIPTS } from './cards.mjs';

class GameOver extends Error {}
class PromptError extends Error {}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DECK_TELETUBBYLANDIA = Object.values(CARDS).filter(c => c.set === 'teletubbylandia').map(c => [c.num, c.copies]);

const ARROW = { TL: [-1, -1], T: [-1, 0], TR: [-1, 1], L: [0, -1], R: [0, 1], BL: [1, -1], B: [1, 0], BR: [1, 1] };
const PHASE_NAMES = { draw: 'Draw Phase', standby: 'Standby Phase', main1: 'Main Phase 1', battle: 'Battle Phase', main2: 'Main Phase 2', end: 'End Phase' };

export class Duel {
  constructor({ seed, names, decks, chooser, rv, tutorial }) {
    this.chooser = chooser ?? null;
    this.rv = rv || 1; // versione regole: 2 = scelta materiali libera con conferma (v2.3); 3 = effetti rapidi in Draw, Standby ed End Phase per entrambi (v2.7); 4 = un trigger dalla mano per catena (v3.0)
    // 5 = uid rimescolati, tutte le combinazioni per Mondox, Parola Proibita su Mondello. Sono le regole 3 della versione di Mattia, che qui si chiamano 2.5
    this.r5 = this.rv >= 5 || this.rv === 2.5;
    this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
    this.names = names || ['Giocatore 1', 'Giocatore 2'];
    this.actions = [];
    this.uidc = 0; this.cards = {};
    this.P = [0, 1].map(() => ({ lp: 8000, deck: [], hand: [], gy: [], ban: [], extra: [], m: [null, null, null, null, null], s: [null, null, null, null, null], f: null }));
    this.emz = [null, null];
    this.turnCount = 0; this.tp = 0; this.phase = 'draw';
    this.chain = []; this.events = []; this.opt = {}; this.locks = []; this.logs = []; this.winner = null; this.winReason = '';
    this.batch = 0; this.linkId = 0; this.fieldIdc = 0;
    this.nsUsed = false; this.extraCount = {}; this.onceSummon = {};
    this.lastReveal = null; this.forlaLast = {};
    // staple: conteggi del turno ed effetti che durano un turno
    this.ssCount = {}; this.turnEffects = []; this.nameNeg = {}; this.noDmg = null; this.skipBP = {}; this.noBP = false; this.oppMonEff = {}; this.ospite = {}; this.oncePerDuel = {};
    for (const p of [0, 1]) {
      for (const [code, n] of (decks && decks[p]) || DECK_TELETUBBYLANDIA) {
        for (let i = 0; i < n; i++) {
          const c = this.newCard(code, p);
          if (CARDS[code].zone === 'extra') { c.loc = 'extra'; this.P[p].extra.push(c); }
          else { c.loc = 'deck'; this.P[p].deck.push(c); }
        }
      }
      this.shuffle(this.P[p].deck);
      this.mixUids(this.P[p].deck); this.mixUids(this.P[p].extra);
    }
    // tutorial: la lezione prepara mani/campo/Deck e il duello parte da un turno e una fase precisi (niente moneta)
    if (tutorial) { this.tut = true; if (tutorial.setup) tutorial.setup(this); this.gen = this.tutorialMain(tutorial); }
    else this.gen = this.main();
    this.pending = null;
    this.advance(undefined);
  }
  *tutorialMain(t) {
    try {
      this.tp = t.first || 0;
      this.turnCount = (t.turn || 1) - 1;
      let from = t.phase || 'draw';
      this.events = [];
      for (;;) {
        if (this.turnCount) this.stacca(); else this.visto = this.logs.length; this.turnCount++; this.nsUsed = false;
        this.log('— Turno ' + this.turnCount + ' di ' + this.pn(this.tp) + ' —');
        yield* this.turn(from); from = null;
        this.tp = 1 - this.tp;
      }
    } catch (e) { if (e instanceof GameOver) return; throw e; }
  }

  // ---------- infrastruttura ----------
  rand(n) { this.randCount = (this.randCount || 0) + 1; return Math.floor(this.rng() * n); }
  // un'azione scelta dal menu si può annullare finché non è successo niente di visibile (nessuna riga di registro, nessun caso)
  canCancel() {
    const pr = this.pending, m = this.idleMark;
    return !!(this.rv >= 2 && pr && m && pr.type !== 'idle' && pr.player === m.player && this.logs.length === m.logLen && (this.randCount || 0) === (m.rc || 0) && this.actions.length > m.n);
  }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // rv5: gli uid si vedono anche sulle carte coperte e nella mano avversaria, quindi non devono dire che carta è:
  // si scambiano a caso tra le carte del Deck (o dell'Extra Deck) ogni volta che una carta ci entra
  mixUids(a) {
    if (!this.r5) return;
    const u = this.shuffle(a.map(c => c.uid));
    a.forEach((c, i) => { c.uid = u[i]; this.cards[c.uid] = c; });
  }
  newCard(code, owner) {
    const c = { uid: ++this.uidc, nid: this.uidc, code, owner, ctrl: owner, loc: 'deck', seq: -1, faceup: false, pos: 'atk', ov: [], counters: 0, atkBoost: 0, fid: 0 };
    this.cards[c.uid] = c; return c;
  }
  advance(ans) {
    try {
      const r = this.gen.next(ans);
      if (r.done) { this.pending = null; return; }
      this.pending = r.value; this.visto = this.logs.length;
    } catch (e) {
      if (e instanceof GameOver) { this.pending = null; return; }
      throw e;
    }
  }
  answer(player, ans) {
    const pr = this.pending;
    if (!pr) throw new PromptError('Nessuna scelta in attesa');
    if (pr.player !== player) throw new PromptError('Non tocca a te');
    const v = pr._v(ans);
    if (pr.type === 'idle') this.idleMark = { n: this.actions.length, player, logLen: this.logs.length, rc: this.randCount };
    this.actions.push([player, Array.isArray(ans) ? [...new Set(ans)] : ans]); // senza doppioni: finisce salvata nella stanza e nel replay
    this.pending = null;
    this.advance(v);
  }
  static replay({ seed, names, decks, actions, rv }) {
    const d = new Duel({ seed, names, decks, rv });
    for (const [p, a] of actions) d.answer(p, a);
    return d;
  }
  *ask(player, prompt) { prompt.player = player; return yield prompt; }
  log(t, onlyFor) { this.logs.push(onlyFor === undefined ? { t } : { t, p: onlyFor }); }
  pn(p) { return this.names[p]; }
  opp(p) { return 1 - p; }

  // ---------- dati carta ----------
  data(c) { return CARDS[c.code]; }
  name(c) { return CARDS[c.code].name; }
  q(c) { return '«' + this.name(c) + '»'; }
  qPub(c) { return this.onField(c) && !c.faceup ? 'Una carta coperta' : this.q(c); } // per il registro, che leggono tutti e due
  script(c) { return SCRIPTS[c.code] || {}; }
  isMonsterCard(c) { return CARDS[c.code].kind === 'monster' && !c.asSpell; }
  isSpell(c) { return CARDS[c.code].kind === 'spell' || !!c.asSpell; }
  isTrap(c) { return CARDS[c.code].kind === 'trap'; }
  isType(c, t) { return (CARDS[c.code].sub || []).includes(t); }
  isExtraType(c) { return ['Fusione', 'Synchro', 'Xyz', 'Link'].some(t => this.isType(c, t)); }
  isTT(c) { return c.code === '04' || CARDS[c.code].name.includes('Teletubbylandia!'); }
  mentionsTT(c) { return this.isTT(c) || CARDS[c.code].text.join(' ').includes('Teletubbylandia'); }
  level(c) { if (this.isType(c, 'Xyz') || this.isType(c, 'Link')) return null; return CARDS[c.code].level; }
  rank(c) { return this.isType(c, 'Xyz') ? CARDS[c.code].level : null; }
  linkRating(c) { return this.isType(c, 'Link') ? CARDS[c.code].level : null; }
  onField(c) { return c.loc === 'm' || c.loc === 'emz' || c.loc === 's' || c.loc === 'f'; }
  inMZone(c) { return c.loc === 'm' || c.loc === 'emz'; }
  isNegated(c) { return this.onField(c) && (c.negPerm || c.negTurn === this.turnCount); }
  active(c) { return this.onField(c) && c.faceup && !this.isNegated(c); }
  baseAtk(c) { return c.tokAtk ?? (CARDS[c.code].atk || 0); }
  baseDef(c) { return c.tokDef ?? (CARDS[c.code].def || 0); }
  isToken(c) { return CARDS[c.code].set === 'token'; }
  isEffectMon(c) { return this.isMonsterCard(c) && (CARDS[c.code].sub || []).includes('Effetto'); }
  inMain() { return this.phase === 'main1' || this.phase === 'main2'; }
  ssThisTurn(p) { return this.ssCount[this.turnCount + ':' + p] || 0; }
  atk(c) {
    if (!this.inMZone(c)) return this.baseAtk(c);
    let a = this.baseAtk(c) + c.atkBoost;
    if (c.faceup) {
      for (const s of this.allField()) { const f = this.script(s).atkMod; if (f && this.active(s)) a += f(this, s, c) || 0; }
      if (c.halfTurn === this.turnCount) a = Math.floor(a / 2);
    }
    return Math.max(0, a);
  }
  def(c) {
    if (this.isType(c, 'Link')) return null;
    let d = this.baseDef(c);
    if (this.inMZone(c) && c.faceup) for (const s of this.allField()) { const f = this.script(s).defMod; if (f && this.active(s)) d += f(this, s, c) || 0; }
    return Math.max(0, d);
  }

  // ---------- zone ----------
  monsters(p) { const r = this.P[p].m.filter(Boolean); for (const c of this.emz) if (c && c.ctrl === p) r.push(c); return r; }
  allMonsters() { return [...this.monsters(this.tp), ...this.monsters(1 - this.tp)]; }
  st(p) { const r = this.P[p].s.filter(Boolean); if (this.P[p].f) r.push(this.P[p].f); return r; }
  field(p) { return [...this.monsters(p), ...this.st(p)]; }
  allField() { return [...this.field(0), ...this.field(1)]; }
  faceupMonsters(p) { return this.monsters(p).filter(c => c.faceup); }
  controlsFaceupTT(p, exclude) { return this.field(p).some(c => c.faceup && c !== exclude && this.isTT(c)); }
  hasFieldSpellZD(p) { const f = this.P[p].f; return !!(f && f.faceup && f.code === '12'); }
  anyZDFaceup() { return this.hasFieldSpellZD(0) || this.hasFieldSpellZD(1); }

  // coordinate globali: riga 0 = mostri del giocatore 1, riga 1 = zone extra, riga 2 = mostri del giocatore 0
  cellOf(c) {
    if (c.loc === 'emz') return [1, c.seq === 0 ? 1 : 3];
    if (c.loc === 'm') return c.ctrl === 0 ? [2, c.seq] : [0, 4 - c.seq];
    return null;
  }
  zoneAt(r, col) {
    if (r === 2 && col >= 0 && col <= 4) return { p: 0, loc: 'm', seq: col };
    if (r === 0 && col >= 0 && col <= 4) return { p: 1, loc: 'm', seq: 4 - col };
    if (r === 1 && (col === 1 || col === 3)) return { loc: 'emz', seq: col === 1 ? 0 : 1 };
    return null;
  }
  pointedZones(c) {
    const cell = this.cellOf(c); if (!cell || !c.faceup) return [];
    const sg = c.ctrl === 0 ? 1 : -1; const out = [];
    for (const a of CARDS[c.code].arrows || []) { const [dr, dc] = ARROW[a]; const z = this.zoneAt(cell[0] + dr * sg, cell[1] + dc * sg); if (z) out.push(z); }
    return out;
  }
  cardAtZone(z) { return z.loc === 'emz' ? this.emz[z.seq] : this.P[z.p].m[z.seq]; }
  pointedCards(c) { return this.pointedZones(c).map(z => this.cardAtZone(z)).filter(Boolean); }
  zoneKey(z) { return z.loc === 'emz' ? 'emz' + z.seq : z.p + 'm' + z.seq; }
  // zone libere dove p può mettere un mostro (c = carta da evocare); leaving = carte che lasceranno il campo (materiali)
  freeMZones(p, c, leaving = []) {
    const lv = new Set(leaving);
    const free = z => { const o = this.cardAtZone(z); return !o || lv.has(o); };
    const out = [];
    const fromExtra = c && (c.loc === 'extra' || (this.isExtraType(c) && c.loc !== 'm' && c.loc !== 'emz'));
    const usesEmz = this.emz.some(x => x && x.ctrl === p && !lv.has(x));
    if (c && fromExtra && this.isType(c, 'Link')) {
      const pointed = new Set();
      for (const l of this.allMonsters()) if (!lv.has(l) && this.isType(l, 'Link')) for (const z of this.pointedZones(l)) if (z.loc === 'm' && z.p === p) pointed.add(z.seq);
      for (let i = 0; i < 5; i++) if (pointed.has(i) && free({ p, loc: 'm', seq: i })) out.push({ p, loc: 'm', seq: i });
    } else {
      for (let i = 0; i < 5; i++) if (free({ p, loc: 'm', seq: i })) out.push({ p, loc: 'm', seq: i });
    }
    if (c && fromExtra && !usesEmz) for (const k of [0, 1]) if (free({ loc: 'emz', seq: k })) out.push({ p, loc: 'emz', seq: k });
    return out;
  }
  freeSZones(p) { const r = []; for (let i = 0; i < 5; i++) if (!this.P[p].s[i]) r.push(i); return r; }

  // ---------- spostamenti ----------
  removeCard(c) {
    const P = this.P[c.loc === 'm' || c.loc === 's' || c.loc === 'f' ? c.ctrl : c.owner];
    switch (c.loc) {
      case 'deck': case 'hand': case 'gy': case 'ban': case 'extra': { const a = this.P[c.owner][c.loc]; const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); break; }
      case 'm': P.m[c.seq] = null; break;
      case 's': P.s[c.seq] = null; break;
      case 'f': P.f = null; break;
      case 'emz': this.emz[c.seq] = null; break;
      case 'ov': { const h = c.host; if (h) { const i = h.ov.indexOf(c); if (i >= 0) h.ov.splice(i, 1); } c.host = null; break; }
    }
  }
  resetFieldState(c) {
    c.ctrl = c.owner; c.faceup = false; c.pos = 'atk'; c.counters = 0; c.atkBoost = 0; c.negPerm = false; c.negTurn = -1; c.ppTurn = -1;
    c.attacks = []; c.posTurn = -1; c.summonTurn = -1; c.sumType = null; c.mats = null; c.matCount = 0; c.ctrlUntilEnd = false;
    c.asSpell = false; c.setTurn = -1; c.fid = 0; c.forlaUsed = undefined; c.tempReturn = null; c.prevCtrl = null; c.extraBoost = 0;
  }
  // sposta una carta in una pila non di campo. dest: gy | ban | hand | deck | deckTop | extra
  moveTo(c, dest, opts = {}) {
    const from = c.loc, wasOnField = this.onField(c), prevCtrl = c.ctrl, wasFaceup = c.faceup, prevPos = c.pos;
    if (wasOnField && c.ov.length) {
      for (const o of [...c.ov]) { this.removeCard(o); this.resetFieldState(o); o.loc = 'gy'; this.P[o.owner].gy.push(o); this.pushEv({ type: 'tograve', card: o, from: 'ov', reason: 'material-left' }); }
    }
    this.removeCard(c);
    this.resetFieldState(c);
    if (this.isToken(c)) {
      c.loc = 'gone';
      if (wasOnField) this.pushEv({ card: c, from, prevCtrl, wasFaceup, prevPos, reason: opts.reason, rp: opts.rp, link: opts.link, batch: this.batch, type: 'leave' });
      return c;
    }
    if (opts.facedown) c.bfd = true; else c.bfd = false;
    let d = dest;
    if ((d === 'deck' || d === 'hand' || d === 'deckTop') && CARDS[c.code].zone === 'extra') d = 'extra';
    const P = this.P[c.owner];
    if (d === 'deck') { c.loc = 'deck'; P.deck.push(c); this.shuffle(P.deck); this.mixUids(P.deck); }
    else if (d === 'deckTop') { c.loc = 'deck'; P.deck.push(c); }
    else { c.loc = d; P[d].push(c); if (d === 'extra') this.mixUids(P.extra); }
    c.faceup = d === 'gy' || (d === 'ban' && !opts.facedown) || d === 'extra' && false;
    const base = { card: c, from, prevCtrl, wasFaceup, prevPos, reason: opts.reason, rp: opts.rp, link: opts.link, batch: this.batch };
    if (wasOnField) this.pushEv({ ...base, type: 'leave' });
    if (d === 'gy') this.pushEv({ ...base, type: 'tograve' });
    if (d === 'ban') this.pushEv({ ...base, type: 'banish' });
    if (d === 'hand') this.pushEv({ ...base, type: 'tohand' });
    return c;
  }
  pushEv(e) { if (e.batch === undefined) e.batch = this.batch; this.events.push(e); }
  newBatch() { return ++this.batch; }

  // ---------- effetti: chi viene toccato ----------
  affects(L, c) {
    if (!L) return true;
    if (this.inMZone(c) && c.faceup && !this.isNegated(c)) {
      const s = this.script(c);
      if (s.unaffected && s.unaffected(this, c, L)) return false;
    }
    return true;
  }
  canTarget(c, byP, L) {
    for (const s of this.allField()) { const f = this.script(s).cannotTarget; if (f && this.active(s) && f(this, s, c, byP)) return false; }
    return true;
  }
  // Parola Proibita: fino a fine turno non attacca, non si distrugge, niente Tributo né materiale
  ppLocked(c) { return c.ppTurn === this.turnCount && this.onField(c); }
  indestructibleByEffect(c) {
    if (this.ppLocked(c)) return true;
    for (const s of this.allField()) { const f = this.script(s).protectEffect; if (f && this.active(s) && f(this, s, c)) return true; }
    return false;
  }
  indestructibleByBattle(c) { if (this.ppLocked(c)) return true; const s = this.script(c); return !!(s.battleIndestructible && c.faceup && !this.isNegated(c)); }

  // ---------- operazioni (usate dagli script) ----------
  // rp = giocatore che causa; L = anello di catena (o null)
  destroy(cards, rp, L, reason = 'effect') {
    this.newBatch(); const out = [];
    for (const c of cards) {
      if (!this.onField(c) && c.loc !== 'hand') continue;
      if (reason === 'effect' && (!this.affects(L, c) || (this.inMZone(c) && this.indestructibleByEffect(c)))) { this.log(this.qPub(c) + ' non viene distrutta.'); continue; }
      const ev = { type: 'destroy', card: c, from: c.loc, prevCtrl: c.ctrl, reason, rp, link: L, wasFaceup: c.faceup, batch: this.batch };
      this.moveTo(c, 'gy', { reason: reason === 'battle' ? 'battle' : 'destroy', rp, link: L });
      this.pushEv(ev); out.push(c);
    }
    if (out.length) this.log('Distrutte: ' + out.map(c => this.q(c)).join(', ') + '.');
    return out;
  }
  sendToGY(cards, rp, L, reason = 'effect') {
    this.newBatch(); const out = [];
    for (const c of cards) { if (this.onField(c) && reason === 'effect' && !this.affects(L, c)) continue; this.moveTo(c, 'gy', { reason, rp, link: L }); out.push(c); }
    if (out.length) this.log('Al Cimitero: ' + out.map(c => this.q(c)).join(', ') + '.');
    return out;
  }
  banish(cards, rp, L, opts = {}) {
    this.newBatch(); const out = [];
    for (const c of cards) {
      if (this.onField(c) && opts.reason !== 'cost' && !this.affects(L, c)) continue;
      const wasField = this.inMZone(c), prev = { ctrl: c.ctrl, owner: c.owner };
      this.moveTo(c, 'ban', { reason: opts.reason || 'effect', rp, link: L, facedown: opts.facedown });
      if (opts.temp && wasField) c.tempReturn = { until: opts.temp, player: opts.tempPlayer ?? prev.owner, turn: this.turnCount, turnPlayer: this.tp };
      c.banTurn = this.turnCount;
      out.push(c);
    }
    if (out.length) this.log((opts.facedown ? 'Bandite coperte: ' + out.length + ' carte' : 'Bandite: ' + out.map(c => this.q(c)).join(', ')) + '.');
    return out;
  }
  addToHand(cards, p, L) {
    this.newBatch();
    for (const c of cards) {
      const from = c.loc;
      this.moveTo(c, 'hand', { reason: 'effect', rp: p, link: L });
      if (c.loc === 'extra') { this.log(this.q(c) + ' torna nell\'Extra Deck.'); continue; }
      this.log(this.pn(p) + ' aggiunge ' + this.q(c) + ' alla mano' + (from === 'deck' ? ' dal Deck' : from === 'gy' ? ' dal Cimitero' : from === 'ban' ? ' dalla zona carte bandite' : '') + '.');
    }
    this.revealCards(p, cards, 'aggiunta alla mano');
  }
  shuffleIntoDeck(cards, rp, L) {
    this.newBatch(); const out = [];
    for (const c of cards) { if (this.onField(c) && !this.affects(L, c)) continue; const fd = c.loc === 'hand' ? '1 carta dalla mano' : this.onField(c) && !c.faceup ? '1 carta coperta' : null; this.moveTo(c, 'deck', { reason: 'effect', rp, link: L }); out.push([c, fd]); }
    if (out.length) this.log('Rimescolate nel Deck: ' + out.map(([c, fd]) => fd || this.q(c)).join(', ') + '.');
    return out.map(x => x[0]);
  }
  draw(p, n = 1) {
    for (let i = 0; i < n; i++) {
      const d = this.P[p].deck;
      if (!d.length) { this.lose(p, 'non può pescare: Deck finito'); }
      const c = d.pop(); c.loc = 'hand'; this.P[p].hand.push(c);
      this.log(this.pn(p) + ' pesca 1 carta.', 1 - p); this.log('Peschi ' + this.q(c) + '.', p);
      this.pushEv({ type: 'draw', card: c, rp: p });
    }
  }
  revealCards(p, cards, why) { if (cards.length) this.lastReveal = { n: (this.lastReveal?.n || 0) + 1, p, codes: cards.map(c => c.code), why }; }
  damage(p, n, why) {
    if (n <= 0) return;
    if (this.noDmg && this.noDmg.turn === this.turnCount && this.noDmg.p === p) { this.log(this.pn(p) + ' non subisce danni in questo turno.'); return; }
    this.P[p].lp = Math.max(0, this.P[p].lp - n);
    this.log(this.pn(p) + ' subisce ' + n + ' danni' + (why ? ' (' + why + ')' : '') + '. LP: ' + this.P[p].lp + '.');
    if (this.P[p].lp <= 0) this.lose(p, 'LP a zero');
  }
  payLP(p, n) { this.P[p].lp = Math.max(0, this.P[p].lp - n); this.log(this.pn(p) + ' perde ' + n + ' LP. LP: ' + this.P[p].lp + '.'); if (this.P[p].lp <= 0) this.lose(p, 'LP a zero'); }
  lose(p, why) { this.winner = 1 - p; this.winReason = this.pn(p) + ': ' + why; this.log('Fine del duello! Vince ' + this.pn(1 - p) + ' (' + why + ').'); throw new GameOver(); }
  negateMonster(c, L, perm) {
    if (!this.inMZone(c) || !c.faceup) return false;
    if (L && !this.affects(L, c)) return false;
    if (perm) c.negPerm = true; else c.negTurn = this.turnCount;
    this.log('Effetti di ' + this.q(c) + ' annullati' + (perm ? '' : ' fino alla fine del turno') + '.');
    return true;
  }
  negateActivation(L2, destroyIt, rp, L) {
    L2.negated = true; this.log('Attivazione di ' + this.q(L2.c) + ' annullata!');
    if (destroyIt) {
      const c = L2.c;
      if (this.onField(c) && c.fid === L2.fid) this.destroy([c], rp, L);
      else if (c.loc === 'hand' && L2.fromLoc === 'hand') this.destroy([c], rp, L);
    }
  }
  lock(p, kind) { this.locks.push({ p, kind, turn: this.turnCount }); }
  locked(p, kind) { return this.locks.some(l => l.p === p && l.kind === kind && l.turn === this.turnCount); }
  usedOpt(key) { return this.opt[key] === this.turnCount; }
  setOpt(key) { this.opt[key] = this.turnCount; }
  optKey(p, c, e) {
    if (!e.opt) return null;
    if (e.opt === 'name') return p + ':' + c.code + ':' + (e.optKey || e.id);
    return 'c' + c.uid + ':' + c.fid + ':' + (e.optKey || e.id);
  }
  // può p evocare specialmente c?
  canSS(p, c, opts = {}) {
    if (c.code === '09' && this.locked(p, 'noAsche')) return false;
    if ((c.loc === 'extra' || opts.fromExtra) && this.locked(p, 'extraTT') && !this.isTT(c)) return false;
    if (opts.noZoneCheck) return true;
    return this.freeMZones(p, c, opts.leaving || []).length > 0;
  }

  // ---------- prompt ----------
  info(c, viewer, reveal) {
    if (reveal && this.onField(c)) reveal = false; // anche nelle scelte una carta coperta dell'avversario resta coperta
    const known = reveal || c.faceup || (c.owner === viewer || c.ctrl === viewer) && c.loc !== 'deck' || (c.loc === 'ban' && !c.bfd);
    const o = { uid: c.uid, loc: c.loc, owner: c.owner, ctrl: c.ctrl, faceup: c.faceup, pos: c.pos };
    if (known) {
      o.code = c.code;
      if (this.inMZone(c)) {
        o.atk = this.atk(c); o.def = this.def(c);
        if (c.ov.length) o.ov = c.ov.map(x => x.code);
        if (c.counters) o.counters = c.counters;
        if (this.isNegated(c)) o.neg = true;
        if (c.ctrl !== c.owner) o.stolen = true;
      }
      if (c.asSpell) o.asSpell = true;
    }
    return o;
  }
  // carte da mostrare in una scelta: quelle del Deck in ordine di codice, non nell'ordine in cui verranno pescate
  shown(cards) {
    const dk = cards.filter(c => c.loc === 'deck').sort((a, b) => a.code < b.code ? -1 : a.code > b.code ? 1 : a.uid - b.uid);
    return cards.map(c => c.loc === 'deck' ? dk.shift() : c);
  }
  *select(p, cards, min, max, title, opts = {}) {
    cards = [...new Set(cards)];
    if (!cards.length) return [];
    max = Math.min(max, cards.length); min = Math.min(min, max);
    if (!opts.forceAsk && min === max && cards.length === min && min > 0 && !opts.cancel) return cards;
    const pr = { type: 'select', title, min, max, cards: this.shown(cards).map(c => this.info(c, p, true)), cancel: !!opts.cancel };
    Object.defineProperty(pr, '_v', {
      value: a => {
        if (a === null && opts.cancel) return null;
        if (!Array.isArray(a)) throw new PromptError('Risposta non valida');
        const set = [...new Set(a)];
        if (set.length < min || set.length > max) throw new PromptError('Numero di carte non valido');
        const res = set.map(u => cards.find(c => c.uid === u));
        if (res.some(x => !x)) throw new PromptError('Carta non valida');
        return res;
      }
    });
    return yield* this.ask(p, pr);
  }
  *selectOne(p, cards, title, opts) { const r = yield* this.select(p, cards, 1, 1, title, opts); return r ? r[0] : null; }
  *option(p, title, labels, opts = {}) {
    if (labels.length === 1 && !opts.forceAsk) return 0;
    const pr = { type: 'option', title, options: labels.map((l, i) => ({ id: i, label: l })), cards: opts.cards ? opts.cards.map(c => this.info(c, p, true)) : undefined };
    Object.defineProperty(pr, '_v', { value: a => { if (!Number.isInteger(a) || a < 0 || a >= labels.length) throw new PromptError('Opzione non valida'); return a; } });
    return yield* this.ask(p, pr);
  }
  *yesno(p, title, card) { return (yield* this.option(p, title, ['Sì', 'No'], { forceAsk: true, cards: card ? [card] : undefined })) === 0; }
  *chooseZone(p, zones, title, card) {
    if (zones.length === 1) return zones[0];
    const pr = { type: 'zone', title, zones: zones.map((z, i) => ({ id: i, ...z })), cards: card ? [this.info(card, p, true)] : undefined };
    Object.defineProperty(pr, '_v', { value: a => { if (!Number.isInteger(a) || !zones[a]) throw new PromptError('Zona non valida'); return a; } });
    return zones[yield* this.ask(p, pr)];
  }
  // menu azioni (idle / risposta in catena / scelta trigger)
  *chooseAction(p, opts, kind, title, passLabel) {
    const pr = { type: kind, title, options: opts.map((o, i) => ({ id: i, label: o.label, uid: o.c ? o.c.uid : undefined, k: o.k || 'act', ph: o.ph })), pass: passLabel || null };
    if (kind !== 'idle') pr.cards = opts.filter(o => o.c).map(o => this.info(o.c, p, true));
    Object.defineProperty(pr, '_v', { value: a => { if (a === -1 && passLabel) return -1; if (!Number.isInteger(a) || a < 0 || a >= opts.length) throw new PromptError('Azione non valida'); return a; } });
    const a = yield* this.ask(p, pr);
    return a === -1 ? null : opts[a];
  }

  // ---------- attivazioni ----------
  locOk(c, e, p) {
    const r = e.range || ['field'];
    const where = c.loc === 'm' || c.loc === 'emz' ? 'field' : c.loc === 's' || c.loc === 'f' ? 'st' : c.loc;
    if (!r.includes(where)) return false;
    if (where === 'field' || where === 'st') { if (c.ctrl !== p) return false; }
    else if (c.owner !== p) return false;
    if (where === 'field' && (!c.faceup || this.isNegated(c))) return false;
    if (where === 'st' && e.type !== 'activate' && (!c.faceup || this.isNegated(c))) return false;
    if (c.loc === 'ban' && c.bfd) return false;
    return true;
  }
  speedOf(c, e) {
    if (e.type === 'ignition') return 1;
    if (e.type === 'quick' || e.type === 'trigger') return 2;
    if (e.type === 'activate') {
      if (this.isTrap(c)) return 2;
      if (CARDS[c.code].prop === 'rapida') return 2;
      return 1;
    }
    return 1;
  }
  // ctx.kind: 'idle' (Main Phase, catena vuota, giocatore di turno) | 'chain' (risposta a ctx.link) | 'open' (finestra libera)
  canActivate(p, c, e, ctx) {
    if (e.type === 'trigger' || e.type === 'proc' || e.type === 'cont') return false;
    if (!this.locOk(c, e, p)) return false;
    const sp = typeof e.speed === 'function' ? e.speed(this, c) : (e.speed || this.speedOf(c, e));
    if (ctx.kind !== 'idle' && sp < 2) return false;
    if (sp < 2 && !(ctx.kind === 'idle' && this.tp === p && (this.phase === 'main1' || this.phase === 'main2'))) return false;
    if (e.type === 'activate') {
      const kind = CARDS[c.code].kind, prop = CARDS[c.code].prop;
      if (c.loc === 's' || c.loc === 'f') { if (c.faceup) return false; }
      if (kind === 'spell') {
        if (c.loc === 'hand') {
          if (prop === 'rapida' && this.tp !== p) return false;
          if (prop !== 'terreno' && !this.freeSZones(p).length) return false;
        } else if (prop === 'rapida' && c.setTurn === this.turnCount && this.tp !== p) return false;
        else if (prop === 'rapida' && c.setTurn === this.turnCount && ctx.kind !== 'idle') return false;
      }
      if (kind === 'trap') {
        if (c.loc === 'hand') { if (!(e.fromHand && e.fromHand(this, c, p)) || !this.freeSZones(p).length) return false; }
        else if (c.setTurn === this.turnCount && !(e.setTurnOk && e.setTurnOk(this, c, p))) return false;
      }
    }
    if (this.locked(p, 'onlyTT') && !this.mentionsTT(c)) return false;
    if (this.isTrap(c) && e.type === 'activate' && this.locked(p, 'noTrap')) return false;
    if (CARDS[c.code].name.startsWith('Ospite Molesto') && e.type !== 'activate') {
      const o = this.ospite[this.turnCount + ':' + p];
      if (o && (o.only04 || o.n >= (o.has05 ? 2 : 99))) return false;
    }
    if (ctx.kind === 'chain' && ctx.link && ctx.link.noResp && ctx.link.p !== p && ctx.link.noResp(this, c, e, p)) return false;
    const k = this.optKey(p, c, e); if (k && this.usedOpt(k)) return false;
    if (e.oncePerDuel && this.oncePerDuel[p + ':' + c.code]) return false;
    if (e.cond && !e.cond(this, c, ctx, p)) return false;
    return true;
  }
  listActivations(p, ctx) {
    const out = [];
    const pool = [...this.field(p), ...this.P[p].hand, ...this.P[p].gy, ...this.P[p].ban, ...this.P[p].extra];
    for (const c of pool) {
      const effs = this.script(c).effects || [];
      for (const e of effs) if (this.canActivate(p, c, e, ctx)) out.push({ c, e, label: this.effLabel(c, e), k: 'act' });
    }
    return out;
  }
  effLabel(c, e) {
    if (e.type === 'activate') return 'Attiva ' + this.name(c);
    return (e.label ? e.label : 'Attiva effetto') + ' (' + this.name(c) + ')';
  }
  // rv2: il giocatore sceglie la zona Magie/Trappole (prima di qualunque riga di registro, così si può ancora annullare)
  *pickSZone(p, c, title) {
    const fz = this.freeSZones(p);
    if (this.rv < 2 || fz.length < 2) return fz[0];
    return (yield* this.chooseZone(p, fz.map(i => ({ p, loc: 's', seq: i })), title, c)).seq;
  }
  *activate(p, c, e, ctx) {
    let preZ;
    if (e.type === 'activate' && c.loc === 'hand' && CARDS[c.code].prop !== 'terreno') preZ = yield* this.pickSZone(p, c, 'Scegli la zona dove attivare ' + this.name(c));
    const L = { id: ++this.linkId, p, c, e, resp: ctx.link || null, targets: [], data: {}, fromLoc: c.loc, isCard: e.type === 'activate', ev: ctx.ev, negated: false, effNeg: false, spell: this.isSpell(c), trap: this.isTrap(c), monster: this.isMonsterCard(c) && e.type !== 'activate' };
    if (L.isCard) {
      if (c.loc === 'hand') {
        this.removeCard(c);
        if (CARDS[c.code].prop === 'terreno') {
          const old = this.P[p].f; if (old) this.sendToGY([old], p, null, 'rule');
          c.loc = 'f'; c.seq = 0; c.ctrl = p; this.P[p].f = c;
        } else {
          const z = preZ;
          c.loc = 's'; c.seq = z; c.ctrl = p; this.P[p].s[z] = c;
        }
        c.fid = ++this.fieldIdc;
      } else if (c.loc === 'f' && CARDS[c.code].prop === 'terreno') { /* già sul campo */ }
      c.faceup = true;
    }
    L.fid = c.fid; L.wasOnField = this.onField(c); L.tags = e.tags || [];
    const k = this.optKey(p, c, e); if (k) this.setOpt(k);
    if (e.oncePerDuel) this.oncePerDuel[p + ':' + c.code] = true;
    if (L.monster && this.tp !== p && this.inMain()) this.oppMonEff[this.turnCount] = true;
    if (L.monster && CARDS[c.code].name.startsWith('Ospite Molesto')) {
      const key = this.turnCount + ':' + p, o = this.ospite[key] || (this.ospite[key] = { n: 0 });
      o.n++; if (c.code === 'S04') o.only04 = true; if (c.code === 'S05') o.has05 = true;
    }
    this.log(this.pn(p) + ' attiva ' + (L.isCard ? this.q(c) : 'l\'effetto di ' + this.q(c)) + (e.label && !L.isCard ? ': ' + e.label : '') + '.');
    if (c.loc === 'hand' && !L.isCard) this.revealCards(p, [c], 'attivata dalla mano');
    if (e.cost) yield* e.cost(this, c, L);
    if (e.target) yield* e.target(this, c, L);
    if (L.targets.length) this.log('Bersagli: ' + L.targets.map(t => t.faceup ? this.q(t) : 'una carta coperta').join(', ') + '.');
    this.chain.push(L); L.n = this.chain.length;
    // effetti continui che reagiscono alle attivazioni (Forla, Mondox)
    for (const s of this.allField()) { const f = this.script(s).onActivate; if (f && this.active(s)) f(this, s, L); }
    // Zona Demilitarizzata: un mostro Teletubbylandia! bersagliato può andare via fino alla End Phase
    for (const t of L.targets) yield* this.zdProtect(t, L);
    return L;
  }
  *zdProtect(t, L) {
    if (!this.inMZone(t) || !t.faceup || !this.isTT(t)) return;
    const q = t.ctrl, f = this.P[q].f;
    if (!f || f.code !== '12' || !f.faceup || this.isNegated(f)) return;
    const key = 'c' + f.uid + ':' + f.fid + ':zd';
    if (this.usedOpt(key)) return;
    if (yield* this.yesno(q, 'Zona Demilitarizzata: vuoi bandire ' + this.q(t) + ' fino all\'End Phase? (l\'effetto che lo bersaglia non lo troverà)', t)) {
      this.setOpt(key);
      this.banish([t], q, null, { temp: 'end', reason: 'zd' });
    }
  }
  // il bersaglio è ancora valido alla risoluzione?
  stillTarget(L, t) { return t && (this.onField(t) ? t.fid === L.tfid?.[t.uid] : false); }
  *pickTargets(L, p, cands, min, max, title) {
    cands = cands.filter(c => !this.onField(c) || this.canTarget(c, p, L));
    const sel = yield* this.select(p, cands, min, max, title, { forceAsk: true });
    L.targets.push(...sel); L.tfid = L.tfid || {}; for (const t of sel) L.tfid[t.uid] = t.fid;
    return sel;
  }
  targetables(p, cands) { return cands.filter(c => this.canTarget(c, p)); }

  *runChain() {
    let cur = 1 - this.chain[this.chain.length - 1].p, passes = 0;
    while (passes < 2) {
      const top = this.chain[this.chain.length - 1];
      const opts = this.listActivations(cur, { kind: 'chain', link: top });
      if (!opts.length) { passes++; cur = 1 - cur; continue; }
      const ch = yield* this.chooseAction(cur, opts, 'chain', 'Catena ' + this.chain.length + ': ' + this.name(top.c) + ' (' + this.pn(top.p) + '). Vuoi rispondere?', 'Non rispondere');
      if (!ch) { passes++; cur = 1 - cur; continue; }
      yield* this.activate(cur, ch.c, ch.e, { kind: 'chain', link: top });
      passes = 0; cur = 1 - cur;
    }
    yield* this.resolveChain();
  }
  // istantanea dello stato per chi guarda (pausa tra un anello e l'altro della catena)
  frame() { this.visto = this.logs.length; if (this.onFrame) this.onFrame(); }
  // prima di cambiare fase o turno: se dall'ultima istantanea è successo qualcosa (oltre alla pescata del turno), chi guarda lo vede prima della scritta della fase
  stacca() { if (this.logs.slice(this.visto || 0).some(l => !/^(\[|— |Peschi )| pesca 1 carta/.test(l.t))) this.frame(); }
  *resolveChain() {
    this.frame();
    while (this.chain.length) {
      const L = this.chain[this.chain.length - 1];
      this.resolving = L;
      if (L.negated) { /* attivazione annullata */ }
      else if (L.effNeg || (L.monster && L.wasOnField && this.onField(L.c) && L.c.fid === L.fid && this.isNegated(L.c)) || (L.monster && (this.nameNeg[this.turnCount] || []).includes(L.c.code))) this.log('L\'effetto di ' + this.q(L.c) + ' è annullato e non si applica.');
      else {
        this.log('Si risolve ' + this.q(L.c) + (this.chain.length > 1 ? ' (anello ' + this.chain.length + ')' : '') + '.');
        if (L.e.resolve) yield* L.e.resolve(this, L.c, L);
      }
      this.chain.pop();
      this.resolving = null;
      if (L.isCard && this.onField(L.c) && L.c.fid === L.fid) {
        const prop = CARDS[L.c.code].prop;
        if (L.negated || !(prop === 'continua' || prop === 'terreno') || L.data.toGY) this.sendToGY([L.c], L.p, null, 'rule');
      }
      if (this.chain.length) this.frame();
    }
  }
  // risolve catene e trigger finché tutto è fermo
  *settle() {
    for (let guard = 0; guard < 200; guard++) {
      if (this.chain.length) yield* this.runChain();
      if (!this.events.length) return;
      yield* this.collectTriggers();
    }
  }
  groupEvents(evs) {
    const map = new Map();
    for (const e of evs) { const k = e.type + ':' + e.batch; if (!map.has(k)) map.set(k, { type: e.type, items: [], cards: [], batch: e.batch, rp: e.rp, reason: e.reason, link: e.link, sumType: e.sumType }); const g = map.get(k); g.items.push(e); g.cards.push(e.card); }
    return [...map.values()];
  }
  triggerCands(p, groups) {
    const out = [];
    const pool = [...this.field(p), ...this.P[p].hand, ...this.P[p].gy, ...this.P[p].ban, ...this.P[p].extra, ...this.P[p].deck];
    for (const c of pool) {
      for (const e of this.script(c).effects || []) {
        if (e.type !== 'trigger') continue;
        if (c.loc === 'deck' && !(e.range || []).includes('deck')) continue;
        if (!e.anyLoc && !this.locOk(c, e, p)) continue;
        if (e.anyLoc && c.owner !== p && !this.onField(c)) continue;
        if (e.anyLoc && this.onField(c) && c.ctrl !== p) continue;
        if (this.locked(p, 'onlyTT') && !this.mentionsTT(c)) continue;
        const k = this.optKey(p, c, e); if (k && this.usedOpt(k)) continue;
        for (const g of groups) {
          if (!e.event(this, c, g, p)) continue;
          if (e.cond && !e.cond(this, c, { kind: 'trigger', ev: g }, p)) continue;
          out.push({ c, e, ev: g, label: this.effLabel(c, e), mandatory: !!e.mandatory, fromHand: c.loc === 'hand' });
        }
      }
    }
    return out;
  }
  *collectTriggers() {
    const groups = this.groupEvents(this.events); this.events = [];
    this.lastGroups = groups;
    // dalla mano ogni giocatore attiva al massimo 1 trigger per catena, anche se gli eventi sono diversi (prima della rv 4: 1 per evento)
    const handUsed = [new Set(), new Set()], handKey = t => this.rv >= 4 ? 'catena' : t.ev.batch + t.ev.type;
    for (const p of [this.tp, 1 - this.tp]) {
      const done = new Set();
      const valid = t => {
        const k = this.optKey(p, t.c, t.e); if (k && this.usedOpt(k)) return false;
        if (t.fromHand && (t.c.loc !== 'hand' || handUsed[p].has(handKey(t)))) return false;
        if (!t.e.anyLoc && !this.locOk(t.c, t.e, p)) return false;
        if (done.has(t.c.uid + ':' + t.e.id)) return false;
        if (t.e.cond && !t.e.cond(this, t.c, { kind: 'trigger', ev: t.ev }, p)) return false;
        return true;
      };
      const mark = t => { done.add(t.c.uid + ':' + t.e.id); if (t.fromHand) handUsed[p].add(handKey(t)); };
      const cands = this.triggerCands(p, groups);
      let placed = 0;
      for (;;) {
        const avail = cands.filter(t => valid(t));
        if (!avail.length) break;
        const mand = avail.filter(t => t.mandatory);
        let ch;
        if (avail.length === 1 && mand.length === 1) ch = avail[0];
        else {
          const opts = avail.map(t => ({ ...t, label: t.label + (t.mandatory ? ' — obbligatorio' : '') }));
          const title = avail.length === 1 ? 'Vuoi attivare anche questo effetto?' : (placed ? 'Scegli il prossimo effetto da mettere in catena' : 'Più effetti si attivano insieme: scegli quale mettere in catena per primo') + ' (l\'ultimo messo si risolve per primo).' + (this.rv >= 4 && new Set(avail.filter(t => t.fromHand).map(t => t.c)).size > 1 ? ' Dalla mano puoi attivarne solo uno per catena.' : '');
          ch = yield* this.chooseAction(p, opts, 'trigger', title, mand.length ? null : (placed ? 'Basta così' : 'Non attivare'));
          if (!ch) break;
        }
        mark(ch); placed++;
        yield* this.activate(p, ch.c, ch.e, { kind: 'trigger', ev: ch.ev });
      }
    }
  }
  // finestra in cui p può usare effetti rapidi (es. prima di un cambio di fase)
  *openWindow(p, title) {
    const opts = this.listActivations(p, { kind: 'open' });
    if (!opts.length) return false;
    const ch = yield* this.chooseAction(p, opts, 'chain', title || 'Vuoi attivare qualcosa?', 'Continua');
    if (!ch) return false;
    yield* this.activate(p, ch.c, ch.e, { kind: 'open' });
    yield* this.settle();
    return true;
  }

  // Draw, Standby ed End Phase: prima il giocatore di turno, poi l'avversario, finché passano tutti e due di fila
  *phaseWindow() {
    for (let q = this.tp, passes = 0; passes < 2;) {
      if (yield* this.openWindow(q, PHASE_NAMES[this.phase] + (q === this.tp ? '' : ' dell\'avversario') + ': vuoi attivare qualcosa?')) { q = this.tp; passes = 0; }
      else { q = 1 - q; passes++; }
    }
  }

  // ---------- evocazioni ----------
  *placeMonster(c, p, { pos = 'atk', faceup = true, zones, title } = {}) {
    const zs = zones || this.freeMZones(p, c);
    if (!zs.length) return false;
    const z = yield* this.chooseZone(p, zs, title || 'Scegli la zona per ' + this.name(c), c);
    this.removeCard(c);
    c.ctrl = p; c.faceup = faceup; c.pos = pos; c.fid = ++this.fieldIdc; c.placedAt = this.batch; c.summonTurn = this.turnCount; c.attacks = []; c.posTurn = -1;
    if (z.loc === 'emz') { c.loc = 'emz'; c.seq = z.seq; this.emz[z.seq] = c; } else { c.loc = 'm'; c.seq = z.seq; this.P[p].m[z.seq] = c; }
    return true;
  }
  *askPosition(p, c, forced) {
    if (forced) return forced;
    if (this.isType(c, 'Link')) return 'atk';
    const i = yield* this.option(p, 'Posizione di ' + this.name(c) + '?', ['Attacco scoperto', 'Difesa scoperta'], { forceAsk: true, cards: [c] });
    return i === 0 ? 'atk' : 'def';
  }
  // evocazione speciale di una o più carte. ritorna le carte evocate
  *specialSummon(cards, p, opts = {}) {
    const b = this.newBatch(); const done = [];
    for (const c of cards) {
      if (!this.canSS(p, c, { fromExtra: c.loc === 'extra' })) continue;
      const from = c.loc;
      if (from === 'extra' && this.locked(p, 'extraTT') && !this.isTT(c)) continue;
      const pos = yield* this.askPosition(p, c, opts.pos);
      const ok = yield* this.placeMonster(c, p, { pos, zones: opts.zones ? opts.zones.filter(z => !this.cardAtZone(z)) : undefined });
      if (!ok) continue;
      c.sumType = opts.sumType || 'special'; c.mats = opts.mats || null; c.matCount = opts.mats ? opts.mats.length : 0; c.matInfo = opts.matInfo;
      c.sumFrom = from;
      if (from === 'extra') { const k = this.turnCount + ':' + p; this.extraCount[k] = (this.extraCount[k] || 0) + 1; }
      done.push(c);
      this.pushEv({ type: 'spsummon', card: c, from, rp: opts.rp ?? p, sumType: c.sumType, batch: b, link: opts.link });
      this.pushEv({ type: 'summon', card: c, from, rp: opts.rp ?? p, sumType: c.sumType, batch: b, link: opts.link });
    }
    if (done.length) this.log(this.pn(opts.rp ?? p) + ' evoca specialmente ' + done.map(c => this.q(c)).join(', ') + (opts.how ? ' ' + opts.how : '') + '.');
    if (done.length) this.summonHook(opts.rp ?? p, done, 'special', done.map(c => c.sumFrom));
    return done;
  }
  // effetti delle staple che reagiscono alle evocazioni (pescate di Scarafaggio e Ospite Molesto)
  summonHook(p, cards, kind, froms) {
    if (kind === 'special') { const k = this.turnCount + ':' + p; this.ssCount[k] = (this.ssCount[k] || 0) + cards.length; }
    for (const te of this.turnEffects) {
      if (te.turn !== this.turnCount || te.p === p || te.left <= 0) continue;
      let ok = false;
      if (te.kind === 'maxxc') ok = kind === 'special';
      else if (te.kind === 'osp04') ok = froms.includes('hand');
      else if (te.kind === 'osp05') ok = kind === 'special' && froms.some(f => f === 'deck' || f === 'extra');
      if (!ok) continue;
      te.left--;
      this.log(this.name({ code: te.code }) + ': ' + this.pn(te.p) + ' pesca 1 carta.');
      this.draw(te.p, 1);
    }
  }
  // materiali: sposta in GY (o overlay per Xyz) generando eventi
  useMaterials(mats, p, kind, host) {
    this.newBatch();
    for (const m of mats) this.pushEv({ type: 'material', card: m, from: m.loc, rp: p, sumType: kind, isTT: this.isTT(m), wasLink: kind === 'link', batch: this.batch });
    if (kind === 'xyz') {
      for (const m of mats) {
        const sub = this.onField(m) ? [...m.ov] : [];
        this.removeCard(m); this.resetFieldState(m); m.loc = 'ov'; m.host = host; host.ov.push(m);
        for (const o of sub) { o.host = host; host.ov.push(o); }
        if (this.inMZone(m)) { /* già rimosso */ }
      }
    } else {
      for (const m of mats) this.moveTo(m, 'gy', { reason: 'material', rp: p });
    }
  }
  // set di materiali validi da un pool, con funzione di controllo
  findSets(pool, minN, maxN, check, limit = 4000) {
    const out = []; const cur = [];
    const rec = (i) => {
      if (out.length >= limit) return;
      if (cur.length >= minN && check(cur)) out.push([...cur]);
      if (cur.length >= maxN) return;
      for (let j = i; j < pool.length; j++) { cur.push(pool[j]); rec(j + 1); cur.pop(); if (out.length >= limit) return; }
    };
    rec(0);
    return out;
  }
  // il giocatore sceglie uno tra i set validi, una carta alla volta
  *pickSet(p, sets, title, opts = {}) {
    if (!sets.length) return null;
    if (this.rv >= 2 && sets.length) return yield* this.setPick(p, sets, title);
    if (sets.length === 1) return sets[0];
    let sel = [];
    for (;;) {
      const compat = sets.filter(s => sel.every(x => s.includes(x)));
      const complete = compat.filter(s => s.length === sel.length);
      const cands = [...new Set(compat.flatMap(s => s.filter(x => !sel.includes(x))))];
      if (!cands.length) return complete[0];
      if (complete.length && !cands.length) return complete[0];
      const opts = { forceAsk: true, cancel: complete.length > 0 };
      const t = title + (sel.length ? ' (scelti: ' + sel.map(x => this.name(x)).join(', ') + ')' : '') + (complete.length ? ' — oppure conferma' : '');
      const r = yield* this.select(p, cands, 1, 1, t, opts);
      if (r === null) return complete[0];
      sel.push(r[0]);
      const c2 = sets.filter(s => sel.every(x => s.includes(x)));
      if (c2.length === 1 && c2[0].length === sel.length) return c2[0];
      if (c2.every(s => s.length === sel.length)) return c2[0];
    }
  }
  // scelta libera dei materiali: il giocatore spunta/toglie carte finché la combinazione non è valida e conferma
  *setPick(p, sets, title) {
    const cards = this.shown([...new Set(sets.flat())]);
    if (cards.some(c => c.loc === 'deck')) { // stesso motivo di shown()
      const ord = new Map(cards.map((c, i) => [c, i])), key = new Map(sets.map(s => [s, s.map(c => ord.get(c)).sort((a, b) => a - b)]));
      sets = [...sets].sort((a, b) => { const x = key.get(a), y = key.get(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - (y[i] ?? -1); return 0; });
    }
    const pr = { type: 'setpick', title, cards: cards.map(c => this.info(c, p, true)), sets: sets.map(s => s.map(c => c.uid)) };
    Object.defineProperty(pr, '_v', {
      value: a => {
        if (!Array.isArray(a)) throw new PromptError('Risposta non valida');
        const u = [...new Set(a)];
        const found = sets.find(s => s.length === u.length && s.every(c => u.includes(c.uid)));
        if (!found) throw new PromptError('Combinazione di materiali non valida');
        return found;
      },
    });
    return yield* this.ask(p, pr);
  }
  synchroLevel(c) { if (c.code === '14') return 1; return this.level(c); }
  isTuner(c) { return this.isType(c, 'Tuner'); }
  // set di materiali per evocazioni dal Extra Deck dal campo
  extraMaterialSets(p, x) {
    const s = this.script(x), d = CARDS[x.code];
    const field = this.monsters(p).filter(c => c.faceup && !this.ppLocked(c));
    let sets = [];
    if (this.isType(x, 'Synchro') && s.synchro) {
      sets = this.findSets(field, 2, 5, set => {
        const tuners = set.filter(c => this.isTuner(c)); if (tuners.length < 1) return false;
        return set.some(t => this.isTuner(t) && s.synchro(this, t, set.filter(o => o !== t)) && set.every(o => this.synchroLevel(o)) && set.reduce((a, o) => a + this.synchroLevel(o), 0) === d.level);
      });
    } else if (this.isType(x, 'Xyz') && s.xyz) {
      sets = this.findSets(field, 2, 2, set => s.xyz(this, set, x));
    } else if (this.isType(x, 'Link') && s.link) {
      sets = this.findSets(field, s.link.min, s.link.max, set => {
        if (!set.every(m => s.link.filter(this, m, p))) return false;
        if (s.link.check && !s.link.check(this, set, p)) return false;
        return this.linkSumOk(set, d.level);
      });
    }
    return sets.filter(set => this.freeMZones(p, x, set).length > 0);
  }
  linkSumOk(set, rating) {
    let lo = 0, alts = [];
    for (const m of set) { lo += 1; if (this.isType(m, 'Link') && CARDS[m.code].level > 1) alts.push(CARDS[m.code].level - 1); }
    const sums = new Set([lo]);
    for (const a of alts) for (const v of [...sums]) sums.add(v + a);
    return sums.has(rating);
  }
  // mostro che sta uscendo dall'Extra Deck: serve solo alla scena, per mostrarlo subito nella sua rarità
  setSumming(x) { this.summing = { uid: x.uid, code: x.code }; }
  *extraSummon(p, x, sets) {
    const kind = this.isType(x, 'Synchro') ? 'synchro' : this.isType(x, 'Xyz') ? 'xyz' : 'link';
    const nm = { synchro: 'Synchro', xyz: 'Xyz', link: 'Link' }[kind];
    const mats = yield* this.pickSet(p, sets, 'Scegli i materiali ' + nm + ' per ' + this.name(x));
    if (!mats) return;
    const matInfo = mats.map(m => ({ code: m.code, tt: this.isTT(m), ext: this.isExtraType(m) }));
    if (this.rv >= 2) {
      // come in Master Duel: materiali -> zona -> posizione, e solo dopo l'evocazione vera e propria (fino a qui si può annullare)
      const z = yield* this.chooseZone(p, this.freeMZones(p, x, mats), 'Scegli la zona per ' + this.name(x), x);
      if (kind === 'xyz') { this.setSumming(x); this.log(this.pn(p) + ' evoca tramite ' + nm + ' ' + this.q(x) + ' usando ' + mats.map(m => this.q(m)).join(', ') + '.'); yield* this.xyzSummon(p, x, mats, matInfo, z); return; }
      const pos = kind === 'link' ? 'atk' : yield* this.askPosition(p, x);
      this.setSumming(x); this.log(this.pn(p) + ' evoca tramite ' + nm + ' ' + this.q(x) + ' usando ' + mats.map(m => this.q(m)).join(', ') + '.');
      this.useMaterials(mats, p, kind);
      if (!(yield* this.placeMonster(x, p, { pos, zones: [z] }))) return;
      return yield* this.finishExtra(p, x, kind, mats, matInfo);
    }
    this.setSumming(x); this.log(this.pn(p) + ' evoca tramite ' + nm + ' ' + this.q(x) + ' usando ' + mats.map(m => this.q(m)).join(', ') + '.');
    if (kind !== 'xyz') this.useMaterials(mats, p, kind);
    const zones = this.freeMZones(p, x, kind === 'xyz' ? mats : []);
    if (kind === 'xyz') { yield* this.xyzSummon(p, x, mats, matInfo); return; }
    const pos = kind === 'link' ? 'atk' : yield* this.askPosition(p, x);
    const ok = yield* this.placeMonster(x, p, { pos });
    if (!ok) return;
    yield* this.finishExtra(p, x, kind, mats, matInfo);
  }
  *finishExtra(p, x, kind, mats, matInfo) {
    x.sumType = kind; x.matCount = mats.length; x.matInfo = matInfo; x.sumFrom = 'extra';
    const k = this.turnCount + ':' + p; this.extraCount[k] = (this.extraCount[k] || 0) + 1;
    const b = this.newBatch();
    this.pushEv({ type: 'spsummon', card: x, from: 'extra', rp: p, sumType: kind, batch: b });
    this.pushEv({ type: 'summon', card: x, from: 'extra', rp: p, sumType: kind, batch: b });
    if (x.code === '20' || this.script(x).oncePerTurnSummon) this.onceSummon[p + ':' + x.code] = this.turnCount;
    this.summonHook(p, [x], 'special', ['extra']);
  }
  *xyzSummon(p, x, mats, matInfo, zone) {
    const zones = this.freeMZones(p, x, mats);
    const z = zone || (yield* this.chooseZone(p, zones, 'Scegli la zona per ' + this.name(x), x));
    this.useMaterials(mats, p, 'xyz', x);
    this.removeCard(x); x.ctrl = p; x.faceup = true; x.pos = 'atk'; x.fid = ++this.fieldIdc; x.summonTurn = this.turnCount; x.attacks = []; x.posTurn = -1;
    if (z.loc === 'emz') { x.loc = 'emz'; x.seq = z.seq; this.emz[z.seq] = x; } else { x.loc = 'm'; x.seq = z.seq; this.P[p].m[z.seq] = x; }
    x.sumType = 'xyz'; x.matCount = mats.length; x.matInfo = matInfo || mats.map(m => ({ code: m.code, tt: this.isTT(m) })); x.sumFrom = 'extra';
    const k = this.turnCount + ':' + p; this.extraCount[k] = (this.extraCount[k] || 0) + 1;
    const b = this.newBatch();
    this.pushEv({ type: 'spsummon', card: x, from: 'extra', rp: p, sumType: 'xyz', batch: b });
    this.pushEv({ type: 'summon', card: x, from: 'extra', rp: p, sumType: 'xyz', batch: b });
    this.summonHook(p, [x], 'special', ['extra']);
  }
  // Evocazione Fusione generica: candidates = mostri fusione nell'Extra Deck; pool = possibili materiali
  fusionOptions(p, pool, filterFusion, shuffleMode) {
    const out = [];
    for (const x of this.P[p].extra) {
      if (!this.isType(x, 'Fusione') || !filterFusion(x)) continue;
      if (!this.canSS(p, x, { noZoneCheck: true })) continue;
      const s = this.script(x); if (!s.fusion) continue;
      const sets = this.findSets(pool.filter(m => !this.ppLocked(m)), s.fusion.n, s.fusion.n, set => s.fusion.check(this, set, p), 300)
        .filter(set => this.freeMZones(p, x, set.filter(m => this.inMZone(m) && m.ctrl === p)).length > 0);
      if (sets.length) out.push({ x, sets });
    }
    return out;
  }
  *fusionSummon(p, opts, L, shuffleMode) {
    if (!opts.length) { this.log('Nessuna Evocazione Fusione possibile.'); return null; }
    const xi = opts.length === 1 && this.rv < 2 ? 0 : yield* this.option(p, 'Quale mostro Fusione vuoi evocare?', opts.map(o => this.name(o.x)), { cards: opts.map(o => o.x), forceAsk: true });
    const { x, sets } = opts[xi];
    const mats = yield* this.pickSet(p, sets, 'Scegli i materiali Fusione per ' + this.name(x), { always: true });
    this.setSumming(x);
    this.log(this.pn(p) + ' evoca tramite Fusione ' + this.q(x) + ' usando ' + mats.map(m => this.q(m)).join(', ') + '.');
    const matInfo = mats.map(m => ({ code: m.code, tt: this.isTT(m) }));
    if (L) L.data.matLocs = mats.map(m => m.loc);
    this.newBatch();
    for (const m of mats) this.pushEv({ type: 'material', card: m, from: m.loc, rp: p, sumType: 'fusion', batch: this.batch });
    if (shuffleMode) this.shuffleIntoDeck(mats, p, null);
    else for (const m of mats) this.moveTo(m, 'gy', { reason: 'material', rp: p });
    const r = yield* this.specialSummon([x], p, { sumType: 'fusion', mats, matInfo, link: L });
    return r[0] || null;
  }

  // ---------- Main Phase: azioni disponibili ----------
  idleOptions(p) {
    const opts = [];
    const P = this.P[p];
    const inMain = this.phase === 'main1' || this.phase === 'main2';
    if (inMain) {
      // evocazione normale / posizionamento
      if (!this.nsUsed) {
        for (const c of P.hand) {
          if (!this.isMonsterCard(c)) continue;
          if (this.script(c).noNormal) continue;
          const lv = this.level(c) || 0; const trib = lv >= 7 ? 2 : lv >= 5 ? 1 : 0;
          const mons = this.monsters(p).filter(m => !this.ppLocked(m));
          if (mons.length < trib) continue;
          if (trib === 0 && !this.freeMZones(p, c).length) continue;
          if (!(c.code === '09' && this.locked(p, 'noAsche'))) opts.push({ c, k: 'ns', label: 'Evoca normalmente' + (trib ? ' (' + trib + ' tributi)' : ''), run: () => this.normalSummon(p, c, trib, false) });
          opts.push({ c, k: 'set', label: 'Posiziona coperto' + (trib ? ' (' + trib + ' tributi)' : ''), run: () => this.normalSummon(p, c, trib, true) });
        }
      }
      // procedure di evocazione speciale (senza catena)
      for (const c of [...P.hand, ...P.gy, ...P.extra, ...P.ban]) {
        for (const e of this.script(c).effects || []) {
          if (e.type !== 'proc') continue;
          if (!(e.range || ['hand']).includes(c.loc)) continue;
          if (c.loc === 'ban' && c.bfd) continue;
          const k = this.optKey(p, c, e); if (k && this.usedOpt(k)) continue;
          if (!this.canSS(p, c, { noZoneCheck: true })) continue;
          if (e.cond && !e.cond(this, c, p)) continue;
          opts.push({ c, k: 'ss', label: e.label || 'Evoca specialmente', run: function* (g) { if (k) g.setOpt(k); yield* e.perform(g, c, p); }.bind(null, this) });
        }
      }
      // Synchro / Xyz / Link dal campo
      for (const x of P.extra) {
        if (!this.canSS(p, x, { noZoneCheck: true })) continue;
        if ((x.code === '20' || this.script(x).oncePerTurnSummon) && this.onceSummon[p + ':' + x.code] === this.turnCount) continue;
        const s = this.script(x); if (s.summonCond && !s.summonCond(this, x, p)) continue;
        if (!(this.isType(x, 'Synchro') || this.isType(x, 'Xyz') || this.isType(x, 'Link'))) continue;
        const sets = this.extraMaterialSets(p, x);
        if (sets.length) opts.push({ c: x, k: 'xs', label: 'Evoca ' + (this.isType(x, 'Synchro') ? 'Synchro' : this.isType(x, 'Xyz') ? 'Xyz' : 'Link'), run: () => this.extraSummon(p, x, sets) });
      }
      // posiziona Magie/Trappole
      for (const c of P.hand) {
        if (this.isMonsterCard(c)) continue;
        if (CARDS[c.code].prop === 'terreno' || this.freeSZones(p).length) opts.push({ c, k: 'setst', label: 'Posiziona coperta', run: () => this.setST(p, c) });
      }
      // cambi di posizione
      for (const c of this.monsters(p)) {
        if (c.summonTurn === this.turnCount || c.posTurn === this.turnCount || (c.attacks && c.attacks.length)) continue;
        if (this.isType(c, 'Link')) continue;
        if (!c.faceup) opts.push({ c, k: 'flip', label: 'Evoca per scoperta (Flip)', run: () => this.flipSummon(p, c) });
        else opts.push({ c, k: 'pos', label: c.pos === 'atk' ? 'Passa in difesa' : 'Passa in attacco', run: function* (g) { c.pos = c.pos === 'atk' ? 'def' : 'atk'; c.posTurn = g.turnCount; g.log(g.pn(p) + ' cambia posizione a ' + g.q(c) + '.'); }.bind(null, this) });
      }
    }
    // attivazioni
    for (const a of this.listActivations(p, { kind: 'idle' })) opts.push({ ...a, run: () => this.activate(p, a.c, a.e, { kind: 'idle' }) });
    return opts;
  }
  *normalSummon(p, c, trib, set) {
    let tributes = [];
    if (trib) {
      const sets = this.findSets(this.monsters(p).filter(m => !this.ppLocked(m)), trib, trib, s => this.freeMZones(p, c, s).length > 0);
      tributes = yield* this.pickSet(p, sets, 'Scegli ' + trib + ' mostri da offrire come tributo');
      if (this.rv >= 2) {
        // la zona si sceglie prima di offrire i tributi, così fino a qui l'azione si può annullare
        const z = yield* this.chooseZone(p, this.freeMZones(p, c, tributes), 'Scegli la zona per ' + this.name(c), c);
        this.newBatch(); for (const m of tributes) this.moveTo(m, 'gy', { reason: 'tribute', rp: p });
        this.log(this.pn(p) + ' offre come tributo ' + tributes.map(m => this.q(m)).join(', ') + '.');
        return yield* this.finishNormal(p, c, set, [z]);
      }
      this.newBatch(); for (const m of tributes) this.moveTo(m, 'gy', { reason: 'tribute', rp: p });
      this.log(this.pn(p) + ' offre come tributo ' + tributes.map(m => this.q(m)).join(', ') + '.');
    }
    yield* this.finishNormal(p, c, set);
  }
  *finishNormal(p, c, set, zones) {
    this.nsUsed = true;
    const ok = yield* this.placeMonster(c, p, { pos: set ? 'def' : 'atk', faceup: !set, zones });
    if (!ok) return;
    c.sumType = set ? 'set' : 'normal'; c.setTurn = this.turnCount;
    if (set) { this.log(this.pn(p) + ' posiziona un mostro coperto.'); return; }
    this.log(this.pn(p) + ' evoca normalmente ' + this.q(c) + '.');
    const b = this.newBatch();
    this.pushEv({ type: 'nsummon', card: c, from: 'hand', rp: p, batch: b });
    this.pushEv({ type: 'summon', card: c, from: 'hand', rp: p, batch: b });
    this.summonHook(p, [c], 'normal', ['hand']);
  }
  *flipSummon(p, c) {
    c.faceup = true; c.pos = 'atk'; c.posTurn = this.turnCount;
    this.log(this.pn(p) + ' evoca per scoperta ' + this.q(c) + '.');
    const b = this.newBatch();
    this.pushEv({ type: 'flipsummon', card: c, rp: p, batch: b });
    this.pushEv({ type: 'summon', card: c, rp: p, batch: b });
  }
  *setST(p, c) {
    const z = CARDS[c.code].prop === 'terreno' ? 0 : yield* this.pickSZone(p, c, 'Scegli la zona dove posizionare ' + this.name(c));
    this.removeCard(c);
    if (CARDS[c.code].prop === 'terreno') { const old = this.P[p].f; if (old) this.sendToGY([old], p, null, 'rule'); c.loc = 'f'; c.seq = 0; this.P[p].f = c; }
    else { c.loc = 's'; c.seq = z; this.P[p].s[z] = c; }
    c.ctrl = p; c.faceup = false; c.setTurn = this.turnCount; c.fid = ++this.fieldIdc;
    this.log(this.pn(p) + ' posiziona una carta coperta.');
  }
  // mette una carta scoperta nella zona Magie/Trappole (Catta → Screenshot!, Sghino)
  placeInST(c, p, { asSpell } = {}) {
    const z = this.freeSZones(p)[0]; if (z === undefined) return false;
    this.removeCard(c); this.resetFieldState(c);
    c.loc = 's'; c.seq = z; c.ctrl = p; c.faceup = true; c.fid = ++this.fieldIdc; c.setTurn = this.turnCount; this.P[p].s[z] = c;
    if (asSpell) c.asSpell = true;
    return true;
  }
  *takeControl(c, p, L) {
    if (!this.inMZone(c) || c.ctrl === p || !this.affects(L, c)) return false;
    const zs = []; for (let i = 0; i < 5; i++) if (!this.P[p].m[i]) zs.push({ p, loc: 'm', seq: i });
    if (!zs.length) { this.log('Nessuna zona libera: il controllo non cambia.'); return false; }
    const z = yield* this.chooseZone(p, zs, 'Dove metti ' + this.name(c) + '?', c);
    this.removeCard(c); c.ctrl = p; c.loc = 'm'; c.seq = z.seq; this.P[p].m[z.seq] = c; c.ctrlUntilEnd = true; c.attacks = [];
    this.log(this.pn(p) + ' prende il controllo di ' + this.q(c) + ' fino all\'End Phase.');
    return true;
  }

  // ---------- turno ----------
  *main() {
    try {
      let w, first;
      if (this.chooser === null) {
        w = this.rand(2);
        this.coin = { winner: w, face: this.rand(2) ? 'testa' : 'croce' };
        this.log('Lancio della moneta: ' + this.coin.face + '! Vince ' + this.pn(w) + '.');
        first = yield* this.option(w, 'Hai vinto il lancio della moneta (' + this.coin.face + ')! Vuoi iniziare per primo o per secondo?', ['Inizio per primo', 'Inizio per secondo'], { forceAsk: true });
      } else {
        w = this.chooser;
        this.log(this.pn(w) + ' ha perso il duello precedente e sceglie chi inizia.');
        first = yield* this.option(w, 'Hai perso il duello precedente: vuoi iniziare per primo o per secondo?', ['Inizio per primo', 'Inizio per secondo'], { forceAsk: true });
      }
      this.tp = first === 0 ? w : 1 - w;
      this.log(this.pn(w) + ' sceglie di iniziare per ' + (first === 0 ? 'primo' : 'secondo') + ': inizia ' + this.pn(this.tp) + '.');
      for (const p of [0, 1]) this.draw(p, 5);
      this.events = [];
      for (;;) {
        if (this.turnCount) this.stacca(); else this.visto = this.logs.length; this.turnCount++; this.nsUsed = false;
        this.log('— Turno ' + this.turnCount + ' di ' + this.pn(this.tp) + ' —');
        yield* this.turn();
        this.tp = 1 - this.tp;
      }
    } catch (e) { if (e instanceof GameOver) return; throw e; }
  }
  setPhase(ph) { this.stacca(); this.phase = ph; this.log('[' + PHASE_NAMES[ph] + ']'); }
  *turn(from) {
    const p = this.tp;
    this.noBP = this.skipBP[p] !== undefined && this.skipBP[p] < this.turnCount;
    if (this.noBP) { delete this.skipBP[p]; this.log(this.pn(p) + ' salta la Battle Phase di questo turno (Nibiru).'); }
    if (from === 'main1') return yield* this.turnFromMain(p);
    this.setPhase('draw');
    if (this.turnCount > 1) this.draw(p, 1);
    yield* this.settle();
    if (this.rv >= 3) yield* this.phaseWindow();
    this.setPhase('standby');
    // ritorni nella Standby Phase (Aperitivo Fantasma)
    for (const q of [0, 1]) for (const c of [...this.P[q].ban]) {
      if (c.tempReturn && c.tempReturn.until === 'standby' && c.tempReturn.player === p && c.tempReturn.turn < this.turnCount) yield* this.returnToField(c);
    }
    this.pushEv({ type: 'standby', card: null, rp: p });
    yield* this.settle();
    if (this.rv >= 3) yield* this.phaseWindow(); else yield* this.openWindow(1 - p);
    return yield* this.turnFromMain(p);
  }
  *turnFromMain(p) {
    this.setPhase('main1');
    let next = yield* this.mainPhase();
    if (next === 'battle') {
      this.setPhase('battle');
      next = yield* this.battlePhase();
      if (next === 'main2') { this.setPhase('main2'); yield* this.mainPhase(); }
    }
    this.setPhase('end');
    if (this.rv >= 3) yield* this.phaseWindow(); else yield* this.openWindow(1 - p);
    yield* this.endPhase();
  }
  *returnToField(c) {
    const p = c.tempReturn.player; c.tempReturn = null;
    const zs = this.freeMZones(p, c);
    if (!zs.length) { this.log(this.q(c) + ' non trova spazio e va al Cimitero.'); this.moveTo(c, 'gy', { reason: 'rule' }); return; }
    const from = c.loc;
    yield* this.placeMonster(c, p, { pos: 'atk', zones: zs });
    this.log(this.q(c) + ' ritorna sul Terreno.');
    const b = this.newBatch();
    this.pushEv({ type: 'returned', card: c, from, rp: p, batch: b });
  }
  *mainPhase() {
    const p = this.tp;
    for (;;) {
      yield* this.settle();
      const opts = this.idleOptions(p);
      if (this.phase === 'main1' && this.turnCount > 1 && !this.noBP) opts.push({ k: 'phase', label: 'Battle Phase', ph: 'battle' });
      opts.push({ k: 'phase', label: 'Fine turno', ph: 'end' });
      const ch = yield* this.chooseAction(p, opts, 'idle', PHASE_NAMES[this.phase]);
      if (ch.k === 'phase') {
        if (yield* this.openWindow(1 - p, 'L\'avversario sta per passare a ' + (ch.ph === 'battle' ? 'Battle Phase' : 'End Phase') + '. Vuoi attivare qualcosa?')) continue;
        return ch.ph;
      }
      const wasSummon = ['ns', 'ss', 'xs', 'flip'].includes(ch.k);
      yield* ch.run(this);
      if (wasSummon) {
        // finestra di risposta all'evocazione: prima i trigger, poi l'avversario può rispondere
        yield* this.settle();
        yield* this.openWindow(1 - p, 'L\'avversario ha evocato. Vuoi rispondere?');
      }
    }
  }
  canAttack(c) {
    if (!c.faceup || c.pos !== 'atk') return false;
    const s = this.script(c);
    if (s.cannotAttack && !this.isNegated(c)) return false;
    if (c.noAtkTurn === this.turnCount || this.ppLocked(c)) return false;
    return true;
  }
  attackTargets(c) {
    const p = c.ctrl, opps = this.monsters(1 - p);
    const multi = this.script(c).attackAll && !this.isNegated(c);
    if (multi) { if (!opps.length) return c.attacks.length || this.locked(p, 'noDirect') ? [] : ['direct']; return opps.filter(o => !c.attacks.includes(o.uid + ':' + o.fid)); }
    if (c.attacks.length) return [];
    if (!opps.length && this.locked(p, 'noDirect')) return [];
    return opps.length ? opps : ['direct'];
  }
  *battlePhase() {
    const p = this.tp;
    for (;;) {
      yield* this.settle();
      const opts = [];
      for (const c of this.monsters(p)) if (this.canAttack(c) && this.attackTargets(c).length) opts.push({ c, k: 'atk', label: 'Attacca', run: () => this.declareAttack(c) });
      for (const a of this.listActivations(p, { kind: 'open' })) opts.push({ ...a, run: () => this.activate(p, a.c, a.e, { kind: 'open' }) });
      opts.push({ k: 'phase', label: 'Main Phase 2', ph: 'main2' });
      opts.push({ k: 'phase', label: 'Fine turno', ph: 'end' });
      const ch = yield* this.chooseAction(p, opts, 'idle', 'Battle Phase');
      if (ch.k === 'phase') { if (yield* this.openWindow(1 - p, 'Fine della Battle Phase. Vuoi attivare qualcosa?')) continue; return ch.ph; }
      yield* ch.run(this);
    }
  }
  *declareAttack(a) {
    const p = a.ctrl;
    const ts = this.attackTargets(a);
    let t = null;
    if (ts[0] !== 'direct') t = yield* this.selectOne(p, ts, 'Scegli il mostro da attaccare con ' + this.name(a), { forceAsk: ts.length > 1 });
    const tfid = t ? t.fid : 0;
    a.attacks.push(t ? t.uid + ':' + t.fid : 'direct');
    this.log(this.pn(p) + ': ' + this.q(a) + ' attacca ' + (t ? (t.faceup ? this.q(t) : 'un mostro coperto') : 'direttamente') + '!');
    this.attackInfo = { a: a.uid, t: t ? t.uid : null };
    this.pushEv({ type: 'attack', card: a, target: t, rp: p });
    this.frame(); // chi guarda vede partire l'attacco anche quando nessuno risponde
    yield* this.settle();
    yield* this.openWindow(1 - p, this.name(a) + ' attacca. Vuoi rispondere?');
    yield* this.settle();
    this.attackInfo = null;
    if (!this.inMZone(a) || a.ctrl !== p || !a.faceup || a.pos !== 'atk') { this.log('L\'attacco si interrompe.'); return; }
    if (t && (!this.inMZone(t) || t.fid !== tfid || t.ctrl === p)) { this.log('Il bersaglio non c\'è più: l\'attacco si interrompe.'); return; }
    yield* this.damageCalc(a, t);
  }
  *damageCalc(a, t) {
    const p = a.ctrl, o = 1 - p;
    if (t && !t.faceup) { t.faceup = true; this.log('Il mostro coperto è ' + this.q(t) + '.'); }
    const bonus = (x, y) => { const f = this.script(x).battleBonus; return f && !this.isNegated(x) ? f(this, x, y) : 0; };
    const va = this.atk(a) + (t ? bonus(a, t) : 0);
    if (!t) { this.damage(o, va, 'attacco diretto'); return; }
    const kill = [];
    if (t.pos === 'atk') {
      const vt = this.atk(t) + bonus(t, a);
      this.log('Calcolo danni: ' + va + ' contro ' + vt + '.');
      if (va > vt) { kill.push(t); this.damage(o, va - vt, 'battaglia'); }
      else if (va < vt) { kill.push(a); this.damage(p, vt - va, 'battaglia'); }
      else if (va > 0) { kill.push(a, t); }
    } else {
      const dt = this.def(t);
      this.log('Calcolo danni: ' + va + ' ATK contro ' + dt + ' DEF.');
      if (va > dt) { kill.push(t); if (this.piercing(a)) this.damage(o, va - dt, 'danno perforante'); }
      else if (va < dt) this.damage(p, dt - va, 'battaglia');
    }
    const real = kill.filter(c => { if (this.indestructibleByBattle(c)) { this.log(this.q(c) + ' non può essere distrutto in battaglia.'); return false; } return true; });
    if (real.length) this.destroy(real, p, null, 'battle');
  }
  piercing(a) {
    for (const s of this.allField()) { const f = this.script(s).givesPiercing; if (f && this.active(s) && f(this, s, a)) return true; }
    return false;
  }
  *endPhase() {
    const p = this.tp;
    // ritorni "fino alla End Phase" e controllo che torna al proprietario
    for (const q of [0, 1]) for (const c of [...this.P[q].ban]) if (c.tempReturn && c.tempReturn.until === 'end') yield* this.returnToField(c);
    for (const c of this.allMonsters()) if (c.ctrlUntilEnd) {
      const o = c.owner; c.ctrlUntilEnd = false;
      const zs = []; for (let i = 0; i < 5; i++) if (!this.P[o].m[i]) zs.push(i);
      if (!zs.length) { this.log(this.q(c) + ' torna al proprietario ma non c\'è spazio: va al Cimitero.'); this.moveTo(c, 'gy', { reason: 'rule' }); continue; }
      this.removeCard(c); c.ctrl = o; c.loc = 'm'; c.seq = zs[0]; this.P[o].m[zs[0]] = c;
      this.log(this.q(c) + ' torna sotto il controllo di ' + this.pn(o) + '.');
    }
    yield* this.settle();
    for (const te of this.turnEffects.filter(t => t.turn === this.turnCount)) {
      const q = te.p, H = this.P[q].hand;
      if (te.kind === 'maxxc' && H.length) {
        const d = yield* this.selectOne(q, H, 'Scarafaggio del Pub di Zucco: scarta 1 carta', { forceAsk: true });
        this.newBatch(); this.moveTo(d, 'gy', { reason: 'discard', rp: q }); this.log(this.pn(q) + ' scarta ' + this.q(d) + ' (Scarafaggio).');
      }
      if ((te.kind === 'osp04' || te.kind === 'osp05') && !te.trimmed) {
        for (const t2 of this.turnEffects) if (t2.p === q && t2.turn === this.turnCount && (t2.kind === 'osp04' || t2.kind === 'osp05')) t2.trimmed = true;
        const lim = this.field(1 - q).length + 4;
        if (H.length > lim) {
          const back = [];
          while (H.length - back.length > lim) { const pool = H.filter(x => !back.includes(x)); back.push(pool[this.rand(pool.length)]); }
          this.log('Ospite Molesto: ' + this.pn(q) + ' rimescola ' + (back.length === 1 ? '1 carta casuale' : back.length + ' carte casuali') + ' dalla mano nel Deck.');
          this.shuffleIntoDeck(back, q, null);
        }
      }
    }
    this.turnEffects = this.turnEffects.filter(t => t.turn > this.turnCount);
    yield* this.settle();
    const h = this.P[p].hand;
    if (h.length > 6) {
      const n = h.length - 6;
      const d = yield* this.select(p, h, n, n, 'Hai più di 6 carte: scarta ' + n + ' carte', { forceAsk: true });
      this.newBatch(); for (const c of d) this.moveTo(c, 'gy', { reason: 'discard', rp: p });
      this.log(this.pn(p) + ' scarta ' + d.map(c => this.q(c)).join(', ') + '.');
      yield* this.settle();
    }
  }

  // ---------- vista per i client ----------
  view(viewer) {
    const pubUid = c => c.loc === 'deck' || c.loc === 'extra' ? 0 : c.uid; // tornata tra le carte nascoste: non si segue più
    const inf = c => c ? this.info(c, viewer) : null;
    const pl = q => {
      const P = this.P[q];
      return {
        name: this.names[q], lp: P.lp, deck: P.deck.length,
        hand: q === viewer ? P.hand.map(c => this.info(c, viewer, true)) : P.hand.map(c => ({ uid: c.uid })),
        extra: q === viewer ? P.extra.map(c => this.info(c, viewer, true)) : P.extra.length,
        gy: P.gy.map(c => this.info(c, viewer, true)),
        ban: P.ban.map(c => c.bfd ? (q === viewer ? { ...this.info(c, viewer, true), fd: true } : { uid: c.uid, fd: true }) : this.info(c, viewer, true)),
        m: P.m.map(inf), s: P.s.map(inf), f: inf(P.f),
      };
    };
    const pr = this.pending;
    let prompt = null;
    if (pr && pr.player === viewer) { prompt = {}; for (const k of Object.keys(pr)) prompt[k] = pr[k]; }
    const logs = this.logs.filter(l => l.p === undefined || l.p === viewer).slice(-80).map(l => l.t);
    return {
      me: viewer, turn: this.turnCount, tp: this.tp, phase: this.phase, ended: this.winner !== null, winner: this.winner, winReason: this.winReason,
      players: [pl(0), pl(1)], emz: this.emz.map(inf),
      chain: this.chain.map(L => ({ p: L.p, code: L.c.code, uid: pubUid(L.c), label: L.e.label || (L.isCard ? 'Attivazione' : ''), targets: L.targets.map(pubUid) })),
      log: logs, logCount: this.logs.length,
      prompt, cancelable: !!(prompt && this.canCancel()), waitingFor: pr ? pr.player : null, coin: this.coin || null, summing: this.summing || null,
      reveal: this.lastReveal && this.lastReveal.p !== viewer ? this.lastReveal : null,
      attack: this.attackInfo || null,
      actions: this.actions.length,
    };
  }
}
export { CARDS, PromptError };
