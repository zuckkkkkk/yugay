// Account: niente registrazione libera, li crea un amministratore (da /admin o con strumenti/utenti.mjs).
import { hashPassword, newSalt, checkPassword, ITERATIONS } from './auth.mjs';

const ID = /^(?!\.+$)[a-z0-9._-]{2,30}$/; // non solo punti: ".." in un indirizzo non arriva alla rotta
export const MIN_PASS = 8;
export const cleanId = s => String(s || '').trim().toLowerCase();
const fail = m => { throw Object.assign(new Error(m), { status: 400 }); };
const pub = u => ({ id: u.id, name: u.name, admin: !!u.admin, created: u.created, seen: u.seen || null });

export function userStore(db) {
  const admins = () => db.users().filter(u => u.admin);
  const passwordFields = async pass => {
    if (typeof pass !== 'string' || pass.length < MIN_PASS || pass.length > 200) fail('La password deve avere almeno ' + MIN_PASS + ' caratteri');
    const salt = newSalt();
    return { salt, hash: await hashPassword(pass, salt), iter: ITERATIONS };
  };
  const cleanName = (name, id) => String(name || '').trim().slice(0, 24) || id;
  return {
    get: id => db.user(id),
    list: () => db.users().map(pub),
    async create({ id, name, pass, admin }) {
      id = cleanId(id);
      if (!ID.test(id)) fail('Nome utente: da 2 a 30 caratteri, solo lettere, numeri, punto, trattino');
      if (db.user(id)) fail('Esiste già un account "' + id + '"');
      const pw = await passwordFields(pass);
      if (db.user(id)) fail('Esiste già un account "' + id + '"');
      db.putUser({ id, name: cleanName(name, id), ...pw, admin: !!admin });
      return pub(db.user(id));
    },
    // cambiare password o permessi rinnova "ver" e chiude le sessioni aperte di quell'account
    async update(id, { name, pass, admin }) {
      const pw = pass !== undefined ? await passwordFields(pass) : null;
      const u = db.user(id);
      if (!u) fail('Account inesistente');
      const next = { ...u, ...(pw || {}) };
      if (name !== undefined) next.name = cleanName(name, id);
      if (admin !== undefined) {
        if (!admin && u.admin && admins().length === 1) fail('Serve almeno un amministratore');
        next.admin = admin ? 1 : 0;
      }
      if (pw || !!next.admin !== !!u.admin) next.ver = null;
      db.putUser(next);
      return pub(db.user(id));
    },
    remove(id) {
      const u = db.user(id);
      if (!u) fail('Account inesistente');
      if (u.admin && admins().length === 1) fail('Serve almeno un amministratore');
      db.deleteUser(id);
    },
    async check(id, pass) {
      const u = db.user(cleanId(id));
      return await checkPassword(u, pass) ? u : null;
    },
    // formato del vecchio utenti.json: { username: { name, salt, hash } }
    // all'avvio non riporta in vita gli account eliminati
    importOld(users, skipDeleted) {
      let n = 0;
      for (const [k, u] of Object.entries(users || {})) {
        const id = cleanId(k);
        if (!u || !u.salt || !u.hash || db.user(id) || (skipDeleted && db.deleted(id))) continue;
        db.putUser({ id, name: cleanName(u.name, id), salt: u.salt, hash: u.hash, iter: 100000, admin: false });
        n++;
      }
      return n;
    },
  };
}
