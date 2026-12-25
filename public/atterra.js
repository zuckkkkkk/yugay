// Atterraggio dei mostri: ogni evocazione ha il suo. Tempi (secondi dal tocco) e misure (unità del campo) presi dai replay di Master Duel.
//   Normale e Speciale: scatola di luce, due anelli e aghi chiari · Link: aura azzurra a punte ed esagoni che si aprono · Synchro: onda verde, cerchi inclinati, mirini · Fusione: onda e pennellate viola · Xyz: un atomo d'oro
// X, Y = centro della zona; w, h = lati della carta; rot = 90° se è in difesa; vicini = carte accanto [{ x, y, w, h }]
import { fx, pl, bb, ds, nastro, scatola, aghi, luce, sciame, quanti, rr, su, eo, mix, cl, COL } from './vfx.js';

const R = Math.random, TAU = Math.PI * 2;
// valori misurati a tempi fissi: [[secondi, valore], …]
const tra = (t, K) => { let j = 1; while (j < K.length - 1 && t > K[j][0]) j++; const [a, u] = K[j - 1], [b, v] = K[j]; return mix(u, v, cl((t - a) / (b - a))); };
const tinta = (a, b, k) => a.map((x, i) => mix(x, b[i], cl(k)));
// aura di punte attorno alla carta
function aura(X, Y, w, h, rot, c, lun, dur, f = 1) { const s = R() * 60, S = Math.max(w, h) / 2 + lun * 1.5; fx(dur, (t, k) => pl(X, Y, .05, S, S, rot, c, su(0, .05, k) * (1 - su(.25, 1, k)) * 1.15 * f, 25, [w / 2 / S, h / 2 / S, s, lun * (1 + .35 * k) / S])); }
// la carta prende per un attimo il colore dell'evocazione
const velo = (X, Y, w, h, rot, c, a, dur) => fx(dur, (t, k) => pl(X, Y, .07, w / 2, h / 2, rot, c, a * (1 - su(.15, 1, k)), 14, [.95, 0, 0, 0]));
// onda che si allarga sul campo: raggi [[secondi, raggio], …], opacità [[secondi, …]], banda = parte del raggio occupata
function onda(X, Y, raggi, op, col, banda, copre = .45) { const s = R() * 40, d = op[op.length - 1][0]; fx(d, t => { const r = tra(t, raggi); pl(X, Y, .03, r, r, 0, col(t), tra(t, op), 29, [1 - tra(t, banda), s, .8, copre]); }); }

export function normale(X, Y, w, h, rot, _, f = 1) {
  const s0 = R() * 9, crema = [1, .80, .52], anello = (r, sp, a, pieno) => { const q = r * 1.35; pl(X, Y, .04, q, q, 0, crema, a, 5, [.74, sp / q, s0 + sp, pieno]); };
  aura(X, Y, w, h, rot, [1, .82, .26], .15, .60, .62);
  // due anelli, uno dietro l'altro, con il chiarore che riempiono
  fx(.98, t => { const a = su(0, .02, t) * (1 - su(.17, .44, t)), b = su(.05, .11, t) * (1 - su(.42, .98, t)); anello(tra(t, [[0, .5], [.035, .95], [.075, 1.18], [.145, 1.5], [.235, 1.62], [.5, 1.72]]) * f, .058, a * .42, 1.1); anello(tra(t, [[.05, .45], [.145, .98], [.235, 1.10], [.385, 1.44], [.7, 1.60], [1, 1.66]]) * f, .052, b * .36, .9);
    pl(X, Y, .03, 1.5 * f, 1.5 * f, 0, [1, .82, .42], .42 * su(0, .04, t) * (1 - su(.25, .9, t)), 0); });
  scatola(X, Y, w, h, { c: [1, .90, .10], rit: .045, alt: 3, sf: 1.35, dur: .98, a: 1.1, rot });
  // aghi chiari a ciuffi: scattano subito lontano, poi si assottigliano
  const N = quanti(58), C = Array.from({ length: 13 }, (_, i) => (i + R() * .8) / 13 * TAU), L = Array.from({ length: N }, (_, i) => ({ a: i % 4 === 3 ? R() * TAU : C[i % 13] + rr(-.13, .13), b: rr(.74, 1.08), k: rr(0, .45), w: rr(.012, .038) * (i % 6 === 0 ? 1.5 : 1), d: rr(.45, .95), n: i % 3 ? 0 : rr(.02, .08) }));
  fx(.95, t => { for (const q of L) { const u = t - q.n; if (u < 0 || u > q.d) continue; const T = tra(u, [[0, .70], [.035, 1.25], [.075, 1.38], [.145, 1.58], [.235, 1.70], [.385, 1.86], [.95, 2.0]]) * q.b * f, c0 = tra(u, [[0, .42], [.035, .60], [.145, .84], [.385, 1.14], [.95, 1.6]]) * f, c = mix(c0, T, q.k), l = (T - c) / 2, m = (T + c) / 2; if (l < .02) continue; pl(X + Math.cos(q.a) * m, Y + Math.sin(q.a) * m, .10, l, q.w * (1 - .6 * su(.2, q.d, u)), q.a, [1, .93, .62], 1.45 * (1 - su(q.d * .5, q.d, u)), 1, [1, .25, 0, 0]); } });
  // palline di luce morbide attorno alla carta e polvere che sale
  sciame(1.2, Array.from({ length: quanti(18) }, () => { const a = R() * TAU, r = rr(.38, .85); return { x: X + Math.cos(a) * r, y: Y + Math.sin(a) * r, z: rr(.1, .5), vx: Math.cos(a) * rr(.2, .7), vy: Math.sin(a) * rr(.2, .7), vz: rr(.1, .7), at: 2.4, v: rr(.3, .9), d0: rr(11, 21), d1: rr(5, 10), a: 1.1, c: [1, .92, .45], b: 1, us: .35 }; }));
  sciame(1.5, Array.from({ length: quanti(34) }, () => { const a = R() * TAU, v = rr(.4, 2.4); return { x: X + Math.cos(a) * .4, y: Y + Math.sin(a) * .5, z: .12, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rr(.3, 1.7), at: 2.2, g: .5, v: rr(.5, 1.4), d0: rr(3, 7), d1: 2, a: 1, c: [1, .90, .50], us: .4, b: 1 }; }));
}

export function link(X, Y, w, h, rot) {
  luce(X, Y, .1, { r: 190, r1: 270, dur: 1, c: [.03, .24, .95], a: .75, b: 0, picco: .04 }); aura(X, Y, w, h, rot, [.06, .82, 1], .25, .33); velo(X, Y, w, h, rot, [.03, .22, .62], .60, .20);
  scatola(X, Y, w, h, { c: COL.giallo, rit: .03, alt: 3, sf: 1.5, dur: 1, a: 1.0, rot });
  fx(.75, t => pl(X, Y, .075, w / 2, h / 2, rot, [1, .74, .06], .46 * su(.05, .11, t) * (1 - su(.30, .62, t)), 14, [.72, 1, 0, 0])); // la luce gialla copre anche la carta
  // tre esagoni grandi che si aprono e diventano blu
  fx(.98, t => { const r = .13 + .30 * eo(t / .36, 2), a = su(0, .03, t) * (1 - su(.42, .98, t)), c = tinta([.16, .92, 1], [.05, .42, 1], (t - .15) / .4); for (const [x, y] of [[-.43, -.23], [.44, -.23], [0, .49]]) { const q = r * 1.12; pl(X + x, Y + y, .05, q, q, 0, c, a * 1.05, 49, [.015 / r, -x / q, -y / q, w / 2 / q]); } });
  // esagoni piccoli che volano via girando, alcuni scuri
  const E = Array.from({ length: quanti(17) }, (_, i) => { const a = R() * TAU; return { a, r0: rr(.30, .46), r1: rr(.55, 1.05), z: rr(.1, .7), s: rr(.035, .085), g: R() * TAU, vg: rr(-1.6, 1.6), i: rr(-.4, 1.35), vi: rr(-.8, .8), d: rr(.6, 1), n: i % 4 === 3 }; });
  fx(1, t => { for (const q of E) { const k = t / q.d; if (k >= 1) continue; const r = mix(q.r0, q.r1, eo(t / .8, 2.2)), z = .1 + q.z * eo(t / .7, 2), g = q.g + q.vg * t, i = q.i + q.vi * t, c = Math.cos(g), s = Math.sin(g), ci = Math.cos(i), si = Math.sin(i), l = q.s * 1.12; ds([X + Math.cos(q.a) * r, Y + Math.sin(q.a) * r * 1.12, z], [c * l, s * l, 0], [-s * ci * l, c * ci * l, si * l], q.n ? [.02, .03, .07] : [.18, .85, 1], (1 - su(.55, 1, k)) * (q.n ? .85 : 1), 28, q.n ? [.05, 1, 1, 0] : [.09, 0, 0, 0]); } });
  // strisce blu e lucine che salgono dalla carta
  const B = Array.from({ length: 8 }, (_, i) => ({ a: (i + R() * .9) / 8 * TAU, l: rr(.35, .75), r: rr(.35, .55), b: rr(.05, .10), d: rr(.45, .75) }));
  fx(.8, t => { for (const q of B) { const k = t / q.d; if (k >= 1) continue; const r = q.r + q.l * .5 + .22 * eo(k, 2); pl(X + Math.cos(q.a) * r, Y + Math.sin(q.a) * r, .06, q.l * .5, q.b, q.a, [.08, .40, 1], su(0, .08, k) * (1 - su(.4, 1, k)) * 1.25, 23, [.22, 0, 0, 0]); } });
  sciame(1.1, Array.from({ length: quanti(16) }, () => ({ x: X + rr(-.4, .4), y: Y + rr(-.45, .4), z: .15, vx: rr(-.1, .1), vy: rr(-.05, .3), vz: rr(.2, .9), at: .8, r: rr(.05, .35), v: rr(.4, .8), d0: rr(4, 9), d1: 3, a: 1.1, c: R() < .4 ? [.6, 1, 1] : [.2, .8, 1], us: .5, b: 1 })));
}

export function synchro(X, Y, w, h, rot) {
  aura(X, Y, w, h, rot, [.32, .84, 1], .19, .40); luce(X, Y, .05, { r: 230, r1: 250, dur: 1.1, c: [0, .10, .42], a: .8, b: 0, picco: .12 });
  onda(X, Y, [[0, .34], [.02, .55], [.04, .72], [.07, 1.10], [.10, 1.30], [.14, 1.80], [.18, 2.05], [.25, 2.25], [.5, 2.5]], [[0, 0], [.02, 1], [.10, 1], [.14, .72], [.25, .32], [.48, 0]], t => tinta([.02, 1, .92], [.06, 1, .56], (t - .05) / .12), [[0, .95], [.04, .62], [.10, .36], [.18, .32], [.5, .5]]);
  scatola(X, Y, w, h, { c: COL.giallo, rit: .06, alt: 3, sf: 1.6, dur: .42, a: 1.05, rot });
  // cerchi su un piano più inclinato del tavolo, staccati da terra; girano piano e da celesti diventano verdi
  const cer = (r, g, sp, n, d, c, a, f = .30, z = .42, fy = 0) => { const co = Math.cos(g), si = Math.sin(g), H = r * 1.12, cf = Math.cos(f), sf = Math.sin(f), e1 = [Math.cos(fy), 0, Math.sin(fy)], e2 = [0, cf, -sf]; const A = [0, 1, 2].map(i => H * (co * e1[i] + si * e2[i])), B = [0, 1, 2].map(i => H * (-si * e1[i] + co * e2[i])); ds([X, Y + .02, z], A, B, c, a, 26, [1 / 1.12, sp / H, n, d]); };
  fx(1.25, t => { const v = tinta([.05, 1, .95], [.04, .82, .46], (t - .18) / .22), a = su(.05, .12, t) * (1 - .45 * su(.34, .5, t)) * (1 - su(.55, 1.25, t)), g = mix(1.18, 1.44, eo((t - .05) / .22, 2)) + .10 * su(.3, 1.2, t);
    cer(g, .5 + t * .5, .032, 5, .52, v, a * 1.05); cer(g, 2.2 - t * .35, .014, 3, .86, v, a * .8); cer(g * .86, 1.1 - t * .7, .017, 2, .94, v, a); cer(g * .73, t * .4, .030, -44, .55, tinta([.10, 1, .80], [.05, .80, .40], (t - .2) / .2), a * .9);
    // due cerchi bianchi che partono stretti sulla carta, si aprono e si scostano l'uno dall'altro
    const r = tra(t, [[0, .29], [.04, .35], [.07, .46], [.10, .50], [.18, .64], [.25, .86], [.4, 1.0], [1.2, 1.12]]), b = su(0, .02, t) * (1 - .6 * su(.32, .5, t)) * (1 - su(.5, 1.15, t)), q = su(.22, .9, t), cb = tinta([.80, 1, .92], [.55, .95, .78], (t - .3) / .2), sp = mix(.012, .026, su(.12, .25, t)); cer(r, 0, sp, 1, 1, cb, b * 1.15, .30 + .22 * q, .40, .30 * q); if (t > .1) cer(r * .98, 0, sp * .8, 1, 1, cb, b * .9 * su(.1, .16, t), .30 - .35 * q, .46, -.38 * q); });
  // mirini che brillano e lunghi aghi chiari
  const S = [[.70, .52, .15], [.02, -.58, .17], [.12, -.72, .13], [-.12, -.66, .11], [.26, -.80, .12], [.06, -.90, .10], [-.62, .60, .09], [.52, -.30, .11]].map(([x, y, s], i) => ({ x, y, s: s * rr(1.15, 1.5), r: i < 2 ? 0 : rr(.04, .16), f: R() * 9 }));
  fx(1.15, t => { for (const q of S) { const u = t - q.r; if (u < 0) continue; const s = q.s * 172 * (.75 + .25 * Math.sin(u * 13 + q.f)); bb(X + q.x, Y + q.y - .10 * u, .2, s, s, 0, [.62, 1, .78], su(0, .03, u) * (1 - su(.45, .95, u)) * 1.1, 27, [q.s > .12 ? .30 : 0, .8, 0, 0]); } });
  aghi(X, Y, { num: 13, r0: .55, r1: 1.38, lun: .62, lar: .030, dur: .85, c: [.62, 1, .55], a: 1.25, z: .12 });
  sciame(1.3, Array.from({ length: quanti(20) }, () => { const a = R() * TAU, r = rr(.3, 1.1); return { x: X + Math.cos(a) * r, y: Y + Math.sin(a) * r, z: rr(.1, .8), vx: 0, vy: 0, vz: rr(-.15, .35), at: .5, r: rr(0, .3), v: rr(.4, 1), d0: rr(4, 8), d1: 3, a: 1, c: [.55, 1, .65], us: .5, b: 1 }; }));
}

export function fusione(X, Y, w, h, rot, vicini = []) {
  aura(X, Y, w, h, rot, [.74, .10, 1], .17, .42); velo(X, Y, w, h, rot, [.45, .02, .75], .5, .16);
  onda(X, Y, [[0, .36], [.035, .66], [.065, .92], [.105, 1.2], [.155, 1.8], [.25, 2.25], [.32, 2.4]], [[0, 0], [.012, .95], [.06, .95], [.105, .62], [.155, .42], [.32, 0]], () => [.52, .0, .82], [[0, .8], [.035, .42], [.065, .32], [.155, .38], [.32, .5]], .75);
  // pennellate viola che schizzano a ciuffi dalla carta, si allungano e si staccano; si fermano davanti alle carte vicine
  const ciuffi = Array.from({ length: 11 }, (_, i) => ({ a: (i + R() * .7) / 11 * TAU, r: rr(1.05, 1.75) }));
  const L = Array.from({ length: quanti(72) }, (_, i) => { const q = ciuffi[i % 11], a = q.a + rr(-.30, .30), c = Math.cos(a), s = Math.sin(a), r0 = Math.min(w * .5 / Math.max(.01, Math.abs(c)), h * .5 / Math.max(.01, Math.abs(s))) + .02; let r1 = q.r * rr(.62, 1.05);
    for (const v of vicini) for (let r = r0; r < r1; r += .06) if (Math.abs(X + c * r - v.x) < v.w / 2 + .04 && Math.abs(Y + s * r - v.y) < v.h / 2 + .04) { r1 = r - .06; break; }
    return { a, g: rr(-.16, .16), r0, r1, b: rr(.055, .135), s: R() * 60, n: rr(.03, .16), d: rr(.55, .95), c: rr(.72, 1.12) }; }).filter(q => q.r1 - q.r0 > .15);
  fx(1.05, t => { for (const q of L) { const u = t - q.n; if (u < 0 || u > q.d) continue; const k = u / q.d, testa = mix(q.r0 + .08, q.r1, eo(u / .34, 2.4)), coda = mix(q.r0, q.r1 * .74, su(.18, 1, k) * .95), l = (testa - coda) / 2, m = (testa + coda) / 2; if (l < .02) continue; pl(X + Math.cos(q.a) * m, Y + Math.sin(q.a) * m, .035, l, q.b * (1 - .4 * k), q.a + q.g, [.55 * q.c, .0, .66 * q.c], su(0, .05, u) * (1 - su(.62, 1, k)) * .92, 44, [q.s, .92, 0, 0]); } });
  // luce blu a sinistra e arancione a destra, goccioline scure
  fx(1.05, t => { const a = su(.06, .16, t) * (1 - su(.45, 1.05, t)); bb(X - w * .78, Y, .1, 78, 128, 0, [.10, .08, 1], a * .95, 0); bb(X + w * .72, Y - h * .22, .1, 92, 112, 0, [1, .33, .02], a * .95, 0); });
  scatola(X, Y, w, h, { c: [1, .80, .10], rit: .05, alt: 3, sf: 1.5, dur: 1.05, a: 1.1, rot });
  const G = Array.from({ length: quanti(16) }, () => { const a = R() * TAU; return { a, r: rr(.5, .7), v: rr(.5, 1.6), z: rr(.1, .6), d: rr(3, 7), n: rr(.05, .2), l: rr(.5, .9) }; });
  fx(1.1, t => { for (const q of G) { const u = t - q.n; if (u < 0 || u > q.l) continue; const r = q.r + q.v * eo(u / .8, 2) * .7; bb(X + Math.cos(q.a) * r, Y + Math.sin(q.a) * r, q.z, q.d * 1.5, q.d * 1.5, 0, [.13, .0, .19], .95 * (1 - su(.6, 1, u / q.l)), 2, [q.r * 9, 3, 0, 0]); } });
}

export function xyz(X, Y, w, h, rot) {
  const Z = 1.12, oro = [1, .80, .20], gia = [1, .90, .10];
  onda(X, Y, [[0, .55], [.02, .92], [.065, 1.2], [.105, 1.45], [.155, 1.7], [.215, 2.0], [.4, 2.3]], [[0, 0], [.012, .85], [.10, .75], [.16, .42], [.38, 0]], () => [1, .66, .16], [[0, .6], [.065, .4], [.155, .34], [.4, .5]]);
  // chiarore giallo pieno attorno alla carta
  { const s = 1.25, k = R() * 40; fx(1.1, t => { const a = su(0, .02, t) * (1 - .72 * su(.20, .38, t)) * (1 - su(.45, 1.1, t)), r = mix(.86, 1.04, eo(t / .2, 2)); pl(X, Y, .03, r * s, r * s, rot, tinta([1, .92, .10], [1, .66, .06], (t - .18) / .2), a * .95, 46, [w / 2 / r / s, h / 2 / r / s, k, .55]); pl(X, Y - .30 * h, .06, w * .5, h * .16, 0, gia, a * .5, 0); bb(X, Y, .5, 170, 170, 0, [1, .86, .20], a * .22, 0); }); }
  scatola(X, Y, w, h, { c: gia, rit: .04, alt: 2.4, sf: 1.8, dur: .60, a: .8, rot });
  // anelli dell'atomo: [mezza larghezza, mezza altezza, inclinazione, giri al secondo, forza]; lo stesso centro, alto sopra la carta
  const N = 44, C = [X, Y, Z], el = (a, b, g, l, lar, c, al, bi = .45) => { if (al < .01) return; const co = Math.cos(g), si = Math.sin(g), P = []; for (let i = 0; i <= N; i++) { const q = i / N * TAU, u = Math.cos(q) * a, v = Math.sin(q) * b, x = u * co - v * si, y = u * si + v * co; P.push([C[0] + x, C[1] + y * .925, C[2] + y * .38]); } nastro(P, lar, c, al, 45, [bi, 6, l, 0]); };
  const E = Array.from({ length: 7 }, (_, i) => ({ q: rr(-.6, 1.4) + i * .85, r: 1.17 + rr(-.03, .04), d: rr(9, 15), v: rr(1.6, 2.6) }));
  fx(1.2, t => { const a = su(0, .02, t) * (1 - .50 * su(.28, .42, t)) * (1 - su(.5, 1.2, t)), s = mix(.96, 1, eo(t / .12)), g = t * .35;
    el(1.17 * s, 1.19 * s, 0, 1, 7.5, oro, a * 1.05); el(1.11 * s, 1.16 * s, .5, 2, 5.5, oro, a * .8); el(1.21 * s, 1.17 * s, -.4, 3, 4, oro, a * .7);
    el(.29 * s, 1.02 * s, .10 + g, 4, 7, oro, a); el(.34 * s, .99 * s, .07 + g, 5, 4.5, oro, a * .7); el(1.0 * s, .52 * s, -.20 + g * .7, 6, 7, oro, a); el(1.03 * s, .46 * s, -.16 + g * .7, 7, 4.5, oro, a * .7);
    el(tra(t, [[0, .36], [.06, .46], [.11, .66], [.155, .84], [.215, .95], [.4, .90]]), tra(t, [[0, .36], [.06, .46], [.11, .66], [.155, .84], [.215, .95], [.4, .90]]), 0, 8, 6, [1, .90, .42], a * .9);
    for (const q of E) { const u = q.q - q.v * eo(t / 1.1, 2) * 1.1, x = Math.cos(u) * q.r, y = Math.sin(u) * q.r; bb(X + x, Y + y * .925, Z + y * .38, q.d * 1.45, q.d * 1.45, 0, [1, .95, .70], a * 1.5, 0, [1, 0, 0, 0]); } });
  // stelline rosate e polvere chiara
  const S = Array.from({ length: quanti(15) }, () => { const a = R() * TAU, r = rr(.25, 1.15); return { x: X + Math.cos(a) * r, y: Y + Math.sin(a) * r * .9, z: rr(.2, 1.1), s: rr(26, 46), n: rr(.02, .32), d: rr(.45, .85), g: rr(-.3, .3) }; });
  fx(1.25, t => { for (const q of S) { const u = t - q.n; if (u < 0 || u > q.d) continue; const a = su(0, .08, u) * (1 - su(q.d * .55, q.d, u)) * (.75 + .25 * Math.sin(u * 30 + q.s)); bb(q.x, q.y, q.z, q.s, q.s, q.g, [1, .46, .36], a * .95, 27, [0, .35, 0, .95]); bb(q.x, q.y, q.z, q.s * .66, q.s * .66, q.g + .785, [1, .46, .40], a * .85, 27, [0, .2, 0, 1.1]); } });
  sciame(1.4, Array.from({ length: quanti(40) }, () => { const a = R() * TAU, r = R() * 1.1; return { x: X + Math.cos(a) * r, y: Y + Math.sin(a) * r, z: rr(.4, 1.6), vx: rr(-.2, .2), vy: rr(-.2, .1), vz: rr(-.7, .1), at: .4, r: rr(.06, .35), v: rr(.4, 1), d0: rr(3, 6), d1: 2, a: 1, c: R() < .5 ? [1, .95, .7] : [1, .7, .5], us: .5, b: 1 }; }));
}
export const ARRIVO = { link, synchro, fusion: fusione, xyz, normale };
