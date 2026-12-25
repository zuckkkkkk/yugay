// Esperienza e livelli: ogni birra guadagnata (tutorial, vittorie e premio di accesso) vale XP_BEER punti. Le poste dei Birre Match no:
// sono birre che passano da un giocatore all'altro, e scambiandosele due amici salirebbero all'infinito.
export const XP_BEER = 10;
// punti per passare dal livello l al successivo: 50, 75, 100, 125... sempre di più
export const needXp = l => 50 + 25 * (l - 1);
export function levelOf(xp) {
  let level = 1, cur = Math.max(0, Math.floor(xp) || 0);
  while (cur >= needXp(level)) cur -= needXp(level++);
  return { level, cur, need: needXp(level) };
}
