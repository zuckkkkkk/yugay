// Un solo processo: pagine e API di Next + WebSocket delle partite (/ws/CODICE).
import http from 'node:http';
import path from 'node:path';
import next from 'next';
import { WebSocketServer } from 'ws';
import { createHub } from './src/server/hub.mjs';
import { cookieFrom } from './src/server/http.mjs';

const dev = process.argv.includes('--dev');
const port = +process.env.PORT || 3000;
const dir = path.resolve(process.env.DATA_DIR || 'data');

let oldUsers = null;
if (process.env.USERS) { try { oldUsers = JSON.parse(process.env.USERS); } catch { console.error('USERS non è un JSON valido: lo ignoro'); } }
const hub = await createHub({ dir, secret: process.env.SECRET, adminUser: process.env.ADMIN_USER, adminPassword: process.env.ADMIN_PASSWORD, oldUsers });
globalThis.__yugayHub = hub;

const app = next({ dev, dir: import.meta.dirname, port });
await app.prepare();
const handle = app.getRequestHandler(), handleUpgrade = app.getUpgradeHandler();

const server = http.createServer((req, res) => handle(req, res));
const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024, perMessageDeflate: { threshold: 2048 } });
const refuse = (sock, line) => sock.end('HTTP/1.1 ' + line + '\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');

server.on('upgrade', async (req, sock, head) => {
  sock.on('error', () => {});
  const pathname = req.url.split('?')[0];
  if (!pathname.startsWith('/ws/')) { if (dev) handleUpgrade(req, sock, head); else refuse(sock, '404 Not Found'); return; }
  try {
    // solo dalle pagine di questo sito: il cookie da solo non basta
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    if (!req.headers.origin || new URL(req.headers.origin).host !== host) return refuse(sock, '403 Forbidden');
    const code = pathname.slice(4);
    if (!/^[A-Z]{4}$/.test(code)) return refuse(sock, '404 Not Found');
    const me = await hub.session(cookieFrom(req.headers.cookie));
    // senza sessione apro e chiudo con 4001: il browser così sa che deve rifare il login
    wss.handleUpgrade(req, sock, head, ws => {
      ws.on('error', () => {}); // subito: anche chi sto per chiudere può mandare dati non validi
      if (me) { ws.alive = true; ws.on('pong', () => { ws.alive = true; }); hub.connect(ws, me, code); } else ws.close(4001, 'login');
    });
  } catch (e) { console.error(e); refuse(sock, '400 Bad Request'); }
});

// connessioni morte (telefono in tasca, rete persa) chiuse entro un minuto
const beat = setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
  try { hub.kick(); } catch (e) { console.error(e); } // account cambiati da riga di comando
}, 30000);
const purge = setInterval(() => { try { hub.purge(); } catch (e) { console.error(e); } }, 6 * 60 * 60 * 1000);
hub.purge();

server.listen(port, '0.0.0.0', () => console.log('Yugay attivo sulla porta ' + port + ', dati in ' + dir));

let closing = false;
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => {
  if (closing) return; closing = true;
  clearInterval(beat); clearInterval(purge);
  server.close(() => process.exit(0)); server.closeIdleConnections();
  hub.close();
  setTimeout(() => process.exit(0), 3000).unref();
});
