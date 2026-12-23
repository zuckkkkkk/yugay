// Lezioni del tutorial. Ogni lezione prepara una partita (setup), dice cosa fa il fantoccio (bot)
// e guida il giocatore con dei passi: "say" = spiegazione con Avanti, "goal" = obiettivo da completare.
// only = le uniche mosse permesse in quel passo; hl = carte/punti da illuminare; until = quando il passo è fatto.
// solution = la strada giusta, usata dai test automatici (strumenti/tutorial-test.mjs).

const onField = (d, p, code) => [...d.P[p].m, ...d.emz].some(c => c && c.code === code && c.ctrl === p && c.faceup);
const fieldCard = (d, p, code) => [...d.P[p].m, ...d.emz].find(c => c && c.code === code && c.ctrl === p);
const monCount = (d, p) => [...d.P[p].m, ...d.emz].filter(c => c && c.ctrl === p).length;
const inGY = (d, p, code) => d.P[p].gy.some(c => c.code === code);
const inBan = (d, p, code) => d.P[p].ban.some(c => c.code === code);
const calm = d => d.chain.length === 0 && !(d.pending && ['trigger', 'select', 'setpick', 'zone', 'option'].includes(d.pending.type));
const any = (...ms) => (o, d) => ms.some(m => matchOne(o, d, m));
function matchOne(o, d, m) {
  if (m.k && o.k !== m.k) return false;
  if (m.ph && o.ph !== m.ph) return false;
  if (m.label && !m.label.test(o.label || '')) return false;
  if (m.card && (!o.uid || d.cards[o.uid].code !== m.card)) return false;
  return true;
}
const ns = card => ({ k: 'ns', card });
const act = card => ({ k: 'act', card });
const xs = card => ({ k: 'xs', card });
const phase = ph => ({ k: 'phase', ph });

export const LEVELS = [
  { id: 'base', name: 'Base', about: 'Le regole che servono per fare il primo duello.' },
  { id: 'medio', name: 'Intermedio', about: 'Come funzionano gli effetti, le catene e le interazioni.' },
  { id: 'avanzato', name: 'Avanzato', about: 'Le evocazioni dall\'Extra Deck, una combo vera e l\'esame finale.' },
];

export const LESSONS = [
  // ================= BASE =================
  {
    id: 'campo', level: 'base', title: 'Il campo e le carte',
    intro: 'Prima di giocare, vediamo dove stanno le carte durante un duello e come si legge una carta.',
    setup(d, H) {
      H.hand(0, ['22', '03', '07']); H.mon(0, '15', 'atk', true, 3); H.gy(0, ['23']); H.ban(0, ['09']);
      H.mon(1, '28', 'def', true, 2); H.st(1, '01', false, 1);
    },
    steps: [
      { say: 'Questo è il campo. In basso c\'è la tua metà, in alto quella dell\'avversario (il Fantoccio). Ognuno parte con 8000 LP (Life Points): chi arriva a 0 perde.' },
      { say: 'La riga più vicina al centro è quella dei MOSTRI (5 zone). Sotto c\'è la riga delle MAGIE e TRAPPOLE (5 zone). A sinistra della riga dei mostri c\'è la Zona TERRENO, per le Magie Terreno.' },
      { say: 'Le due zone al centro del campo sono le ZONE MOSTRI EXTRA: lì vanno i mostri che arrivano dall\'Extra Deck (Link, ma anche Fusione, Synchro e Xyz se non hai zone puntate libere). Ognuno ne può usare una.' },
      { say: 'A destra hai il DECK (da cui peschi), il CIMITERO (dove finiscono le carte usate o distrutte) e le carte BANDITE (fuori dal gioco, ma alcune carte le recuperano). A sinistra c\'è l\'EXTRA DECK con i mostri Fusione, Synchro, Xyz e Link.' },
      { goal: 'Tocca una carta per leggerla', hint: 'Tocca una carta qualsiasi, per esempio «Fede» sul campo: a destra (o in un riquadro sul telefono) vedi nome, Attributo, Livello, Tipo, testo e ATK/DEF.', hl: ['15'], only: () => false, ui: true, until: (d, g) => g.ui.has('detail') },
      { say: 'Come si legge una carta: in alto il NOME e l\'ATTRIBUTO (LUCE, OSCURITÀ, ACQUA...). Le stelle sono il LIVELLO. Tra parentesi quadre il TIPO (Guerriero, Macchina...) ed eventualmente Effetto, Tuner, Fusione... Poi il testo, e in fondo ATK (attacco) e DEF (difesa).' },
      { goal: 'Guarda il tuo Extra Deck', hint: 'Tocca l\'Extra Deck (in basso a sinistra) e premi "Guarda".', hl: ['extra'], only: () => false, ui: true, until: (d, g) => g.ui.has('extra') },
      { goal: 'Guarda il tuo Cimitero', hint: 'Tocca il Cimitero (a destra della riga dei mostri): dentro c\'è «Lombu».', hl: ['gy'], only: () => false, ui: true, until: (d, g) => g.ui.has('gy') },
      { goal: 'Evoca normalmente «Jacopo»', hint: 'Tocca «Jacopo» nella tua mano, premi "Evoca" e scegli una zona mostri libera.', hl: ['22'], only: any(ns('22'), { card: '11' }), until: d => onField(d, 0, '22') },
      { say: 'Ottimo! Hai messo il tuo primo mostro sul campo. Nelle prossime lezioni vediamo le fasi del turno e i modi per evocare.' },
    ],
    solution: [{ ui: 'detail' }, { ui: 'extra' }, { ui: 'gy' }, { opt: ns('22') }],
  },
  {
    id: 'fasi', level: 'base', title: 'Le fasi del turno',
    intro: 'Ogni turno è diviso in fasi, sempre nello stesso ordine. Giochiamo un turno completo.',
    turn: 2, phase: 'draw',
    setup(d, H) { H.hand(0, ['13', '06']); H.top(0, ['23']); },
    steps: [
      { say: 'DRAW PHASE: all\'inizio del turno peschi 1 carta (chi inizia il duello non pesca nel suo primo turno). Hai appena pescato «Lombu».', hl: ['23'] },
      { say: 'STANDBY PHASE: una fase breve dove si attivano alcuni effetti ("durante la Standby Phase..."). Poi arriva la MAIN PHASE 1, dove fai quasi tutto: evocare mostri, attivare Magie, posizionare Trappole.' },
      { goal: 'Evoca normalmente «Lombu»', hint: 'Tocca «Lombu» e premi "Evoca". Il suo effetto ti farà mandare un mostro dal Deck al Cimitero: scegline uno qualsiasi.', hl: ['23'], only: ns('23'), until: d => onField(d, 0, '23') && calm(d) },
      { say: 'Ora passiamo alla BATTLE PHASE, dove i mostri in Posizione di Attacco possono attaccare. Il pulsante rotondo in basso a destra mostra turno e fase: toccalo per cambiare fase.' },
      { goal: 'Vai alla Battle Phase', hint: 'Tocca il pulsante rotondo della fase e scegli "Battle Phase".', hl: ['phase'], only: phase('battle'), until: d => d.phase === 'battle' },
      { goal: 'Attacca direttamente con «Lombu»', hint: 'L\'avversario non ha mostri: tocca «Lombu», premi "Attacca" e scegli l\'attacco diretto.', hl: ['23'], only: { k: 'atk' }, until: d => d.P[1].lp < 8000 },
      { say: 'Colpito! Hai tolto 1700 LP. Dopo la Battle Phase c\'è la MAIN PHASE 2: è uguale alla Main Phase 1, utile per evocare o posizionare carte dopo aver attaccato.' },
      { goal: 'Vai alla Main Phase 2', hint: 'Tocca il pulsante della fase e scegli "Main Phase 2".', hl: ['phase'], only: phase('main2'), until: d => d.phase === 'main2' },
      { goal: 'Finisci il turno', hint: 'Tocca il pulsante della fase e scegli "End Turn". Nella END PHASE finiscono gli effetti "fino alla fine del turno".', hl: ['phase'], only: phase('end'), until: d => d.tp === 1 },
      { goal: 'Aspetta il turno del Fantoccio', hint: 'Ora gioca l\'avversario, con le stesse fasi. Se ti chiede se vuoi rispondere, premi "Annulla" (non fai niente).', until: d => d.tp === 0 && d.turnCount >= 3 },
      { say: 'Riassunto: Draw Phase → Standby Phase → Main Phase 1 → Battle Phase → Main Phase 2 → End Phase. Poi tocca all\'altro giocatore.' },
    ],
    solution: [{ opt: ns('23') }, { opt: phase('battle') }, { opt: { k: 'atk' } }, { opt: phase('main2') }, { opt: phase('end') }],
  },
  {
    id: 'evocazioni', level: 'base', title: 'Evocazione Normale e Speciale',
    intro: 'Ci sono due grandi modi di mettere un mostro sul campo: l\'Evocazione Normale (una sola per turno) e l\'Evocazione Speciale (quante ne vuoi, se un effetto o una regola te lo permette).',
    setup(d, H) { H.hand(0, ['22', '23', '15']); },
    steps: [
      { say: 'EVOCAZIONE NORMALE: prendi un mostro dalla mano e lo metti sul campo. Puoi farla UNA sola volta per turno. Anche "Posiziona coperto" (mostro a faccia in giù) usa la tua Evocazione Normale.' },
      { goal: 'Evoca normalmente «Jacopo»', hint: 'Tocca «Jacopo» e premi "Evoca".', hl: ['22'], only: ns('22'), until: d => onField(d, 0, '22') },
      { say: '«Jacopo» ha aggiunto «Catta» alla tua mano. Il testo di «Catta» dice che può Evocarsi Specialmente da sola. Le Evocazioni Speciali sono ILLIMITATE: puoi farne quante ne permettono le tue carte.', hl: ['11'] },
      { goal: 'Evoca specialmente «Catta»', hint: 'Accetta l\'effetto di «Catta»: si evoca in Posizione di Difesa.', hl: ['11'], only: { card: '11' }, noPass: true, until: d => onField(d, 0, '11') },
      { goal: 'Evoca specialmente «Lombu» dalla mano', hint: '«Lombu» si può Evocare Specialmente dalla mano se controlli una carta Teletubbylandia!. Tocca «Lombu» e premi "Speciale". Poi manda un mostro dal Deck al Cimitero.', hl: ['23'], only: { k: 'ss', card: '23' }, until: d => onField(d, 0, '23') && calm(d) },
      { say: 'Hai fatto 1 Evocazione Normale e 2 Speciali. Prova a toccare «Fede»: non c\'è più il pulsante "Evoca", perché la Normale di questo turno l\'hai già usata.', hl: ['15'] },
      { say: 'Ricorda: Normale = una per turno, dalla mano. Speciale = illimitate, ma solo quando un effetto o una regola le permette (anche le evocazioni dall\'Extra Deck sono Speciali).' },
    ],
    solution: [{ opt: ns('22') }, { opt: { card: '11' } }, { opt: { k: 'ss', card: '23' } }],
  },
  {
    id: 'tributi', level: 'base', title: 'Tributi e posizioni',
    intro: 'I mostri di Livello alto vogliono dei Tributi. E ogni mostro può stare in attacco, in difesa o coperto.',
    turn: 2,
    setup(d, H) { H.hand(0, ['09']); H.mon(0, '28', 'atk', true, 0); H.mon(0, '13', 'def', true, 1); H.mon(0, '22', 'def', false, 3); },
    steps: [
      { say: 'Livello 1-4: Evocazione Normale senza Tributi. Livello 5-6: devi offrire 1 TRIBUTO (mandi al Cimitero un tuo mostro). Livello 7 o più: 2 Tributi. Anche l\'Evocazione Tributo è la tua Evocazione Normale del turno.' },
      { goal: 'Evoca «Asche» (Livello 6) offrendo 1 Tributo', hint: 'Tocca «Asche», premi "Evoca (tributi)", scegli «Parme» come Tributo e poi la zona.', hl: ['09'], only: ns('09'), until: d => onField(d, 0, '09') },
      { say: 'POSIZIONI: in Attacco il mostro è verticale e può attaccare. In Difesa è orizzontale e usa la DEF. "Posiziona coperto" lo mette in difesa a faccia in giù: l\'avversario non sa cos\'è.' },
      { goal: 'Metti «Cesco» in Posizione di Attacco', hint: 'Una volta per turno puoi cambiare posizione a un mostro (non nel turno in cui è stato evocato). Tocca «Cesco» e premi "Posizione".', hl: ['13'], only: { k: 'pos', card: '13' }, until: d => { const c = fieldCard(d, 0, '13'); return c && c.pos === 'atk'; } },
      { goal: 'Scopri il mostro coperto', hint: 'Un mostro coperto da un turno precedente si può scoprire con l\'Evocazione per Scoperta (Flip): non usa la tua Evocazione Normale. Tocca la carta coperta e premi "Scopri".', hl: ['22'], only: { k: 'flip', card: '22' }, until: d => onField(d, 0, '22') },
      { say: 'Era «Jacopo»! Riassunto: Livello 5-6 = 1 Tributo, 7+ = 2 Tributi; cambio di posizione 1 volta per turno per mostro; Flip = scopri un mostro coperto senza usare la Normale.' },
    ],
    solution: [{ opt: ns('09') }, { set: ['28'] }, { opt: { k: 'pos', card: '13' } }, { opt: { k: 'flip', card: '22' } }],
  },
  {
    id: 'battaglia', level: 'base', title: 'La battaglia',
    intro: 'Come si attacca, come si calcolano i danni e quando si colpisce direttamente l\'avversario.',
    turn: 2, lp: [8000, 4000],
    setup(d, H) { H.mon(0, '09', 'atk', true, 1); H.mon(0, '15', 'atk', true, 2); H.mon(0, '22', 'atk', true, 3); H.mon(1, '23', 'atk', true, 1); H.mon(1, '25', 'def', true, 3); },
    steps: [
      { say: 'Nella Battle Phase ogni tuo mostro in Attacco può attaccare una volta. Chi inizia il duello non può attaccare nel suo primo turno.' },
      { say: 'ATTACCO contro ATTACCO: vince l\'ATK più alto, il perdente è distrutto e il suo giocatore perde la differenza in LP. ATTACCO contro DIFESA: se l\'ATK supera la DEF il mostro in difesa è distrutto, ma nessuno perde LP; se la DEF è più alta, perde LP chi attacca.' },
      { goal: 'Vai alla Battle Phase', hl: ['phase'], hint: 'Tocca il pulsante rotondo della fase.', only: phase('battle'), until: d => d.phase === 'battle' },
      { goal: 'Attacca «Lombu» con «Asche»', hint: 'Tocca «Asche» (2400 ATK), premi "Attacca" e scegli «Lombu» (1700 ATK): l\'avversario perde 700 LP.', hl: ['09'], only: { k: 'atk', card: '09' }, until: d => !onField(d, 1, '23') },
      { goal: 'Attacca «Mirco» in difesa con «Fede»', hint: '«Mirco» ha solo 300 DEF: «Fede» (1800 ATK) lo distrugge, ma i LP non cambiano.', hl: ['15'], only: { k: 'atk', card: '15' }, until: d => !onField(d, 1, '25') },
      { say: 'Il DAMAGE STEP è il momento in cui si calcolano i danni: lì si possono attivare solo pochissime carte. Ora l\'avversario non ha più mostri...' },
      { goal: 'Attacca direttamente con «Jacopo»', hint: 'Se l\'avversario non ha mostri, puoi attaccare direttamente i suoi LP.', hl: ['22'], only: { k: 'atk', card: '22' }, until: d => d.P[1].lp <= 1400 },
      { say: 'Attacco diretto: l\'avversario perde LP pari all\'ATK del mostro. Così si vincono i duelli!' },
    ],
    solution: [{ opt: phase('battle') }, { opt: { k: 'atk', card: '09' } }, { pick: ['23'] }, { opt: { k: 'atk', card: '15' } }, { opt: { k: 'atk', card: '22' } }],
  },
  {
    id: 'magie', level: 'base', title: 'Le Magie',
    intro: 'Le Magie sono carte verdi. Ce ne sono di diversi tipi, ognuno con le sue regole.',
    setup(d, H) { H.hand(0, ['03', '12', '30', '06']); H.mon(0, '22', 'atk', true, 2); H.hand(1, ['15']); },
    bot: { idle: [ns('15')] },
    steps: [
      { say: 'Tipi di Magia: NORMALE (si usa e va al Cimitero), RAPIDA (simbolo ⚡: si può usare anche nel turno dell\'avversario, se è coperta), CONTINUA (∞: resta sul campo), TERRENO (va nella zona Terreno), EQUIPAGGIAMENTO (si attacca a un mostro: per ora non ne abbiamo) e RITUALE (coming soon).' },
      { goal: 'Attiva la Magia Normale «La Chat del Gruppo»', hint: 'Tocca la carta e premi "Attiva": aggiungi alla mano «Mirco» o la «Zona Demilitarizzata».', hl: ['03'], only: act('03'), until: d => inGY(d, 0, '03') && calm(d) },
      { say: 'La Magia Normale ha fatto il suo effetto ed è andata al Cimitero. Le Magie si attivano nella tua Main Phase (tranne le Rapide).' },
      { goal: 'Attiva la Magia Terreno «Zona Demilitarizzata»', hint: 'Va nella zona Terreno, a sinistra. Quando si attiva puoi aggiungere un mostro Teletubbylandia! alla mano.', hl: ['12'], only: act('12'), until: d => d.P[0].f && d.P[0].f.code === '12' && d.P[0].f.faceup && calm(d) },
      { goal: 'Attiva la Magia Continua «Ripartitore Nuovo»', hint: 'Le Continue restano sul campo e il loro effetto dura finché sono scoperte.', hl: ['30'], only: act('30'), until: d => d.P[0].s.some(c => c && c.code === '30' && c.faceup) && calm(d) },
      { say: 'Le Magie RAPIDE sono speciali: dalla mano le attivi solo nel tuo turno, ma se le POSIZIONI coperte le puoi attivare anche nel turno dell\'avversario (non nel turno in cui le hai posizionate).' },
      { goal: 'Posiziona coperta «Si Esce Stasera?»', hint: 'Tocca la carta e premi "Posiziona", poi scegli la zona.', hl: ['06'], only: { k: 'setst', card: '06' }, until: d => d.P[0].s.some(c => c && c.code === '06' && !c.faceup) },
      { goal: 'Finisci il turno', hint: 'Tocca il pulsante della fase e scegli "End Turn".', hl: ['phase'], only: phase('end'), until: d => d.tp === 1 },
      { goal: 'Attiva «Si Esce Stasera?» nel turno del Fantoccio', hint: 'Quando il Fantoccio evoca «Fede», ti chiede se vuoi rispondere: attiva la tua Rapida coperta ed evoca un mostro dal Deck.', hl: ['06'], only: act('06'), until: d => d.P[0].gy.some(c => c.code === '06') && calm(d) },
      { say: 'Perfetto! Hai usato una Magia nel turno dell\'avversario. Riassunto: Normale e Terreno/Continua solo nel tuo turno; Rapida anche nel turno avversario se coperta.' },
    ],
    solution: [{ opt: act('03') }, { opt: act('12') }, { opt: act('30') }, { opt: { k: 'setst', card: '06' } }, { opt: phase('end') }, { opt: act('06') }],
  },
  {
    id: 'trappole', level: 'base', title: 'Le Trappole',
    intro: 'Le Trappole sono carte viola: si posizionano coperte e si attivano a sorpresa, anche nel turno dell\'avversario.',
    setup(d, H) { H.hand(0, ['01', '07', '05']); H.mon(0, '22', 'atk', true, 2); H.hand(1, ['03', '15']); },
    bot: { idle: [act('03'), ns('15')] },
    steps: [
      { say: 'Una Trappola va prima POSIZIONATA coperta. Si può attivare dal turno successivo, anche in quello dell\'avversario (alcune carte dicono che si possono attivare subito). Tipi: NORMALE (si usa e va al Cimitero), CONTINUA (resta sul campo) e CONTRO-TRAPPOLA (per ora non ne abbiamo).' },
      { goal: 'Posiziona le tue 3 Trappole', hint: 'Tocca ogni Trappola in mano e premi "Posiziona".', hl: ['01', '07', '05'], only: { k: 'setst' }, until: d => d.P[0].s.filter(c => c && !c.faceup).length >= 3 },
      { goal: 'Finisci il turno', hl: ['phase'], hint: 'Tocca il pulsante della fase e scegli "End Turn".', only: phase('end'), until: d => d.tp === 1 },
      { goal: 'Attiva la Trappola Continua «Screenshot!»', hint: 'All\'inizio del turno del Fantoccio ti chiede se vuoi attivare qualcosa: attiva «Screenshot!». Resterà scoperta sul campo.', hl: ['05'], only: act('05'), until: d => d.P[0].s.some(c => c && c.code === '05' && c.faceup) && calm(d) },
      { goal: 'Rispondi con «Bestemmia in Chat»', hint: 'Il Fantoccio attiva «La Chat del Gruppo»: rispondi con «Bestemmia in Chat» per annullarla.', hl: ['01'], only: act('01'), until: d => inGY(d, 1, '03') && inGY(d, 0, '01') && calm(d) },
      { goal: 'Usa «Screenshot!» sul mostro evocato', hint: 'Il Fantoccio evoca «Fede»: «Screenshot!» può annullare i suoi effetti. Accetta e sceglilo come bersaglio.', hl: ['05'], only: { card: '05' }, until: d => d.logs.slice(-60).some(l => /Effetti di «Teletubbylandia! Fede/.test(l.t)) },
      { goal: 'Bandisci «Fede» con «Spedito al Gulag»', hint: 'Alla prossima occasione attiva «Spedito al Gulag»: scegli il tuo «Jacopo» (1900 ATK) e «Fede» (1800 ATK) e bandisci «Fede».', hl: ['07'], only: act('07'), until: d => inBan(d, 1, '15') },
      { say: 'Ottimo! Hai visto una Trappola Continua (Screenshot!) e due Normali. Le Trappole sono la tua difesa nel turno avversario.' },
    ],
    solution: [{ opt: { k: 'setst' }, n: 3 }, { opt: phase('end') }, { opt: act('05') }, { opt: act('01') }, { opt: { card: '05' } }, { opt: act('07') }, { pick: ['22'] }, { pick: ['15'] }],
  },

  // ================= INTERMEDIO =================
  {
    id: 'effetti', level: 'medio', title: 'I tipi di effetto',
    intro: 'Non tutti gli effetti si usano allo stesso modo: alcuni li attivi tu quando vuoi, altri partono da soli, altri sono sempre attivi.',
    turn: 2,
    setup(d, H) {
      H.hand(0, ['15']); const m = H.mon(0, '04', 'atk', true, 1); H.ov(m, ['22', '23']);
      H.mon(0, '22', 'atk', true, 2); H.mon(0, '11', 'def', true, 3); H.st(0, '30', true, 2); H.mon(1, '23', 'atk', true, 2);
    },
    steps: [
      { say: 'Ci sono 4 tipi di effetto dei mostri: di AVVIO (li attivi tu nella tua Main Phase), di INNESCO (partono quando succede qualcosa, es. "Se questa carta viene evocata..."), RAPIDI (si possono attivare in qualsiasi momento, anche nel turno avversario) e CONTINUI (sempre attivi, non si attivano).' },
      { goal: 'Usa l\'effetto di AVVIO di «MPSH S.r.l.»', hint: 'Tocca «MPSH S.r.l.» e premi l\'effetto: stacchi un materiale e aggiungi una carta Teletubbylandia! alla mano.', hl: ['04'], only: act('04'), until: d => { const c = fieldCard(d, 0, '04'); return c && c.ov.length === 1 && calm(d); } },
      { goal: 'Evoca normalmente «Fede»', hint: 'Il suo effetto di INNESCO parte da solo quando viene evocato.', hl: ['15'], only: ns('15'), until: d => onField(d, 0, '15') && calm(d) },
      { say: 'Hai visto? Non hai dovuto premere niente: «Fede» ha cercato una carta appena evocato. Questo è un effetto di Innesco.' },
      { goal: 'Usa l\'effetto RAPIDO di «Jacopo»', hint: 'Scegli come bersagli il tuo «Catta» e «Lombu» dell\'avversario: li distruggi entrambi. Gli effetti Rapidi si possono usare anche nel turno avversario.', hl: ['22'], only: act('22'), until: d => inGY(d, 0, '11') && calm(d) },
      { say: '«Catta» distrutto ha fatto partire il suo effetto di Innesco ("non è più tranquillo"). Infine «Ripartitore Nuovo» sul campo ha un effetto CONTINUO: i tuoi mostri Extra non possono essere bersagliati, senza attivare niente.' },
    ],
    solution: [{ opt: act('04') }, { opt: ns('15') }, { opt: act('22') }, { pick: ['11'] }, { pick: ['23'] }],
  },
  {
    id: 'costo', level: 'medio', title: 'Costo ed effetto',
    intro: 'Molte carte chiedono di pagare qualcosa per essere attivate. Il costo si paga subito e non torna indietro.',
    setup(d, H) { H.hand(0, ['S06', '28', '13']); H.mon(1, '23', 'atk', true, 2); H.mon(1, '25', 'def', true, 3); H.st(1, '01', false, 1); },
    bot: { chain: [act('01')] },
    steps: [
      { say: 'Nel testo, quello che c\'è PRIMA del punto e virgola (o "come costo") è il COSTO: lo paghi quando attivi la carta. Il resto è l\'EFFETTO, che succede alla risoluzione. Se l\'attivazione viene annullata, il costo resta pagato.' },
      { goal: 'Attiva «Spill di Spritz»', hint: 'Come costo mandi al Cimitero fino a 2 carte (una per ogni mostro con effetto dell\'avversario) e paghi 500 LP per ciascuna: scegli «Parme» e «Cesco».', hl: ['S06'], only: act('S06'), until: d => inGY(d, 0, 'S06') && calm(d) },
      { say: 'Il Fantoccio ha risposto con «Bestemmia in Chat»: la tua Magia è stata annullata e distrutta. Ma guarda i tuoi LP e il Cimitero: il COSTO l\'hai pagato lo stesso.' },
      { say: 'Lezione: prima di pagare un costo grosso pensa se l\'avversario può annullarti. E nota che «Spill di Spritz» impedisce di rispondere con lo stesso tipo di carte mandate al Cimitero: per questo il Fantoccio ha potuto usare una Trappola.' },
    ],
    solution: [{ opt: act('S06') }, { pick: ['28', '13'] }],
  },
  {
    id: 'bersagli', level: 'medio', title: 'I bersagli',
    intro: 'Alcune carte "scelgono come bersaglio", altre no. La differenza conta tantissimo.',
    turn: 2,
    setup(d, H) { H.mon(0, '17', 'atk', true, 2); H.emz(0, '33', 0); H.mon(1, '27', 'atk', true, 2); },
    steps: [
      { say: 'Se una carta dice "scegli come BERSAGLIO", sceglie la carta quando viene ATTIVATA: nel simulatore vedi il mirino rosso e una freccia. Se il bersaglio sparisce prima della risoluzione, l\'effetto non fa niente.' },
      { say: 'Le carte che NON bersagliano scelgono solo alla risoluzione (es. "distruggi fino a 2 mostri"). Alcuni mostri sono immuni a uno dei due tipi. «Mondox» dell\'avversario è immune agli effetti avversari che NON lo scelgono come bersaglio.', hl: ['27'] },
      { goal: 'Prova a distruggere «Mondox» con «Guardiani del Red»', hint: 'Usa l\'effetto Rapido di «Guardiani del Red» e scegli «Mondox»: è un effetto che non bersaglia.', hl: ['17'], only: act('17'), until: d => calm(d) && d.logs.slice(-30).some(l => /non viene distrutt/.test(l.t)) },
      { say: '«Mondox» non è stato distrutto: l\'effetto non lo bersagliava, quindi è immune.' },
      { goal: 'Prendi il controllo di «Mondox» con «Zucco, CEO Supremo»', hint: 'L\'effetto di «Zucco, CEO Supremo» SCEGLIE COME BERSAGLIO un mostro avversario: su «Mondox» funziona.', hl: ['33'], only: act('33'), until: d => { const c = d.P[0].m.find(x => x && x.code === '27'); return !!c && calm(d); } },
      { say: 'Funziona! Riassunto: "bersaglio" = scelto all\'attivazione, si vede subito e può essere evitato togliendo il bersaglio; "non bersaglio" = scelto alla risoluzione, aggira le protezioni contro i bersagli.' },
    ],
    solution: [{ opt: act('17') }, { pick: ['27'] }, { opt: act('33') }, { pick: ['27'] }],
  },
  {
    id: 'catene', level: 'medio', title: 'Catene e priorità',
    intro: 'Quando più carte si attivano una in risposta all\'altra, si forma una CATENA. Si risolve al contrario.',
    setup(d, H) { H.hand(0, ['06']); H.mon(0, '22', 'atk', true, 2); H.st(0, '01', false, 1); H.mon(1, '23', 'atk', true, 2); H.st(1, '01', false, 1); },
    bot: { chain: [act('01')] },
    steps: [
      { say: 'Il giocatore di turno ha la PRIORITÀ: può attivare per primo. Dopo ogni attivazione l\'altro giocatore può rispondere, poi di nuovo l\'altro, e così via: ogni risposta è un ANELLO della catena (1, 2, 3...).' },
      { goal: 'Attiva «Si Esce Stasera?»', hint: 'È l\'anello 1 della catena.', hl: ['06'], only: act('06'), until: d => d.chain.length >= 2 },
      { say: 'Il Fantoccio ha risposto con «Bestemmia in Chat» (anello 2) per annullare la tua Magia. Ma puoi rispondere anche tu!' },
      { goal: 'Rispondi con la tua «Bestemmia in Chat» (anello 3)', hint: 'Annulli la sua Bestemmia.', hl: ['01'], only: act('01'), noPass: true, until: d => calm(d) && d.logs.some(l => /Si risolve «Si Esce Stasera/.test(l.t)) },
      { say: 'La catena si è risolta AL CONTRARIO: prima l\'anello 3 (la tua Bestemmia annulla la sua), poi il 2 (annullato, non fa niente), infine l\'1: «Si Esce Stasera?» ha funzionato.' },
      { say: 'Regole del nostro gruppo: gli effetti Rapidi che rispondono a un\'evocazione (Cesco, Screenshot!, Aperitivo Fantasma, Parme) entrano in catena insieme agli effetti di Innesco, prima quelli del giocatore di turno e poi quelli dell\'avversario. E per lo stesso evento ognuno può attivare al massimo 1 carta dalla mano per catena.' },
    ],
    solution: [{ opt: act('06') }, { opt: act('01') }],
  },
  {
    id: 'annullare', level: 'medio', title: 'Annullare e distruggere',
    intro: 'Annullare un\'attivazione, annullare un effetto e distruggere una carta sono tre cose diverse.',
    turn: 2,
    setup(d, H) { H.hand(0, ['03']); H.mon(0, '17', 'atk', true, 2); H.st(0, 'S07', false, 1); H.mon(1, '23', 'atk', true, 2); H.st(1, '01', false, 1); },
    bot: { chain: [act('01')] },
    steps: [
      { goal: 'Attiva «La Chat del Gruppo»', hint: 'Il Fantoccio ha una Trappola coperta...', hl: ['03'], only: act('03'), until: d => inGY(d, 0, '03') && calm(d) },
      { say: 'ANNULLARE L\'ATTIVAZIONE: «Bestemmia in Chat» ha annullato la tua Magia, che non ha fatto niente ed è stata distrutta. È come se non fosse mai stata giocata (ma il costo, se c\'era, resta pagato).' },
      { goal: 'Annulla gli effetti di «Lombu» con «Visualizzato e Non Risposto»', hint: 'Attiva la Trappola coperta e scegli «Lombu» come bersaglio.', hl: ['S07'], only: act('S07'), until: d => d.logs.slice(-20).some(l => /Effetti di «Teletubbylandia! Lombu/.test(l.t)) && calm(d) },
      { say: 'ANNULLARE GLI EFFETTI: «Lombu» resta sul campo e può ancora attaccare, ma fino alla fine del turno è come se non avesse testo.' },
      { goal: 'Distruggi «Lombu» con «Guardiani del Red»', hint: 'Usa l\'effetto Rapido e scegli «Lombu».', hl: ['17'], only: act('17'), until: d => inGY(d, 1, '23') && calm(d) },
      { say: 'DISTRUGGERE: la carta va al Cimitero. Attenzione: distruggere una carta che si è già attivata NON ferma il suo effetto, che si risolve lo stesso. Per fermarlo serve annullarla.' },
    ],
    solution: [{ opt: act('03') }, { opt: act('S07') }, { pick: ['23'] }, { opt: act('17') }, { pick: ['23'] }],
  },
  {
    id: 'unavolta', level: 'medio', title: '"Una volta per turno"',
    intro: 'Molti effetti si possono usare una sola volta per turno. Ma attenzione a come è scritto.',
    setup(d, H) { H.hand(0, ['23', '23']); H.mon(0, '22', 'atk', true, 2); H.st(0, '05', true, 0); H.st(0, '05', true, 1); H.mon(1, '22', 'atk', true, 2); H.hand(1, ['15', '23']); },
    bot: { idle: [ns('15'), { k: 'ss', card: '23' }] },
    steps: [
      { say: '"Puoi usare l\'effetto di «X» una sola volta per turno" = limite PER NOME: anche con 2 copie lo usi una volta sola. "Una volta per turno:" senza il nome = limite PER COPIA: ogni copia lo può usare una volta.' },
      { goal: 'Evoca specialmente uno dei due «Lombu»', hint: 'Tocca «Lombu» e premi "Speciale".', hl: ['23'], only: { k: 'ss', card: '23' }, until: d => onField(d, 0, '23') && calm(d) },
      { say: 'Ora tocca l\'altro «Lombu»: non c\'è più il pulsante "Speciale". «Lombu» dice "Puoi usare ogni effetto di «Lombu» una sola volta per turno": è un limite per nome.', hl: ['23'] },
      { goal: 'Finisci il turno', hl: ['phase'], hint: 'Tocca il pulsante della fase e scegli "End Turn".', only: phase('end'), until: d => d.tp === 1 },
      { goal: 'Usa le tue due «Screenshot!»', hint: '«Screenshot!» dice "Una volta per turno": è un limite per copia. Il Fantoccio evocherà due mostri: usa una copia per ciascuno.', hl: ['05'], only: { card: '05' }, until: d => d.logs.filter(l => /^Effetti di «.*» annullati/.test(l.t)).length >= 2 && calm(d) },
      { say: 'Le due copie hanno funzionato entrambe nello stesso turno. Leggi sempre bene se il limite cita il nome della carta!' },
    ],
    solution: [{ opt: { k: 'ss', card: '23' } }, { opt: phase('end') }, { opt: { card: '05' } }, { opt: { card: '05' } }],
  },
  {
    id: 'handtrap', level: 'medio', title: 'Le handtrap',
    intro: 'Le handtrap sono mostri che usi DALLA MANO durante il turno dell\'avversario, di solito scartandoli.',
    first: 1, turn: 2,
    setup(d, H) { H.hand(0, ['S02', '13']); H.mon(1, '22', 'atk', true, 2); H.hand(1, ['03', '23']); },
    bot: { idle: [act('03'), { k: 'ss', card: '23' }] },
    steps: [
      { say: 'È il turno del Fantoccio e tu non hai niente sul campo... ma hai due HANDTRAP in mano: «La Telefonata della Mamma» e «Cesco». Si attivano dalla mano come effetti Rapidi.' },
      { goal: 'Ferma la ricerca con «La Telefonata della Mamma»', hint: 'Il Fantoccio attiva «La Chat del Gruppo» per aggiungere una carta dal Deck: scarta «La Telefonata della Mamma» per annullare l\'effetto.', hl: ['S02'], only: act('S02'), until: d => inGY(d, 0, 'S02') && calm(d) },
      { goal: 'Annulla «Lombu» con «Cesco»', hint: 'Il Fantoccio Evoca Specialmente «Lombu»: scarta «Cesco» per annullarne gli effetti.', hl: ['13'], only: act('13'), until: d => inGY(d, 0, '13') && calm(d) },
      { say: 'Le handtrap sono fortissime perché l\'avversario non le vede arrivare. Ricorda la regola del gruppo: per lo stesso evento puoi usare al massimo 1 carta dalla mano per catena.' },
    ],
    solution: [{ opt: act('S02') }, { opt: act('13') }],
  },
  {
    id: 'cimitero', level: 'medio', title: 'Cimitero e carte bandite come risorsa',
    intro: 'Il Cimitero non è la fine: molte carte riportano in gioco i mostri da lì, o li bandiscono per evocare.',
    setup(d, H) { H.hand(0, ['27']); H.emz(0, '20', 0); H.gy(0, ['22', '15', '23', '09']); },
    steps: [
      { goal: 'Riporta «Jacopo» dal Cimitero con «Il Pub di Zucco»', hint: 'Usa l\'effetto del Pub: tocca il Pub, attiva l\'effetto e scegli «Jacopo» nel Cimitero. Torna in una zona puntata dalle frecce del Pub.', hl: ['20'], only: any(act('20'), { card: '11' }), until: d => onField(d, 0, '22') && calm(d) },
      { say: 'Ecco un uso del Cimitero. Ora vediamo le carte BANDITE: «Mondox» si evoca bandendo 3 carte Teletubbylandia! dal campo o dal Cimitero.' },
      { goal: 'Evoca specialmente «Mondox» bandendo 3 carte', hint: 'Tocca «Mondox», premi "Speciale" e scegli queste 3 carte: «Fede» e «Lombu» nel Cimitero e «Jacopo» sul campo. «Asche» invece lascialo nel Cimitero: serve al passo dopo.', hl: ['27'], only: any({ k: 'ss', card: '27' }, { card: '09' }), until: d => onField(d, 0, '27') },
      { goal: 'Riporta «Asche» dal Cimitero', hint: 'Quando un\'altra carta Teletubbylandia! viene bandita, «Asche» può evocarsi dal Cimitero: accetta.', hl: ['09'], only: { card: '09' }, until: d => onField(d, 0, '09') && calm(d) },
      { say: 'Cimitero e carte bandite sono una seconda mano: tienili sempre d\'occhio, i tuoi e quelli dell\'avversario.' },
    ],
    solution: [{ opt: act('20') }, { pick: ['22'] }, { opt: { k: 'ss', card: '27' } }, { set: ['15', '23', '22'] }, { opt: { card: '09' } }],
  },

  // ================= AVANZATO =================
  {
    id: 'fusione', level: 'avanzato', title: 'Evocazione Fusione',
    intro: 'La Fusione unisce due o più mostri in un mostro più forte dell\'Extra Deck.',
    setup(d, H) { H.hand(0, ['19', '15', '22']); },
    steps: [
      { say: 'Per Evocare tramite Fusione di solito serve una carta che lo permetta (come «Il Patto della Cena al Mare»). Il mostro Fusione (viola) dice nel testo quali materiali vuole: i materiali vanno al Cimitero e il mostro arriva dall\'Extra Deck.' },
      { say: '«Bitch Lasagne» vuole «Fede» + 1 mostro Teletubbylandia!. Li hai entrambi in mano.' },
      { goal: 'Evoca tramite Fusione «Bitch Lasagne»', hint: 'Attiva «Il Patto della Cena al Mare», scegli «Bitch Lasagne» e poi i materiali «Fede» e «Jacopo» dalla mano. Premi Conferma.', hl: ['19'], only: any(act('19'), { card: '10' }, { card: '15' }), until: d => onField(d, 0, '10') && calm(d) },
      { say: 'Fatto! Alcuni mostri Fusione si evocano anche senza carte di Fusione: «I Coinquilini» e «Cena al Mare» hanno un modo proprio (lo trovi nel loro testo).' },
    ],
    solution: [{ opt: act('19') }, { option: 0, name: '10' }, { set: ['15', '22'] }],
  },
  {
    id: 'synchro', level: 'avanzato', title: 'Evocazione Synchro',
    intro: 'La Synchro somma i Livelli di un mostro Tuner e di altri mostri.',
    setup(d, H) { H.hand(0, ['22']); },
    steps: [
      { say: 'Per una Synchro servono 1 mostro TUNER + uno o più mostri non Tuner sul campo. La somma dei loro Livelli deve essere uguale al Livello del mostro Synchro (bianco).' },
      { goal: 'Evoca normalmente «Jacopo» (Livello 4)', hl: ['22'], hint: 'Ti porterà in mano «Catta».', only: ns('22'), until: d => onField(d, 0, '22') },
      { goal: 'Evoca specialmente «Catta» (Tuner Livello 3)', hl: ['11'], hint: 'Accetta l\'effetto di «Catta».', only: { card: '11' }, noPass: true, until: d => onField(d, 0, '11') && calm(d) },
      { say: '4 + 3 = 7. «Guardiani del Red» è un Synchro di Livello 7: "1 Tuner + 1 o più mostri non Tuner".' },
      { goal: 'Evoca tramite Synchro «Guardiani del Red»', hint: 'Tocca l\'Extra Deck, premi "Evoca", poi "Evoca Synchro" su «Guardiani del Red» e scegli «Jacopo» e «Catta».', hl: ['extra'], only: any(xs('17'), { card: '17' }), until: d => onField(d, 0, '17') && calm(d) },
      { say: 'Perfetto! I materiali Synchro vanno al Cimitero. Ricorda: Tuner + non Tuner, somma dei Livelli esatta.' },
    ],
    solution: [{ opt: ns('22') }, { opt: { card: '11' } }, { opt: xs('17') }, { set: ['22', '11'] }],
  },
  {
    id: 'xyz', level: 'avanzato', title: 'Evocazione Xyz',
    intro: 'L\'Xyz sovrappone mostri dello STESSO Livello: diventano i materiali del nuovo mostro.',
    setup(d, H) { H.hand(0, ['22', '23']); },
    steps: [
      { say: 'Per una Xyz servono mostri con lo stesso Livello (non conta la somma). Il mostro Xyz (nero) ha un RANGO, non un Livello. I materiali restano sotto di lui e si "staccano" per usare i suoi effetti.' },
      { goal: 'Evoca normalmente «Jacopo» (Livello 4)', hl: ['22'], hint: 'Aggiunge «Catta» alla mano: in questa lezione non ci serve, quindi resta lì.', only: any(ns('22'), { card: '11' }), until: d => onField(d, 0, '22') && calm(d) },
      { goal: 'Evoca specialmente «Lombu» (Livello 4)', hl: ['23'], hint: 'Tocca «Lombu» e premi "Speciale".', only: { k: 'ss', card: '23' }, until: d => onField(d, 0, '23') && calm(d) },
      { goal: 'Evoca tramite Xyz «MPSH S.r.l.»', hint: 'Tocca l\'Extra Deck, premi "Evoca" e poi "Evoca Xyz" su «MPSH S.r.l.»: usa «Jacopo» e «Lombu».', hl: ['extra'], only: xs('04'), until: d => onField(d, 0, '04') },
      { goal: 'Stacca un materiale per usare l\'effetto', hint: 'Tocca «MPSH S.r.l.» e usa il suo effetto.', hl: ['04'], only: act('04'), until: d => { const c = fieldCard(d, 0, '04'); return c && c.ov.length === 1 && calm(d); } },
      { say: 'Ecco l\'Xyz: stesso Livello, materiali sotto la carta, effetti pagati staccando materiali.' },
    ],
    solution: [{ opt: ns('22') }, { opt: { k: 'ss', card: '23' } }, { opt: xs('04') }, { set: ['22', '23'] }, { opt: act('04') }],
  },
  {
    id: 'link', level: 'avanzato', title: 'Evocazione Link',
    intro: 'I mostri Link non hanno Livello: hanno delle FRECCE. Il numero di frecce è il loro valore Link.',
    setup(d, H) { H.hand(0, ['22']); },
    steps: [
      { say: 'Un mostro Link (blu) dice quanti e quali materiali vuole: "2 mostri" = Link-2. I materiali vanno al Cimitero e il mostro va in una Zona Mostri Extra (al centro) o in una zona puntata da un altro Link.' },
      { goal: 'Evoca normalmente «Jacopo»', hl: ['22'], hint: 'Poi evoca anche «Catta».', only: ns('22'), until: d => onField(d, 0, '22') },
      { goal: 'Evoca specialmente «Catta»', hl: ['11'], hint: 'Accetta l\'effetto di «Catta».', only: { card: '11' }, noPass: true, until: d => onField(d, 0, '11') && calm(d) },
      { goal: 'Evoca tramite Link «Il Pub di Zucco»', hint: 'Tocca l\'Extra Deck, premi "Evoca", poi "Evoca Link" su «Il Pub di Zucco» e usa i tuoi due mostri.', hl: ['extra'], only: xs('20'), until: d => onField(d, 0, '20') && calm(d) },
      { say: 'Le FRECCE del Link indicano delle zone: lì puoi mettere altri mostri dall\'Extra Deck. Un mostro Link può anche essere materiale per un altro Link contando come 1 oppure come il suo valore Link.' },
      { goal: 'Usa il Pub per riportare «Jacopo»', hint: 'L\'effetto del Pub evoca un mostro Teletubbylandia! dal Cimitero in una zona puntata.', hl: ['20'], only: any(act('20'), { card: '11' }), until: d => onField(d, 0, '22') && calm(d) },
      { say: 'Ottimo! I Link sono il modo più comune di usare i materiali e liberare il campo per altre evocazioni.' },
    ],
    solution: [{ opt: ns('22') }, { opt: { card: '11' } }, { opt: xs('20') }, { set: ['22', '11'] }, { opt: act('20') }, { pick: ['22'] }],
  },
  {
    id: 'rituale', level: 'avanzato', title: 'Evocazione Rituale', soon: true,
    intro: 'Coming soon: nel simulatore non ci sono ancora mostri Rituali.',
  },
  {
    id: 'combo', level: 'avanzato', title: 'La prima combo Teletubbylandia',
    intro: 'Mettiamo insieme tutto: una combo di primo turno con il mazzo Teletubbylandia!, passo per passo.',
    setup(d, H) { H.hand(0, ['22', '23', '06']); },
    steps: [
      { say: 'Obiettivo: chiudere il turno con «Guardiani del Red», «MPSH S.r.l.», «Screenshot!» scoperta e una Trappola coperta. Partiamo da «Jacopo», «Lombu» e «Si Esce Stasera?».' },
      { goal: '1. Evoca normalmente «Jacopo»', hl: ['22'], hint: 'Aggiunge «Catta» alla mano.', only: ns('22'), until: d => onField(d, 0, '22') },
      { goal: '2. Evoca «Catta» e piazza «Screenshot!»', hl: ['11'], hint: 'Accetta tutti e due gli effetti di «Catta»: si evoca in difesa e poi piazza «Screenshot!» scoperta dal Deck.', only: { card: '11' }, noPass: true, until: d => onField(d, 0, '11') && d.P[0].s.some(c => c && c.code === '05') && calm(d) },
      { goal: '3. Evoca specialmente «Lombu»', hl: ['23'], hint: 'Con il suo effetto manda un mostro dal Deck al Cimitero (per esempio «Mondox»).', only: { k: 'ss', card: '23' }, until: d => onField(d, 0, '23') && calm(d) },
      { goal: '4. Synchro: «Guardiani del Red»', hl: ['extra'], hint: 'Usa «Jacopo» e «Catta» (4 + 3 = 7). Poi cerca «Bestemmia in Chat».', only: any(xs('17'), { card: '17' }), until: d => onField(d, 0, '17') && calm(d) },
      { goal: '5. Attiva «Si Esce Stasera?» ed evoca «Fede»', hl: ['06'], hint: 'Prendi «Fede» dal Deck: cercherà un\'altra Magia/Trappola.', only: any(act('06'), { card: '15' }), until: d => onField(d, 0, '15') && calm(d) },
      { goal: '6. Xyz: «MPSH S.r.l.»', hl: ['extra'], hint: 'Usa «Lombu» e «Fede» (entrambi Livello 4).', only: xs('04'), until: d => onField(d, 0, '04') && calm(d) },
      { goal: '7. Posiziona «Bestemmia in Chat»', hl: ['01'], hint: 'Tocca «Bestemmia in Chat» in mano e premi "Posiziona".', only: { k: 'setst', card: '01' }, until: d => d.P[0].s.some(c => c && c.code === '01' && !c.faceup) },
      { say: 'Ecco il campo finale: «Guardiani del Red» distrugge 2 mostri anche nel turno avversario, «Screenshot!» annulla un mostro evocato e «Bestemmia in Chat» annulla un\'attivazione. Prova a rifarla da solo in un duello!' },
    ],
    solution: [{ opt: ns('22') }, { opt: { card: '11' } }, { opt: { card: '11' } }, { opt: { k: 'ss', card: '23' } }, { pick: ['27'] }, { opt: xs('17') }, { set: ['22', '11'] }, { opt: { card: '17' } }, { pick: ['01'] }, { opt: act('06') }, { pick: ['15'] }, { opt: xs('04') }, { set: ['23', '15'] }, { opt: { k: 'setst', card: '01' } }],
  },
  {
    id: 'esame', level: 'avanzato', title: 'Esame finale',
    intro: 'Vinci il duello in questo turno. Niente suggerimenti: usa tutto quello che hai imparato! (Se ti blocchi c\'è il pulsante "Aiutino".)',
    turn: 2, lp: [8000, 6000], exam: true,
    setup(d, H) { H.hand(0, ['22', '23', '06']); H.mon(1, '23', 'atk', true, 1); H.mon(1, '25', 'def', true, 3); },
    steps: [
      { goal: 'Porta a 0 i LP del Fantoccio in questo turno', hint: 'Aiutino: «Jacopo» → «Catta» → Synchro «Guardiani del Red», che distrugge i 2 mostri avversari. Poi riempi il campo con «Lombu» e «Si Esce Stasera?» e attacca con tutto.', until: d => d.winner === 0, fail: d => d.tp === 1 || d.winner === 1 },
      { say: 'ESAME SUPERATO! Ora sai giocare: vai su DUEL e sfida i tuoi amici.' },
    ],
    solution: [{ opt: ns('22') }, { opt: { card: '11' } }, { opt: xs('17') }, { set: ['22', '11'] }, { opt: { card: '17' } }, { pick: ['01'] }, { opt: act('17') }, { pick: ['23', '25'] }, { opt: { k: 'ss', card: '23' } }, { pick: ['27'] }, { opt: act('06') }, { pick: ['15'] }, { opt: phase('battle') }, { opt: { k: 'atk', card: '17' } }, { opt: { k: 'atk', card: '23' } }, { opt: { k: 'atk', card: '15' } }],
  },
];

export const lessonById = id => LESSONS.find(l => l.id === id);
export const nextLesson = id => { const i = LESSONS.findIndex(l => l.id === id); return LESSONS.slice(i + 1).find(l => !l.soon) || null; };
export { matchOne };
