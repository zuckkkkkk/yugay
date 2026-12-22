// Rarità delle carte (come nel TCG) e punti: si guadagnano completando le lezioni del tutorial
// e si spendono per sbloccare una rarità su una carta (vale per tutte le copie nei propri mazzi).
// Grafica: colori di nome, stelle e attributo in public/rarbase.js, effetti animati in public/rarityfx.js.
export const RARITIES = [
  { id: 'c', name: 'Comune', cost: 0 },
  { id: 'r', name: 'Rara', cost: 30 },
  { id: 'sr', name: 'Super Rara', cost: 60 },
  { id: 'ur', name: 'Ultra Rara', cost: 100 },
  { id: 'shr', name: 'Shatterfoil Rara', cost: 120 },
  { id: 'stf', name: 'Starfoil Rara', cost: 120 },
  { id: 'scr', name: 'Segreta Rara', cost: 150 },
  { id: 'pr', name: 'Prismatica Rara', cost: 180 },
  { id: 'ult', name: 'Ultimate Rara', cost: 200 },
  { id: 'gr', name: 'Gold Rara', cost: 200 },
  { id: 'gh', name: 'Ghost Rara', cost: 250 },
  { id: 'pl', name: 'Platinum Rara', cost: 250 },
  { id: 'an', name: 'Anniversary Rara', cost: 250 },
  { id: 'cr', name: "Collector's Rara", cost: 300 },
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
