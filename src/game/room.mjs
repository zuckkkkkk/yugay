// Logica di una stanza di gioco, indipendente dal trasporto (Cloudflare o Node).
// Una stanza contiene un match: duello singolo oppure al meglio dei 3.
import { Duel, PromptError } from './engine.mjs';
import { deckProblems, deckForEngine, cleanDeck, STARTER } from './decks.mjs';

// ricostruisce un duello da seme + risposte (usato anche dal visore dei replay)
export const RULES_V = 3;
export function replayDuel({ seed, names, decks, chooser, actions, rv }, onStep) {
  const d = new Duel({ seed, names, decks, chooser, rv });
  if (onStep) onStep(d, -1);
  for (let i = 0; i < actions.length; i++) {
    const [p, a] = actions[i];
    if (a && a.surrender) { surrenderDuel(d, p); if (onStep) onStep(d, i); break; }
    d.answer(p, a);
    if (onStep) onStep(d, i);
  }
  return d;
}
export function surrenderDuel(d, seat) {
  d.winner = 1 - seat; d.winReason = d.names[seat] + ' si è arreso'; d.pending = null;
  d.log(d.names[seat] + ' si arrende. Vince ' + d.names[1 - seat] + '.');
}
const MAX_FRAMES = 16;
export const CLAIM_MS = 15 * 60 * 1000;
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
  static create(code, host, solo, format, deck, ranked) {
    const dk = RoomCore.checkDeck(deck);
    const h = { ...host, deck: dk };
    return new RoomCore({ code, solo: !!solo, format: format === 'bo3' ? 'bo3' : 'single', players: solo ? [h, { ...h }] : [h], status: solo ? 'new' : 'waiting', seed: 0, chooser: null, actions: [], score: [0, 0], ready: [], left: [], created: Date.now(), ...(ranked && !solo ? { ranked: true } : {}) });
  }
  static checkDeck(deck) {
    const dk = deck ? cleanDeck(deck) : { ...STARTER };
    const errs = deckProblems(dk);
    if (errs.length) throw new Error('Mazzo non valido: ' + errs[0]);
    return { name: dk.name, main: dk.main, extra: dk.extra };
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
    this.d.actions = []; this.d.ready = []; this.d.status = 'playing'; this.d.rv = RULES_V; this.d.moved = Date.now();
    this.duel = new Duel({ seed: this.d.seed, names: this.names, decks: this.engineDecks, chooser: this.d.chooser, rv: RULES_V });
  }
  startMatch() { this.d.score = [0, 0]; delete this.d.rank; this.startDuel(null); }
  seatsOf(userId) { const s = []; this.d.players.forEach((p, i) => { if (p.id === userId) s.push(i); }); return s; }
  members() { return [...new Set(this.d.players.map(p => p.id))]; }
  join(user, deck) {
    if (this.seatsOf(user.id).length) return false;
    if (this.d.status !== 'waiting' || this.d.players.length >= 2) throw new Error('La stanza è piena');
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
    if (this.d.status === 'ended' && !this.d.solo) this.outResults.push({ win: this.d.players[w].id, lose: this.d.players[1 - w].id });
    this.outReplays.push({
      id: rid(), created: Date.now(), code: this.d.code, format: this.d.format, solo: this.d.solo,
      duelNo: this.d.score[0] + this.d.score[1], score: [...this.d.score],
      players: this.d.players.map(p => ({ id: p.id, name: p.name, deck: p.deck ? p.deck.name : '' })),
      decks: this.engineDecks, seed: this.d.seed, chooser: this.d.chooser, rv: this.d.rv, actions: this.d.actions.map(x => [...x]),
      winner: w, reason: this.duel.winReason, turns: this.duel.turnCount,
    });
  }
  handle(user, msg) {
    const userId = user.id;
    if (msg.t === 'join') return this.join({ id: user.id, name: user.name }, msg.deck);
    const seats = this.seatsOf(userId);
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
      this.d.actions = this.duel.actions; this.d.moved = Date.now();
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
    // in classificata chi sparisce perde: dopo CLAIM_MS senza una mossa l'altro può prendersi la vittoria
    if (msg.t === 'claim') {
      if (!this.d.ranked || !this.duel || this.d.status !== 'playing') return false;
      const other = this.duel.pending?.player;
      if (other === undefined || seats.includes(other)) throw new Error('Tocca a te');
      if (Date.now() - (this.d.moved || Date.now()) < CLAIM_MS) throw new Error('Aspetta ancora un po\'');
      this.frames = [];
      this.d.actions.push([other, { surrender: true }]);
      surrenderDuel(this.duel, other);
      this.duelOver();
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
    if (msg.t === 'next' || msg.t === 'rematch') {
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
  viewsFor(userId, withFrames) {
    const seats = this.seatsOf(userId);
    const base = { t: 'state', code: this.d.code, solo: this.d.solo, format: this.d.format, score: this.d.score, status: this.d.status, players: this.names, decks: this.d.players.map(p => p.deck ? p.deck.name : ''), error: this.d.error, ready: this.d.ready, left: this.d.left, undo: this.d.undoSeq || 0, ...(this.d.ranked ? { ranked: true, rank: this.d.rank && this.d.rank[userId], claimIn: this.d.status === 'playing' ? Math.max(0, CLAIM_MS - (Date.now() - (this.d.moved || Date.now()))) : null } : {}) };
    if (!this.duel || this.d.status === 'waiting' || this.d.status === 'new') return { ...base, seats, views: null };
    const views = seats.map(s => this.duel.view(s));
    const out = { ...base, seats, views, n: this.duel.actions.length };
    if (withFrames && this.frames.length) out.frames = seats.map(s => this.frames.map(f => f[s]));
    return out;
  }
  summary() { return { ranked: !!this.d.ranked, code: this.d.code, status: this.d.status, solo: this.d.solo, format: this.d.format, score: this.d.score, players: this.names, host: this.d.players[0] && this.d.players[0].id, created: this.d.created, members: this.members(), left: this.d.left }; }
}
