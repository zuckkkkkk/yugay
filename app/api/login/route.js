import { route, json, clientIp, sessionCookie } from '@/src/server/http.mjs';
import { limiter } from '@/src/server/limiter.mjs';

const perUser = limiter(8, 10 * 60 * 1000), perIp = limiter(40, 10 * 60 * 1000);
export const POST = route(async ({ req, hub, body: b }) => {
  const ip = clientIp(req), key = ip + '|' + String(b.user || '').trim().toLowerCase().slice(0, 40);
  if (perUser.blocked(key) || perIp.blocked(ip)) return json({ error: 'Troppi tentativi: riprova tra 10 minuti' }, 429);
  // l'errore si conta prima di verificare, così le richieste in parallelo non aggirano il limite
  perUser.fail(key); perIp.fail(ip);
  const r = await hub.login(b.user, b.pass);
  if (!r) return json({ error: 'Nome utente o password sbagliati' }, 401);
  perUser.clear(key); perIp.undo(ip);
  // il gioco guarda se ha un token: la sessione vera sta nel cookie, che lo script non può leggere
  return json({ ...r.user, token: 'cookie', ranked: true }, 200, { 'set-cookie': sessionCookie(req, r.token, r.maxAge) });
}, { open: true, body: true });
