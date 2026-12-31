// Server su Cloudflare: Worker (login, API, file statici) + Durable Object per ogni stanza
// + Durable Object "Lobby" (elenco stanze, mazzi e replay dei giocatori).
import { RoomCore } from '../public/shared/room.mjs';
import { login, verifyToken } from '../server/auth.mjs';
import { handleData, addReplay } from '../server/store.mjs';
import { betOp, readBet, playersFor, runMsg, settleBet } from '../server/bets.mjs';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
async function userFrom(req, env, url) {
  const h = req.headers.get('authorization') || '';
  const tok = h.startsWith('Bearer ') ? h.slice(7) : url.searchParams.get('token');
  return verifyToken(tok, env.SECRET);
}
const lobby = env => env.LOBBY.get(env.LOBBY.idFromName('lobby'));
const lobbyCall = async (env, path, body) => (await lobby(env).fetch('https://lobby' + path, { method: 'POST', body: JSON.stringify(body) })).json();

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (p === '/api/login' && req.method === 'POST') {
      let body = {}; try { body = await req.json(); } catch {}
      const users = JSON.parse(env.USERS || '{}');
      const r = await login(users, body.user, body.pass, env.SECRET);
      if (!r) { await new Promise(res => setTimeout(res, 600)); return json({ error: 'Nome utente o password sbagliati' }, 401); }
      return json(r);
    }
    // trasloco sul nuovo server: funziona solo mentre esiste il segreto ESPORTA, che strumenti/esporta.mjs crea e poi toglie
    if (p === '/api/esporta') {
      if (!env.ESPORTA || env.ESPORTA.length < 32 || req.headers.get('x-chiave') !== env.ESPORTA) return json({ error: 'Non trovato' }, 404);
      const dopo = url.searchParams.get('dopo'), out = await lobbyCall(env, '/esporta', { dopo });
      return json(dopo ? out : { v: 1, users: JSON.parse(env.USERS || '{}'), ...out });
    }
    if (p.startsWith('/api/') || p.startsWith('/ws/')) {
      const user = await userFrom(req, env, url);
      if (!user) return json({ error: 'Devi fare il login' }, 401);
      const me = { id: user.id, name: user.name };
      if (p === '/api/me') return json(me);
      let body = {};
      if (req.method === 'POST' || req.method === 'PUT') { try { body = await req.json(); } catch {} }
      if (p === '/api/rooms' && req.method === 'GET') {
        const all = await lobbyCall(env, '/list', {});
        return json({ rooms: all.filter(x => RoomCore.listed(x, me.id)) });
      }
      if (p === '/api/players' && req.method === 'GET') return json({ players: playersFor(JSON.parse(env.USERS || '{}'), me) });
      const dm = p.match(/^\/api\/rooms\/([A-Z]{4})\/delete$/);
      if (dm && req.method === 'POST') {
        const stub = env.ROOM.get(env.ROOM.idFromName(dm[1]));
        const r = await stub.fetch(new Request('https://room/delete', { method: 'POST', headers: { 'x-user': JSON.stringify(me) } }));
        if (r.status === 404) await lobbyCall(env, '/remove', { code: dm[1] }); // stanza già sparita: tolgo solo la voce dall'elenco
        else if (r.status !== 200) return json({ error: await r.text() }, 400);
        return json({ ok: true });
      }
      if (p === '/api/rooms' && req.method === 'POST') {
        let bet;
        if (body.bet) {
          try { bet = readBet(body.bet, me, JSON.parse(env.USERS || '{}')); } catch (e) { return json({ error: e.message }, 400); }
          const c = await lobbyCall(env, '/bet', { op: 'check', stake: bet.beers, host: me, foe: bet.foe });
          if (c.error) return json({ error: c.error }, 400);
        }
        for (let i = 0; i < 6; i++) {
          const code = newCode();
          const stub = env.ROOM.get(env.ROOM.idFromName(code));
          const r = await stub.fetch('https://room/init', { method: 'POST', body: JSON.stringify({ code, host: me, solo: !!body.solo, format: body.format, deck: body.deck, bet }) });
          if (r.status === 200) return json({ code });
          if (r.status === 400) return json({ error: await r.text() }, 400);
        }
        return json({ error: 'Riprova' }, 500);
      }
      if (p.startsWith('/api/decks') || p.startsWith('/api/replays') || p.startsWith('/api/wallet') || p.startsWith('/api/profile')) {
        const [status, out] = await lobbyCall(env, '/data', { me, method: req.method, path: p, body });
        return json(out, status);
      }
      const m = p.match(/^\/ws\/([A-Z]{4})$/);
      if (m) {
        if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'Serve un WebSocket' }, 426);
        const stub = env.ROOM.get(env.ROOM.idFromName(m[1]));
        const h = new Headers(req.headers); h.set('x-user', JSON.stringify(me));
        return stub.fetch(new Request('https://room/ws', { headers: h }));
      }
      return json({ error: 'Non trovato' }, 404);
    }
    return env.ASSETS.fetch(req);
  }
};

export class Room {
  constructor(state, env) { this.state = state; this.env = env; this.core = null; }
  async load() {
    if (this.core) return this.core;
    const d = await this.state.storage.get('room');
    if (d) this.core = new RoomCore(d);
    return this.core;
  }
  async save() {
    const core = this.core;
    await settleBet(core, b => lobbyCall(this.env, '/bet', b));
    for (const rec of core.outReplays.splice(0)) await lobbyCall(this.env, '/replay-add', rec);
    if (core.deleteMe) {
      await this.state.storage.deleteAll();
      await lobbyCall(this.env, '/remove', { code: core.d.code });
      for (const ws of this.state.getWebSockets()) { try { ws.send(JSON.stringify({ t: 'deleted', msg: core.deleteWhy })); ws.close(1000, 'stanza chiusa'); } catch {} }
      this.core = null;
      return false;
    }
    await this.state.storage.put('room', core.d);
    await lobbyCall(this.env, '/upsert', core.summary());
    return true;
  }
  broadcast() {
    for (const ws of this.state.getWebSockets()) {
      const u = ws.deserializeAttachment();
      try { ws.send(JSON.stringify(this.core.viewsFor(u.id, true))); } catch {}
    }
  }
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/init') {
      if (await this.load()) return new Response('esiste', { status: 409 });
      const { code, host, solo, format, deck, bet } = await req.json();
      try { this.core = RoomCore.create(code, host, solo, format, deck, bet); }
      catch (e) { return new Response(e.message, { status: 400 }); }
      await this.save();
      return new Response('ok');
    }
    if (url.pathname === '/delete') {
      const user = JSON.parse(req.headers.get('x-user'));
      const core = await this.load();
      if (!core) return new Response('Stanza inesistente', { status: 404 });
      try { core.handle(user, { t: 'delete' }); } catch (e) { return new Response(e.message, { status: 400 }); }
      await this.save();
      return new Response('ok');
    }
    if (url.pathname === '/ws') {
      const user = JSON.parse(req.headers.get('x-user'));
      const core = await this.load();
      if (!core) return new Response('Stanza inesistente', { status: 404 });
      if (core.betDue()) await this.save(); // piatto rimasto da pagare o da restituire
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.state.acceptWebSocket(server);
      server.serializeAttachment(user);
      server.send(JSON.stringify(core.viewsFor(user.id)));
      return new Response(null, { status: 101, webSocket: client });
    }
    return new Response('?', { status: 404 });
  }
  async webSocketMessage(ws, raw) {
    const user = ws.deserializeAttachment();
    const core = await this.load();
    if (!core) { try { ws.send('{"t":"deleted"}'); } catch {} return; }
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    if (msg.t === 'ping') { ws.send('{"t":"pong"}'); return; }
    try {
      if (await runMsg(core, user, msg, b => lobbyCall(this.env, '/bet', b))) { if (await this.save()) this.broadcast(); }
    } catch (e) {
      if (core.betDue()) { await this.save(); this.broadcast(); }
      ws.send(JSON.stringify({ t: 'error', msg: e.message })); if (this.core) ws.send(JSON.stringify(core.viewsFor(user.id))); }
  }
  async webSocketClose(ws) { try { ws.close(); } catch {} }
}

export class Lobby {
  constructor(state) { this.state = state; }
  async fetch(req) {
    const url = new URL(req.url);
    const st = this.state.storage;
    const body = req.method === 'POST' ? await req.json() : {};
    const ok = o => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
    if (url.pathname === '/data') {
      const kv = { get: k => st.get(k), put: (k, v) => st.put(k, v), delete: k => st.delete(k) };
      return ok((await handleData(kv, body.me, body.method, body.path, body.body)) || [404, { error: 'Non trovato' }]);
    }
    if (url.pathname === '/replay-add') {
      const kv = { get: k => st.get(k), put: (k, v) => st.put(k, v), delete: k => st.delete(k) };
      await addReplay(kv, body);
      return ok({ ok: true });
    }
    if (url.pathname === '/esporta') {
      const L = [...await st.list({ limit: 100, ...(body.dopo ? { startAfter: body.dopo } : {}) })];
      return ok({ kv: Object.fromEntries(L.filter(([k]) => /^(decks|wallet|prof|ul|rep|bet):/.test(k))), dopo: L.length < 100 ? null : L[L.length - 1][0] });
    }
    if (url.pathname === '/bet') {
      const kv = { get: k => st.get(k), put: (k, v) => st.put(k, v), delete: k => st.delete(k) };
      return ok(await betOp(kv, body));
    }
    const rooms = (await st.get('rooms')) || {};
    const now = Date.now();
    for (const [k, r] of Object.entries(rooms)) if (!(r.bet && r.status === 'playing') && now - (r.updated || r.created) > 1000 * 60 * 60 * 24 * 3) delete rooms[k];
    if (url.pathname === '/upsert') { body.updated = now; rooms[body.code] = body; await st.put('rooms', rooms); return ok({ ok: true }); }
    if (url.pathname === '/remove') { delete rooms[body.code]; await st.put('rooms', rooms); return ok({ ok: true }); }
    return ok(Object.values(rooms).sort((a, b) => b.updated - a.updated));
  }
}
