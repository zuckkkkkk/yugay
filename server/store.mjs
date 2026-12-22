// Dati dei giocatori (mazzi e replay) sopra un archivio chiave/valore qualsiasi:
// kv = { get(k), put(k, v), delete(k) } (asincroni). Su Cloudflare è lo storage del Durable Object "Lobby",
// in locale un file JSON.
import { cleanDeck, deckProblems } from '../public/shared/decks.mjs';
import { RAR, isRarity, lessonPoints } from '../public/shared/rarity.mjs';
import { LESSON_IDS } from '../public/tutorial/ids.mjs';

const DAY = 24 * 60 * 60 * 1000;
export const REPLAY_DAYS = 3;
const MAX_DECKS = 40, MAX_REPLAYS = 200;

const alive = (rec, now) => rec && ((rec.favCount || 0) > 0 || now - rec.created < REPLAY_DAYS * DAY);
const summary = (rec, e) => ({ id: rec.id, created: rec.created, format: rec.format, solo: rec.solo, duelNo: rec.duelNo, score: rec.score, players: rec.players.map(p => ({ name: p.name, deck: p.deck })), winner: rec.winner, reason: rec.reason, turns: rec.turns, fav: !!e.fav, own: !!e.own, expires: e.fav ? null : rec.created + REPLAY_DAYS * DAY });

export async function addReplay(kv, rec) {
  rec.favCount = 0;
  await kv.put('rep:' + rec.id, rec);
  for (const uid of new Set(rec.players.map(p => p.id))) {
    const list = (await kv.get('ul:' + uid)) || [];
    list.unshift({ id: rec.id, fav: false, own: true, added: Date.now() });
    await kv.put('ul:' + uid, list.slice(0, MAX_REPLAYS));
  }
}

async function getWallet(kv, uid) {
  const w = (await kv.get('wallet:' + uid)) || {};
  return { points: w.points || 0, claimed: w.claimed || [], owned: w.owned || {} };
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
    // solo le rarità sbloccate
    if (d.rar) { const w = await getWallet(kv, me.id); for (const k of Object.keys(d.rar)) if (!(w.owned[k] || []).includes(d.rar[k])) delete d.rar[k]; if (!Object.keys(d.rar).length) delete d.rar; }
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
  // ---- punti e rarità ----
  if (path === '/api/wallet' && method === 'GET') return [200, await getWallet(kv, me.id)];
  if (path === '/api/wallet/claim' && method === 'POST') {
    const id = String(body && body.lesson || '');
    if (!LESSON_IDS.includes(id)) return [400, { error: 'Lezione sconosciuta' }];
    const w = await getWallet(kv, me.id);
    let gained = 0;
    if (!w.claimed.includes(id)) { gained = lessonPoints(id); w.claimed.push(id); w.points += gained; await kv.put('wallet:' + me.id, w); }
    return [200, { ...w, gained }];
  }
  if (path === '/api/wallet/buy' && method === 'POST') {
    const code = String(body && body.code || ''), r = String(body && body.rarity || '');
    if (!/^S?\d{2}$/.test(code) || !isRarity(r)) return [400, { error: 'Rarità non valida' }];
    const w = await getWallet(kv, me.id);
    const own = w.owned[code] || [];
    if (own.includes(r)) return [200, w];
    if (w.points < RAR[r].cost) return [400, { error: 'Punti insufficienti: servono ' + RAR[r].cost + ' punti' }];
    w.points -= RAR[r].cost; w.owned[code] = [...own, r]; await kv.put('wallet:' + me.id, w);
    return [200, w];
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
      keep.push(e); out.push(summary(rec, e));
    }
    if (keep.length !== list.length) await kv.put('ul:' + me.id, keep);
    return [200, { replays: out }];
  }
  m = path.match(/^\/api\/replays\/([\w]{4,40})(\/fav)?$/);
  if (m) {
    const id = m[1];
    const rec = await kv.get('rep:' + id);
    const list = (await kv.get('ul:' + me.id)) || [];
    let e = list.find(x => x.id === id);
    if (method === 'GET' && !m[2]) {
      if (!alive(rec, now)) return [404, { error: 'Replay non trovato o scaduto (i replay non preferiti durano ' + REPLAY_DAYS + ' giorni)' }];
      if (!e) { e = { id, fav: false, own: false, added: now }; list.unshift(e); await kv.put('ul:' + me.id, list.slice(0, MAX_REPLAYS)); }
      return [200, { replay: rec, entry: summary(rec, e) }];
    }
    if (method === 'POST' && m[2]) {
      if (!rec || !e) return [404, { error: 'Replay non trovato' }];
      const fav = !!(body && body.fav);
      if (fav !== !!e.fav) { e.fav = fav; rec.favCount = Math.max(0, (rec.favCount || 0) + (fav ? 1 : -1)); await kv.put('rep:' + id, rec); await kv.put('ul:' + me.id, list); }
      return [200, { entry: summary(rec, e) }];
    }
    if (method === 'DELETE' && !m[2]) {
      if (e) {
        await kv.put('ul:' + me.id, list.filter(x => x.id !== id));
        if (rec && e.fav) { rec.favCount = Math.max(0, (rec.favCount || 0) - 1); await kv.put('rep:' + id, rec); }
        if (rec && !alive(rec, now)) await kv.delete('rep:' + id);
      }
      return [200, { ok: true }];
    }
  }
  return null;
}
