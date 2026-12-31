// Logica di una stanza di gioco, indipendente dal trasporto (Cloudflare o Node).
// Una stanza contiene un match: duello singolo oppure al meglio dei 3.
import { Duel, PromptError } from './engine.mjs';
import { rarByUid, MIN_MINUTES, AFK_MINUTES, CLAIM_MINUTES } from './rarity.mjs';
import { deckProblems, deckForEngine, cleanDeck, STARTER } from './decks.mjs';
import { carteViste, chiInizia, rappresentative } from './replay.mjs';

// ricostruisce un duello da seme + risposte (usato anche dal visore dei replay)
export const RULES_V = 5;
export function replayDuel({ seed, names, decks, chooser, actions, rv }, onStep) {
  const d = new Duel({ seed, names, decks, chooser, rv });
  if (onStep) onStep(d, -1);
  for (let i = 0; i < actions.length; i++) {
    const [p, a] = actions[i];
    if (a && a.surrender) { surrenderDuel(d, p, a.afk); if (onStep) onStep(d, i); break; }
    d.answer(p, a);
    if (onStep) onStep(d, i);
  }
  return d;
}
export function surrenderDuel(d, seat, afk) {
  d.winner = 1 - seat; d.winReason = d.names[seat] + (afk ? ' non ha più giocato' : ' si è arreso'); d.pending = null;
  d.log(d.names[seat] + (afk ? ' non gioca da troppo tempo.' : ' si arrende.') + ' Vince ' + d.names[1 - seat] + '.');
}
const MAX_FRAMES = 16;
export const CLAIM_MS = CLAIM_MINUTES * 60000;
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export class RoomCore {
  // data salvabile: { code, solo, format, players:[{id,name,deck}], status, seed, chooser, actions, score, ready, left, decks }
  constructor(data) {
    this.d = data;
    if (!data.format) data.format = 'single';
    if (!data.score) data.score = [0, 0];
    if (!data.ready) data.ready = data.rematch || [];
    if (!data.left) data.left = [];
    this.duel = null; this.frames = []; this.outReplays = []; this.outResults = []; this.deleteMe = false;
    if (['playing', 'between', 'ended'].includes(data.status) && data.seed) this.rebuild();
  }
  // bet = { foe: {id,name}, beers }: Birre Match, solo quel giocatore può entrare (accettando la posta)
  static create(code, host, solo, format, deck, bet, ranked) {
    const dk = RoomCore.checkDeck(deck);
    const h = { ...host, deck: dk };
    if (bet) { solo = false; format = 'single'; bet = { foe: bet.foe, beers: bet.beers, id: rid(), state: 'open' }; }
    return new RoomCore({ code, ...(bet ? { bet } : ranked && !solo ? { ranked: true } : {}), solo: !!solo, format: format === 'bo3' ? 'bo3' : 'single', players: solo ? [h, { ...h }] : [h], status: solo ? 'new' : 'waiting', seed: 0, chooser: null, actions: [], score: [0, 0], ready: [], left: [], created: Date.now() });
  }
  static checkDeck(deck) {
    const dk = deck ? cleanDeck(deck) : { ...STARTER };
    const errs = deckProblems(dk);
    if (errs.length) throw new Error('Mazzo non valido: ' + errs[0]);
    return { name: dk.name, main: dk.main, extra: dk.extra, ...(dk.cover ? { cover: dk.cover } : {}), ...(dk.rar ? { rar: dk.rar } : {}) };
  }
  get names() { return this.d.players.map(p => p.name); }
  get engineDecks() { return this.d.players.map(p => deckForEngine(p.deck || STARTER)); }
  rebuild() {
    try { this.duel = replayDuel({ seed: this.d.seed, names: this.names, decks: this.engineDecks, chooser: this.d.chooser, actions: this.d.actions, rv: this.d.rv }); }
    catch (e) { this.duel = null; this.d.status = 'broken'; this.d.error = String(e && e.message); }
  }
  startDuel(chooser) {
    this.d.seed = (Math.random() * 2 ** 32) >>> 0;
    this.d.chooser = chooser ?? null;
    this.d.last = Date.now();
    this.d.actions = []; this.d.ready = []; this.d.status = 'playing'; this.d.rv = RULES_V;
    this.duel = new Duel({ seed: this.d.seed, names: this.names, decks: this.engineDecks, chooser: this.d.chooser, rv: RULES_V });
  }
  startMatch() { this.d.score = [0, 0]; this.d.started = Date.now(); this.d.paid = false; delete this.d.rank; this.startDuel(null); }
  seatsOf(userId) { const s = []; this.d.players.forEach((p, i) => { if (p.id === userId) s.push(i); }); return s; }
  members() { return [...new Set(this.d.players.map(p => p.id))]; }
  checkJoin(user, deck) {
    if (this.d.bet && user.id !== this.d.bet.foe.id) throw new Error('Questa sfida è riservata a ' + this.d.bet.foe.name);
    if (this.d.status !== 'waiting' || this.d.players.length >= 2) throw new Error('La stanza è piena');
    RoomCore.checkDeck(deck);
  }
  // Birre Match da chiudere: { winner } = paga il piatto, { winner: null } = restituisci le poste
  betDue() {
    if (!this.d.bet || this.d.bet.state !== 'held') return null;
    if (this.d.status === 'ended') return { winner: this.d.players[this.d.score[0] > this.d.score[1] ? 0 : 1].id };
    return this.d.status === 'broken' ? { winner: null } : null;
  }
  join(user, deck) {
    if (this.seatsOf(user.id).length) return false;
    this.checkJoin(user, deck);
    if (this.d.bet && this.d.bet.state !== 'held') throw new Error('La posta non è stata versata');
    this.d.players.push({ ...user, deck: RoomCore.checkDeck(deck) });
    this.startMatch();
    return true;
  }
  // chiamata quando un duello finisce: aggiorna il punteggio e prepara il replay da salvare
  duelOver() {
    const w = this.duel.winner;
    this.d.score[w]++;
    const need = this.d.format === 'bo3' ? 2 : 1;
    this.d.status = this.d.score[w] >= need ? 'ended' : 'between';
    this.d.ready = [];
    // birre: solo a partita finita, mai da soli e solo se è durata abbastanza
    this.d.paid = !this.d.solo && this.d.status === 'ended' && Date.now() - (this.d.started || this.d.created) >= MIN_MINUTES * 60000;
    if (this.d.status === 'ended' && !this.d.solo) this.outResults.push({ win: this.d.players[w].id, lose: this.d.players[1 - w].id });
    this.outReplays.push({
      id: rid(), created: Date.now(), code: this.d.code, format: this.d.format, solo: this.d.solo,
      duelNo: this.d.score[0] + this.d.score[1], score: [...this.d.score],
      players: this.d.players.map(p => ({ id: p.id, name: p.name, deck: p.deck ? p.deck.name : '' })),
      rar: this.d.players.map(p => (p.deck && p.deck.rar) || {}), decks: this.engineDecks, seed: this.d.seed, chooser: this.d.chooser, rv: this.d.rv, actions: this.d.actions.map(x => [...x]),
      bet: this.d.bet ? this.d.bet.beers : 0,
      prize: this.d.paid ? this.d.players[w].id : null, // chi prende le birre
      winner: w, reason: this.duel.winReason, turns: this.duel.turnCount, first: chiInizia(this.duel),
      reps: this.engineDecks.map((dk, p) => rappresentative(dk, carteViste(this.duel, p), (this.d.players[p].deck || STARTER).cover)),
    });
  }
  handle(user, msg) {
    const userId = user.id;
    if (msg.t === 'join') return this.join({ id: user.id, name: user.name }, msg.deck);
    const seats = this.seatsOf(userId);
    if (msg.t === 'decline' && this.d.bet && this.d.status === 'waiting' && userId === this.d.bet.foe.id) { this.deleteMe = true; this.deleteWhy = user.name + ' ha rifiutato la sfida'; return true; }
    if (!seats.length) throw new Error('Non sei in questa stanza');
    if (msg.t === 'start' && this.d.solo && this.d.status === 'new') { this.startMatch(); return true; }
    if (msg.t === 'answer') {
      if (!this.duel || this.d.status !== 'playing') throw new Error('Nessun duello in corso');
      const seat = this.d.solo ? this.duel.pending?.player : seats[0];
      if (!seats.includes(seat)) throw new Error('Non è il tuo turno di scegliere');
      if (msg.n !== undefined && msg.n !== this.duel.actions.length) throw new Error('Scelta non più valida');
      this.frames = [];
      this.duel.onFrame = () => { if (this.frames.length < MAX_FRAMES) this.frames.push([0, 1].map(s => this.duel.view(s))); };
      try { this.duel.answer(seat, msg.a); }
      catch (e) { if (e instanceof PromptError) throw e; this.d.status = 'broken'; this.d.error = String(e.message); console.error(e); throw new Error('Errore del motore: ' + e.message); }
      finally { this.duel.onFrame = null; }
      this.d.actions = this.duel.actions; this.d.last = Date.now();
      if (this.duel.winner !== null) this.duelOver();
      return true;
    }
    // annulla un'azione non ancora completata: si torna al menu rigiocando il duello fino a prima della scelta
    if (msg.t === 'undo') {
      if (!this.duel || this.d.status !== 'playing' || !this.duel.canCancel()) return false;
      const seat = this.duel.pending.player;
      if (!seats.includes(seat)) throw new Error('Non è il tuo turno di scegliere');
      // annullare rigioca tutto il duello: a raffica bloccherebbe il server per tutti
      if (performance.now() < (this.undoAfter || 0)) throw new Error('Aspetta un attimo prima di annullare di nuovo');
      const t0 = performance.now();
      this.frames = [];
      this.d.undoSeq = (this.d.undoSeq || 0) + 1;
      const acts = this.duel.actions.slice(0, this.duel.idleMark.n);
      this.duel = replayDuel({ seed: this.d.seed, names: this.names, decks: this.engineDecks, chooser: this.d.chooser, actions: acts, rv: this.d.rv });
      this.d.actions = this.duel.actions;
      this.undoAfter = performance.now() + 4 * (performance.now() - t0);
      return true;
    }
    if (msg.t === 'surrender') {
      if (!this.duel || this.d.status !== 'playing') return false;
      const seat = this.d.solo ? (this.duel.pending?.player ?? 0) : seats[0];
      this.frames = [];
      this.d.actions.push([seat, { surrender: true }]);
      surrenderDuel(this.duel, seat);
      this.duelOver();
      return true;
    }
    // Birre Match e Classificata: se tocca all'avversario e non gioca da troppo tempo, la vittoria si può reclamare
    if (msg.t === 'claim') {
      if (!(this.d.bet || this.d.ranked) || !this.duel || this.d.status !== 'playing' || !this.duel.pending || this.duel.pending.player === seats[0]) return false;
      const min = this.d.bet ? AFK_MINUTES : CLAIM_MINUTES;
      if (Date.now() - this.d.last < min * 60000) throw new Error('Puoi reclamare la vittoria solo dopo ' + min + ' minuti di attesa');
      this.frames = [];
      this.d.actions.push([1 - seats[0], { surrender: true, afk: true }]);
      surrenderDuel(this.duel, 1 - seats[0], true);
      this.duelOver();
      return true;
    }
    if (msg.t === 'next' || msg.t === 'rematch') {
      if (this.d.bet) throw new Error('Per la rivincita lancia una nuova sfida');
      if (this.d.status !== 'between' && this.d.status !== 'ended') return false;
      this.frames = [];
      this.d.left = this.d.left.filter(id => id !== userId);
      for (const s of seats) if (!this.d.ready.includes(s)) this.d.ready.push(s);
      if (this.d.ready.length >= 2) {
        if (this.d.status === 'between') this.startDuel(1 - this.duel.winner);
        else { this.d.left = []; this.startMatch(); }
      }
      return true;
    }
    // uscita con il tasto per tornare alla lobby: a partita finita (o mai iniziata) la stanza
    // si cancella appena tutti i giocatori sono usciti
    // le partite da solo si possono cancellare a mano dall'elenco delle stanze (anche a metà)
    if (msg.t === 'delete') {
      if (!this.d.solo) throw new Error('Si possono cancellare solo le partite da solo');
      this.deleteMe = true; return true;
    }
    if (msg.t === 'leave') {
      const st = this.d.status;
      if (st === 'waiting' || st === 'new') { this.deleteMe = true; return true; }
      if (st === 'ended' || st === 'broken') {
        if (!this.d.left.includes(userId)) this.d.left.push(userId);
        this.d.ready = this.d.ready.filter(s => !seats.includes(s)); // chi esce non aspetta più la rivincita
        if (this.members().every(id => this.d.left.includes(id))) this.deleteMe = true;
        return true;
      }
      return false;
    }
    return false;
  }
  // rarità { uid: rarità } delle sole carte che chi guarda vede scoperte (se no si capirebbe cosa c'è nel mazzo)
  rarFor(shown) {
    const all = rarByUid(this.duel.cards, this.d.players.map(p => (p.deck && p.deck.rar) || {})), out = {};
    const walk = o => { if (!o || typeof o !== 'object') return; if (o.code && all[o.uid]) out[o.uid] = all[o.uid]; for (const v of Object.values(o)) walk(v); };
    walk(shown); return out;
  }
  viewsFor(userId, withFrames) {
    const seats = this.seatsOf(userId);
    const base = { t: 'state', code: this.d.code, solo: this.d.solo, format: this.d.format, score: this.d.score, status: this.d.status, players: this.names, ids: this.d.players.map(p => p.id), decks: this.d.players.map(p => p.deck ? p.deck.name : ''), error: this.d.error, ready: this.d.ready, left: this.d.left, undo: this.d.undoSeq || 0, paid: !!this.d.paid };
    if (this.d.bet) base.bet = { beers: this.d.bet.beers, foe: this.d.bet.foe, state: this.d.bet.state, idle: Date.now() - (this.d.last || Date.now()) };
    if (this.d.ranked) { base.ranked = true; base.rank = this.d.rank && this.d.rank[userId]; base.claimIn = CLAIM_MS - (Date.now() - (this.d.last || Date.now())); }
    if (!this.duel || this.d.status === 'waiting' || this.d.status === 'new') return { ...base, seats, views: null };
    const views = seats.map(s => this.duel.view(s));
    const out = { ...base, seats, views, n: this.duel.actions.length };
    if (withFrames && this.frames.length) out.frames = seats.map(s => this.frames.map(f => f[s]));
    out.rar = this.rarFor([out.views, out.frames]);
    return out;
  }
  summary() { return { code: this.d.code, status: this.d.status, solo: this.d.solo, format: this.d.format, score: this.d.score, players: this.names, host: this.d.players[0] && this.d.players[0].id, created: this.d.created, members: this.members(), left: this.d.left, ...(this.d.ranked ? { ranked: true } : {}), ...(this.d.bet ? { bet: { beers: this.d.bet.beers, foe: this.d.bet.foe } } : {}) }; }
  // chi vede la stanza nell'elenco: chi ci gioca e, se è aperta, tutti (una sfida solo lo sfidato)
  static listed(x, uid) { return (x.members.includes(uid) || (x.status === 'waiting' && !x.solo && (!x.bet || x.bet.foe.id === uid))) && !(x.left || []).includes(uid); }
}
