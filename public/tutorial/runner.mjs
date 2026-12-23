// Motore delle lezioni del tutorial: un duello locale (nel browser) preparato dalla lezione,
// con un avversario "fantoccio" che fa sempre le stesse mosse e una serie di passi (spiegazioni e obiettivi).
// Niente DOM qui: lo usano sia l'interfaccia sia i test in Node.
import { Duel } from '../shared/engine.mjs';
import { CARDS } from '../carddata.mjs';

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
    this.plan = (lesson.exam ? [] : lesson.solution || []).filter(x => !x.ui).flatMap(x => Array(x.n || 1).fill(x)); // mosse giuste, in ordine
    this.at = 0; this.backs = 0; this.why = '';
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
    if (!st.say) this.mark = { n: this.d.actions.length, step: this.stepIdx, log: this.stepLog, at: this.at, idle: [...this.botQueue.idle], chain: [...this.botQueue.chain] };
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
  // La lezione segue le mosse di "solution": per la scelta in attesa dice che cosa è permesso.
  // null = scelta libera; altrimenti { ids | cards | sets | option, hit } (hit = è proprio la mossa del copione)
  guide(pr = this.d.pending) {
    const st = this.step, d = this.d; if (!pr || pr.player !== ME || !st || st.say || this.lesson.exam) return null;
    const nx = this.plan[this.at] || {}, code = u => d.cards[u] && d.cards[u].code;
    if (['idle', 'chain', 'trigger'].includes(pr.type)) {
      if (!st.only) return null;
      let l = pr.options.filter(o => matches(d, o, st.only)); const h = nx.opt ? l.filter(o => matches(d, o, nx.opt)) : [];
      if (h.length) return { ids: h.map(o => o.id), hit: true };
      return { ids: pr.type === 'idle' ? l.map(o => o.id) : [] };
    }
    if (pr.type === 'select' && nx.pick) { const cards = pr.cards.filter(c => nx.pick.includes(c.code)).map(c => c.uid); const n = Math.min(nx.pick.length, pr.max); if (cards.length >= n && n >= pr.min) return { cards, n, hit: true }; }
    if (pr.type === 'setpick' && nx.set) { const want = [...nx.set].sort().join(), sets = pr.sets.filter(x => x.map(code).sort().join() === want); if (sets.length) return { sets, hit: true }; }
    if (pr.type === 'option' && nx.option !== undefined) return { option: nx.option, hit: true };
    return null;
  }
  // frase con la mossa precisa da fare adesso (nomi delle carte tra «»)
  now(name = c => CARDS[c].name, label = o => (o.k === 'atk' ? 'Attacca' : o.label).replace(/ \([^()]*\)$/, '')) {
    const pr = this.d.pending, st = this.step, d = this.d; if (!pr || pr.player !== ME || !st || st.say || st.ui || this.lesson.exam) return '';
    const g = this.guide(pr), N = l => l.map(u => '«' + name(d.cards[u].code) + '»').join(' e '), O = label;
    if (pr.type === 'zone') return 'scegli una delle zone illuminate, vanno bene tutte';
    if (g && g.cards) return 'scegli ' + N(g.cards.slice(0, g.n)) + ' e premi «Seleziona»';
    if (g && g.sets) return 'scegli ' + N(g.sets[0]) + ' e premi «Conferma»';
    if (g && g.ids) {
      const l = pr.options.filter(o => g.ids.includes(o.id)), o = l[0]; if (!o) return '';
      if (o.k === 'phase') return 'tocca il pulsante rotondo della fase e scegli «' + ({ battle: 'Battle Phase', main2: 'Main Phase 2', end: 'End Turn' }[o.ph] || O(o)) + '»';
      const c = [...new Set(l.filter(x => x.uid).map(x => d.cards[x.uid].code))]; const what = c.map(x => '«' + name(x) + '»').join(' o ');
      if (pr.type !== 'idle') return 'accetta l\'effetto' + (what ? ' di ' + what : '');
      return (o.k === 'xs' ? 'apri l\'Extra Deck e tocca ' : 'tocca ') + what + (l.length === 1 || c.length === 1 ? ', poi «' + O(o) + '»' : '');
    }
    if (g && g.option !== undefined) return 'scegli «' + name(this.plan[this.at].name || '') + '»';
    if (pr.type === 'select' && pr.cards.length === 1) return 'scegli ' + N([pr.cards[0].uid]) + ' e premi «Seleziona»';
    if (pr.type === 'select' || pr.type === 'setpick') return 'qui puoi scegliere la carta che vuoi';
    if (pr.type === 'option') return 'qui puoi scegliere quello che vuoi';
    return '';
  }
  // nelle finestre di risposta che non c'entrano con il passo si va avanti da soli
  auto() {
    const pr = this.d.pending, g = this.guide(pr); if (!g || g.hit || !['chain', 'trigger'].includes(pr.type)) return undefined;
    return pr.pass ? -1 : pr.type === 'trigger' ? pr.options[0].id : undefined;
  }
  // cosa può fare il giocatore in questo passo: le altre scelte spariscono
  view() {
    const v = this.d.view(ME), st = this.step, p = v.prompt; if (!p || !st) return v;
    if (st.say) { v.prompt = null; return v; }
    const g = this.guide(); if (!g) return v;
    if (g.ids) { p.options = p.options.filter(o => g.ids.includes(o.id)); if (g.hit) p.pass = null; }
    else if (g.cards) { p.cards = p.cards.filter(c => g.cards.includes(c.uid)); p.min = p.max = g.n; }
    else if (g.sets) { p.sets = g.sets; const u = new Set(g.sets.flat()); if (p.cards) p.cards = p.cards.filter(c => u.has(c.uid)); }
    else if (g.option !== undefined) p.options = p.options.filter(o => o.id === g.option);
    return v;
  }
  answer(a) {
    const pr = this.d.pending;
    if (!pr || pr.player !== ME) return false;
    if (this.step && this.step.say) return false;
    const g = this.guide(pr);
    if (g) {
      if (g.ids && !g.ids.includes(a)) return false;
      if (g.cards && !(Array.isArray(a) && a.length === g.n && a.every(u => g.cards.includes(u)))) return false;
      if (g.sets && !(Array.isArray(a) && g.sets.some(x => x.length === a.length && x.every(u => a.includes(u))))) return false;
      if (g.option !== undefined && a !== g.option) return false;
    }
    this.frames = [];
    if (pr.type === 'idle') this.botSnap = { at: this.at, idle: [...this.botQueue.idle], chain: [...this.botQueue.chain] };
    try { this.d.answer(ME, a); } catch (e) { if (e && e.name === 'PromptError' || /non valid/.test(e && e.message)) return false; throw e; }
    if (g && g.hit) this.at++;
    this.actions.push(a);
    this.checkStep();
    this.runBot();
    // rete di sicurezza: se il passo non si può più finire si torna al suo inizio
    if (this.stuck()) { this.forced = (this.forced || 0) + 1; this.retry(); }
    return true;
  }
  stuck() {
    const pr = this.d.pending, st = this.step; if (this.done || this.failed || !st || st.say || st.ui || this.lesson.exam) return false;
    const g = this.guide(pr); return !pr || !!(g && pr.type === 'idle' && !g.ids.length);
  }
  // il fantoccio risponde da solo finché non tocca di nuovo al giocatore
  runBot() {
    for (let i = 0; i < 200 && this.d.pending; i++) {
      const me = this.d.pending.player === ME, a = me ? this.auto() : this.botAnswer(this.d.pending); if (a === undefined) break;
      this.d.answer(me ? ME : BOT, a); this.actions.push([me ? 'io' : 'bot', a]);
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
    const b = this.botSnap || { at: this.at, ...this.botQueue };
    return this.rewind({ n: this.d.idleMark.n, step: this.stepIdx, log: this.stepLog, ...b });
  }
  // rifà la partita da capo fino a un punto già visto
  rewind(m) {
    const keep = this.d.actions.slice(0, m.n); this.build([]);
    for (const [p, a] of keep) this.d.answer(p, a);
    this.stepIdx = m.step; this.stepLog = Math.min(m.log, this.d.logs.length); this.at = m.at; this.botQueue = { idle: [...m.idle], chain: [...m.chain] };
    this.done = this.failed = false; this.frames = []; this.undoSeq++; return true;
  }
  // torna all'inizio dell'obiettivo in corso
  retry() { if (!this.mark) return false; this.backs++; this.rewind(this.mark); this.runBot(); return true; }
  // messaggio di stato nello stesso formato di quello del server
  state() {
    const v = this.view();
    const m = { t: 'state', code: 'TUT-' + this.lesson.id, solo: false, format: 'single', score: [0, 0], status: 'playing', players: this.d.names, decks: ['', ''], ready: [], left: [], undo: this.undoSeq, seats: [0], views: [v], n: this.d.actions.length, tutorial: true };
    if (this.frames.length) m.frames = [this.frames.map(f => { const g = { ...f, prompt: null }; return g; })];
    this.frames = [];
    return m;
  }
}
