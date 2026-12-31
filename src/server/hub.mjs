// Cuore del server: stanze, connessioni WebSocket, sessioni. Vive una volta sola nel processo;
// le rotte di Next lo raggiungono con getHub() (vedi http.mjs).
import crypto from 'node:crypto';
import { RoomCore } from '../../public/shared/room.mjs';
import { openDb, loadSecret } from './db.mjs';
import { userStore, cleanId } from './users.mjs';
import { makeToken, verifyToken } from './auth.mjs';
import { handleData, addReplay, replayExpired } from './store.mjs';
import { betOp, readBet, playersFor, runMsg, settleBet } from './bets.mjs';
import { importData } from './importa.mjs';

const DAY = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 60, LIST_DAYS = 3, ROOM_DAYS = 30, MAX_ROOMS = 20, MAX_ENDED = 200;
const MAX_SOCKETS = 20, MAX_BUFFER = 4 * 1024 * 1024; // per account; per connessione che non legge
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => Array.from({ length: 4 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
const bad = (m, status = 400) => Object.assign(new Error(m), { status });

export async function createHub({ dir, secret, adminUser, adminPassword, oldUsers }) {
  const db = openDb(dir);
  const users = userStore(db);
  const SECRET = loadSecret(dir, secret);
  const live = new Map();     // codice -> RoomCore in memoria
  const sockets = new Map();  // codice -> Set di { ws, user, ver }

  if (oldUsers) { const n = users.importOld(oldUsers, true); if (n) console.log('Importati ' + n + ' account'); }
  if (adminUser && adminPassword) {
    const id = cleanId(adminUser), u = users.get(id);
    if (!u) { await users.create({ id, name: adminUser, pass: adminPassword, admin: true }); console.log('Creato l\'amministratore "' + id + '"'); }
    else if (!u.admin) await users.update(id, { admin: true });
  }
  if (!users.list().some(u => u.admin)) console.warn('ATTENZIONE: nessun amministratore. Imposta ADMIN_USER e ADMIN_PASSWORD e riavvia.');

  // una operazione alla volta su mazzi e replay (leggono, modificano e riscrivono la stessa voce)
  let tail = Promise.resolve();
  const serial = fn => { const r = tail.then(fn); tail = r.catch(() => {}); return r; };

  const room = code => {
    if (!live.has(code)) { const d = db.room(code); if (!d) return null; live.set(code, new RoomCore(d)); }
    return live.get(code);
  };
  const send = (c, o) => {
    if (c.ws.bufferedAmount > MAX_BUFFER) return c.ws.terminate();
    if (c.ws.readyState === 1) c.ws.send(typeof o === 'string' ? o : JSON.stringify(o));
  };
  const peers = code => sockets.get(code) || [];
  const broadcast = (code, core = live.get(code)) => { if (core) for (const c of peers(code)) send(c, core.viewsFor(c.user.id, true)); };

  // Birre Match finito (o rotto): prima si salva la stanza, poi si paga. Pagare due volte non è possibile (vedi bets.mjs)
  const settle = core => {
    if (!core.betDue()) return;
    serial(() => settleBet(core, b => betOp(db.kv, b))).then(done => { if (done && db.room(core.d.code)) db.saveRoom(core); }).catch(e => console.error('Posta non pagata', e));
  };

  // salva la stanza dopo una mossa; false se la stanza è stata cancellata
  function commit(core) {
    const code = core.d.code;
    for (const rec of core.outReplays.splice(0)) serial(() => addReplay(db.kv, rec)).catch(e => console.error('Replay non salvato', e));
    settle(core);
    if (core.deleteMe) {
      db.deleteRoom(code); live.delete(code);
      for (const c of peers(code)) { send(c, { t: 'deleted', msg: core.deleteWhy }); c.ws.close(1000, 'stanza chiusa'); }
      sockets.delete(code);
      return false;
    }
    const over = core.outResults.splice(0);
    if (!over.length || !core.d.ranked) { db.saveRoom(core); return true; }
    db.tx(() => {
      for (const r of over) core.d.rank = db.ranked.record(r.win, r.lose);
      db.saveRoom(core);
    });
    return true;
  }

  const names = () => Object.fromEntries(users.list().map(u => [u.id, u]));

  const hub = {
    db, users,
    async session(token) {
      const p = await verifyToken(token, SECRET);
      const u = p && users.get(p.id);
      return u && u.ver === p.ver ? { id: u.id, name: u.name, admin: !!u.admin, ver: u.ver } : null;
    },
    async login(id, pass) {
      const u = await users.check(id, pass);
      if (!u) return null;
      db.seen(u.id);
      return { token: await makeToken({ id: u.id, ver: u.ver, exp: Date.now() + SESSION_DAYS * DAY }, SECRET), maxAge: SESSION_DAYS * 86400, user: { id: u.id, name: u.name, admin: !!u.admin } };
    },
    // chiude le connessioni di chi ha perso l'accesso e le stanze di chi non esiste più
    kick() {
      for (const set of sockets.values()) for (const c of set) if (users.get(c.user.id)?.ver !== c.ver) c.ws.close(4001, 'accesso scaduto');
      for (const core of [...live.values()]) if ([...core.members(), ...(core.d.bet ? [core.d.bet.foe.id] : [])].some(id => !users.get(id))) { core.deleteMe = true; commit(core); }
    },
    listRooms(me) {
      const since = Date.now() - LIST_DAYS * DAY; // le sfide con le birre bloccate restano finché non finiscono
      return db.listRooms(0).filter(x => (x.updated > since || (x.bet && x.status === 'playing')) && RoomCore.listed(x, me.id));
    },
    players: me => playersFor(names(), me),
    standings: me => db.ranked.standings(me.id),
    // un tasto solo: entra da chi aspetta (se è collegato adesso), se no riapre la tua sfida o ne crea una
    playRanked(me, { deck }) {
      const open = db.listRooms(Date.now() - LIST_DAYS * DAY).filter(r => r.ranked);
      const mine = open.find(r => r.members.includes(me.id) && ['playing', 'between'].includes(r.status));
      if (mine) return mine.code;
      const wait = open.filter(r => r.status === 'waiting');
      const there = wait.filter(r => r.host !== me.id && [...peers(r.code)].some(c => c.user.id === r.host && c.ws.readyState === 1));
      if (there.length) {
        for (const r of wait) if (r.host === me.id && ![...peers(r.code)].length) { const c = room(r.code); c.deleteMe = true; commit(c); }
        return there.at(-1).code;
      }
      const own = wait.find(r => r.host === me.id);
      if (own) { const c = room(own.code); c.deleteMe = true; commit(c); } // il mazzo può essere cambiato: si riapre
      return hub.openRoom(me, { format: 'single', deck, ranked: true });
    },
    // richiesta dal sito: una sfida a birre passa prima dal portafoglio di tutti e due
    async createRoom(me, body) {
      let bet;
      if (body.bet) {
        try { bet = readBet(body.bet, me, names()); } catch (e) { throw bad(e.message); }
        const r = await serial(() => betOp(db.kv, { op: 'check', stake: bet.beers, host: { id: me.id, name: me.name }, foe: bet.foe }));
        if (r.error) throw bad(r.error);
      }
      return hub.openRoom(me, { solo: body.solo, format: body.format, deck: body.deck, bet });
    },
    openRoom(me, { solo, format, deck, bet, ranked }) {
      // contano solo quelle che vede in elenco e può chiudere; le finite da cui è uscito hanno un tetto più largo
      const mine = db.listRooms(Date.now() - LIST_DAYS * DAY).filter(r => r.host === me.id);
      if (mine.length >= MAX_ENDED || mine.filter(r => !(r.left || []).includes(me.id)).length >= MAX_ROOMS) throw bad('Hai troppe stanze aperte: chiudine qualcuna');
      let code; do code = newCode(); while (db.room(code));
      let core; try { core = RoomCore.create(code, { id: me.id, name: me.name }, !!solo, format, deck, bet, !!ranked); } catch (e) { throw bad(e.message); }
      live.set(code, core);
      commit(core);
      return code;
    },
    deleteRoom(me, code) {
      const core = room(code);
      if (!core) return;
      try { core.handle(me, { t: 'delete' }); } catch (e) { throw bad(e.message); }
      commit(core);
    },
    data: (me, method, path, body) => serial(() => handleData(db.kv, me, method, path, body)),
    importa: dati => serial(() => importData(db, users, dati)),

    connect(ws, me, code) {
      const c = { ws, user: { id: me.id, name: me.name }, ver: me.ver, n: 0, t: 0 };
      const core = room(code);
      if (!core) { send(c, '{"t":"deleted"}'); ws.close(1000); return; }
      const mine = [...sockets.values()].flatMap(s => [...s]).filter(x => x.user.id === me.id && x.ws.readyState === 1);
      if (mine.length >= MAX_SOCKETS) mine[0].ws.terminate();
      if (!sockets.has(code)) sockets.set(code, new Set());
      sockets.get(code).add(c);
      ws.on('close', () => { const s = sockets.get(code); if (s) { s.delete(c); if (!s.size) { sockets.delete(code); live.delete(code); } } });
      ws.on('message', raw => hub.message(c, code, raw));
      settle(core); // piatto rimasto da pagare per un riavvio
      send(c, core.viewsFor(me.id));
    },
    message(c, code, raw) {
      const now = Date.now();
      if (now - c.t > 1000) { c.t = now; c.n = 0; }
      if (++c.n > 40) { c.ws.close(1008, 'troppi messaggi'); return; }
      let msg; try { msg = JSON.parse(raw); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'ping') { send(c, '{"t":"pong"}'); return; }
      // il motore ignora i doppioni ma salva la risposta com'è: senza, una mossa può pesare 64 KB per sempre
      if (Array.isArray(msg.a)) msg.a = [...new Set(msg.a)];
      const core = room(code);
      if (!core) { send(c, '{"t":"deleted"}'); return; }
      const fatto = ok => { if (ok && commit(core)) broadcast(code, core); };
      const errore = e => {
        send(c, { t: 'error', msg: e.message });
        if (core.betDue() && commit(core)) broadcast(code, core);
        if (live.has(code)) send(c, core.viewsFor(c.user.id));
      };
      // chi accetta una sfida versa prima la posta: intanto la stanza aspetta
      if (core.busy || (core.d.bet && msg.t === 'join')) return serial(() => runMsg(core, c.user, msg, b => betOp(db.kv, b)).then(fatto).catch(errore));
      try { fatto(core.handle(c.user, msg)); } catch (e) { errore(e); }
    },

    purge() {
      const now = Date.now();
      for (const r of db.listRooms(0)) if (r.bet && r.updated < now - ROOM_DAYS * DAY) db.tx(() => db.refundBet(db.room(r.code).bet.id));
      db.purgeRooms(now - ROOM_DAYS * DAY);
      for (const code of live.keys()) if (!sockets.has(code)) live.delete(code);
      for (const rec of db.replays()) if (replayExpired(rec, now)) db.kv.delete('rep:' + rec.id);
    },
    close() {
      for (const set of sockets.values()) for (const c of set) c.ws.close(1012, 'riavvio');
      db.close();
    },
  };
  return hub;
}
