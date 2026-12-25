// Server locale (per provare sul PC o in alternativa a Cloudflare). Nessuna dipendenza: basta Node 18+.
//   node local/server.mjs [porta]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { RoomCore } from '../public/shared/room.mjs';
import { login, verifyToken } from '../server/auth.mjs';
import { handleData, addReplay } from '../server/store.mjs';
import { betOp, readBet, playersFor, runMsg, settleBet } from '../server/bets.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const PORT = +process.argv[2] || +process.env.PORT || 8787;
const DATA = path.join(ROOT, 'local', 'dati');
fs.mkdirSync(DATA, { recursive: true });
const secretFile = path.join(DATA, 'segreto.txt');
if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(32).toString('hex'));
const SECRET = fs.readFileSync(secretFile, 'utf8').trim();
const usersFile = path.join(ROOT, 'utenti.json');
const users = () => fs.existsSync(usersFile) ? JSON.parse(fs.readFileSync(usersFile, 'utf8')) : {};
const roomsFile = path.join(DATA, 'stanze.json');
const rooms = new Map();
try { for (const d of JSON.parse(fs.readFileSync(roomsFile, 'utf8'))) rooms.set(d.code, new RoomCore(d)); } catch {}
let saveT = null;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => fs.writeFileSync(roomsFile, JSON.stringify([...rooms.values()].map(r => r.d))), 500); };
const sockets = new Map(); // code -> Set of {ws, user}
// mazzi e replay: archivio chiave/valore salvato in local/dati/dati.json
const kvFile = path.join(DATA, 'dati.json');
const kvMap = new Map(); try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(kvFile, 'utf8')))) kvMap.set(k, v); } catch {}
let kvT = null;
const kvSave = () => { clearTimeout(kvT); kvT = setTimeout(() => fs.writeFileSync(kvFile, JSON.stringify(Object.fromEntries(kvMap))), 300); };
const kv = { get: async k => structuredClone(kvMap.get(k)), put: async (k, v) => { kvMap.set(k, structuredClone(v)); kvSave(); }, delete: async k => { kvMap.delete(k); kvSave(); } };
async function afterHandle(code) {
  const room = rooms.get(code); if (!room) return false;
  await settleBet(room, b => betOp(kv, b));
  for (const rec of room.outReplays.splice(0)) await addReplay(kv, rec);
  if (room.deleteMe) {
    rooms.delete(code); save();
    for (const c of sockets.get(code) || []) { wsSend(c.sock, JSON.stringify({ t: 'deleted', msg: room.deleteWhy })); try { c.sock.end(); } catch {} }
    sockets.delete(code);
    return false;
  }
  save(); return true;
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };
const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
const readBody = req => new Promise(r => { let b = ''; req.on('data', d => b += d); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch { r({}); } }); });
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => Array.from({ length: 4 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');

async function auth(req, url) {
  const h = req.headers.authorization || '';
  return verifyToken(h.startsWith('Bearer ') ? h.slice(7) : url.searchParams.get('token'), SECRET);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/api/login' && req.method === 'POST') {
      const b = await readBody(req);
      const r = await login(users(), b.user, b.pass, SECRET);
      return r ? send(res, 200, r) : send(res, 401, { error: 'Nome utente o password sbagliati' });
    }
    if (p.startsWith('/api/')) {
      const u = await auth(req, url); if (!u) return send(res, 401, { error: 'Devi fare il login' });
      const me = { id: u.id, name: u.name };
      if (p === '/api/me') return send(res, 200, me);
      if (p.startsWith('/api/decks') || p.startsWith('/api/replays') || p.startsWith('/api/wallet') || p.startsWith('/api/profile')) {
        const b = (req.method === 'POST' || req.method === 'PUT') ? await readBody(req) : {};
        const r = await handleData(kv, me, req.method, p, b);
        return r ? send(res, r[0], r[1]) : send(res, 404, { error: 'Non trovato' });
      }
      if (p === '/api/rooms' && req.method === 'GET') {
        const list = [...rooms.values()].map(r => ({ ...r.summary(), members: [...new Set(r.d.players.map(x => x.id))] }))
          .filter(x => RoomCore.listed(x, me.id)).sort((a, b) => b.created - a.created);
        return send(res, 200, { rooms: list });
      }
      const dm = p.match(/^\/api\/rooms\/([A-Z]{4})\/delete$/);
      if (dm && req.method === 'POST') {
        const room = rooms.get(dm[1]);
        if (!room) return send(res, 200, { ok: true });
        try { room.handle(me, { t: 'delete' }); } catch (e) { return send(res, 400, { error: e.message }); }
        await afterHandle(dm[1]);
        return send(res, 200, { ok: true });
      }
      if (p === '/api/players' && req.method === 'GET') return send(res, 200, { players: playersFor(users(), me) });
      if (p === '/api/rooms' && req.method === 'POST') {
        const b = await readBody(req);
        let bet;
        if (b.bet) {
          try { bet = readBet(b.bet, me, users()); } catch (e) { return send(res, 400, { error: e.message }); }
          const c = await betOp(kv, { op: 'check', stake: bet.beers, host: me, foe: bet.foe }); if (c.error) return send(res, 400, { error: c.error });
        }
        let code; do code = newCode(); while (rooms.has(code));
        try { rooms.set(code, RoomCore.create(code, me, !!b.solo, b.format, b.deck, bet)); } catch (e) { return send(res, 400, { error: e.message }); }
        save();
        return send(res, 200, { code });
      }
      return send(res, 404, { error: 'Non trovato' });
    }
    let f = path.normalize(path.join(PUB, p === '/' ? 'index.html' : decodeURIComponent(p)));
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(PUB, 'index.html');
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  } catch (e) { console.error(e); send(res, 500, { error: String(e.message) }); }
});

// ---- WebSocket minimale ----
function wsSend(sock, str) {
  const data = Buffer.from(str);
  let head;
  if (data.length < 126) head = Buffer.from([0x81, data.length]);
  else if (data.length < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(data.length, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(data.length), 2); }
  try { sock.write(Buffer.concat([head, data])); } catch {}
}
function broadcast(code) {
  const room = rooms.get(code);
  for (const c of sockets.get(code) || []) wsSend(c.sock, JSON.stringify(room.viewsFor(c.user.id, true)));
}
server.on('upgrade', async (req, sock) => {
  const url = new URL(req.url, 'http://x');
  const m = url.pathname.match(/^\/ws\/([A-Z]{4})$/);
  const u = await auth(req, url);
  if (!m || !u || !rooms.has(m[1])) { sock.end('HTTP/1.1 404 Not Found\r\n\r\n'); return; }
  const key = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + key + '\r\n\r\n');
  const code = m[1], user = { id: u.id, name: u.name }, room = rooms.get(code);
  const conn = { sock, user };
  if (!sockets.has(code)) sockets.set(code, new Set());
  sockets.get(code).add(conn);
  if (room.betDue()) await afterHandle(code); // piatto rimasto da pagare o da restituire
  wsSend(sock, JSON.stringify(room.viewsFor(user.id)));
  let buf = Buffer.alloc(0);
  sock.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (buf.length < 2) return;
      const op = buf[0] & 0x0f; let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const masked = buf[1] & 0x80; const mask = masked ? buf.slice(off, off + 4) : null; if (masked) off += 4;
      if (buf.length < off + len) return;
      const payload = buf.slice(off, off + len); buf = buf.slice(off + len);
      if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      if (op === 8) { sock.end(); return; }
      if (op === 9) { sock.write(Buffer.concat([Buffer.from([0x8a, payload.length]), payload])); continue; }
      if (op !== 1) continue;
      let msg; try { msg = JSON.parse(payload.toString()); } catch { continue; }
      if (msg.t === 'ping') { wsSend(sock, '{"t":"pong"}'); continue; }
      if (!rooms.has(code)) { wsSend(sock, '{"t":"deleted"}'); continue; }
      runMsg(room, user, msg, b => betOp(kv, b)).then(ok => ok && afterHandle(code)).then(ok => { if (ok) broadcast(code); }).catch(async e => {
        if (room.betDue()) { await afterHandle(code); broadcast(code); }
        wsSend(sock, JSON.stringify({ t: 'error', msg: e.message })); wsSend(sock, JSON.stringify(room.viewsFor(user.id)));
      });
    }
  });
  const bye = () => sockets.get(code)?.delete(conn);
  sock.on('close', bye); sock.on('error', bye);
});

server.listen(PORT, () => {
  console.log('Simulatore Teletubbylandia attivo su http://localhost:' + PORT);
  if (!Object.keys(users()).length) console.log('ATTENZIONE: nessun account. Creane uno con: node strumenti/utenti.mjs aggiungi nome password');
});
