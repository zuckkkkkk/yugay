// Birre Match: due giocatori registrati mettono la stessa posta e chi vince prende tutto il piatto.
// Le birre si spostano solo qui, nell'archivio dei portafogli. Ogni sfida ha una riga 'bet:<id>' con lo stato
// (held = piatto bloccato, paid = pagato, refunded = restituito), così un messaggio ripetuto non paga due volte.
import { getWallet } from './store.mjs';
import { MAX_BET } from '../../public/shared/rarity.mjs';

export const validStake = n => Number.isInteger(n) && n >= 1 && n <= MAX_BET;

// b = { op, id, stake, host: {id,name}, foe: {id,name}, winner }
export async function betOp(kv, b) {
  if (b.op === 'settle') {
    const rec = await kv.get('bet:' + b.id);
    if (!rec || rec.state !== 'held') return { ok: true };
    if (b.winner && !rec.ids.includes(b.winner)) return { error: 'Vincitore non valido' };
    for (const uid of b.winner ? [b.winner] : rec.ids) { const w = await getWallet(kv, uid); w.beers += rec.stake * (b.winner ? 2 : 1); await kv.put('wallet:' + uid, w); }
    await kv.put('bet:' + b.id, { ...rec, state: b.winner ? 'paid' : 'refunded', winner: b.winner || null });
    return { ok: true };
  }
  if (!validStake(b.stake)) return { error: 'La posta va da 1 a ' + MAX_BET + ' birre' };
  if (b.host.id === b.foe.id) return { error: 'Non puoi sfidare te stesso' };
  if (b.op === 'hold') { const rec = await kv.get('bet:' + b.id); if (rec) return rec.state === 'held' ? { ok: true } : { error: 'Questa sfida è già finita' }; }
  const ws = [];
  for (const u of [b.host, b.foe]) { const w = await getWallet(kv, u.id); if (w.beers < b.stake) return { error: u.name + ' non ha abbastanza birre per questa posta (' + b.stake + ' 🍺)' }; ws.push(w); }
  if (b.op === 'hold') {
    ws[0].beers -= b.stake; ws[1].beers -= b.stake;
    await kv.put('wallet:' + b.host.id, ws[0]); await kv.put('wallet:' + b.foe.id, ws[1]);
    await kv.put('bet:' + b.id, { state: 'held', stake: b.stake, ids: [b.host.id, b.foe.id], at: Date.now() });
  }
  return { ok: true };
}

// dati della sfida ricevuti dal client -> { foe, beers } oppure errore; users = { id: { name } }
export function readBet(bet, me, users) {
  const id = String((bet && bet.foe) || ''), beers = Number(bet && bet.beers);
  if (!Object.hasOwn(users, id)) throw new Error('Scegli un giocatore registrato');
  if (id === me.id) throw new Error('Non puoi sfidare te stesso');
  if (!validStake(beers)) throw new Error('La posta va da 1 a ' + MAX_BET + ' birre');
  return { foe: { id, name: users[id].name || id }, beers };
}
export const playersFor = (users, me) => Object.entries(users).filter(([id]) => id !== me.id).map(([id, u]) => ({ id, name: u.name || id })).sort((a, b) => a.name.localeCompare(b.name));

// messaggio a una stanza: se è chi accetta una sfida, prima si bloccano le birre di tutti e due. call = betOp dove stanno i portafogli
export async function runMsg(core, user, msg, call) {
  if (core.busy) throw new Error('Un attimo, la sfida sta per iniziare');
  const bet = core.d.bet;
  if (bet && msg.t === 'join' && !core.seatsOf(user.id).length) {
    core.checkJoin(user, msg.deck);
    core.busy = true;
    try {
      const h = core.d.players[0], r = await call({ op: 'hold', id: bet.id, stake: bet.beers, host: { id: h.id, name: h.name }, foe: bet.foe });
      if (r.error) throw new Error(r.error);
      bet.state = 'held';
    } finally { core.busy = false; }
  }
  return core.handle(user, msg);
}
// a partita finita paga il piatto (o lo restituisce se la partita si è rotta)
export async function settleBet(core, call) {
  const due = core.betDue(); if (!due) return false;
  const r = await call({ op: 'settle', id: core.d.bet.id, winner: due.winner });
  if (r.ok) core.d.bet.state = due.winner ? 'paid' : 'refunded';
  return !!r.ok;
}
