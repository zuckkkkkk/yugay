// Motore delle lezioni del tutorial: un duello locale (nel browser) preparato dalla lezione,
// con un avversario "fantoccio" che fa sempre le stesse mosse e una serie di passi (spiegazioni e obiettivi).
// Niente DOM qui: lo usano sia l'interfaccia sia i test in Node.
import { Duel } from '../game/engine.mjs';
import { CARDS } from '../game/carddata.mjs';

const ME = 0, BOT = 1;

// aiuti per preparare la partita della lezione
export function helpers(d) {
  const take = (p, code) => {
    let c = d.P[p].deck.find(x => x.code === code) || d.P[p].extra.find(x => x.code === code);
    if (c) d.removeCard(c);
    else { c = d.newCard(code, p); }
    return c;
  };
  const H = {
    take,
    hand(p, codes) { for (const code of codes) { const c = take(p, code); c.loc = 'hand'; d.P[p].hand.push(c); } },
    clearHand(p) { for (const c of [...d.P[p].hand]) { d.removeCard(c); c.loc = 'deck'; d.P[p].deck.unshift(c); } },
    mon(p, code, pos = 'atk', faceup = true, seq) {
      const c = take(p, code); const z = seq !== undefined ? seq : d.P[p].m.indexOf(null);
      Object.assign(c, { loc: 'm', seq: z, ctrl: p, faceup, pos, fid: ++d.fieldIdc, summonTurn: 0, attacks: [], posTurn: -1 });
      d.P[p].m[z] = c; return c;
    },
    emz(p, code, k = 0) {
      const c = take(p, code);
      Object.assign(c, { loc: 'emz', seq: k, ctrl: p, faceup: true, pos: 'atk', fid: ++d.fieldIdc, summonTurn: 0, attacks: [], posTurn: -1 });
      d.emz[k] = c; return c;
    },
    st(p, code, faceup = false, seq) {
      const c = take(p, code);
      if (CARDS[code].prop === 'terreno') { Object.assign(c, { loc: 'f', seq: 0 }); d.P[p].f = c; }
      else { const z = seq !== undefined ? seq : d.P[p].s.indexOf(null); Object.assign(c, { loc: 's', seq: z }); d.P[p].s[z] = c; }
      Object.assign(c, { ctrl: p, faceup, setTurn: 0, fid: ++d.fieldIdc }); return c;
    },
    gy(p, codes) { for (const code of codes) { const c = take(p, code); c.loc = 'gy'; d.P[p].gy.push(c); } },
    ban(p, codes) { for (const code of codes) { const c = take(p, code); c.loc = 'ban'; d.P[p].ban.push(c); } },
    // le prime carte dell'elenco sono quelle che verranno pescate per prime
    top(p, codes) { for (const code of [...codes].reverse()) { const c = take(p, code); c.loc = 'deck'; d.P[p].deck.push(c); } },
    lp(p, n) { d.P[p].lp = n; },
    // materiali Xyz sotto un mostro già sul campo
    ov(host, codes) { for (const code of codes) { const c = take(host.owner, code); Object.assign(c, { loc: 'ov', host }); host.ov.push(c); } },
  };
  return H;
}

// controlla se un'opzione del menu corrisponde a una regola {label, card, k}
function matches(d, o, m) {
  if (!m) return false;
  if (typeof m === 'function') return m(o, d);
  if (m.k && o.k !== m.k) return false;
  if (m.label && !m.label.test(o.label || '')) return false;
  if (m.card) { if (!o.uid || d.cards[o.uid].code !== m.card) return false; }
  return true;
}
export { matches };

export class LocalGame {
  constructor(lesson) {
    this.lesson = lesson;
    this.actions = [];
    this.botQueue = { idle: [...((lesson.bot && lesson.bot.idle) || [])], chain: [...((lesson.bot && lesson.bot.chain) || [])] };
    this.build([]);
    this.stepIdx = -1; this.stepLog = 0; this.frames = []; this.undoSeq = 0; this.done = false; this.failed = false;
    this.ui = new Set(); // cose fatte nell'interfaccia (aprire i dettagli, guardare l'Extra Deck...)
    this.botSnap = null;
    this.nextStep();
    this.runBot();
  }
  build(actions) {
    const L = this.lesson;
    this.d = new Duel({
      seed: L.seed || 7, names: ['Tu', L.botName || 'Fantoccio'], decks: L.decks, rv: 2,
      tutorial: { first: L.first || 0, turn: L.turn || 1, phase: L.phase || 'main1', setup: d => { const H = helpers(d); for (const p of [0, 1]) { H.clearHand(p); H.lp(p, (L.lp || [8000, 8000])[p]); } L.setup(d, H); } },
    });
    this.d.onFrame = () => { if (this.frames.length < 16) this.frames.push(this.d.view(ME)); };
  }
  get step() { return this.lesson.steps[this.stepIdx] || null; }
  nextStep() {
    this.stepIdx++; this.stepLog = this.d.logs.length;
    const st = this.step;
    if (!st) { this.done = true; return; }
    if (st.enter) st.enter(this);
    this.checkStep();
  }
  // righe del registro scritte da quando è iniziato il passo
  newLogs() { return this.d.logs.slice(this.stepLog).map(l => l.t); }
  logHas(re) { return this.newLogs().some(t => re.test(t)); }
  checkStep() {
    let guard = 0;
    while (!this.done && !this.failed && this.step && !this.step.say && guard++ < 20) {
      const st = this.step;
      if (st.until && st.until(this.d, this)) this.nextStep();
      else { if (st.fail && st.fail(this.d, this)) this.failed = true; break; }
    }
    if (!this.done && this.d.winner !== null && this.d.winner !== undefined && !(this.step && this.step.say)) this.failed = true;
  }
  // l'interfaccia avvisa che il giocatore ha fatto qualcosa che non passa dal motore
  uiEvent(name) { this.ui.add(name); const before = this.stepIdx; this.checkStep(); return this.stepIdx !== before; }
  // "Avanti" su un passo di sola spiegazione
  ack() { if (this.step && this.step.say) { this.nextStep(); this.runBot(); } }
  // cosa può fare il giocatore in questo passo: le altre opzioni del menu spariscono
  view() {
    const v = this.d.view(ME);
    const st = this.step;
    if (v.prompt && st && st.only && Array.isArray(v.prompt.options) && ['idle', 'chain', 'trigger'].includes(v.prompt.type)) {
      v.prompt.options = v.prompt.options.filter(o => matches(this.d, o, st.only));
    }
    if (v.prompt && st && st.noPass && v.prompt.pass && this.mustAct()) v.prompt.pass = null;
    if (v.prompt && st && st.say) v.prompt = null;
    return v;
  }
  // "noPass": non si può dire di no solo se nel menu c'è proprio la mossa che il passo chiede
  mustAct() {
    const pr = this.d.pending, st = this.step;
    return !!(pr && st && st.only && Array.isArray(pr.options) && pr.options.some(o => matches(this.d, o, st.only)));
  }
  answer(a) {
    const pr = this.d.pending;
    if (!pr || pr.player !== ME) return false;
    const st = this.step;
    if (st && st.say) return false;
    if (st && st.only && ['idle', 'chain', 'trigger'].includes(pr.type) && Number.isInteger(a) && a >= 0) {
      const o = pr.options[a]; if (!o || !matches(this.d, o, st.only)) return false;
    }
    if (st && st.noPass && a === -1 && this.mustAct()) return false;
    this.frames = [];
    if (pr.type === 'idle') this.botSnap = { idle: [...this.botQueue.idle], chain: [...this.botQueue.chain] };
    try { this.d.answer(ME, a); } catch (e) { if (e && e.name === 'PromptError' || /non valid/.test(e && e.message)) return false; throw e; }
    this.actions.push(a);
    this.checkStep();
    this.runBot();
    return true;
  }
  // il fantoccio risponde da solo finché non tocca di nuovo al giocatore
  runBot() {
    for (let i = 0; i < 200 && this.d.pending && this.d.pending.player === BOT; i++) {
      const a = this.botAnswer(this.d.pending);
      this.d.answer(BOT, a); this.actions.push(['bot', a]);
      this.frames.push(this.d.view(ME));
      this.checkStep();
    }
    if (this.frames.length > 16) this.frames = this.frames.slice(-16);
  }
  botAnswer(pr) {
    const d = this.d, B = this.lesson.bot || {};
    if (B.answer) { const r = B.answer(pr, d, this); if (r !== undefined) return r; }
    if (pr.type === 'idle') {
      for (let i = 0; i < this.botQueue.idle.length; i++) {
        const k = pr.options.findIndex(o => matches(d, o, this.botQueue.idle[i]));
        if (k >= 0) { this.botQueue.idle.splice(i, 1); return k; }
      }
      const bp = pr.options.findIndex(o => o.k === 'phase' && o.ph === 'battle');
      const atk = pr.options.findIndex(o => o.k === 'atk');
      if (B.attack && atk >= 0) return atk;
      if (B.attack && bp >= 0) return bp;
      const end = pr.options.findIndex(o => o.k === 'phase' && o.ph === 'end');
      if (end >= 0) return end;
      return pr.options.findIndex(o => o.k === 'phase');
    }
    if (pr.type === 'chain' || pr.type === 'trigger') {
      for (let i = 0; i < this.botQueue.chain.length; i++) {
        const k = pr.options.findIndex(o => matches(d, o, this.botQueue.chain[i]));
        if (k >= 0) { this.botQueue.chain.splice(i, 1); return k; }
      }
      if (pr.type === 'trigger' && !pr.pass) return 0;
      return pr.pass ? -1 : 0;
    }
    if (pr.type === 'select') return pr.cards.slice(0, Math.max(pr.min, 1)).map(c => c.uid);
    if (pr.type === 'setpick') return pr.sets[0];
    if (pr.type === 'zone') return 0;
    if (pr.type === 'option') return B.option !== undefined ? B.option : 0;
    return 0;
  }
  // CANCEL: si rifà la partita fino all'ultima scelta dal menu
  canUndo() { return this.d.canCancel(); }
  undo() {
    if (!this.d.canCancel()) return false;
    const ui = this.ui;
    const mark = this.d.idleMark.n;
    const keep = this.d.actions.slice(0, mark);
    const stepIdx = this.stepIdx, stepLog = this.stepLog;
    this.build([]);
    for (const [p, a] of keep) this.d.answer(p, a);
    this.stepIdx = stepIdx; this.stepLog = Math.min(stepLog, this.d.logs.length);
    if (this.botSnap) this.botQueue = { idle: [...this.botSnap.idle], chain: [...this.botSnap.chain] };
    this.ui = ui; this.frames = []; this.undoSeq++;
    return true;
  }
  // messaggio di stato nello stesso formato di quello del server
  state() {
    const v = this.view();
    const m = { t: 'state', code: 'TUT-' + this.lesson.id, solo: false, format: 'single', score: [0, 0], status: 'playing', players: this.d.names, decks: ['', ''], ready: [], left: [], undo: this.undoSeq, seats: [0], views: [v], n: this.d.actions.length, tutorial: true };
    if (this.frames.length) m.frames = [this.frames.map(f => { const g = { ...f, prompt: null }; return g; })];
    this.frames = [];
    return m;
  }
}
