// Rarità delle carte (come nel TCG) e punti: si guadagnano completando le lezioni del tutorial
// e si spendono per sbloccare una rarità su una carta (vale per tutte le copie nei propri mazzi).
// name = colore del nome (null = come stampato), fx = effetto grafico (vedi public/rarity.js + style.css).
export const RARITIES = [
  { id: 'c', name: 'Comune', cost: 0, nameColor: null },
  { id: 'r', name: 'Rara', cost: 30, nameColor: 'silver' },
  { id: 'sr', name: 'Super Rara', cost: 60, nameColor: null },
  { id: 'ur', name: 'Ultra Rara', cost: 100, nameColor: 'gold' },
  { id: 'shr', name: 'Shatterfoil Rara', cost: 120, nameColor: null },
  { id: 'stf', name: 'Starfoil Rara', cost: 120, nameColor: null },
  { id: 'scr', name: 'Segreta Rara', cost: 150, nameColor: 'rainbow' },
  { id: 'pr', name: 'Prismatica Rara', cost: 180, nameColor: 'silver' },
  { id: 'ult', name: 'Ultimate Rara', cost: 200, nameColor: 'gold' },
  { id: 'gr', name: 'Gold Rara', cost: 200, nameColor: 'gold' },
  { id: 'gh', name: 'Ghost Rara', cost: 250, nameColor: 'silver' },
  { id: 'pl', name: 'Platinum Rara', cost: 250, nameColor: 'silver' },
  { id: 'an', name: 'Anniversary Rara', cost: 250, nameColor: 'rainbow' },
  { id: 'cr', name: "Collector's Rara", cost: 300, nameColor: 'rainbow' },
];
export const RAR = Object.fromEntries(RARITIES.map(r => [r.id, r]));
export const isRarity = id => !!RAR[id] && id !== 'c';
// punti per lezione completata la prima volta (l'esame vale di più)
export const lessonPoints = id => id === 'esame' ? 300 : 100;
// mappa codice -> rarità pulita (solo id validi, niente Comune)
export function cleanRar(r) {
  const out = {};
  if (r && typeof r === 'object') for (const [k, v] of Object.entries(r)) if (/^S?\d{2}$/.test(k) && isRarity(v)) out[k] = v;
  return out;
}
