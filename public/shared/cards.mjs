// Effetti programmati delle carte Teletubbylandia.
// Ogni carta: { effects: [...], e proprietà continue (atkMod, unaffected, ...) }
// Tipi effetto: activate (attivazione Magia/Trappola), ignition, quick, trigger, proc (evocazione speciale senza catena)
// opt: 'name' = una volta per turno per nome; 'card' = una volta per turno per copia.

const isMon = (g, c) => g.isMonsterCard(c);
const ttMon = (g, c) => g.isMonsterCard(c) && g.isTT(c);
const ttST = (g, c) => !g.isMonsterCard(c) && g.isTT(c);
const deck = (g, p, f) => g.P[p].deck.filter(c => f(g, c));
const gy = (g, p, f) => g.P[p].gy.filter(c => f(g, c));
const has = (arr, code) => arr.some(c => c.code === code);
const sameField = (g, L, c) => g.onField(c) && c.fid === L.fid;
const inChain = ctx => ctx.kind === 'chain' && ctx.link;
const oppAct = (ctx, p) => inChain(ctx) && ctx.link.p !== p;
const summonedNS_SS = (ev, c) => (ev.type === 'nsummon' || ev.type === 'spsummon') && ev.cards.includes(c);
const ssByOpp = (ev, p) => ev.type === 'spsummon' && ev.rp !== p;
const freeZ = (g, p, c) => g.freeMZones(p, c).length > 0;

function* search(g, p, L, cands, title, min = 1) {
  const sel = yield* g.select(p, cands, min, 1, title, { forceAsk: true });
  if (sel && sel.length) g.addToHand(sel, p, L);
  return sel && sel[0];
}
function* discardOne(g, p, title, L) {
  const h = g.P[p].hand; if (!h.length) return null;
  const d = yield* g.selectOne(p, h, title || 'Scarta 1 carta', { forceAsk: true });
  g.newBatch(); g.moveTo(d, 'gy', { reason: 'discard', rp: p, link: L });
  g.log(g.pn(p) + ' scarta ' + g.q(d) + '.');
  return d;
}
function detach(g, c, n, p) {
  for (let i = 0; i < n && c.ov.length; i++) { const o = c.ov[c.ov.length - 1]; g.newBatch(); g.moveTo(o, 'gy', { reason: 'cost', rp: p }); g.log('Staccato il materiale ' + g.q(o) + '.'); }
}
function* ssOne(g, p, cands, title, L, opts = {}) {
  cands = cands.filter(c => g.canSS(p, c, { zones: opts.zones }));
  if (!cands.length) { g.log('Nessun mostro da evocare.'); return null; }
  const c = yield* g.selectOne(p, cands, title, { forceAsk: true });
  const r = yield* g.specialSummon([c], p, { ...opts, link: L });
  return r[0] || null;
}
const fieldAll = g => g.allField();
const genericSynchro = (g, t, others) => others.every(o => !g.isTuner(o));
const ttLinkFilter = (g, m) => g.isTT(m);
const anyLinkFilter = () => true;
const continuousSpellsOf = (g, p) => g.st(p).filter(c => c.faceup && c.loc === 's' && (c.asSpell || (g.data(c).kind === 'spell' && g.data(c).prop === 'continua')));

export const SCRIPTS = {
  // Bestemmia in Chat
  '01': {
    effects: [{
      id: 'a', type: 'activate', range: ['st'],
      cond: (g, c, ctx, p) => oppAct(ctx, p) && g.controlsFaceupTT(p),
      setTurnOk: (g, c, p) => g.monsters(1 - p).length > 0,
      resolve: function* (g, c, L) {
        if (!g.controlsFaceupTT(L.p)) { g.log('Non controlli più carte Teletubbylandia!: Bestemmia non annulla nulla.'); return; }
        if (L.resp && !L.resp.negated) g.negateActivation(L.resp, true, L.p, L);
      }
    }]
  },
  // Cena al Mare
  '02': {
    fusion: { n: 3, check: (g, set) => set.every(m => ttMon(g, m)) && new Set(set.map(m => g.name(m))).size === 3 },
    effects: [
      {
        id: 'p', type: 'proc', range: ['extra'], label: 'Evoca bandendo i 5 dal Cimitero',
        cond: (g, c, p) => ['27', '15', '34', '28', '25'].every(k => has(g.P[p].gy, k)) && freeZ(g, p, c),
        perform: function* (g, c, p) {
          const mats = ['27', '15', '34', '28', '25'].map(k => g.P[p].gy.find(x => x.code === k));
          g.banish(mats, p, null, { reason: 'cost' });
          yield* g.specialSummon([c], p, { sumType: 'proc', how: 'bandendo Mondox, Fede, Zucco, Parme e Mirco' });
        }
      },
      {
        id: 'n', type: 'quick', opt: 'card', label: 'Annulla l\'attivazione',
        cond: (g, c, ctx, p) => oppAct(ctx, p),
        resolve: function* (g, c, L) { if (L.resp && !L.resp.negated) g.negateActivation(L.resp, true, L.p, L); }
      },
      {
        id: 'm', type: 'trigger', anyLoc: true, mandatory: true, label: 'Evoca Mondox',
        event: (g, c, ev) => ev.type === 'leave' && ev.items.some(i => i.card === c && i.prevCtrl === c.owner && (i.reason === 'battle' || (i.rp !== undefined && i.rp !== c.owner && i.link))),
        cond: (g, c, ctx, p) => [...g.P[p].hand, ...g.P[p].deck, ...g.P[p].gy, ...g.P[p].ban].some(x => x.code === '27' && !x.bfd && g.canSS(p, x)),
        resolve: function* (g, c, L) {
          const P = g.P[L.p];
          yield* ssOne(g, L.p, [...P.hand, ...P.deck, ...P.gy, ...P.ban.filter(x => !x.bfd)].filter(x => x.code === '27'), 'Evoca Mondox', L);
        }
      }
    ]
  },
  // La Chat del Gruppo
  '03': {
    effects: [{
      id: 'a', type: 'activate', range: ['hand', 'st'],
      cond: (g, c, ctx, p) => deck(g, p, (g, x) => x.code === '12' || x.code === '25').length > 0,
      resolve: function* (g, c, L) { yield* search(g, L.p, L, deck(g, L.p, (g, x) => x.code === '12' || x.code === '25'), 'Aggiungi Zona Demilitarizzata o Mirco alla mano'); }
    }]
  },
  // MPSH S.r.l.
  '04': {
    xyz: (g, set) => set.every(m => g.isTT(m) && (g.level(m) === 4 || m.code === '21')),
    effects: [{
      id: 'a', type: 'ignition', opt: 'name', label: 'Stacca 1 materiale: cerca una carta Teletubbylandia!',
      cond: (g, c, ctx, p) => c.ov.length > 0 && deck(g, p, (g, x) => g.isTT(x)).length > 0,
      cost: function* (g, c, L) { detach(g, c, 1, L.p); },
      resolve: function* (g, c, L) { yield* search(g, L.p, L, deck(g, L.p, (g, x) => g.isTT(x)), 'Aggiungi 1 carta Teletubbylandia! dal Deck'); }
    }]
  },
  // Screenshot!
  '05': {
    effects: [
      { id: 'a', type: 'activate', range: ['st'], resolve: function* () {} },
      {
        id: 't', type: 'trigger', range: ['st'], opt: 'card', label: 'Annulla gli effetti di un mostro evocato',
        event: (g, c, ev, p) => ev.type === 'summon' && ev.rp !== p,
        // dalla v2.3 (rv 2) Screenshot! sceglie il mostro come bersaglio all'attivazione; i vecchi replay usano il testo di prima
        cond: (g, c, ctx, p) => g.controlsFaceupTT(p, c) && ctx.ev.cards.some(m => g.inMZone(m) && m.faceup && m.ctrl !== p && (g.rv < 2 || g.canTarget(m, p))),
        target: function* (g, c, L) {
          if (g.rv < 2) return;
          const ms = L.ev.cards.filter(m => g.inMZone(m) && m.faceup && m.ctrl !== L.p && g.canTarget(m, L.p));
          yield* g.pickTargets(L, L.p, ms, 1, 1, 'Screenshot!: scegli come bersaglio 1 dei mostri evocati');
        },
        resolve: function* (g, c, L) {
          if (g.rv >= 2) {
            const [m] = L.targets;
            if (!m || !g.stillTarget(L, m) || !m.faceup) { g.log('Screenshot! non trova più il bersaglio.'); return; }
            g.negateMonster(m, L, false); return;
          }
          const ms = L.ev.cards.filter(m => g.inMZone(m) && m.faceup && m.ctrl !== L.p);
          const m = yield* g.selectOne(L.p, ms, 'Di quale mostro annulli gli effetti?');
          if (m) g.negateMonster(m, L, false);
        }
      }
    ]
  },
  // Si Esce Stasera?
  '06': {
    effects: [{
      id: 'a', type: 'activate', range: ['hand', 'st'],
      cond: (g, c, ctx, p) => deck(g, p, (g, x) => ttMon(g, x) && (g.level(x) || 99) <= 4 && g.canSS(p, x)).length > 0,
      resolve: function* (g, c, L) {
        yield* ssOne(g, L.p, deck(g, L.p, (g, x) => ttMon(g, x) && (g.level(x) || 99) <= 4), 'Evoca 1 mostro Teletubbylandia! di Livello 4 o inferiore dal Deck', L);
        g.lock(L.p, 'extraTT'); g.log('Per il resto del turno ' + g.pn(L.p) + ' può evocare dall\'Extra Deck solo mostri Teletubbylandia!.');
      }
    }]
  },
  // Spedito al Gulag
  '07': {
    effects: [{
      id: 'a', type: 'activate', range: ['hand', 'st'],
      fromHand: (g, c, p) => g.faceupMonsters(p).some(m => m.code === '27' && !g.isNegated(m)),
      cond: (g, c, ctx, p) => g.faceupMonsters(p).some(m => g.isTT(m) && g.canTarget(m, p) && g.faceupMonsters(1 - p).some(o => g.canTarget(o, p) && g.atk(o) < g.atk(m))),
      target: function* (g, c, L) {
        const p = L.p;
        const mine = g.faceupMonsters(p).filter(m => g.isTT(m) && g.faceupMonsters(1 - p).some(o => g.canTarget(o, p) && g.atk(o) < g.atk(m)));
        const [m] = yield* g.pickTargets(L, p, mine, 1, 1, 'Scegli il tuo mostro Teletubbylandia!');
        yield* g.pickTargets(L, p, g.faceupMonsters(1 - p).filter(o => g.atk(o) < g.atk(m)), 1, 1, 'Scegli il mostro avversario con ATK inferiore');
      },
      resolve: function* (g, c, L) {
        const [m, o] = L.targets;
        if (!g.stillTarget(L, m) || !g.stillTarget(L, o) || !(g.atk(o) < g.atk(m))) { g.log('Spedito al Gulag non trova i bersagli giusti.'); return; }
        g.banish([o], L.p, L);
      }
    }]
  },
  // Aperitivo Fantasma
  '08': {
    synchro: (g, t, others) => g.isTT(t) && others.every(o => g.isTT(o) && !g.isTuner(o)),
    effects: [{
      id: 't', type: 'trigger', opt: 'name', label: 'Annulla gli effetti del mostro evocato',
      event: (g, c, ev, p) => ssByOpp(ev, p),
      resolve: function* (g, c, L) {
        const ms = L.ev.cards.filter(m => g.inMZone(m) && m.faceup && m.ctrl !== L.p);
        if (ms.length) { const m = yield* g.selectOne(L.p, ms, 'Di quale mostro annulli gli effetti?'); g.negateMonster(m, L, true); }
        if (!sameField(g, L, c)) return;
        g.banish([c], L.p, L, { temp: 'standby', tempPlayer: L.p });
        if (c.loc !== 'ban') return;
        const P = g.P[L.p];
        yield* search(g, L.p, L, [...P.deck, ...P.gy].filter(x => ttST(g, x)), 'Aggiungi 1 Magia/Trappola Teletubbylandia! dal Deck o dal Cimitero');
      }
    }]
  },
  // Asche, l'Esiliato d'Olanda
  '09': {
    effects: [
      {
        id: 'a', type: 'trigger', range: ['hand', 'gy', 'ban'], opt: 'name', label: 'Evoca Asche (volo Ryanair)',
        event: (g, c, ev) => ev.type === 'banish' && !ev.cards.includes(c) && ev.cards.some(x => x !== c && g.isTT(x)),
        cond: (g, c, ctx, p) => g.canSS(p, c),
        resolve: function* (g, c, L) { if (['hand', 'gy', 'ban'].includes(c.loc) && !c.bfd) yield* g.specialSummon([c], L.p, { link: L }); }
      },
      {
        id: 'b', type: 'trigger', range: ['ban'], opt: 'name', label: 'Aggiungi Asche alla mano',
        event: (g, c, ev) => ev.type === 'banish' && ev.cards.includes(c),
        resolve: function* (g, c, L) { if (c.loc === 'ban' && !c.bfd) { g.addToHand([c], L.p, L); g.lock(L.p, 'noAsche'); g.log('Per il resto del turno non puoi evocare Asche.'); } }
      },
      {
        id: 'c', type: 'ignition', range: ['hand'], opt: 'name', label: 'Rivela: cerca o evoca Jacopo, poi scarta',
        cond: (g, c, ctx, p) => deck(g, p, (g, x) => g.isTT(x)).length > 0,
        resolve: function* (g, c, L) {
          const p = L.p, labels = [], acts = [];
          if (deck(g, p, (g, x) => g.isTT(x)).length) { labels.push('Aggiungi 1 carta Teletubbylandia! dal Deck'); acts.push('s'); }
          if (deck(g, p, (g, x) => x.code === '22' && g.canSS(p, x)).length) { labels.push('Evoca Jacopo dal Deck'); acts.push('j'); }
          if (!acts.length) return;
          const i = yield* g.option(p, 'Asche: quale effetto applichi?', labels, { forceAsk: true });
          let done = false;
          if (acts[i] === 's') done = !!(yield* search(g, p, L, deck(g, p, (g, x) => g.isTT(x)), 'Aggiungi 1 carta Teletubbylandia! dal Deck'));
          else done = !!(yield* ssOne(g, p, deck(g, p, (g, x) => x.code === '22'), 'Evoca Jacopo', L));
          if (done) yield* discardOne(g, p, 'Asche: scarta 1 carta', L);
        }
      }
    ]
  },
  // Bitch Lasagne
  '10': {
    fusion: { n: 2, check: (g, set) => set.some(m => m.code === '15') && set.every(m => ttMon(g, m)) },
    effects: [
      {
        id: 's', type: 'trigger', opt: 'name', mandatory: true, label: 'Cerca una Magia/Trappola Teletubbylandia!',
        event: (g, c, ev) => ev.type === 'spsummon' && ev.cards.includes(c) && c.sumType === 'fusion',
        cond: (g, c, ctx, p) => [...g.P[p].deck, ...g.P[p].gy].some(x => ttST(g, x)),
        resolve: function* (g, c, L) { const P = g.P[L.p]; yield* search(g, L.p, L, [...P.deck, ...P.gy].filter(x => ttST(g, x)), 'Aggiungi 1 Magia/Trappola Teletubbylandia! dal Deck o dal Cimitero'); }
      },
      {
        id: 'd', type: 'quick', opt: 'name', label: 'Distruggi una carta sul Terreno',
        cond: (g, c, ctx, p) => oppAct(ctx, p) && ctx.link.monster && g.targetables(p, fieldAll(g)).length > 0,
        target: function* (g, c, L) { yield* g.pickTargets(L, L.p, fieldAll(g), 1, 1, 'Scegli la carta da distruggere'); },
        resolve: function* (g, c, L) { const t = L.targets[0]; if (g.stillTarget(L, t)) g.destroy([t], L.p, L); }
      }
    ]
  },
  // Catta, il Metallaro Tranquillo
  '11': {
    effects: [
      {
        id: 'p', type: 'proc', range: ['hand'], opt: 'name', optKey: 'ss', label: 'Evoca in difesa (c\'è Jacopo)',
        cond: (g, c, p) => g.allMonsters().some(m => m.faceup && m.code === '22') && freeZ(g, p, c),
        perform: function* (g, c, p) { yield* g.specialSummon([c], p, { pos: 'def' }); }
      },
      {
        id: 'h', type: 'trigger', range: ['hand'], opt: 'name', optKey: 'ss', label: 'Evoca Catta in difesa',
        event: (g, c, ev) => ev.type === 'tohand' && ev.cards.includes(c),
        cond: (g, c, ctx, p) => g.canSS(p, c),
        resolve: function* (g, c, L) { if (c.loc === 'hand') yield* g.specialSummon([c], L.p, { pos: 'def', link: L }); }
      },
      {
        id: 's', type: 'trigger', opt: 'name', label: 'Piazza Screenshot! scoperta',
        event: (g, c, ev) => ev.type === 'summon' && ev.cards.includes(c),
        cond: (g, c, ctx, p) => g.freeSZones(p).length > 0 && [...g.P[p].deck, ...g.P[p].gy].some(x => x.code === '05'),
        resolve: function* (g, c, L) {
          if (!g.freeSZones(L.p).length) return;
          const P = g.P[L.p];
          const s = yield* g.selectOne(L.p, [...P.deck, ...P.gy].filter(x => x.code === '05'), 'Quale Screenshot! piazzi?');
          if (s) { const from = s.loc; g.placeInST(s, L.p); if (from === 'deck') g.shuffle(P.deck); g.log(g.pn(L.p) + ' piazza ' + g.q(s) + ' scoperta.'); }
        }
      },
      {
        id: 'd', type: 'trigger', anyLoc: true, opt: 'name', mandatory: true, label: 'Distruggi 1 carta sul Terreno',
        event: (g, c, ev) => ev.type === 'destroy' && ev.items.some(i => i.card === c && ['m', 'emz'].includes(i.from)),
        cond: (g) => g.allField().length > 0,
        resolve: function* (g, c, L) { const t = yield* g.selectOne(L.p, fieldAll(g), 'Catta non è più tranquillo: distruggi 1 carta'); if (t) g.destroy([t], L.p, L); }
      }
    ]
  },
  // Zona Demilitarizzata (la protezione dai bersagli è nel motore: zdProtect)
  '12': {
    effects: [{
      id: 'a', type: 'activate', range: ['hand', 'st'],
      resolve: function* (g, c, L) {
        const cands = deck(g, L.p, (g, x) => (g.isMonsterCard(x) && g.isTT(x)) || g.mentionsTT(x));
        if (!cands.length) return;
        const r = yield* g.select(L.p, cands, 0, 1, 'Puoi aggiungere 1 mostro Teletubbylandia! o una carta che lo menziona (o nessuna)', { forceAsk: true });
        if (r && r.length) g.addToHand(r, L.p, L);
      }
    }]
  },
  // Cesco, l'Evocatore di Aperitivi
  '13': {
    battleIndestructible: true,
    effects: [{
      id: 'a', type: 'trigger', range: ['hand'], opt: 'name', label: 'Scarta Cesco: annulla i mostri evocati',
      event: (g, c, ev, p) => ssByOpp(ev, p),
      cost: function* (g, c, L) { g.newBatch(); g.moveTo(c, 'gy', { reason: 'discard', rp: L.p }); g.log(g.pn(L.p) + ' scarta Cesco.'); },
      resolve: function* (g, c, L) {
        for (const m of L.ev.cards) {
          if (g.inMZone(m) && m.faceup && m.ctrl !== L.p) g.negateMonster(m, L, true);
          for (const l2 of g.chain) if (l2.c === m && l2 !== L) { l2.effNeg = true; g.log('Anche l\'effetto già attivato di ' + g.q(m) + ' è annullato.'); }
        }
        const P = g.P[L.p];
        const z = [...P.deck, ...P.gy].filter(x => x.code === '34');
        if (z.length && (yield* g.yesno(L.p, 'Vuoi aggiungere Zucco, l\'Imprenditore alla mano?'))) g.addToHand([z.find(x => x.loc === 'deck') || z[0]], L.p, L);
        g.lock(L.p, 'onlyTT'); g.log('Per il resto del turno ' + g.pn(L.p) + ' può attivare solo carte Teletubbylandia! o che lo menzionano.');
      }
    }]
  },
  // Chat Demilitarizzata
  '14': {
    link: { min: 1, max: 1, filter: ttLinkFilter },
    effects: [{
      id: 'd', type: 'trigger', mandatory: true, label: 'Pesca 1 carta',
      event: (g, c, ev) => ev.type === 'material' && ev.sumType === 'link' && !ev.cards.includes(c) && ev.batch > (c.placedAt ?? -1) && ev.items.some(i => i.isTT),
      resolve: function* (g, c, L) { g.draw(L.p, 1); }
    }]
  },
  // Fede, il Cambiaripartitori
  '15': {
    effects: [
      {
        id: 's', type: 'trigger', opt: 'name', mandatory: true, label: 'Cerca una Magia/Trappola Teletubbylandia!',
        event: (g, c, ev) => summonedNS_SS(ev, c),
        cond: (g, c, ctx, p) => deck(g, p, ttST).length > 0,
        resolve: function* (g, c, L) { yield* search(g, L.p, L, deck(g, L.p, ttST), 'Aggiungi 1 Magia/Trappola Teletubbylandia! dal Deck'); }
      },
      {
        id: 'l', type: 'trigger', range: ['gy'], opt: 'name', label: 'Evoca Lombu dal Deck',
        event: (g, c, ev) => ev.type === 'tograve' && ev.cards.includes(c),
        cond: (g, c, ctx, p) => deck(g, p, (g, x) => x.code === '23' && g.canSS(p, x)).length > 0,
        resolve: function* (g, c, L) { yield* ssOne(g, L.p, deck(g, L.p, (g, x) => x.code === '23'), 'Evoca Lombu', L); }
      }
    ]
  },
  // Forla, il Viaggiatore
  '16': {
    atkMod: (g, s, t) => t === s ? s.counters * 300 : 0,
    defMod: (g, s, t) => t === s ? s.counters * 300 : 0,
    onActivate: (g, s, L) => { if (L.p !== s.ctrl) { s.counters++; g.log(g.q(s) + ' riceve un Segnalino Laneus (' + s.counters + ').'); } },
    effects: [
      {
        id: 'r', type: 'trigger', range: ['ban'], opt: 'name', label: 'Forla torna dalla Cina',
        event: (g, c, ev) => ev.type === 'standby' && c.banTurn < g.turnCount,
        cond: (g, c, ctx, p) => g.canSS(p, c),
        resolve: function* (g, c, L) { if (c.loc === 'ban' && !c.bfd) yield* g.specialSummon([c], L.p, { link: L }); }
      },
      {
        id: 'b', type: 'quick', label: 'Rimuovi 3 segnalini: bandisci una carta scoperta',
        cond: (g, c, ctx, p) => c.counters >= 3 && (g.forlaLast[p] === undefined || g.turnCount - g.forlaLast[p] >= 2) && g.targetables(p, fieldAll(g).filter(x => x.faceup)).length > 0,
        cost: function* (g, c, L) { c.counters -= 3; g.forlaLast[L.p] = g.turnCount; },
        target: function* (g, c, L) { yield* g.pickTargets(L, L.p, fieldAll(g).filter(x => x.faceup), 1, 1, 'Scegli la carta scoperta da bandire'); },
        resolve: function* (g, c, L) { const t = L.targets[0]; if (g.stillTarget(L, t) && t.faceup) g.banish([t], L.p, L); }
      }
    ]
  },
  // Guardiani del Red
  '17': {
    synchro: genericSynchro,
    effects: [
      {
        id: 's', type: 'trigger', opt: 'name', label: 'Cerca una carta Teletubbylandia! o Bestemmia in Chat',
        event: (g, c, ev) => ev.type === 'spsummon' && ev.cards.includes(c) && c.sumType === 'synchro',
        cond: (g, c, ctx, p) => deck(g, p, (g, x) => g.isTT(x) || x.code === '01').length > 0,
        resolve: function* (g, c, L) { yield* search(g, L.p, L, deck(g, L.p, (g, x) => g.isTT(x) || x.code === '01'), 'Aggiungi 1 carta Teletubbylandia! o Bestemmia in Chat'); }
      },
      {
        id: 'd', type: 'quick', opt: 'card', label: 'Schitarrata: distruggi fino a 2 mostri',
        cond: (g) => g.allMonsters().length > 0,
        resolve: function* (g, c, L) {
          const t = yield* g.select(L.p, g.allMonsters(), 0, 2, 'Scegli fino a 2 mostri da distruggere', { forceAsk: true });
          if (t && t.length) g.destroy(t, L.p, L);
        }
      },
      {
        id: 'g', type: 'ignition', range: ['gy'], label: 'Torna nell\'Extra Deck: evoca un Livello 4 dal Cimitero',
        cond: (g, c, ctx, p) => gy(g, p, (g, x) => isMon(g, x) && g.level(x) === 4 && g.canSS(p, x)).length > 0,
        resolve: function* (g, c, L) {
          if (c.loc !== 'gy') return;
          g.moveTo(c, 'deck', { reason: 'effect', rp: L.p }); g.log(g.q(c) + ' torna nell\'Extra Deck.');
          yield* ssOne(g, L.p, gy(g, L.p, (g, x) => isMon(g, x) && g.level(x) === 4), 'Evoca 1 mostro di Livello 4 dal tuo Cimitero', L);
        }
      }
    ]
  },
  // I Coinquilini
  '18': {
    fusion: { n: 2, check: (g, set) => coinqPair(g, set[0], set[1]) || coinqPair(g, set[1], set[0]) },
    effects: [
      {
        id: 'p', type: 'proc', range: ['extra'], label: 'Evoca mandando i materiali al Cimitero',
        cond: (g, c, p) => coinqSets(g, c, p).length > 0,
        perform: function* (g, c, p) {
          const mats = yield* g.pickSet(p, coinqSets(g, c, p), 'Scegli Fede o Lombu e un mostro con 3000+ ATK');
          const matInfo = mats.map(m => ({ code: m.code }));
          g.sendToGY(mats, p, null, 'material');
          yield* g.specialSummon([c], p, { sumType: 'proc', mats, matInfo });
        }
      },
      {
        id: 'f', type: 'trigger', label: 'Evoca tramite Fusione un mostro Fusione Teletubbylandia!',
        event: (g, c, ev) => ev.type === 'spsummon' && ev.cards.includes(c) && (c.matInfo || []).some(m => m.code === '15'),
        cond: (g, c, ctx, p) => coinqFusion(g, p).length > 0,
        resolve: function* (g, c, L) { yield* g.fusionSummon(L.p, coinqFusion(g, L.p), L, true); }
      },
      {
        id: 'l', type: 'trigger', mandatory: true, label: 'Bandisci una carta dal Terreno o da un Cimitero',
        event: (g, c, ev) => ev.type === 'spsummon' && ev.cards.includes(c) && (c.matInfo || []).some(m => m.code === '23'),
        cond: (g) => g.allField().length + g.P[0].gy.length + g.P[1].gy.length > 0,
        resolve: function* (g, c, L) {
          const t = yield* g.selectOne(L.p, [...g.allField(), ...g.P[0].gy, ...g.P[1].gy], 'Bandisci 1 carta dal Terreno o da un Cimitero', { forceAsk: true });
          if (t) g.banish([t], L.p, L);
        }
      }
    ]
  },
  // Il Patto della Cena al Mare
  '19': {
    effects: [{
      id: 'a', type: 'activate', range: ['hand', 'st'],
      cond: (g, c, ctx, p) => pattoOpts(g, p, c).length > 0,
      resolve: function* (g, c, L) {
        const x = yield* g.fusionSummon(L.p, pattoOpts(g, L.p, c), L, false);
        if (x && (L.data.matLocs || []).includes('deck')) { g.lock(L.p, 'extraTT'); g.log('Hai usato materiali dal Deck: per il resto del turno solo mostri Teletubbylandia! dall\'Extra Deck.'); }
      }
    }]
  },
  // Il Pub di Zucco
  '20': {
    link: { min: 2, max: 2, filter: anyLinkFilter },
    effects: [{
      id: 'a', type: 'ignition', opt: 'card', label: 'Il primo giro lo offre la casa: evoca dal Cimitero',
      cond: (g, c, ctx, p) => pubZones(g, c, p).length > 0 && gy(g, p, ttMon).some(x => g.canSS(p, x, { noZoneCheck: true })),
      resolve: function* (g, c, L) {
        const zs = pubZones(g, c, L.p); if (!zs.length) return;
        const cands = gy(g, L.p, ttMon).filter(x => g.canSS(L.p, x, { noZoneCheck: true }));
        if (!cands.length) return;
        const m = yield* g.selectOne(L.p, cands, 'Evoca 1 mostro Teletubbylandia! dal Cimitero', { forceAsk: true });
        yield* g.specialSummon([m], L.p, { zones: zs, link: L });
      }
    }]
  },
  // Isma
  '21': {
    link: { min: 1, max: 1, filter: ttLinkFilter },
    summonCond: (g, c, p) => g.hasFieldSpellZD(p),
    effects: [{
      id: 'a', type: 'trigger', opt: 'name', mandatory: true, label: 'Evoca 1 mostro Teletubbylandia! dal Cimitero',
      event: (g, c, ev) => ev.type === 'spsummon' && ev.cards.includes(c) && c.sumType === 'link',
      cond: (g, c, ctx, p) => g.anyZDFaceup() && gy(g, p, ttMon).some(x => g.canSS(p, x)),
      resolve: function* (g, c, L) { if (g.anyZDFaceup()) yield* ssOne(g, L.p, gy(g, L.p, ttMon), 'Evoca 1 mostro Teletubbylandia! dal Cimitero', L); }
    }]
  },
  // Jacopo, il Gotico
  '22': {
    effects: [
      {
        id: 's', type: 'trigger', opt: 'name', mandatory: true, label: 'Aggiungi Catta alla mano',
        event: (g, c, ev) => summonedNS_SS(ev, c),
        cond: (g, c, ctx, p) => has(g.P[p].deck, '11'),
        resolve: function* (g, c, L) { const k = g.P[L.p].deck.find(x => x.code === '11'); if (k) g.addToHand([k], L.p, L); }
      },
      {
        id: 'd', type: 'quick', opt: 'name', label: 'Distruggi Catta e un\'altra carta',
        cond: (g, c, ctx, p) => g.targetables(p, g.allMonsters().filter(m => m.faceup && m.code === '11')).length > 0 && g.allField().length > 1,
        target: function* (g, c, L) {
          const [k] = yield* g.pickTargets(L, L.p, g.allMonsters().filter(m => m.faceup && m.code === '11'), 1, 1, 'Scegli un mostro Catta');
          yield* g.pickTargets(L, L.p, fieldAll(g).filter(x => x !== k), 1, 1, 'Scegli l\'altra carta da distruggere');
        },
        resolve: function* (g, c, L) { const t = L.targets.filter(x => g.stillTarget(L, x)); if (t.length) g.destroy(t, L.p, L); }
      }
    ]
  },
  // Lombu, il Chimico
  '23': {
    effects: [
      {
        id: 'p', type: 'proc', range: ['hand'], opt: 'name', optKey: 'ss', label: 'Evoca specialmente dalla mano',
        cond: (g, c, p) => g.controlsFaceupTT(p) && freeZ(g, p, c),
        perform: function* (g, c, p) { yield* g.specialSummon([c], p, {}); }
      },
      {
        id: 'g', type: 'trigger', opt: 'name', mandatory: true, label: 'Reazione chimica: manda un mostro al Cimitero',
        event: (g, c, ev) => summonedNS_SS(ev, c),
        cond: (g, c, ctx, p) => deck(g, p, ttMon).length > 0,
        resolve: function* (g, c, L) { const t = yield* g.selectOne(L.p, deck(g, L.p, ttMon), 'Manda 1 mostro Teletubbylandia! dal Deck al Cimitero', { forceAsk: true }); if (t) g.sendToGY([t], L.p, L); }
      }
    ]
  },
  // Marius Siscov, il Matto
  '24': {
    link: { min: 2, max: 3, filter: ttLinkFilter },
    attackAll: true,
    effects: [{
      id: 'd', type: 'trigger', opt: 'name', label: 'Distruggi carte e guadagna ATK',
      event: (g, c, ev) => ev.type === 'spsummon' && ev.cards.includes(c),
      cond: (g, c) => c.matCount > 0 && g.allField().length > 1,
      resolve: function* (g, c, L) {
        const t = yield* g.select(L.p, fieldAll(g).filter(x => x !== c), 0, c.matCount, 'Distruggi fino a ' + c.matCount + ' carte', { forceAsk: true });
        const d = t && t.length ? g.destroy(t, L.p, L) : [];
        if (d.length && sameField(g, L, c)) { c.atkBoost += 500 * d.length; g.log(g.q(c) + ' guadagna ' + 500 * d.length + ' ATK.'); }
      }
    }]
  },
  // Mirco lo Smilzo
  '25': {
    effects: [
      {
        id: 'a', type: 'ignition', range: ['hand'], opt: 'name', label: 'Rivela: cerca un mostro, poi scarta',
        cond: (g, c, ctx, p) => deck(g, p, (g, x) => ttMon(g, x) && x.code !== '25').length > 0,
        resolve: function* (g, c, L) {
          const r = yield* search(g, L.p, L, deck(g, L.p, (g, x) => ttMon(g, x) && x.code !== '25'), 'Aggiungi 1 mostro Teletubbylandia! dal Deck');
          if (r) yield* discardOne(g, L.p, 'L\'Idea Assurda: scarta 1 carta', L);
        }
      },
      {
        id: 'b', type: 'ignition', range: ['hand', 'gy'], opt: 'name', label: 'Va a Montombraro: evoca dal Cimitero',
        cond: (g, c, ctx, p) => gy(g, p, (g, x) => ttMon(g, x) && x !== c && g.canSS(p, x)).length > 0,
        cost: function* (g, c, L) { g.banish([c], L.p, L, { reason: 'cost' }); },
        resolve: function* (g, c, L) { yield* ssOne(g, L.p, gy(g, L.p, ttMon), 'Evoca 1 mostro Teletubbylandia! dal Cimitero', L); }
      }
    ]
  },
  // Mondello Furioso
  '26': {
    xyz: (g, set) => set.every(m => g.level(m) === 9),
    effects: [
      {
        id: 'p', type: 'proc', range: ['extra'], label: 'Evoca Xyz usando 1 solo mostro Teletubbylandia!',
        cond: (g, c, p) => {
          const o = 1 - p, ec = g.extraCount;
          if (!((ec[g.turnCount + ':' + o] || 0) >= 2 || (ec[(g.turnCount - 1) + ':' + o] || 0) >= 2)) return false;
          return mondelloMats(g, c, p).length > 0;
        },
        perform: function* (g, c, p) {
          const m = yield* g.selectOne(p, mondelloMats(g, c, p), 'Scegli il mostro Teletubbylandia! da usare come materiale');
          g.setSumming(c);
          g.log(g.pn(p) + ' evoca tramite Xyz ' + g.q(c) + ' usando solo ' + g.q(m) + '.');
          yield* g.xyzSummon(p, c, [m]);
        }
      },
      {
        id: 'b', type: 'quick', opt: 'card', label: 'Stacca 1 materiale: manda una carta al Gulag',
        cond: (g, c) => c.ov.length > 0 && g.allField().length > 0,
        cost: function* (g, c, L) { detach(g, c, 1, L.p); },
        resolve: function* (g, c, L) { const t = yield* g.selectOne(L.p, fieldAll(g), 'Bandisci coperta 1 carta sul Terreno', { forceAsk: true }); if (t) g.banish([t], L.p, L, { facedown: true }); }
      }
    ]
  },
  // Mondox, l'Orso della Tundra
  '27': {
    battleIndestructible: true,
    unaffected: (g, c, L) => L.p !== c.ctrl && !L.targets.includes(c),
    onActivate: (g, s, L) => { if (L.p !== s.ctrl && L.isCard && L.spell) { s.atkBoost += 500; g.log(g.q(s) + ' guadagna 500 ATK (il brindisi lo rinforza).'); } },
    effects: [{
      id: 'p', type: 'proc', range: ['hand', 'gy'], label: 'Evoca bandendo 3 carte Teletubbylandia!',
      cond: (g, c, p) => mondoxSets(g, c, p).length > 0,
      perform: function* (g, c, p) {
        const mats = yield* g.pickSet(p, mondoxSets(g, c, p, g.r5 ? 20000 : 2000), 'Scegli 3 carte Teletubbylandia! da bandire (Terreno e/o Cimitero)');
        g.banish(mats, p, null, { reason: 'cost' });
        yield* g.specialSummon([c], p, { how: 'bandendo 3 carte Teletubbylandia!' });
      }
    }]
  },
  // Parme, il Cantante Casalingo
  '28': {
    cannotAttack: true,
    effects: [
      {
        id: 'h', type: 'trigger', range: ['hand'], label: 'Evoca Parme in difesa',
        event: (g, c, ev, p) => ssByOpp(ev, p),
        cond: (g, c, ctx, p) => g.canSS(p, c),
        resolve: function* (g, c, L) { if (c.loc === 'hand') yield* g.specialSummon([c], L.p, { pos: 'def', link: L }); }
      },
      {
        id: 'q', type: 'quick', opt: 'card', label: 'Parme canta: annulla e distruggi un mostro',
        cond: (g, c, ctx, p) => g.targetables(p, g.faceupMonsters(1 - p)).length > 0,
        target: function* (g, c, L) { yield* g.pickTargets(L, L.p, g.faceupMonsters(1 - L.p), 1, 1, 'Scegli il mostro avversario'); },
        resolve: function* (g, c, L) {
          const t = L.targets[0];
          if (g.stillTarget(L, t) && t.faceup) { g.negateMonster(t, L, true); g.destroy([t], L.p, L); }
          const p = L.p, rev = g.P[p].hand.filter(x => x.code === '25' || x.code === '15');
          if (g.hasFieldSpellZD(p) && rev.length) {
            const r = yield* g.selectOne(p, rev, 'Rivela Mirco o Fede per non perdere 2000 LP');
            g.revealCards(p, [r], 'rivelata'); g.log(g.pn(p) + ' rivela ' + g.q(r) + '.');
          } else g.payLP(p, 2000);
        }
      }
    ]
  },
  // Redazione del Corriere
  '29': {
    link: { min: 1, max: 1, filter: ttLinkFilter },
    protectEffect: (g, s, t) => t.ctrl === s.ctrl && g.isTT(t) && g.pointedCards(s).includes(t),
    effects: []
  },
  // Ripartitore Nuovo
  '30': {
    cannotTarget: (g, s, t, byP) => byP !== s.ctrl && t.ctrl === s.ctrl && g.inMZone(t) && t.faceup && g.isTT(t) && g.isExtraType(t),
    effects: [
      { id: 'a', type: 'activate', range: ['hand', 'st'], resolve: function* () {} },
      {
        id: 'd', type: 'ignition', range: ['st'], opt: 'card', label: 'Rimescola carte Teletubbylandia! dalla mano e pesca',
        cond: (g, c, ctx, p) => g.P[p].hand.some(x => g.isTT(x)),
        resolve: function* (g, c, L) {
          const h = g.P[L.p].hand.filter(x => g.isTT(x));
          const s = yield* g.select(L.p, h, 1, h.length, 'Scegli le carte da rimescolare nel Deck', { forceAsk: true });
          if (!s || !s.length) return;
          g.revealCards(L.p, s, 'rimescolate'); g.shuffleIntoDeck(s, L.p, L); g.draw(L.p, s.length);
        }
      }
    ]
  },
  // Sghino, non funziona così questo gioco!
  '31': {
    noNormal: true,
    effects: [
      {
        id: 's', type: 'ignition', range: ['hand'], opt: 'name', label: 'Manda un mostro dal Deck al Cimitero: evoca Sghino',
        cond: (g, c, ctx, p) => deck(g, p, ttMon).length > 0 && g.canSS(p, c),
        cost: function* (g, c, L) { const t = yield* g.selectOne(L.p, deck(g, L.p, ttMon), 'Manda 1 mostro Teletubbylandia! dal Deck al Cimitero', { forceAsk: true }); g.sendToGY([t], L.p, L, 'cost'); },
        resolve: function* (g, c, L) { if (c.loc === 'hand') yield* g.specialSummon([c], L.p, { link: L }); }
      },
      {
        id: 'b', type: 'trigger', label: 'Metti un mostro da un Cimitero nelle tue Magie/Trappole',
        event: (g, c, ev) => ev.type === 'spsummon' && ev.cards.includes(c),
        cond: (g, c, ctx, p) => deck(g, p, ttMon).length > 0 && g.freeSZones(p).length > 0 && [...g.P[0].gy, ...g.P[1].gy].some(x => isMon(g, x)),
        cost: function* (g, c, L) { const t = yield* g.selectOne(L.p, deck(g, L.p, ttMon), 'Bandisci 1 mostro Teletubbylandia! dal Deck', { forceAsk: true }); g.banish([t], L.p, L, { reason: 'cost' }); },
        resolve: function* (g, c, L) {
          if (!g.freeSZones(L.p).length) return;
          const m = yield* g.selectOne(L.p, [...g.P[0].gy, ...g.P[1].gy].filter(x => isMon(g, x)), 'Scegli il mostro da mettere come Magia Continua', { forceAsk: true });
          if (m) { g.placeInST(m, L.p, { asSpell: true }); g.log(g.q(m) + ' diventa una Magia Continua di ' + g.pn(L.p) + '.'); }
        }
      },
      {
        id: 'n', type: 'quick', label: 'Manda una Magia Continua al Cimitero: annulla',
        cond: (g, c, ctx, p) => oppAct(ctx, p) && (ctx.link.spell || ctx.link.trap) && continuousSpellsOf(g, p).length > 0,
        cost: function* (g, c, L) { const t = yield* g.selectOne(L.p, continuousSpellsOf(g, L.p), 'Manda 1 Magia Continua al Cimitero'); g.sendToGY([t], L.p, L, 'cost'); },
        resolve: function* (g, c, L) { if (L.resp) { L.resp.effNeg = true; g.log('Gli effetti di ' + g.q(L.resp.c) + ' sono annullati.'); } }
      }
    ]
  },
  // Voli Low Cost
  '32': {
    synchro: genericSynchro,
    effects: [{
      id: 'b', type: 'quick', opt: 'card', label: 'Sempre in viaggio: bandisci un mostro',
      cond: (g, c) => [...g.allMonsters(), ...g.P[0].gy, ...g.P[1].gy].some(x => x !== c && isMon(g, x)),
      resolve: function* (g, c, L) {
        const t = yield* g.selectOne(L.p, [...g.allMonsters(), ...g.P[0].gy, ...g.P[1].gy].filter(x => x !== c && (g.inMZone(x) || isMon(g, x))), 'Bandisci 1 mostro da un Terreno o Cimitero', { forceAsk: true });
        if (t) g.banish([t], L.p, L);
        if (sameField(g, L, c)) g.banish([c], L.p, L, { temp: 'end' });
      }
    }]
  },
  // Zucco, CEO Supremo
  '33': {
    link: { min: 2, max: 4, filter: ttLinkFilter },
    atkMod: (g, s, t) => g.isTT(t) && g.pointedCards(s).includes(t) ? 500 : 0,
    effects: [
      {
        id: 'c', type: 'quick', opt: 'name', label: 'Assunto in prova: prendi il controllo',
        cond: (g, c, ctx, p) => g.targetables(p, g.faceupMonsters(1 - p)).length > 0 && g.P[p].m.some(x => !x),
        target: function* (g, c, L) { yield* g.pickTargets(L, L.p, g.faceupMonsters(1 - L.p), 1, 1, 'Scegli il mostro da assumere'); },
        resolve: function* (g, c, L) { const t = L.targets[0]; if (g.stillTarget(L, t) && t.faceup) yield* g.takeControl(t, L.p, L); }
      },
      {
        id: 'z', type: 'trigger', anyLoc: true, opt: 'name', label: 'Evoca Zucco, l\'Imprenditore',
        event: (g, c, ev) => ev.type === 'leave' && ev.cards.includes(c),
        cond: (g, c, ctx, p) => zuccoImp(g, p).some(x => g.canSS(p, x)),
        resolve: function* (g, c, L) { yield* ssOne(g, L.p, zuccoImp(g, L.p), 'Evoca Zucco, l\'Imprenditore', L); }
      }
    ]
  },
  // Zucco, l'Imprenditore
  '34': {
    effects: [
      {
        id: 's', type: 'quick', range: ['hand'], opt: 'name', label: 'Rivela 2 dipendenti MPSH: evoca Zucco',
        speed: (g, c) => g.P[c.owner].gy.some(x => x.code === '13') ? 2 : 1,
        cond: (g, c, ctx, p) => g.P[p].hand.filter(x => x !== c && ttMon(g, x)).length >= 2 && g.canSS(p, c),
        cost: function* (g, c, L) {
          const r = yield* g.select(L.p, g.P[L.p].hand.filter(x => x !== c && ttMon(g, x)), 2, 2, 'Rivela 2 mostri Teletubbylandia!', { forceAsk: true });
          g.revealCards(L.p, r, 'rivelate'); g.log(g.pn(L.p) + ' rivela ' + r.map(x => g.q(x)).join(' e ') + '.');
        },
        resolve: function* (g, c, L) { if (c.loc === 'hand') yield* g.specialSummon([c], L.p, { link: L }); }
      },
      {
        id: 'x', type: 'quick', opt: 'name', label: 'Licenziato: rimescola una carta avversaria nel Deck',
        cond: (g, c, ctx, p) => g.field(1 - p).length > 0,
        resolve: function* (g, c, L) { const t = yield* g.selectOne(L.p, g.field(1 - L.p), 'Scegli la carta avversaria da rimescolare nel Deck', { forceAsk: true }); if (t) g.shuffleIntoDeck([t], L.p, L); }
      }
    ]
  },
  // Tortellino Man, l'Eroe col Ripieno
  '35': {
    xyz: (g, set) => set.every(m => g.level(m) === 4) && set.some(m => m.code === '15'),
    givesPiercing: (g, s, a) => a !== s && a.ctrl === s.ctrl && g.isTT(a),
    battleBonus: (g, s, o) => g.atk(o),
    effects: [{
      id: 'n', type: 'quick', opt: 'name', label: 'Scarta 1 carta: annulla e distruggi',
      cond: (g, c, ctx, p) => oppAct(ctx, p) && ctx.link.targets.includes(c) && g.P[p].hand.length > 0,
      cost: function* (g, c, L) { yield* discardOne(g, L.p, 'Scarta 1 carta (costo)', L); },
      resolve: function* (g, c, L) { if (L.resp && !L.resp.negated) g.negateActivation(L.resp, true, L.p, L); }
    }]
  }
};

// ---- funzioni di supporto per carte specifiche ----
function coinqPair(g, a, b) { return isMon(g, a) && isMon(g, b) && (a.code === '15' || a.code === '23') && g.atk(b) >= 3000; }
function coinqSets(g, c, p) {
  if (!g.canSS(p, c, { noZoneCheck: true })) return [];
  const pool = g.allMonsters().filter(m => m.faceup);
  const sets = [];
  for (const a of pool) for (const b of pool) if (a !== b && coinqPair(g, a, b)) {
    const own = [a, b].filter(m => m.ctrl === p);
    if (g.freeMZones(p, c, own).length) sets.push([a, b]);
  }
  return sets;
}
function coinqFusion(g, p) {
  const pool = [...g.monsters(p).filter(m => m.faceup), ...g.P[p].gy.filter(m => isMon(g, m)), ...g.P[p].ban.filter(m => !m.bfd && isMon(g, m))];
  return g.fusionOptions(p, pool, x => g.isTT(x) && x.code !== '18', true);
}
function pattoOpts(g, p, self) {
  let pool = [...g.P[p].hand.filter(m => isMon(g, m)), ...g.monsters(p).filter(m => m.faceup)];
  if (g.monsters(1 - p).length > g.monsters(p).length) pool = pool.concat(dedupe(g, g.P[p].deck.filter(m => isMon(g, m))));
  return g.fusionOptions(p, pool.filter(m => m !== self), x => g.isTT(x), false);
}
// riduce le carte uguali del Deck a massimo 2 per codice (bastano per le combinazioni)
function dedupe(g, cards) { const n = {}; return cards.filter(c => (n[c.code] = (n[c.code] || 0) + 1) <= 2); }
// Parola Proibita vieta di usare il mostro come materiale Xyz (rv5)
function mondelloMats(g, c, p) { return g.faceupMonsters(p).filter(m => g.isTT(m) && !(g.r5 && g.ppLocked(m)) && g.freeMZones(p, c, [m]).length); }
function pubZones(g, c, p) { return g.pointedZones(c).filter(z => z.loc === 'm' && z.p === p && !g.cardAtZone(z)); }
// limit: 2000 basta per sapere se si può fare, ma con il Cimitero pieno lascia fuori combinazioni valide (rv5: tutte)
function mondoxSets(g, c, p, limit = 2000) {
  if (!g.canSS(p, c, { noZoneCheck: true })) return [];
  const pool = [...g.field(p).filter(x => x.faceup && g.isTT(x)), ...g.P[p].gy.filter(x => x !== c && g.isTT(x))];
  return g.findSets(pool, 3, 3, set => g.freeMZones(p, c, set.filter(x => g.inMZone(x))).length > 0, limit);
}
function zuccoImp(g, p) { const P = g.P[p]; return [...P.deck, ...P.gy, ...P.hand, ...P.ban.filter(x => !x.bfd)].filter(x => x.code === '34'); }

// ---------------------------------------------------------------------------
// Tipi di effetto per "La Telefonata della Mamma" (come Ash Blossom):
// search = aggiunge dal Deck alla mano, ssdeck = evoca specialmente dal Deck, mill = manda dal Deck al Cimitero
const TAGS = {
  '02:m': ['ssdeck'], '03:a': ['search'], '04:a': ['search'], '06:a': ['ssdeck'], '08:t': ['search'],
  '09:c': ['search', 'ssdeck'], '10:s': ['search'], '12:a': ['search'], '13:a': ['search'], '15:s': ['search'], '15:l': ['ssdeck'],
  '17:s': ['search'], '19:a': ['mill'], '22:s': ['search'], '23:g': ['mill'], '25:a': ['search'], '33:z': ['ssdeck'],
  'S11:a': ['search'],
};

// ---------------------------------------------------------------------------
// Staple di Teletubbylandia (codici S01..S15)
const oppTurnMain = (g, p) => g.tp !== p && g.inMain();
const oppEffMons = (g, p) => g.faceupMonsters(1 - p).filter(m => g.isEffectMon(m));
const sendSelfCost = function* (g, c, L) { g.newBatch(); g.moveTo(c, 'gy', { reason: 'cost', rp: L.p }); g.log(g.pn(L.p) + ' manda ' + g.q(c) + ' al Cimitero.'); };
const discardSelfCost = function* (g, c, L) { g.newBatch(); g.moveTo(c, 'gy', { reason: 'discard', rp: L.p }); g.log(g.pn(L.p) + ' scarta ' + g.q(c) + '.'); };
const origType = (g, c) => g.data(c).kind; // monster | spell | trap
const STAPLE = {
  // Nibiru, l'Essere Primordiale
  'S01': {
    effects: [{
      id: 'n', type: 'quick', range: ['hand'], oncePerDuel: true, label: 'Tributa tutto ed evoca Nibiru',
      cond: (g, c, ctx, p) => g.inMain() && g.ssThisTurn(1 - p) >= 6,
      resolve: function* (g, c, L) {
        const p = L.p;
        const all = g.allMonsters().filter(m => m.faceup && g.affects(L, m) && !g.ppLocked(m));
        let atk = 0, def = 0;
        for (const m of all) { atk += g.data(m).atk || m.tokAtk || 0; def += g.isType(m, 'Link') ? 0 : (g.data(m).def || m.tokDef || 0); }
        if (all.length) { g.newBatch(); for (const m of all) g.moveTo(m, 'gy', { reason: 'tribute', rp: p, link: L }); g.log(g.pn(p) + ' offre come tributo ' + all.map(m => g.q(m)).join(', ') + '.'); }
        g.skipBP[p] = g.turnCount;
        if (c.loc !== 'hand' || !g.freeMZones(p, c).length) return;
        yield* g.specialSummon([c], p, { pos: 'atk', link: L });
        if (!g.P[1 - p].m.some(x => !x)) { g.log('Nessuna zona libera per il Token.'); return; }
        const tok = g.newCard('T01', 1 - p); tok.loc = 'gone'; tok.tokAtk = atk; tok.tokDef = def;
        yield* g.specialSummon([tok], 1 - p, { pos: 'atk', rp: p, link: L, how: '(Gomitolo Primordiale Token: ATK ' + atk + ' / DEF ' + def + ')' });
      }
    }]
  },
  // La Telefonata della Mamma
  'S02': {
    effects: [{
      id: 'a', type: 'quick', range: ['hand'], opt: 'name', label: 'Scarta: annulla l\'effetto',
      cond: (g, c, ctx, p) => oppAct(ctx, p) && (ctx.link.tags || []).length > 0 && (ctx.link.isCard || ['gy', 'm', 'emz', 's', 'f'].includes(ctx.link.fromLoc)),
      cost: discardSelfCost,
      resolve: function* (g, c, L) { if (L.resp && !L.resp.negated) { L.resp.effNeg = true; g.log('La Telefonata della Mamma annulla l\'effetto di ' + g.q(L.resp.c) + '.'); } }
    }]
  },
  // Scarafaggio del Pub di Zucco
  'S03': {
    effects: [{
      id: 'a', type: 'quick', range: ['hand'], label: 'Manda al Cimitero: peschi quando l\'avversario evoca',
      cond: (g, c, ctx, p) => oppTurnMain(g, p) && !g.turnEffects.some(t => t.p === p && t.kind === 'maxxc' && t.turn === g.turnCount),
      cost: sendSelfCost,
      resolve: function* (g, c, L) { g.turnEffects.push({ kind: 'maxxc', p: L.p, left: 2, turn: g.turnCount, code: c.code }); g.log('Per il resto del turno, ogni volta che ' + g.pn(1 - L.p) + ' evoca specialmente, ' + g.pn(L.p) + ' pesca 1 carta (massimo 2).'); }
    }]
  },
  // Ospite Molesto - Lo Scroccone
  'S04': {
    effects: [{
      id: 'a', type: 'quick', range: ['hand'], opt: 'name', label: 'Scarta: peschi quando l\'avversario evoca dalla mano',
      cond: (g, c, ctx, p) => g.field(p).length === 0,
      cost: discardSelfCost,
      resolve: function* (g, c, L) { g.turnEffects.push({ kind: 'osp04', p: L.p, left: 3, turn: g.turnCount, code: c.code }); g.log('Per questo turno ' + g.pn(L.p) + ' pesca 1 carta ogni volta che l\'avversario evoca dalla mano (massimo 3).'); }
    }]
  },
  // Ospite Molesto - Quello del Divano
  'S05': {
    effects: [{
      id: 'a', type: 'quick', range: ['hand'], opt: 'name', label: 'Scarta: peschi quando l\'avversario evoca dal Deck o dall\'Extra Deck',
      cond: (g, c, ctx, p) => g.field(p).length === 0,
      cost: discardSelfCost,
      resolve: function* (g, c, L) { g.turnEffects.push({ kind: 'osp05', p: L.p, left: 3, turn: g.turnCount, code: c.code }); g.log('Per questo turno ' + g.pn(L.p) + ' pesca 1 carta ogni volta che l\'avversario evoca specialmente dal Deck o dall\'Extra Deck (massimo 3).'); }
    }]
  },
  // Spill di Spritz
  'S06': {
    effects: [{
      id: 'a', type: 'activate', range: ['hand', 'st'],
      cond: (g, c, ctx, p) => oppEffMons(g, p).length > 0 && [...g.P[p].hand, ...g.field(p)].some(x => x !== c),
      cost: function* (g, c, L) {
        const p = L.p, max = Math.min(2, oppEffMons(g, p).length);
        const pool = [...g.P[p].hand, ...g.field(p)].filter(x => x !== c);
        const sel = yield* g.select(p, pool, 1, max, 'Manda al Cimitero fino a ' + max + ' carte (500 LP ciascuna)', { forceAsk: true });
        L.data.n = sel.length; L.data.types = new Set(sel.map(x => origType(g, x)));
        g.sendToGY(sel, p, L, 'cost');
        g.payLP(p, 500 * sel.length);
        L.noResp = (g2, c2) => L.data.types.has(origType(g2, c2));
        g.log('In risposta, ' + g.pn(1 - p) + ' non può attivare ' + [...L.data.types].map(t => ({ monster: 'Mostri', spell: 'Magie', trap: 'Trappole' }[t])).join(' o ') + '.');
      },
      resolve: function* (g, c, L) {
        const cands = oppEffMons(g, L.p).filter(m => g.affects(L, m)); if (!cands.length) return;
        const n = Math.min(L.data.n, cands.length);
        const t = yield* g.select(L.p, cands, n, n, 'Scegli ' + n + ' mostri Effetto avversari: ATK dimezzato ed effetti annullati', { forceAsk: true });
        for (const m of t) { m.halfTurn = g.turnCount; g.negateMonster(m, L, false); }
        if (t.length) g.log('ATK dimezzato fino alla fine del turno: ' + t.map(m => g.q(m)).join(', ') + '.');
      }
    }]
  },
  // Visualizzato e Non Risposto
  'S07': {
    effects: [{
      id: 'a', type: 'activate', range: ['hand', 'st'], opt: 'name',
      fromHand: (g, c, p) => g.field(p).length === 0,
      cond: (g, c, ctx, p) => g.targetables(p, oppEffMons(g, p)).length > 0,
      target: function* (g, c, L) {
        if (L.fromLoc === 'hand') { g.lock(L.p, 'noTrap'); g.log('Per il resto del turno ' + g.pn(L.p) + ' non può attivare altre Trappole.'); }
        yield* g.pickTargets(L, L.p, oppEffMons(g, L.p), 1, 1, 'Scegli il mostro Effetto da annullare');
      },
      resolve: function* (g, c, L) { const t = L.targets[0]; if (g.stillTarget(L, t) && t.faceup) g.negateMonster(t, L, false); }
    }]
  },
  // Messaggio Eliminato
  'S08': {
    effects: [{
      id: 'a', type: 'activate', range: ['hand', 'st'], opt: 'name',
      cond: (g, c, ctx, p) => g.monsters(1 - p).length > g.monsters(p).length && g.P[1 - p].gy.some(x => isMon(g, x)),
      target: function* (g, c, L) { yield* g.pickTargets(L, L.p, g.P[1 - L.p].gy.filter(x => isMon(g, x)), 1, 1, 'Scegli il mostro nel Cimitero avversario da bandire'); },
      resolve: function* (g, c, L) {
        const t = L.targets[0]; if (!t || t.loc !== 'gy') return;
        if (g.banish([t], L.p, L).length) {
          (g.nameNeg[g.turnCount] = g.nameNeg[g.turnCount] || []).push(t.code);
          g.log('Fino alla fine del turno gli effetti attivati dei mostri «' + g.name(t) + '» sono annullati.');
        }
      }
    }]
  },
  // Spoiler Non Richiesto
  'S09': {
    effects: [{
      id: 'a', type: 'quick', range: ['hand'], opt: 'name', label: 'Manda al Cimitero: annulla un mostro Effetto',
      cond: (g, c, ctx, p) => oppTurnMain(g, p) && g.ssThisTurn(1 - p) >= 2 && g.targetables(p, oppEffMons(g, p)).length > 0,
      cost: sendSelfCost,
      target: function* (g, c, L) { yield* g.pickTargets(L, L.p, oppEffMons(g, L.p), 1, 1, 'Scegli il mostro Effetto da annullare'); },
      resolve: function* (g, c, L) { const t = L.targets[0]; if (g.stillTarget(L, t) && t.faceup) g.negateMonster(t, L, false); }
    }]
  },
  // Sondaggio nella Chat
  'S10': {
    effects: [{
      id: 'a', type: 'activate', range: ['hand', 'st'], opt: 'name',
      cond: (g, c, ctx, p) => g.tp === p && !!g.oppMonEff[g.turnCount],
      target: function* (g, c, L) {
        const labels = ['Pesca 1 carta'], acts = ['d'];
        if (g.monsters(1 - L.p).length && g.P[L.p].m.some(x => !x)) { labels.push('Prendi il controllo di 1 mostro avversario fino all\'End Phase'); acts.push('c'); }
        if (g.P[1 - L.p].hand.length) { labels.push('Rimescola nel Deck 1 carta a caso della mano avversaria'); acts.push('h'); }
        L.data.act = acts[yield* g.option(L.p, 'Sondaggio nella Chat: quale opzione vince? (vince sempre «boh»)', labels, { forceAsk: true })];
        g.log('Il sondaggio dice: ' + labels[acts.indexOf(L.data.act)] + '.');
      },
      resolve: function* (g, c, L) {
        const p = L.p;
        if (L.data.act === 'd') g.draw(p, 1);
        else if (L.data.act === 'c') {
          const t = yield* g.selectOne(p, g.monsters(1 - p), 'Scegli il mostro di cui prendi il controllo', { forceAsk: true });
          if (t && (yield* g.takeControl(t, p, L))) t.noAtkTurn = g.turnCount;
        } else if (L.data.act === 'h') {
          const H = g.P[1 - p].hand; if (!H.length) return;
          g.shuffleIntoDeck([H[g.rand(H.length)]], p, L);
        }
      }
    }]
  },
  // La Colletta
  'S11': {
    effects: [{
      id: 'a', type: 'activate', range: ['hand', 'st'], opt: 'name',
      cond: (g, c, ctx, p) => g.P[p].extra.length >= 6 && g.P[p].deck.length > 0,
      cost: function* (g, c, L) {
        const sel = yield* g.select(L.p, g.P[L.p].extra, 6, 6, 'Bandisci coperte 6 carte del tuo Extra Deck', { forceAsk: true });
        g.banish(sel, L.p, L, { reason: 'cost', facedown: true });
      },
      resolve: function* (g, c, L) {
        const P = g.P[L.p], top = P.deck.slice(-3).reverse();
        if (!top.length) return;
        g.revealCards(L.p, top, 'rivelate dalla cima del Deck'); g.log(g.pn(L.p) + ' rivela ' + top.map(x => g.q(x)).join(', ') + '.');
        const pick = yield* g.selectOne(L.p, top, 'Aggiungi 1 carta alla mano', { forceAsk: true });
        g.addToHand([pick], L.p, L);
        let rest = top.filter(x => x !== pick && x.loc === 'deck');
        if (rest.length === 2) {
          const first = yield* g.selectOne(L.p, rest, 'Quale carta va più in fondo al Deck?', { forceAsk: true });
          rest = [first, rest.find(x => x !== first)];
        }
        for (const x of rest) { const i = P.deck.indexOf(x); if (i >= 0) { P.deck.splice(i, 1); P.deck.unshift(x); } }
        if (rest.length) g.log(rest.length + (rest.length === 1 ? ' carta va' : ' carte vanno') + ' in fondo al Deck.');
      }
    }]
  },
  // Salta la Corrente
  'S12': {
    effects: [{
      id: 'a', type: 'activate', range: ['hand', 'st'],
      cond: (g) => g.allMonsters().some(m => m.faceup),
      cost: function* (g, c, L) { L.noResp = (g2, c2, e2) => g2.isMonsterCard(c2) && e2.type !== 'activate'; },
      resolve: function* (g, c, L) {
        for (const m of g.allMonsters()) if (m.faceup) g.negateMonster(m, L, false);
        g.noDmg = { turn: g.turnCount, p: 1 - L.p };
        g.log('Blackout! Per il resto del turno ' + g.pn(1 - L.p) + ' non subisce danni.');
      }
    }]
  },
  // Temporale su Bologna
  'S13': {
    effects: [{
      id: 'a', type: 'activate', range: ['hand', 'st'],
      cond: (g, c, ctx, p) => g.field(p).filter(x => x !== c).length === 0 && g.field(1 - p).length >= 3,
      target: function* (g, c, L) {
        L.data.act = yield* g.option(L.p, 'Temporale su Bologna: cosa distruggi?', ['Tutti i mostri in Posizione di Attacco dell\'avversario', 'Tutte le Magie e Trappole dell\'avversario'], { forceAsk: true });
        g.lock(L.p, 'noDirect');
      },
      resolve: function* (g, c, L) {
        const o = 1 - L.p;
        const t = L.data.act === 0 ? g.monsters(o).filter(m => m.pos === 'atk') : g.st(o);
        if (t.length) g.destroy(t, L.p, L);
        g.log('Per il resto del turno i mostri di ' + g.pn(L.p) + ' non possono attaccare direttamente.');
      }
    }]
  },
  // L'Imbucato alla Festa
  'S14': {
    link: { min: 2, max: 2, filter: (g, m) => !g.isType(m, 'Link') },
    oncePerTurnSummon: true,
    effects: [{
      id: 'q', type: 'quick', label: 'Evoca tramite Link usando anche questa carta',
      cond: (g, c, ctx, p) => oppTurnMain(g, p) && imbucatoOpts(g, c, p).length > 0,
      resolve: function* (g, c, L) {
        const opts = imbucatoOpts(g, c, L.p); if (!opts.length) return;
        const i = opts.length === 1 ? 0 : yield* g.option(L.p, 'Quale mostro Link evochi?', opts.map(o => g.name(o.x)), { cards: opts.map(o => o.x) });
        yield* g.extraSummon(L.p, opts[i].x, opts[i].sets);
      }
    }]
  },
  // Il Cavaliere della Movida
  'S15': {
    link: { min: 2, max: 2, filter: (g, m) => g.isEffectMon(m) },
    effects: [
      {
        id: 'b', type: 'trigger', opt: 'name', label: 'Bandisci 1 carta da un Cimitero',
        event: (g, c, ev) => ev.type === 'spsummon' && ev.cards.includes(c) && c.sumType === 'link' && (c.matInfo || []).some(m => m.ext),
        cond: (g) => g.P[0].gy.length + g.P[1].gy.length > 0,
        target: function* (g, c, L) { yield* g.pickTargets(L, L.p, [...g.P[0].gy, ...g.P[1].gy], 1, 1, 'Scegli la carta da bandire da un Cimitero'); },
        resolve: function* (g, c, L) { const t = L.targets[0]; if (t && t.loc === 'gy') g.banish([t], L.p, L); }
      },
      {
        id: 'q', type: 'quick', opt: 'name', label: 'Bandisci 2 mostri fino all\'End Phase',
        cond: (g, c, ctx, p) => g.tp !== p && oppAct(ctx, p) && ctx.link.monster && g.targetables(p, g.faceupMonsters(p)).length > 0 && g.targetables(p, g.allMonsters().filter(m => m.faceup)).length >= 2,
        target: function* (g, c, L) {
          const mine = yield* g.pickTargets(L, L.p, g.faceupMonsters(L.p), 1, 1, 'Scegli un mostro che controlli');
          yield* g.pickTargets(L, L.p, g.allMonsters().filter(m => m.faceup && !mine.includes(m)), 1, 1, 'Scegli l\'altro mostro da bandire');
        },
        resolve: function* (g, c, L) {
          const t = L.targets.filter(x => g.stillTarget(L, x));
          if (t.length) g.banish(t, L.p, L, { temp: 'end' });
        }
      }
    ]
  },
  // Parola Proibita (Magia Rapida): blocca 1 mostro scoperto fino a fine turno
  'S16': {
    effects: [{
      id: 'a', type: 'activate', range: ['hand', 'st'], opt: 'name',
      cond: (g, c, ctx, p) => g.inMain() && g.targetables(p, g.allMonsters().filter(m => m.faceup)).length > 0,
      target: function* (g, c, L) {
        yield* g.pickTargets(L, L.p, g.allMonsters().filter(m => m.faceup), 1, 1, 'Parola Proibita: scegli come bersaglio 1 mostro scoperto');
        L.noResp = (g2, c2) => g2.isMonsterCard(c2) && !(c2.loc === 's' || c2.loc === 'f');
        g.log('In risposta non si possono attivare effetti di mostri.');
      },
      resolve: function* (g, c, L) {
        const t = L.targets[0]; if (!t || !g.stillTarget(L, t) || !t.faceup || !g.affects(L, t)) return;
        g.negateMonster(t, L, false);
        t.ppTurn = g.turnCount;
        g.log('Fino alla fine del turno ' + g.q(t) + ' non può attaccare, non può essere distrutto né usato come Tributo o materiale.');
      }
    }]
  },
};
function imbucatoOpts(g, c, p) {
  const out = [];
  for (const x of g.P[p].extra) {
    if (!g.isType(x, 'Link') || (g.data(x).level || 0) > 2 || !g.canSS(p, x, { noZoneCheck: true })) continue;
    const s = g.script(x); if (s.summonCond && !s.summonCond(g, x, p)) continue;
    if (s.oncePerTurnSummon && g.onceSummon[p + ':' + x.code] === g.turnCount) continue;
    const sets = g.extraMaterialSets(p, x).filter(set => set.includes(c));
    if (sets.length) out.push({ x, sets });
  }
  return out;
}
Object.assign(SCRIPTS, STAPLE);
for (const [k, tags] of Object.entries(TAGS)) {
  const [code, id] = k.split(':');
  const e = (SCRIPTS[code] && SCRIPTS[code].effects || []).find(x => x.id === id);
  if (e) e.tags = tags; else throw new Error('Tag su effetto inesistente: ' + k);
}
