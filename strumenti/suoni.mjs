// Aggiorna public/suoni/elenco.json con i file audio presenti in public/suoni/
// (servono nomi come activate.wav, summon.wav, ... vedi public/sound.js). uso: node strumenti/suoni.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'suoni');
const files = fs.readdirSync(dir).filter(f => /\.(wav|mp3|ogg)$/i.test(f));
fs.writeFileSync(path.join(dir, 'elenco.json'), JSON.stringify(files, null, 1));
console.log('Suoni trovati: ' + (files.join(', ') || 'nessuno (si usano quelli generati)'));
