// Server su Cloudflare: Worker (login, lobby, file statici) + Durable Object per ogni stanza.
import { RoomCore } from '../shared/room.mjs';
import { login, verifyToken } from '../shared/auth.mjs';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
async function userFrom(req, env, url) {
  const h = req.headers.get('authorization') || '';
  const tok = h.startsWith('Bearer ') ? h.slice(7) : url.searchParams.get('token');
  return verifyToken(tok, env.SECRET);
}
const lobby = env => env.LOBBY.get(env.LOBBY.idFromName('lobby'));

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
    if (p.startsWith('/api/') || p.startsWith('/ws/')) {
      const user = await userFrom(req, env, url);
      if (!user) return json({ error: 'Devi fare il login' }, 401);
      const me = { id: user.id, name: user.name };
      if (p === '/api/me') return json(me);
      if (p === '/api/rooms' && req.method === 'GET') {
        const r = await lobby(env).fetch('https://lobby/list');
        const rooms = (await r.json()).filter(x => (x.status === 'waiting' && !x.solo) || x.members.includes(me.id));
        return json({ rooms });
      }
      if (p === '/api/rooms' && req.method === 'POST') {
        let body = {}; try { body = await req.json(); } catch {}
        for (let i = 0; i < 6; i++) {
          const code = newCode();
          const stub = env.ROOM.get(env.ROOM.idFromName(code));
          const r = await stub.fetch('https://room/init', { method: 'POST', body: JSON.stringify({ code, host: me, solo: !!body.solo, format: body.format }) });
          if (r.status === 200) return json({ code });
        }
        return json({ error: 'Riprova' }, 500);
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
    await this.state.storage.put('room', this.core.d);
    const s = this.core.summary(); s.members = [...new Set(this.core.d.players.map(p => p.id))];
    await lobby(this.env).fetch('https://lobby/upsert', { method: 'POST', body: JSON.stringify(s) });
  }
  broadcast() {
    for (const ws of this.state.getWebSockets()) {
      const u = ws.deserializeAttachment();
      try { ws.send(JSON.stringify(this.core.viewsFor(u.id))); } catch {}
    }
  }
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/init') {
      if (await this.load()) return new Response('esiste', { status: 409 });
      const { code, host, solo, format } = await req.json();
      this.core = RoomCore.create(code, host, solo, format);
      await this.save();
      return new Response('ok');
    }
    if (url.pathname === '/ws') {
      const user = JSON.parse(req.headers.get('x-user'));
      const core = await this.load();
      if (!core) return new Response('Stanza inesistente', { status: 404 });
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.state.acceptWebSocket(server);
      server.serializeAttachment(user);
      let changed = false;
      try { changed = core.join(user); } catch (e) { server.send(JSON.stringify({ t: 'error', msg: e.message, fatal: true })); }
      if (changed) { await this.save(); this.broadcast(); }
      else server.send(JSON.stringify(core.viewsFor(user.id)));
      return new Response(null, { status: 101, webSocket: client });
    }
    return new Response('?', { status: 404 });
  }
  async webSocketMessage(ws, raw) {
    const user = ws.deserializeAttachment();
    const core = await this.load();
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    if (msg.t === 'ping') { ws.send('{"t":"pong"}'); return; }
    try {
      if (core.handle(user.id, msg)) { await this.save(); this.broadcast(); }
    } catch (e) { ws.send(JSON.stringify({ t: 'error', msg: e.message })); ws.send(JSON.stringify(core.viewsFor(user.id))); }
  }
  async webSocketClose(ws) { try { ws.close(); } catch {} }
}

export class Lobby {
  constructor(state) { this.state = state; }
  async fetch(req) {
    const url = new URL(req.url);
    const rooms = (await this.state.storage.get('rooms')) || {};
    const now = Date.now();
    for (const [k, r] of Object.entries(rooms)) if (now - (r.updated || r.created) > 1000 * 60 * 60 * 24 * 3) delete rooms[k];
    if (url.pathname === '/upsert') {
      const s = await req.json(); s.updated = now; rooms[s.code] = s;
      await this.state.storage.put('rooms', rooms);
      return new Response('ok');
    }
    return new Response(JSON.stringify(Object.values(rooms).sort((a, b) => b.updated - a.updated)), { headers: { 'content-type': 'application/json' } });
  }
}
