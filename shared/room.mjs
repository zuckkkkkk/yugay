// Logica di una stanza di gioco, indipendente dal trasporto (Cloudflare o Node).
// Una stanza contiene un match: duello singolo oppure al meglio dei 3.
import { Duel, PromptError } from './engine.mjs';

function replayDuel({ seed, names, chooser, actions }) {
  const d = new Duel({ seed, names, chooser });
  for (const [p, a] of actions) {
    if (a && a.surrender) { surrenderDuel(d, p); break; }
    d.answer(p, a);
  }
  return d;
}
function surrenderDuel(d, seat) {
  d.winner = 1 - seat; d.winReason = d.names[seat] + ' si è arreso'; d.pending = null;
  d.log(d.names[seat] + ' si arrende. Vince ' + d.names[1 - seat] + '.');
}

export class RoomCore {
  // data salvabile: { code, solo, format, players:[{id,name}], status, seed, chooser, actions, score, ready }
  constructor(data) {
    this.d = data;
    if (!data.format) data.format = 'single';
    if (!data.score) data.score = [0, 0];
    if (!data.ready) data.ready = data.rematch || [];
    this.duel = null;
    if (['playing', 'between', 'ended'].includes(data.status) && data.seed) this.rebuild();
  }
  static create(code, host, solo, format) {
    return new RoomCore({ code, solo: !!solo, format: format === 'bo3' ? 'bo3' : 'single', players: solo ? [host, host] : [host], status: solo ? 'new' : 'waiting', seed: 0, chooser: null, actions: [], score: [0, 0], ready: [], created: Date.now() });
  }
  get names() { return this.d.players.map(p => p.name); }
  rebuild() {
    try { this.duel = replayDuel({ seed: this.d.seed, names: this.names, chooser: this.d.chooser, actions: this.d.actions }); }
    catch (e) { this.duel = null; this.d.status = 'broken'; this.d.error = String(e && e.message); }
  }
  startDuel(chooser) {
    this.d.seed = (Math.random() * 2 ** 32) >>> 0;
    this.d.chooser = chooser ?? null;
    this.d.actions = []; this.d.ready = []; this.d.status = 'playing';
    this.duel = new Duel({ seed: this.d.seed, names: this.names, chooser: this.d.chooser });
  }
  startMatch() { this.d.score = [0, 0]; this.startDuel(null); }
  seatsOf(userId) { const s = []; this.d.players.forEach((p, i) => { if (p.id === userId) s.push(i); }); return s; }
  join(user) {
    if (this.seatsOf(user.id).length) return false;
    if (this.d.status !== 'waiting' || this.d.players.length >= 2) throw new Error('La stanza è piena');
    this.d.players.push(user);
    this.startMatch();
    return true;
  }
  // chiamata quando un duello finisce
  duelOver() {
    const w = this.duel.winner;
    this.d.score[w]++;
    const need = this.d.format === 'bo3' ? 2 : 1;
    this.d.status = this.d.score[w] >= need ? 'ended' : 'between';
    this.d.ready = [];
  }
  handle(userId, msg) {
    const seats = this.seatsOf(userId);
    if (!seats.length) throw new Error('Non sei in questa stanza');
    if (msg.t === 'start' && this.d.solo && this.d.status === 'new') { this.startMatch(); return true; }
    if (msg.t === 'answer') {
      if (!this.duel || this.d.status !== 'playing') throw new Error('Nessun duello in corso');
      const seat = this.d.solo ? this.duel.pending?.player : seats[0];
      if (!seats.includes(seat)) throw new Error('Non è il tuo turno di scegliere');
      if (msg.n !== undefined && msg.n !== this.duel.actions.length) throw new Error('Scelta non più valida');
      try { this.duel.answer(seat, msg.a); }
      catch (e) { if (e instanceof PromptError) throw e; this.d.status = 'broken'; this.d.error = String(e.message); console.error(e); throw new Error('Errore del motore: ' + e.message); }
      this.d.actions = this.duel.actions;
      if (this.duel.winner !== null) this.duelOver();
      return true;
    }
    if (msg.t === 'surrender') {
      if (!this.duel || this.d.status !== 'playing') return false;
      const seat = this.d.solo ? (this.duel.pending?.player ?? 0) : seats[0];
      this.d.actions.push([seat, { surrender: true }]);
      surrenderDuel(this.duel, seat);
      this.duelOver();
      return true;
    }
    if (msg.t === 'next' || msg.t === 'rematch') {
      if (this.d.status !== 'between' && this.d.status !== 'ended') return false;
      for (const s of seats) if (!this.d.ready.includes(s)) this.d.ready.push(s);
      if (this.d.ready.length >= 2) {
        if (this.d.status === 'between') this.startDuel(1 - this.duel.winner);
        else this.startMatch();
      }
      return true;
    }
    return false;
  }
  viewsFor(userId) {
    const seats = this.seatsOf(userId);
    const base = { t: 'state', code: this.d.code, solo: this.d.solo, format: this.d.format, score: this.d.score, status: this.d.status, players: this.names, error: this.d.error, ready: this.d.ready };
    if (!this.duel || this.d.status === 'waiting' || this.d.status === 'new') return { ...base, seats, views: null };
    const views = seats.map(s => this.duel.view(s));
    return { ...base, seats, views, n: this.duel.actions.length };
  }
  summary() { return { code: this.d.code, status: this.d.status, solo: this.d.solo, format: this.d.format, score: this.d.score, players: this.names, host: this.d.players[0] && this.d.players[0].id, created: this.d.created }; }
}
