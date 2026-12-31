// Porta qui account, mazzi, birre, rarità, profili e replay del vecchio sito su Cloudflare.
// dati = { v: 1, users: { id: { name, salt, hash } }, kv: { 'decks:id': …, 'wallet:id': …, 'prof:id': …, 'ul:id': …, 'rep:id': …, 'bet:id': … } }
// Si può rifare: portafoglio e profilo diventano quelli del file, mazzi e replay si uniscono a quelli già presenti.
const bad = m => Object.assign(new Error(m), { status: 400 });
const obj = o => o && typeof o === 'object' && !Array.isArray(o);

export function importData(db, users, dati) {
  if (!obj(dati) || dati.v !== 1 || !obj(dati.users) || !obj(dati.kv)) throw bad('Il file non è un\'esportazione del vecchio sito');
  const K = dati.kv, di = p => Object.keys(K).filter(k => k.startsWith(p)).map(k => [k.slice(p.length), K[k]]), n = { account: 0, mazzi: 0, birre: 0, replay: 0 };
  return db.tx(() => {
    n.account = users.importOld(dati.users); // chi c'è già tiene la password che ha qui
    // le partite a metà non si spostano: le poste bloccate tornano a chi le aveva messe
    for (const [id, b] of di('bet:')) if (obj(b)) {
      if (b.state === 'held') for (const u of b.ids) { const w = K['wallet:' + u]; if (w) w.beers = (w.beers || 0) + b.stake; }
      if (!db.kv.get('bet:' + id)) db.kv.put('bet:' + id, b.state === 'held' ? { ...b, state: 'refunded', winner: null } : b);
    }
    const reps = new Map(di('rep:').filter(([, r]) => obj(r) && Array.isArray(r.players)));
    for (const id of Object.keys(dati.users)) {
      if (!db.user(id)) continue;
      const w = K['wallet:' + id], p = K['prof:' + id], d = K['decks:' + id], ul = K['ul:' + id];
      if (obj(w)) { db.kv.put('wallet:' + id, w); n.birre += w.beers || 0; }
      if (obj(p)) db.kv.put('prof:' + id, p);
      if (Array.isArray(d)) { db.kv.put('decks:' + id, [...d, ...(db.kv.get('decks:' + id) || []).filter(x => !d.some(y => y.id === x.id))]); n.mazzi += d.length; }
      if (Array.isArray(ul)) { const L = ul.filter(e => reps.has(e.id) || db.kv.get('rep:' + e.id)); db.kv.put('ul:' + id, [...L, ...(db.kv.get('ul:' + id) || []).filter(x => !L.some(y => y.id === x.id))].sort((a, b) => (b.added || 0) - (a.added || 0))); }
    }
    for (const [id, r] of reps) if (!db.kv.get('rep:' + id)) { db.kv.put('rep:' + id, r); n.replay++; }
    // quanti lucchetti ha davvero ogni replay, contando anche chi c'era già
    const fav = {}; for (const u of db.users()) for (const e of db.kv.get('ul:' + u.id) || []) if (e.fav) fav[e.id] = (fav[e.id] || 0) + 1;
    for (const id of reps.keys()) { const r = db.kv.get('rep:' + id); if ((r.favCount || 0) !== (fav[id] || 0)) { r.favCount = fav[id] || 0; db.kv.put('rep:' + id, r); } }
    return n;
  });
}
