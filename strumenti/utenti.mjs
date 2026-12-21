// Gestione account (niente registrazione: gli account li creiamo noi).
//   node strumenti/utenti.mjs aggiungi <username> <password> [Nome visualizzato]
//   node strumenti/utenti.mjs rimuovi <username>
//   node strumenti/utenti.mjs elenco
// Gli account stanno in utenti.json. Per Cloudflare poi: npm run utenti-online (carica utenti.json come segreto USERS)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword, newSalt } from '../server/auth.mjs';
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'utenti.json');
const users = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const [cmd, user, pass, ...nm] = process.argv.slice(2);
if (cmd === 'aggiungi' && user && pass) {
  const salt = newSalt();
  users[user.toLowerCase()] = { name: nm.join(' ') || user, salt, hash: await hashPassword(pass, salt) };
  fs.writeFileSync(file, JSON.stringify(users, null, 2));
  console.log('Account "' + user.toLowerCase() + '" salvato. Ricordati di caricarlo online: npm run utenti-online');
} else if (cmd === 'rimuovi' && user) {
  delete users[user.toLowerCase()]; fs.writeFileSync(file, JSON.stringify(users, null, 2)); console.log('Rimosso ' + user);
} else if (cmd === 'elenco') {
  for (const [k, v] of Object.entries(users)) console.log(k + '  (' + v.name + ')');
} else {
  console.log('Uso:\n  node strumenti/utenti.mjs aggiungi <username> <password> [Nome]\n  node strumenti/utenti.mjs rimuovi <username>\n  node strumenti/utenti.mjs elenco');
}
