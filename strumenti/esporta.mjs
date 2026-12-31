// Scarica dal sito su Cloudflare account, mazzi, birre, rarità, profili e replay in un file da caricare sul nuovo server (pagina Account).
// uso, dalla cartella del simulatore: npm run esporta
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
const SITO = (process.argv[2] || 'https://teletubbylandia-duel.misterduel.workers.dev').replace(/\/$/, ''), FILE = 'salvataggi-teletubbylandia.json';
const chiave = process.env.ESPORTA || crypto.randomBytes(32).toString('hex'), locale = !!process.env.ESPORTA;
const wrangler = (args, input) => { const r = spawnSync('npx wrangler ' + args, { input, shell: true, stdio: ['pipe', 'inherit', 'inherit'] }); if (r.status) throw new Error('wrangler non ha funzionato'); };
const pagina = async dopo => { const r = await fetch(SITO + '/api/esporta' + (dopo ? '?dopo=' + encodeURIComponent(dopo) : ''), { headers: { 'x-chiave': chiave } }); if (!r.ok) throw new Error('Il sito ha risposto ' + r.status + (r.status === 404 ? ': hai già fatto npm run deploy con questa versione?' : '')); return r.json(); };
let messo = false;
try {
  if (!locale) { console.log('Apro la porta per l\'esportazione…'); wrangler('secret put ESPORTA', chiave); messo = true; }
  let p; for (let i = 0; ; i++) { try { p = await pagina(); break; } catch (e) { if (i >= 20 || locale) throw e; await new Promise(r => setTimeout(r, 3000)); } }
  const dati = { v: 1, quando: new Date().toISOString(), users: p.users, kv: { ...p.kv } };
  while (p.dopo) { p = await pagina(p.dopo); Object.assign(dati.kv, p.kv); }
  fs.writeFileSync(FILE, JSON.stringify(dati));
  const n = k => Object.keys(dati.kv).filter(x => x.startsWith(k)).length;
  console.log(`\nFatto: ${FILE}\n${Object.keys(dati.users).length} account, ${n('wallet:')} portafogli di birre, ${n('decks:')} elenchi di mazzi, ${n('rep:')} replay.\nContiene i dati degli account: non metterlo su GitHub e cancellalo dopo averlo caricato.`);
} catch (e) { console.error('\nNon riuscito: ' + e.message); process.exitCode = 1; }
finally { if (messo) { console.log('Richiudo la porta…'); try { wrangler('secret delete ESPORTA', 'y\n'); } catch { console.error('Toglila a mano con: npx wrangler secret delete ESPORTA'); process.exitCode = 1; } } }
