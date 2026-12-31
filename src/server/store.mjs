// Dati dei giocatori (mazzi e replay) sopra un archivio chiave/valore qualsiasi:
// kv = { get(k), put(k, v), delete(k) } (asincroni). Su Cloudflare è lo storage del Durable Object "Lobby",
// in locale un file JSON.
import { cleanDeck, deckProblems } from '../../public/shared/decks.mjs';
import { RAR, cleanRar, canHave, openPack, grant, ownedOf, MAX_COPIES, FRAG_DUP, FRAG_TICKET, PACK_CARDS, LESSON_BEERS, WIN_BEERS, DAILY_BEERS, PACKS, PACK_COST, MAX_OPEN } from '../../public/shared/rarity.mjs';
import { CARDS } from '../../public/carddata.mjs';
import { XP_BEER } from '../../public/shared/level.mjs';
import { LESSON_IDS } from '../../public/tutorial/ids.mjs';
import { TAGS, MAX_TAGS, MAX_REPS, rappresentative } from '../../public/shared/replay.mjs';

const DAY = 24 * 60 * 60 * 1000;
export const REPLAY_DAYS = 3;
const MAX_DECKS = 40, MAX_REPLAYS = 200, MAX_FAV = 100;

const alive = (rec, now) => rec && ((rec.favCount || 0) > 0 || now - rec.created < REPLAY_DAYS * DAY);
export const replayExpired = (rec, now) => !alive(rec, now);
// le etichette, le carte scelte, il lucchetto (fav) e «pubblico» sono di ciascun giocatore: stanno nella sua voce, non nel replay
const summary = (rec, e, uid) => ({
  id: rec.id, created: rec.created, format: rec.format, solo: rec.solo, duelNo: rec.duelNo, bet: rec.bet || 0, score: rec.score,
  players: rec.players.map(p => ({ id: p.id, name: p.name, deck: p.deck })), winner: rec.winner, reason: rec.reason, turns: rec.turns, first: rec.first ?? null,
  reps: rec.players.map((p, i) => (e.reps && p.id === uid && (!rec.solo || !i) ? e.reps : (rec.reps && rec.reps[i]) || rappresentative(rec.decks && rec.decks[i]))),
  tags: e.tags || [], pub: !!e.pub, fav: !!e.fav, own: !!e.own, expires: e.fav ? null : rec.created + REPLAY_DAYS * DAY,
});

// un replay che nessuno dei giocatori ha più in elenco non serve: resterebbe sul disco fino alla scadenza
async function dropUnused(kv, id) {
  const rec = await kv.get('rep:' + id);
  if (!rec || rec.favCount > 0) return;
  for (const p of rec.players) if (((await kv.get('ul:' + p.id)) || []).some(e => e.id === id)) return;
  await kv.delete('rep:' + id);
}
// salva l'elenco di un giocatore; oltre il limite escono i più vecchi, mai quelli con il lucchetto
async function putList(kv, uid, list) {
  let over = list.length - MAX_REPLAYS;
  const out = [];
  for (let i = list.length - 1; i >= 0 && over > 0; i--) if (!list[i].fav) { out.push(...list.splice(i, 1)); over--; }
  await kv.put('ul:' + uid, list);
  for (const e of out) await dropUnused(kv, e.id);
}

export async function addReplay(kv, rec) {
  if (await kv.get('rep:' + rec.id)) return; // già registrato
  // birre a chi vince una partita 1 contro 1 (nel match al meglio di 3, a match finito); mai da soli
  if (rec.prize && !rec.solo) { const w = await getWallet(kv, rec.prize); w.beers += WIN_BEERS; w.xp += WIN_BEERS * XP_BEER; await kv.put('wallet:' + rec.prize, w); }
  rec.favCount = 0;
  await kv.put('rep:' + rec.id, rec);
  for (const uid of new Set(rec.players.map(p => p.id))) {
    const list = (await kv.get('ul:' + uid)) || [];
    list.unshift({ id: rec.id, fav: false, own: true, added: Date.now() });
    await putList(kv, uid, list);
  }
}

const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
export async function getWallet(kv, uid) {
  const w = (await kv.get('wallet:' + uid)) || {};
  if (w.xp === undefined) { w.xp = XP_BEER * await pastBeers(kv, uid, w); if (w.xp) await kv.put('wallet:' + uid, w); }
  return { beers: w.beers || 0, xp: w.xp, claimed: w.claimed || [], owned: w.owned || {}, frags: w.frags || {}, tickets: w.tickets || {}, pity: w.pity || {}, day: w.day || '' };
}
// il giorno del premio di accesso cambia a mezzanotte in Italia
export const giorno = (t = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(t);

// birre guadagnate prima che esistesse l'esperienza. Lezioni: elenco sul conto. Vittorie: replay che hanno pagato il premio.
// Se qualche replay è stato cancellato o è scaduto si guarda quanto è rimasto e quanto è stato speso (tolte le poste vinte e perse),
// arrotondando per difetto a vittorie intere.
async function pastBeers(kv, uid, w) {
  const lessons = (w.claimed || []).length * LESSON_BEERS; let wins = 0, bets = 0;
  for (const e of (await kv.get('ul:' + uid)) || []) {
    const r = await kv.get('rep:' + e.id); if (!r || r.solo) continue;
    if (r.prize === uid) wins++;
    if (r.bet && r.players.some(p => p.id === uid)) bets += r.players[r.winner].id === uid ? r.bet : -r.bet;
  }
  const sum = o => Object.values(o || {}).reduce((a, n) => a + n, 0);
  const cards = Object.values(w.owned || {}).reduce((a, o) => a + sum(o), 0) + sum(w.frags) / FRAG_DUP + sum(w.tickets) * FRAG_TICKET / FRAG_DUP;
  const seen = (w.beers || 0) + Math.floor(cards / PACK_CARDS) * PACK_COST - bets;
  return lessons + WIN_BEERS * Math.max(wins, Math.floor((seen - lessons) / WIN_BEERS));
}

// gestisce /api/decks... e /api/replays... ; ritorna [status, oggetto] oppure null se la rotta non è sua
export async function handleData(kv, me, method, path, body) {
  const now = Date.now();
  // ---- mazzi ----
  if (path === '/api/decks' && method === 'GET') return [200, { decks: (await kv.get('decks:' + me.id)) || [] }];
  let m = path.match(/^\/api\/decks\/([\w-]{1,40})$/);
  if (m && method === 'PUT') {
    const decks = (await kv.get('decks:' + me.id)) || [];
    const d = cleanDeck({ ...body, id: m[1] }); d.updated = now; d.valid = deckProblems(d).length === 0;
    // solo le copie che si hanno davvero
    if (d.rar) { const w = await getWallet(kv, me.id); for (const [k, a] of Object.entries(d.rar)) { const n = {}; d.rar[k] = a.map(r => r === 'c' || (n[r] = (n[r] || 0) + 1) <= ownedOf(w, k, r) ? r : 'c'); } d.rar = cleanRar(d.rar, [...d.main, ...d.extra]); if (!Object.keys(d.rar).length) delete d.rar; }
    const i = decks.findIndex(x => x.id === d.id);
    if (i >= 0) decks[i] = d; else { if (decks.length >= MAX_DECKS) return [400, { error: 'Hai già ' + MAX_DECKS + ' mazzi: cancellane uno' }]; decks.push(d); }
    await kv.put('decks:' + me.id, decks);
    return [200, { deck: d }];
  }
  if (m && method === 'DELETE') {
    const decks = ((await kv.get('decks:' + me.id)) || []).filter(x => x.id !== m[1]);
    await kv.put('decks:' + me.id, decks);
    return [200, { ok: true }];
  }
  // ---- profilo: immagine e sfondo (illustrazioni delle carte) e una frase; degli altri si vede lo stesso ----
  if (path === '/api/profile' && method === 'POST') {
    const art = c => (typeof c === 'string' && Object.hasOwn(CARDS, c) && CARDS[c].set !== 'token' ? c : ''), b = body || {};
    const p = { avatar: art(b.avatar), cover: art(b.cover), motto: String(b.motto || '').replace(/\s+/g, ' ').trim().slice(0, 60) };
    await kv.put('prof:' + me.id, p); return [200, p];
  }
  const pm = path.match(/^\/api\/profile(?:\/([^/]{1,60}))?$/);
  if (pm && method === 'GET') { let id = me.id; try { if (pm[1]) id = decodeURIComponent(pm[1]); } catch { return [400, { error: 'Non valido' }]; } return [200, (await kv.get('prof:' + id)) || { avatar: '', cover: '', motto: '' }]; }
  // ---- birre, rarità e buste ----
  if (path === '/api/wallet' && method === 'GET') return [200, await getWallet(kv, me.id)];
  if (path === '/api/wallet/claim' && method === 'POST') {
    const ids = new Set((Array.isArray(body && body.lessons) ? body.lessons : []).map(String).filter(id => LESSON_IDS.includes(id)));
    const w = await getWallet(kv, me.id), fresh = [...ids].filter(id => !w.claimed.includes(id)), gained = fresh.length * LESSON_BEERS;
    if (gained) { w.claimed.push(...fresh); w.beers += gained; w.xp += gained * XP_BEER; await kv.put('wallet:' + me.id, w); }
    return [200, { ...w, gained }];
  }
  // premio di accesso: una volta al giorno per account, da qualsiasi dispositivo
  if (path === '/api/wallet/daily' && method === 'POST') {
    const w = await getWallet(kv, me.id), oggi = giorno(); if (w.day >= oggi) return [200, { ...w, gained: 0 }];
    w.day = oggi; w.beers += DAILY_BEERS; w.xp += DAILY_BEERS * XP_BEER; await kv.put('wallet:' + me.id, w); return [200, { ...w, gained: DAILY_BEERS }];
  }
  if (path === '/api/wallet/buy' && method === 'POST') {
    const code = String(body && body.code || ''), r = String(body && body.rarity || '');
    if (r === 'c' || !canHave(code, r)) return [400, { error: 'Rarità non disponibile per questa carta' }];
    const w = await getWallet(kv, me.id);
    if (ownedOf(w, code, r) >= MAX_COPIES) return [400, { error: 'Hai già ' + MAX_COPIES + ' copie di questa carta in questa rarità' }];
    if (w.beers < RAR[r].cost) return [400, { error: 'Birre insufficienti: ne servono ' + RAR[r].cost }];
    w.beers -= RAR[r].cost; grant(w, code, r); await kv.put('wallet:' + me.id, w);
    return [200, w];
  }
  // 100 frammenti di una rarità = 1 ticket di quella rarità
  if (path === '/api/wallet/ticket' && method === 'POST') {
    const r = String(body && body.rarity || ''), w = await getWallet(kv, me.id);
    if (!RAR[r] || (w.frags[r] || 0) < FRAG_TICKET) return [400, { error: 'Servono ' + FRAG_TICKET + ' frammenti della stessa rarità' }];
    w.frags[r] -= FRAG_TICKET; w.tickets[r] = (w.tickets[r] || 0) + 1; await kv.put('wallet:' + me.id, w);
    return [200, w];
  }
  // un ticket = una copia a scelta di quella rarità
  if (path === '/api/wallet/redeem' && method === 'POST') {
    const code = String(body && body.code || ''), r = String(body && body.rarity || ''), w = await getWallet(kv, me.id);
    if (r === 'c' || !canHave(code, r)) return [400, { error: 'Rarità non disponibile per questa carta' }];
    if (!(w.tickets[r] > 0)) return [400, { error: 'Non hai ticket ' + RAR[r].name }];
    if (ownedOf(w, code, r) >= MAX_COPIES) return [400, { error: 'Hai già ' + MAX_COPIES + ' copie di questa carta in questa rarità' }];
    w.tickets[r]--; grant(w, code, r); await kv.put('wallet:' + me.id, w);
    return [200, w];
  }
  if (path === '/api/wallet/open' && method === 'POST') {
    const pack = String(body && body.pack || ''), n = Number(body && body.n);
    if (!PACKS.some(p => p.id === pack) || !Number.isInteger(n) || n < 1 || n > MAX_OPEN) return [400, { error: 'Busta non valida' }];
    const w = await getWallet(kv, me.id);
    if (w.beers < n * PACK_COST) return [400, { error: 'Birre insufficienti: ne servono ' + n * PACK_COST }];
    w.beers -= n * PACK_COST; const opened = Array.from({ length: n }, () => openPack(w, pack, rnd));
    await kv.put('wallet:' + me.id, w);
    return [200, { ...w, opened }];
  }
  // ---- replay ----
  if (path === '/api/replays' && method === 'GET') {
    const list = (await kv.get('ul:' + me.id)) || [];
    const keep = [], out = [];
    for (const e of list) {
      const rec = await kv.get('rep:' + e.id);
      if (!alive(rec, now) || (!e.fav && now - rec.created >= REPLAY_DAYS * DAY)) {
        if (rec && !alive(rec, now)) await kv.delete('rep:' + e.id);
        continue;
      }
      keep.push(e); out.push(summary(rec, e, me.id));
    }
    if (keep.length !== list.length) await kv.put('ul:' + me.id, keep);
    return [200, { replays: out, max: MAX_REPLAYS }];
  }
  // replay resi pubblici da un giocatore: si vedono nel suo profilo
  m = path.match(/^\/api\/replays\/di\/([^/]{1,60})$/);
  if (m && method === 'GET') {
    let uid; try { uid = decodeURIComponent(m[1]); } catch { return [400, { error: 'Non valido' }]; }
    const out = []; for (const e of ((await kv.get('ul:' + uid)) || []).filter(x => x.pub && x.own)) { const rec = await kv.get('rep:' + e.id); if (alive(rec, now) && (e.fav || now - rec.created < REPLAY_DAYS * DAY)) out.push({ ...summary(rec, e, uid), own: false, fav: false }); }
    return [200, { replays: out }];
  }
  m = path.match(/^\/api\/replays\/([\w]{4,40})(\/fav|\/scheda)?$/);
  if (m) {
    const id = m[1];
    const rec = await kv.get('rep:' + id);
    const list = (await kv.get('ul:' + me.id)) || [];
    let e = list.find(x => x.id === id);
    if (method === 'GET' && !m[2]) {
      if (!alive(rec, now)) return [404, { error: 'Replay non trovato o scaduto (i replay non preferiti durano ' + REPLAY_DAYS + ' giorni)' }];
      if (!e) { e = { id, fav: false, own: false, added: now }; list.unshift(e); await putList(kv, me.id, list); }
      return [200, { replay: rec, entry: summary(rec, e, me.id) }];
    }
    // scheda del replay: pubblico o privato, etichette, carte rappresentative del proprio mazzo
    if (method === 'POST' && m[2] === '/scheda') {
      if (!rec || !e) return [404, { error: 'Replay non trovato' }];
      const b = body || {}, io = rec.players.findIndex(p => p.id === me.id);
      if (b.pub !== undefined) { if (!e.own) return [400, { error: 'Puoi rendere pubblici solo i tuoi duelli' }]; e.pub = !!b.pub; }
      if (Array.isArray(b.tags)) e.tags = [...new Set(b.tags.map(String).filter(x => TAGS.includes(x)))].slice(0, MAX_TAGS);
      if (Array.isArray(b.reps) && io >= 0) { const mie = new Set(((rec.decks && rec.decks[io]) || []).map(x => x[0])); e.reps = [...new Set(b.reps.map(String).filter(c => mie.has(c)))].slice(0, MAX_REPS); if (!e.reps.length) delete e.reps; }
      await kv.put('ul:' + me.id, list); return [200, { entry: summary(rec, e, me.id) }];
    }
    if (method === 'POST' && m[2]) {
      if (!rec || !e) return [404, { error: 'Replay non trovato' }];
      const fav = !!(body && body.fav);
      if (fav && !e.fav && list.filter(x => x.fav).length >= MAX_FAV) return [400, { error: 'Hai già ' + MAX_FAV + ' replay con il lucchetto: toglilo a uno' }];
      if (fav !== !!e.fav) { e.fav = fav; rec.favCount = Math.max(0, (rec.favCount || 0) + (fav ? 1 : -1)); await kv.put('rep:' + id, rec); await kv.put('ul:' + me.id, list); }
      return [200, { entry: summary(rec, e, me.id) }];
    }
    if (method === 'DELETE' && !m[2]) {
      if (e) {
        await kv.put('ul:' + me.id, list.filter(x => x.id !== id));
        if (rec && e.fav) { rec.favCount = Math.max(0, (rec.favCount || 0) - 1); await kv.put('rep:' + id, rec); }
        if (rec && !alive(rec, now)) await kv.delete('rep:' + id); else await dropUnused(kv, id);
      }
      return [200, { ok: true }];
    }
  }
  return null;
}
