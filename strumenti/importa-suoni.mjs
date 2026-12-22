// Importa i suoni da una cartella (es. un pacchetto per EDOPRO scaricato sul tuo PC).
// Copia in public/suoni/ i file che hanno i nomi riconosciuti (summon.wav, chain.wav, ...) e aggiorna l'elenco.
//   node strumenti/importa-suoni.mjs "C:\percorso\della\cartella"
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { SOUND_NAMES } from '../src/client/soundnames.js';
const src = process.argv[2];
if (!src || !fs.existsSync(src)) { console.log('Uso: node strumenti/importa-suoni.mjs "cartella con i suoni"'); process.exit(1); }
const dest = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'suoni');
fs.mkdirSync(dest, { recursive: true });
const found = {};
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.isDirectory() - b.isDirectory())) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else { const m = f.name.match(/^(.+)\.(wav|mp3|ogg)$/i); if (m && SOUND_NAMES.includes(m[1].toLowerCase()) && !found[m[1].toLowerCase()]) found[m[1].toLowerCase()] = p; } } })(src);
for (const f of fs.readdirSync(dest)) if (/\.(wav|mp3|ogg)$/i.test(f)) fs.unlinkSync(path.join(dest, f));
const list = [];
for (const [n, p] of Object.entries(found)) { const out = n + path.extname(p).toLowerCase(); fs.copyFileSync(p, path.join(dest, out)); list.push(out); }
fs.writeFileSync(path.join(dest, 'elenco.json'), JSON.stringify(list, null, 1));
console.log('Importati ' + list.length + ' suoni: ' + list.join(', '));
const missing = SOUND_NAMES.filter(n => !found[n]);
if (missing.length) console.log('Restano quelli generati per: ' + missing.join(', '));
console.log('Ora pubblica con: un nuovo deploy');
