// Classificata: stagioni di un mese, punti Elo, serie di vittorie, testa a testa.
// Vale solo l'esito di un match classificato finito (o reclamato): lo chiama hub.mjs quando salva la stanza.
export const START = 1000, K = 40;
export const DAILY = 3; // oltre tre partite al giorno contro la stessa persona non si muovono punti
const TITLES = [[1200, 'Leggenda'], [1120, 'Maestro'], [1050, 'Veterano'], [980, 'Duellante'], [0, 'Matricola']];
export const title = pts => TITLES.find(t => pts >= t[0])[1];
export const xpFor = lv => 50 * lv * (lv - 1); // punti esperienza per arrivare al livello: 0, 100, 300, 600…
export function levelOf(xp) {
  let lv = 1; while (xp >= xpFor(lv + 1)) lv++;
  return { level: lv, xp: Math.round(100 * (xp - xpFor(lv)) / (xpFor(lv + 1) - xpFor(lv))) };
}
// i giorni e i mesi girano a mezzanotte italiana, non UTC
const day = t => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(t);
export const seasonOf = t => day(t).slice(0, 7);
const prev = s => { const [y, m] = s.split('-').map(Number); return m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); };
const daysLeft = t => { const [y, m, d] = day(t).split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate() - d; };

export function rankedStore(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ranked (season TEXT NOT NULL, id TEXT NOT NULL, pts INTEGER NOT NULL, w INTEGER NOT NULL, l INTEGER NOT NULL, streak INTEGER NOT NULL, best INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (season, id));
    CREATE TABLE IF NOT EXISTS ranked_log (at INTEGER NOT NULL, day TEXT NOT NULL, season TEXT NOT NULL, win TEXT NOT NULL, lose TEXT NOT NULL, delta INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS ranked_log_season ON ranked_log (season, at);
    CREATE TABLE IF NOT EXISTS xp (id TEXT PRIMARY KEY, xp INTEGER NOT NULL);
  `);
  const q = {
    get: db.prepare('SELECT * FROM ranked WHERE season = ? AND id = ?'),
    put: db.prepare('INSERT INTO ranked (season, id, pts, w, l, streak, best, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(season, id) DO UPDATE SET pts = excluded.pts, w = excluded.w, l = excluded.l, streak = excluded.streak, best = excluded.best, at = excluded.at'),
    table: db.prepare('SELECT r.*, u.name FROM ranked r JOIN users u ON u.id = r.id WHERE r.season = ? ORDER BY r.pts DESC, r.w DESC, r.at ASC'),
    log: db.prepare('INSERT INTO ranked_log (at, day, season, win, lose, delta) VALUES (?, ?, ?, ?, ?, ?)'),
    today: db.prepare('SELECT COUNT(*) AS n FROM ranked_log WHERE day = ? AND ((win = ? AND lose = ?) OR (win = ? AND lose = ?))'),
    last: db.prepare('SELECT l.at, l.delta, w.name AS win, p.name AS lose FROM ranked_log l JOIN users w ON w.id = l.win JOIN users p ON p.id = l.lose WHERE l.season = ? ORDER BY l.at DESC LIMIT 8'),
    h2h: db.prepare('SELECT u.name, SUM(l.win = ?1) AS w, SUM(l.lose = ?1) AS p FROM ranked_log l JOIN users u ON u.id = CASE WHEN l.win = ?1 THEN l.lose ELSE l.win END WHERE l.win = ?1 OR l.lose = ?1 GROUP BY u.id ORDER BY COUNT(*) DESC, u.name LIMIT 6'),
    xp: db.prepare('SELECT xp FROM xp WHERE id = ?'),
    addXp: db.prepare('INSERT INTO xp (id, xp) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET xp = xp + excluded.xp'),
    del: [db.prepare('DELETE FROM ranked WHERE id = ?'), db.prepare('DELETE FROM xp WHERE id = ?')],
    delLog: db.prepare('DELETE FROM ranked_log WHERE win = ?1 OR lose = ?1'),
  };
  const row = (s, id) => q.get.get(s, id) || { pts: START, w: 0, l: 0, streak: 0, best: 0 };
  const table = s => q.table.all(s).map((r, i) => ({ pos: i + 1, id: r.id, name: r.name, pts: r.pts, w: r.w, l: r.l, streak: r.streak, best: r.best, title: title(r.pts) }));
  return {
    level: id => levelOf(q.xp.get(id)?.xp || 0),
    // esperienza: la danno tutti i match tra due persone, anche liberi
    match(win, lose) { q.addXp.run(win, 50); q.addXp.run(lose, 20); },
    // ritorna { [id]: { pts, delta, pos, was, streak } }
    record(win, lose, now = Date.now()) {
      const s = seasonOf(now), d = day(now), before = table(s), pos = (t, id) => t.find(r => r.id === id)?.pos || null;
      const a = row(s, win), b = row(s, lose);
      const counts = q.today.get(d, win, lose, lose, win).n < DAILY;
      const delta = counts ? Math.max(1, Math.round(K * (1 - 1 / (1 + 10 ** ((b.pts - a.pts) / 400))))) : 0;
      const streak = a.streak + 1;
      q.put.run(s, win, a.pts + delta, a.w + 1, a.l, streak, Math.max(a.best, streak), now);
      q.put.run(s, lose, b.pts - delta, b.w, b.l + 1, 0, b.best, now);
      q.log.run(now, d, s, win, lose, delta);
      const after = table(s);
      return {
        [win]: { pts: a.pts + delta, delta, pos: pos(after, win), was: pos(before, win), streak },
        [lose]: { pts: b.pts - delta, delta: -delta, pos: pos(after, lose), was: pos(before, lose), streak: 0, broke: b.streak },
      };
    },
    standings(id, now = Date.now()) {
      const s = seasonOf(now), t = table(s), champ = table(prev(s))[0];
      return {
        season: s, daysLeft: daysLeft(now), table: t, last: q.last.all(s), rivals: q.h2h.all(id).map(r => ({ name: r.name, w: r.w, l: r.p })),
        me: t.find(r => r.id === id) || { pos: null, pts: START, w: 0, l: 0, streak: 0, best: 0, title: title(START) },
        champion: champ ? { name: champ.name, pts: champ.pts, season: prev(s) } : null,
      };
    },
    forget(id) { for (const x of q.del) x.run(id); q.delLog.run(id); },
  };
}
