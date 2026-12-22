// Dati dei giocatori (mazzi e replay) sopra un archivio chiave/valore qualsiasi:
// kv = { get(k), put(k, v), delete(k) }. Qui è la tabella "kv" di SQLite (db.mjs).
import { cleanDeck, deckProblems } from '../game/decks.mjs';

const DAY = 24 * 60 * 60 * 1000;
export const REPLAY_DAYS = 3;
const MAX_DECKS = 40, MAX_REPLAYS = 200, MAX_FAV = 100;

const alive = (rec, now) => rec && ((rec.favCount || 0) > 0 || now - rec.created < REPLAY_DAYS * DAY);
export const replayExpired = (rec, now) => !alive(rec, now);
const summary = (rec, e) => ({ id: rec.id, created: rec.created, format: rec.format, solo: rec.solo, duelNo: rec.duelNo, score: rec.score, players: rec.players.map(p => ({ name: p.name, deck: p.deck })), winner: rec.winner, reason: rec.reason, turns: rec.turns, fav: !!e.fav, own: !!e.own, expires: e.fav ? null : rec.created + REPLAY_DAYS * DAY });

// un replay che nessuno dei giocatori ha più in elenco non serve: resterebbe sul disco fino alla scadenza
async function dropUnused(kv, id) {
  const rec = await kv.get('rep:' + id);
  if (!rec || rec.favCount > 0) return;
  for (const p of rec.players) if (((await kv.get('ul:' + p.id)) || []).some(e => e.id === id)) return;
  await kv.delete('rep:' + id);
}
// salva l'elenco di un giocatore; oltre il limite escono i più vecchi, mai i preferiti
async function putList(kv, uid, list) {
  let over = list.length - MAX_REPLAYS;
  const out = [];
  for (let i = list.length - 1; i >= 0 && over > 0; i--) if (!list[i].fav) { out.push(...list.splice(i, 1)); over--; }
  await kv.put('ul:' + uid, list);
  for (const e of out) await dropUnused(kv, e.id);
}

export async function addReplay(kv, rec) {
  rec.favCount = 0;
  await kv.put('rep:' + rec.id, rec);
  for (const uid of new Set(rec.players.map(p => p.id))) {
    const list = (await kv.get('ul:' + uid)) || [];
    list.unshift({ id: rec.id, fav: false, own: true, added: Date.now() });
    await putList(kv, uid, list);
  }
}

// gestisce /api/decks... e /api/replays... ; ritorna [status, oggetto] oppure null se la rotta non è sua
export async function handleData(kv, me, method, path, body) {
  const now = Date.now();
  // ---- mazzi ----
  if (path === '/api/decks' && method === 'GET') return [200, { decks: (await kv.get('decks:' + me.id)) || [] }];
  let m = path.match(/^\/api\/decks\/([\w-]{1,40})$/);
  if (m && method === 'PUT') {
    const decks = (await kv.get('decks:' + me.id)) || [];
    const d = cleanDeck({ ...body, id: m[1] });
    d.updated = now; d.valid = deckProblems(d).length === 0;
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
      if (!e) { e = { id, fav: false, own: false, added: now }; list.unshift(e); await putList(kv, me.id, list); }
      return [200, { replay: rec, entry: summary(rec, e) }];
    }
    if (method === 'POST' && m[2]) {
      if (!rec || !e) return [404, { error: 'Replay non trovato' }];
      const fav = !!(body && body.fav);
      if (fav && !e.fav && list.filter(x => x.fav).length >= MAX_FAV) return [400, { error: 'Hai già ' + MAX_FAV + ' replay preferiti: togline uno' }];
      if (fav !== !!e.fav) { e.fav = fav; rec.favCount = Math.max(0, (rec.favCount || 0) + (fav ? 1 : -1)); await kv.put('rep:' + id, rec); await kv.put('ul:' + me.id, list); }
      return [200, { entry: summary(rec, e) }];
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
