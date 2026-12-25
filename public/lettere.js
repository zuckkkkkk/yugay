// Le lettere delle scritte giganti (DUEL, FINISHED, VICTORY, DEFEAT), disegnate qui: alte 423, aste larghe 94,
// tratti orizzontali alti 74, angoli esterni molto tondi, inclinate di 10°. Ogni voce è [larghezza, tracciato].
const R = 96, r = 26, H = 423, o = 94, B = 74;
const giuSx = `H${R}A${R} ${R} 0 0 1 0 ${H - R}`, suSx = `V${R}A${R} ${R} 0 0 1 ${R} 0`; // angoli esterni a sinistra
const pancia = w => `H${w - R}A${R} ${R} 0 0 1 ${w} ${R}`, piede = w => `V${H - R}A${R} ${R} 0 0 1 ${w - R} ${H}`; // angoli esterni a destra
const FORME = {
  D: [390, `M0 0${pancia(390)}${piede(390)}H0ZM${o} ${B}V${H - B}H${296 - r}A${r} ${r} 0 0 0 296 ${H - B - r}V${B + r}A${r} ${r} 0 0 0 ${296 - r} ${B}Z`],
  U: [381, `M0 0H${o}V${H - B}H${287 - r}A${r} ${r} 0 0 0 287 ${H - B - r}V0H381${piede(381)}H0Z`],
  E: [338, `M16 0H338V${B}H${o}V163H318V241H${o}V${H - B - r}A${r} ${r} 0 0 0 ${o + r} ${H - B}H338V${H}${giuSx}V16A16 16 0 0 1 16 0Z`],
  L: [335, `M0 0H${o}V${H - B - r}A${r} ${r} 0 0 0 ${o + r} ${H - B}H335V${H}${giuSx}Z`],
  F: [342, `M${R} 0H342V${B + 6}H${o + r}A${r} ${r} 0 0 0 ${o} ${B + r + 6}V173H315V247H${o}V${H}H0${suSx}Z`],
  I: [92, `M0 0H92V${H}H0Z`],
  N: [377, `M0 0H97L285 347V0H377V${H}H304Q246 ${H} 215 366L92 90V${H}H0Z`],
  S: [365, `M12 0H365V127H276V${B}H${o}V161H${365 - r}Q365 161 365 187${piede(365)}H0V291H90V${H - B}H${271 - r}A${r} ${r} 0 0 0 271 ${H - B - r}V239H0V12A12 12 0 0 1 12 0Z`],
  H: [384, `M0 0H92V170H292V0H384V${H}H292V246H92V${H}H0Z`],
  V: [392, `M0 0H98L188 300L290 0H392L262 ${H - 46}Q246 ${H} 200 ${H}H126Z`],
  C: [350, `M${R} 0H350V${B}H${o + r}A${r} ${r} 0 0 0 ${o} ${B + r}V${H - B - r}A${r} ${r} 0 0 0 ${o + r} ${H - B}H350V${H}${giuSx}${suSx}Z`],
  T: [344, `M0 0H344V${B}H219V${H}H125V${B}H0Z`],
  O: [394, `M${R} 0${pancia(394)}${piede(394)}${giuSx}${suSx}ZM${o + r} ${B}A${r} ${r} 0 0 0 ${o} ${B + r}V${H - B - r}A${r} ${r} 0 0 0 ${o + r} ${H - B}H${300 - r}A${r} ${r} 0 0 0 300 ${H - B - r}V${B + r}A${r} ${r} 0 0 0 ${300 - r} ${B}Z`],
  R: [386, `M0 0${pancia(386)}V172Q386 250 322 264L388 ${H}H284L226 270H${o}V${H}H0ZM${o} ${B}V196H${292 - r}A${r} ${r} 0 0 0 292 ${196 - r}V${B + r}A${r} ${r} 0 0 0 ${292 - r} ${B}Z`],
  Y: [388, `M0 0H102L194 158L288 0H388L241 246V${H}H147V246Z`],
  A: [400, `M132 0H214Q256 0 270 42L400 ${H}H302L276 336H122L98 ${H}H0ZM196 92L146 262H252Z`],
};
const INCL = 10.1; // gradi
export const ALTA = H;
const tracciati = (d, L, dx) => L.map(c => `<path class="${c}" fill-rule="evenodd" transform="skewX(${-INCL}) translate(${dx} ${-H / 2})" d="${d}"/>`).join('');
// una lettera sola, centrata in (0, 0); L = classi degli strati, dal più lontano
export const lettera = (c, L) => `<svg viewBox="-300 -240 600 480">${tracciati(FORME[c][1], L, -FORME[c][0] / 2)}</svg>`;
// una parola intera centrata in (0, 0), con le lettere a distanza g: ogni strato passa sotto tutte le lettere del successivo
export function parola(t, L, g = 44) {
  const W = [...t].reduce((s, c) => s + FORME[c][0] + g, -g); let x = -W / 2, d = ''; const M = Math.ceil(W / 2 + 90);
  for (const c of t) { d += FORME[c][1].replace(/([MHVLQA])([^MHVLQAZ]*)/g, (_, k, v) => sposta(k, v, x)); x += FORME[c][0] + g; }
  return { svg: `<svg viewBox="${-M} -260 ${2 * M} 520" style="width:${2 * M}px;height:520px;left:${-M}px;top:-260px">${tracciati(d, L, 0)}</svg>`, w: W };
}
// sposta di x un comando del tracciato (tutti assoluti)
function sposta(k, v, x) {
  const n = v.trim().split(/[\s,]+/).map(Number), s = a => Math.round((a + x) * 10) / 10;
  if (k === 'V') return k + v; if (k === 'H') return k + s(n[0]); if (k === 'A') { let o = ''; for (let i = 0; i < n.length; i += 7) o += `A${n[i]} ${n[i + 1]} ${n[i + 2]} ${n[i + 3]} ${n[i + 4]} ${s(n[i + 5])} ${n[i + 6]}`; return o; }
  let q = k; for (let i = 0; i < n.length; i += 2) q += (i ? ' ' : '') + s(n[i]) + ' ' + n[i + 1]; return q;
}
