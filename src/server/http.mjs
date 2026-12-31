// Aiuti per le rotte di Next: sessione dal cookie, corpo JSON con limite, errori come { error }.
export const COOKIE = 'yugay_s';
const MAX_BODY = 64 * 1024;

export function getHub() {
  const h = globalThis.__yugayHub;
  if (!h) throw new Error('Avvia l\'app con "npm run dev" o "npm start" (server.mjs), non con next dev/start');
  return h;
}
export const json = (o, status = 200, headers = {}) => Response.json(o, { status, headers: { 'cache-control': 'no-store', ...headers } });
export function cookieFrom(header) {
  for (const part of String(header || '').split(';')) { const i = part.indexOf('='); if (part.slice(0, i).trim() === COOKIE) return part.slice(i + 1).trim(); }
  return null;
}
export const clientIp = req => (req.headers.get('x-forwarded-for') || '').split(',').pop().trim() || 'diretto';
export function sessionCookie(req, value, maxAge) {
  const https = (req.headers.get('x-forwarded-proto') || '').split(',')[0].trim() === 'https';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${https ? '; Secure' : ''}`;
}
export async function readJson(req, max = MAX_BODY) {
  // il tipo esatto: "text/plain; x=application/json" un altro sito può mandarlo senza preflight
  if ((req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase() !== 'application/json') throw Object.assign(new Error('Serve un corpo JSON'), { status: 415 });
  const chunks = []; let n = 0;
  for await (const c of req.body || []) { n += c.length; if (n > max) throw Object.assign(new Error('Richiesta troppo grande'), { status: 413 }); chunks.push(c); }
  try { const o = JSON.parse(Buffer.concat(chunks).toString() || '{}'); if (o && typeof o === 'object') return o; } catch {}
  throw Object.assign(new Error('JSON non valido'), { status: 400 });
}
// route(fn, { admin, open, body }): fn riceve { req, hub, me, params, body }; body = true oppure i byte massimi
export const route = (fn, { admin = false, open = false, body = false } = {}) => async (req, ctx) => {
  try {
    const hub = getHub();
    // prima il corpo e poi la sessione: durante un invio lento l'account può essere eliminato
    if (body !== true && body && !(await hub.session(cookieFrom(req.headers.get('cookie'))))?.admin) return json({ error: 'Solo per amministratori' }, 403); // prima di leggere un corpo grande
    const data = body && ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readJson(req, body === true ? undefined : body) : {};
    const me = open ? null : await hub.session(cookieFrom(req.headers.get('cookie')));
    if (!open && !me) return json({ error: 'Devi fare il login' }, 401);
    if (admin && !me.admin) return json({ error: 'Solo per amministratori' }, 403);
    return await fn({ req, hub, me, params: await ctx.params, body: data });
  } catch (e) {
    if (e.status) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Errore del server' }, 500);
  }
};
