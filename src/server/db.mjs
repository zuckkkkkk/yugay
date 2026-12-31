// Archivio su disco: un solo file SQLite dentro DATA_DIR (nel container /data, da montare come volume).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { rankedStore } from './ranked.mjs';

export function openDb(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, 'yugay.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, data TEXT NOT NULL, summary TEXT NOT NULL, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, iter INTEGER NOT NULL, admin INTEGER NOT NULL DEFAULT 0, ver TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER);
  `);
  const q = {
    get: db.prepare('SELECT v FROM kv WHERE k = ?'),
    put: db.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v'),
    del: db.prepare('DELETE FROM kv WHERE k = ?'),
    reps: db.prepare("SELECT k, v FROM kv WHERE k LIKE 'rep:%'"),
    room: db.prepare('SELECT data FROM rooms WHERE code = ?'),
    roomPut: db.prepare('INSERT INTO rooms (code, data, summary, updated) VALUES (?, ?, ?, ?) ON CONFLICT(code) DO UPDATE SET data = excluded.data, summary = excluded.summary, updated = excluded.updated'),
    roomDel: db.prepare('DELETE FROM rooms WHERE code = ?'),
    roomList: db.prepare('SELECT summary, updated FROM rooms WHERE updated > ? ORDER BY updated DESC'),
    roomPurge: db.prepare('DELETE FROM rooms WHERE updated < ?'),
    user: db.prepare('SELECT * FROM users WHERE id = ?'),
    users: db.prepare('SELECT * FROM users ORDER BY id'),
    userPut: db.prepare('INSERT INTO users (id, name, salt, hash, iter, admin, ver, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, salt = excluded.salt, hash = excluded.hash, iter = excluded.iter, admin = excluded.admin, ver = excluded.ver'),
    userDel: db.prepare('DELETE FROM users WHERE id = ?'),
    userSeen: db.prepare('UPDATE users SET seen = ? WHERE id = ?'),
  };
  const ranked = rankedStore(db);
  const kv = {
    get: k => { const r = q.get.get(k); return r ? JSON.parse(r.v) : undefined; },
    put: (k, v) => { q.put.run(k, JSON.stringify(v)); },
    delete: k => { q.del.run(k); },
  };
  // tutto o niente: punti e stanza si salvano insieme, così un riavvio non conta due volte la stessa partita
  function tx(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  // archivi della versione 3: le sue regole numero 3 qui si chiamano 2.5 (vedi engine.mjs), se no i vecchi duelli e replay si rigiocano diversi
  if (!kv.get('versione')) tx(() => {
    for (const r of db.prepare('SELECT code, data FROM rooms').all()) { const d = JSON.parse(r.data); if (d.rv === 3) { d.rv = 2.5; db.prepare('UPDATE rooms SET data = ? WHERE code = ?').run(JSON.stringify(d), r.code); } }
    for (const r of q.reps.all()) { const d = JSON.parse(r.v); if (d.rv === 3) { d.rv = 2.5; q.put.run(r.k, JSON.stringify(d)); } }
    kv.put('versione', 4);
  });
  // la posta di una sfida che non si può più finire torna a chi l'ha messa
  function refundBet(id, senza) {
    const b = kv.get('bet:' + id); if (!b || b.state !== 'held') return;
    for (const uid of b.ids) if (uid !== senza) { const w = kv.get('wallet:' + uid); if (w) { w.beers = (w.beers || 0) + b.stake; kv.put('wallet:' + uid, w); } }
    kv.put('bet:' + id, { ...b, state: 'refunded', winner: null });
  }
  // via l'account con tutto ciò che è legato al suo id: chi lo riusa non deve ereditare niente
  function deleteUser(id) {
    tx(() => {
      for (const r of q.roomList.all(0)) {
        const s = JSON.parse(r.summary); if (!s.members.includes(id) && !(s.bet && s.bet.foe.id === id)) continue;
        if (s.bet) refundBet(JSON.parse(q.room.get(s.code).data).bet.id, id);
        q.roomDel.run(s.code);
      }
      for (const e of kv.get('ul:' + id) || []) {
        const rec = e.fav && kv.get('rep:' + e.id);
        if (rec) { rec.favCount = Math.max(0, (rec.favCount || 0) - 1); kv.put('rep:' + e.id, rec); }
      }
      for (const k of ['ul:', 'decks:', 'wallet:', 'prof:']) kv.delete(k + id);
      ranked.forget(id);
      kv.put('via:' + id, Date.now()); // così USERS non lo ricrea al prossimo avvio
      q.userDel.run(id);
    });
  }
  return {
    kv, ranked, tx, refundBet,
    replays: () => q.reps.all().map(r => JSON.parse(r.v)),
    room: code => { const r = q.room.get(code); return r ? JSON.parse(r.data) : null; },
    saveRoom: core => q.roomPut.run(core.d.code, JSON.stringify(core.d), JSON.stringify(core.summary()), Date.now()),
    deleteRoom: code => q.roomDel.run(code),
    listRooms: since => q.roomList.all(since).map(r => ({ ...JSON.parse(r.summary), updated: r.updated })),
    purgeRooms: before => q.roomPurge.run(before),
    user: id => q.user.get(id),
    users: () => q.users.all(),
    putUser: u => q.userPut.run(u.id, u.name, u.salt, u.hash, u.iter, u.admin ? 1 : 0, u.ver || crypto.randomBytes(8).toString('hex'), u.created || Date.now()),
    deleteUser,
    deleted: id => !!kv.get('via:' + id),
    seen: id => q.userSeen.run(Date.now(), id),
    close: () => db.close(),
  };
}

// chiave che firma le sessioni: da SECRET, altrimenti generata una volta e tenuta sul volume
export function loadSecret(dir, fromEnv) {
  if (fromEnv) return fromEnv;
  const f = path.join(dir, 'secret.txt');
  const read = () => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : '';
  // può essere vuoto se il processo è morto mentre lo scriveva
  if (!read()) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return read();
}
