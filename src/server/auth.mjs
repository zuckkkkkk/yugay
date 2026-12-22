// Password con PBKDF2, sessione con token firmato HMAC (WebCrypto).
const enc = new TextEncoder();
const hex = buf => Buffer.from(buf).toString('hex');
export const ITERATIONS = 600000;
const OLD_ITERATIONS = 100000; // account creati con la versione Cloudflare

export async function hashPassword(pass, salt, iterations = ITERATIONS) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations }, key, 256));
}
export const newSalt = () => hex(crypto.getRandomValues(new Uint8Array(16)));
const hmacKey = secret => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function makeToken(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body));
  return body + '.' + Buffer.from(sig).toString('base64url');
}
export async function verifyToken(token, secret) {
  if (typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  try {
    if (!await crypto.subtle.verify('HMAC', await hmacKey(secret), Buffer.from(sig, 'base64url'), enc.encode(body))) return null;
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.exp && Date.now() < p.exp ? p : null;
  } catch { return null; }
}
export async function checkPassword(user, pass) {
  // il conto si fa anche se l'utente non esiste, così i tempi di risposta non rivelano i nomi validi
  const u = user || { salt: 'nessuno', hash: '', iter: ITERATIONS };
  const h = await hashPassword(String(pass || ''), u.salt, u.iter || OLD_ITERATIONS);
  return !!user && h === u.hash;
}
