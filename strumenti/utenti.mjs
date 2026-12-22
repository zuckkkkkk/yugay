// Account da riga di comando (di solito basta la pagina /admin). Funziona anche con l'app accesa.
import path from 'node:path';
import fs from 'node:fs';
import { openDb } from '../src/server/db.mjs';
import { userStore, cleanId } from '../src/server/users.mjs';
const db = openDb(path.resolve(process.env.DATA_DIR || 'data')), users = userStore(db);
const [cmd, user, pass, ...nm] = process.argv.slice(2);
const id = cleanId(user);
try {
  if (cmd === 'aggiungi' && user && pass) { await users.create({ id, pass, name: nm.join(' ') || user }); console.log('Creato ' + id); }
  else if (cmd === 'password' && user && pass) { await users.update(id, { pass }); console.log('Password cambiata per ' + id); }
  else if (cmd === 'admin' && user) { await users.update(id, { admin: true }); console.log(id + ' ora è amministratore'); }
  else if (cmd === 'rimuovi' && user) { users.remove(id); console.log('Rimosso ' + id); }
  else if (cmd === 'importa' && user) console.log('Importati ' + users.importOld(JSON.parse(fs.readFileSync(user, 'utf8'))) + ' account');
  else if (cmd === 'elenco') for (const u of users.list()) console.log(u.id + '  (' + u.name + ')' + (u.admin ? '  amministratore' : ''));
  else console.log('Uso: node strumenti/utenti.mjs aggiungi <username> <password> [Nome] | password <username> <nuova> | admin <username> | rimuovi <username> | importa <utenti.json> | elenco');
} catch (e) { console.error(e.message); process.exitCode = 1; }
db.close();
