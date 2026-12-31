// Passaggi tra i menu e il campo, sui tempi di Master Duel: portale di luce mentre si carica, galleria con le due scie di sfere,
// cerchio che si apre sul campo; all'uscita il cerchio si chiude sul duello e si riapre sul menu. Una tela WebGL sopra a ogni schermata.
// I tempi sono i secondi del video di riferimento: 3 = tocco su «Guarda», 9,6 = caricamento finito, 13,7 = campo tutto in vista.
// Misure in pixel "a 1080", (0, 0) = centro dello schermo.
import { el } from './util.js';
import { play } from './sound.js';

const TAU = Math.PI * 2, R = Math.random, rr = (a, b) => a + (b - a) * R(), cl = x => x < 0 ? 0 : x > 1 ? 1 : x, su = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, lin = (a, b, x) => cl((x - a) / (b - a)), mix = (a, b, x) => a + (b - a) * x;
// valori misurati a tempi fissi: t tra i tempi di T dà il valore tra quelli di V (geometrico se tutti positivi e g = vero)
const chiavi = (t, T, V, g) => { if (t <= T[0]) return V[0]; let j = 1; while (j < T.length - 1 && t > T[j]) j++; const k = cl((t - T[j - 1]) / (T[j] - T[j - 1])); return g ? V[j - 1] * Math.pow(V[j] / V[j - 1], k) : mix(V[j - 1], V[j], k); };

// ---------------- shader ----------------
const NOISE = `float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); } float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float gs(float x) { return exp(-x * x); }
float pn(vec2 p, float n) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float a = mod(i.x, n), b = mod(i.x + 1., n); return mix(mix(h2(vec2(a, i.y)), h2(vec2(b, i.y)), f.x), mix(h2(vec2(a, i.y + 1.)), h2(vec2(b, i.y + 1.)), f.x), f.y); }
float ns(vec2 p) { return pn(p, 4096.); } float fb(vec2 p) { return ns(p) * .55 + ns(p * 2.1 + 7.) * .29 + ns(p * 4.3 + 19.) * .16; }`;
const VF = 'precision highp float; attribute vec2 aP; uniform vec4 S; varying vec2 vP; void main() { vP = aP * vec2(1., -1.) / S.xy; gl_Position = vec4(aP, 0., 1.); }';
// buco rotondo dal bordo morbido, da cui si vede la schermata sotto: B = [raggio, sfumatura, opacità, tempo]
const BUCO = 'float buco(float r) { return B.z * (B.x <= 0. ? 1. : smoothstep(B.x - B.y, B.x + B.y * .35, r)); }';
const TESTA = `precision highp float; varying vec2 vP; uniform vec4 S, A, B; ${NOISE} ${BUCO}\n`;
const FONDI = {
  // cielo scuro del caricamento: nuvole, blu a sinistra, cremisi a destra, granelli di luce. A = [ombra attorno al portale, bagliore verde, 0, 0]
  cielo: `void main() { vec2 p = vP; float t = B.w, xn = p.x * S.x * 960., yn = p.y, r = length(p - vec2(0., 6.));
    float n = fb(vec2(p.x * .0016 + t * .02, p.y * .0030)), m = fb(vec2(p.x * .0011 - t * .015, p.y * .0052) + 9.); vec3 c = vec3(.016, .021, .031) + vec3(.030, .040, .050) * smoothstep(.40, .85, n) + vec3(.050, .052, .056) * smoothstep(.52, .88, m) * (.15 + .85 * smoothstep(-200., 700., xn));
    float bl = pow(smoothstep(-90., -1010., xn), 1.35) * smoothstep(-520., 330., yn), ro = pow(smoothstep(210., 1010., xn), 1.25) * smoothstep(-470., 330., yn); c = mix(c, vec3(.020, .012, .46), bl) + vec3(.0, .0, .06) * bl; c = mix(c, vec3(.44, .004, .175), ro);
    for (int i = 0; i < 3; i++) { float f = float(i), s = 62. + 26. * f; vec2 q = p / s + vec2(-t * .10 * (1. + f * .3), t * .05) + f * 17.3, id = floor(q), o = vec2(h2(id + 3.1), h2(id + 7.7)) * .7 - .35, g = (fract(q) - .5 - o) * s; float h = h2(id + f * 31.), si = step(0., p.x), giu = mix(smoothstep(-420., 200., yn), smoothstep(-300., 270., yn), si), on = step(1. - .36 * giu * smoothstep(60., 330., abs(xn)) * mix(1., .55, smoothstep(700., 960., abs(xn))), h); float d = length(g * vec2(1.35, 1.)), tw = .55 + .45 * sin(t * (2. + 5. * h) + h * 40.);
      vec3 k = mix(vec3(.45, .34, 1.), vec3(1., .10, .10), si); float z = .7 + .8 * h2(id + 11.3); d /= z; c += k * on * tw * (smoothstep(3.8, 1.4, d) * 1.2 + exp(-d * d / 70.) * .24); c += vec3(1.) * on * tw * smoothstep(2.2, .5, d) * .40 * (1. - si); }
    c *= mix(1., smoothstep(250., 560., r) * .92 + .08, A.x); c += vec3(.0, .085, .070) * exp(-r * r / 90000. / A.z / A.z) * A.y; c *= .88 + .12 * step(.5, fract(p.y / 5.)); float a = buco(length(p)); gl_FragColor = vec4(c * a, a); }`,
  // galleria: nero, con il buco che si apre sul campo
  nero: 'void main() { float a = buco(length(vP)); gl_FragColor = vec4(0., 0., 0., a); }',
  // galleria viola dell'uscita: nebulosa sfocata a raggiera attorno al buio. A = [avanzamento 0..1, luce, 0, 0]
  viola: `void main() { vec2 p = vP; float r = length(p * vec2(1., 1.22)), lr = log(max(r, 40.)), an = atan(p.y, p.x) / 6.28318 + .5, t = B.w, R1 = mix(330., 560., A.x);
    float g = smoothstep(R1 * .80, R1 * 1.55, r) * (1. - .62 * smoothstep(R1 * 1.75, R1 * 3.1, r)), a1 = pn(vec2(an * 4. + .15, lr * .9 - t * .5 + 2.), 4.), a2 = pn(vec2(an * 7. + 2.4, lr * 1.3 - t * .8 + 5.), 7.), a3 = pn(vec2(an * 5. + 1.1, lr * 1.6 - t * .6 + 11.), 5.), st = pn(vec2(an * 120., lr * 1.5 - t * 1.6), 120.) * .55 + pn(vec2(an * 330., lr * 2.2 - t * 2.), 330.) * .45;
    vec3 c = mix(vec3(.17, .07, .36), vec3(.46, .17, .78), smoothstep(.25, .75, a1)); c = mix(c, vec3(.13, .15, .50), smoothstep(.45, .85, a2) * .75); c = mix(c, vec3(.40, .06, .24), smoothstep(.55, .90, a3) * .8);
    float co = abs(p.x) / max(length(p), 1.), ld = smoothstep(.80, .985, co), lo = gs((r - R1 * 1.62) / (R1 * .44)); c = mix(c, vec3(.42, .05, .20), gs((r - R1 * 1.16) / (R1 * .20)) * smoothstep(.55, .95, co) * .7); c += vec3(.50, .26, .90) * ld * lo * (.55 + .75 * a1) * A.y;
    float ob = gs((fract(an + .115) - .5) / .055) + gs((fract(an + .615) - .5) / .055); c += vec3(.50, .48, .82) * ob * gs((r - R1 * 1.95) / (R1 * .5)) * .60 * A.y;
    c *= g * (.74 + .46 * st) * mix(.55, 1.05, A.y) * mix(.34, 1., smoothstep(.12, .75, co)); c += vec3(.085, .050, .055) * gs((r - R1 * .72) / (R1 * .30)) * (.6 + .5 * a2); float a = buco(length(p)); gl_FragColor = vec4(c * a, a); }`,
};
// luci: quadrati e nastri. D.x = forma, il resto sono i suoi numeri
const VL = 'precision highp float; attribute vec3 aP; attribute vec2 aU; attribute vec4 aC, aD; uniform vec4 S; varying vec2 vU; varying vec4 vC, vD; void main() { vU = aU; vC = aC; vD = aD; gl_Position = vec4(aP.xy * S.xy * vec2(1., -1.) * aP.z, 0., aP.z); }';
const FL = `precision highp float; varying vec2 vU; varying vec4 vC, vD; uniform vec4 B; ${NOISE}
void main() { vec2 u = vU; vec4 D = vD; float k = D.x, r = length(u), L = 0.; vec3 c = vC.rgb, W = vec3(1.);
  if (k < .5) { L = exp(-r * r * 5.) * smoothstep(1., .6, r); c = mix(c, W, exp(-r * r * 22.) * D.y); }                                                                        // 0 punto di luce
  else if (k < 1.5) { float w = pow(max(0., 1. - u.x * u.x), .85), y = abs(u.y) / max(w, .02); L = (smoothstep(.62, .28, y) * 1.05 + exp(-y * y * 2.6) * .42 * D.z) * smoothstep(0., .12, w); c = mix(c, W, smoothstep(.42, .06, y) * D.y); }              // 1 striscia a lente
  else if (k < 2.5) { float a = u.y, e = pow(max(0., 1. - a * a), 1.5) * smoothstep(-1., .1, u.x) * smoothstep(1., .60, u.x); L = e; }                                          // 2 cuneo di luce diffusa
  else if (k < 3.5) { float d = r / .60; L = smoothstep(1.12, .70, d) * D.y + exp(-max(0., d - .7) * max(0., d - .7) * 7.) * .60 * smoothstep(1., .72, r); c = mix(c, W, smoothstep(1.02, .22, d + (ns(u * 2.2 + D.w) - .5) * .4) * D.z); }                 // 3 sfera di luce
  else if (k < 4.5) { L = smoothstep(.10, .03, abs(r - .74)) * 1.05 + smoothstep(.74, .66, r) * D.y + exp(-pow((r - .74) / .16, 2.)) * .25; }                                    // 4 bollicina vuota
  else if (k < 5.5) { float d = max(abs(u.x), abs(u.y)); L = smoothstep(1., 1. - D.y * .35, d) * (smoothstep(1. - D.y * 1.5, 1. - D.y, d) + D.z * (.50 + .6 * d * d) + exp((d - 1.) / (D.y * 3.5)) * .35); c = mix(c, c + .07, smoothstep(1. - D.y * 1.5, 1. - D.y, d)); L *= mix(.40, 1., step(D.w, (u.x - u.y) * .5)); } // 5 rombo: bordo acceso e dentro un velo, a destra di D.w più chiaro
  else if (k < 6.5) { vec2 q = abs(u); L = smoothstep(1., .90, q.x) * smoothstep(1., .72, q.y); }                                                                                  // 6 trattino
  else if (k < 7.5) { float y = u.y; L = gs(y / .30) * 1.05 + gs(y / .72) * .34; c = mix(c, W, gs(y / .22) * D.y); }                                                             // 7 braccio della spirale
  else { float an = atan(u.y, u.x) / 6.28318, lr = log(max(r, .01)), q = an - lr * .125; float f = pow(pn(vec2(q * 26., lr * 2.2 + B.w * 3.), 26.), 2.2) * 1.5 + pow(pn(vec2(q * 61. + 5., lr * 3. + B.w * 4.), 61.), 3.) * 1.4; L = exp(-r * r * 9.) * .62 + exp(-r * 7.5) * f * 1.15; L *= smoothstep(1., .5, r); c = mix(c, W, exp(-r * r * 260.) + clamp(f * exp(-r * 9.), 0., .7)); } // 8 cuore della spirale
  gl_FragColor = vec4(min(c * L * vC.a, vec3(1.5)), 0.); }`;
// anello di linee ondulate: aL = [giro 0..1, linea 0..1, lato]; A = [tempo, ingrandimento, luce, spessore], F = famiglia (0 blu e viola, 1 cremisi)
const VN = `precision highp float; attribute vec3 aL; uniform vec4 S, A; uniform float F; varying vec3 vC; varying float vS;
vec2 pt(float q, float u) { float a = q * 6.2831853, t = A.x, r, l = cos(a - 2.3);
  if (F < .5) r = 288. + 12. * sin(5. * a + t * .9 + u * 1.5) + 12. * sin(3. * a - t * .7 + u * 1.9 + 1.) + 9. * sin(2. * a + t * .5 - u * 1.2) + 4. * sin(8. * a - t * 1.3 + u * 3.) - pow(u, 1.12) * (98. + 26. * sin(a * 2. - t * .6 + .8) + 12. * l);
  else r = 246. + 30. * sin(3. * a + t * .6 + 2. + u * 1.2) + 17. * sin(4. * a - t * .9 + u * 1.6) + 10. * sin(2. * a + t * .8) - u * (66. + 20. * sin(a * 2. + t * .5));
  r += 1.5 * sin(a * 47. + u * 31. + t * 1.7) * sin(a * 19. - u * 9. + t); return r * vec2(cos(a), sin(a)) + vec2(7. * sin(t * .8), 5. * cos(t * .63) - 4.); }
void main() { float q = aL.x, u = aL.y, a = q * 6.2831853, t = A.x; vec2 p = pt(q, u), n = normalize(pt(q + .0018, u) - p + vec2(1e-5)); float z0 = 1. + .20 * u; p = p * S.z * z0 / max(.004, z0 - 1. + 1. / A.y) + vec2(-n.y, n.x) * aL.z * A.w; vS = aL.z;
  vec3 c = vec3(.60, .02, .10) * (.60 + .22 * sin(u * 43. + a * 3. - t * 2.)); if (F < .5) { c = mix(vec3(.25, .26, 1.), vec3(.55, .34, 1.), smoothstep(.10, .62, u)); c = mix(c, vec3(.84, .32, .92), smoothstep(.35, 1., .5 + .5 * sin(a + t * .4 + 2.)) * smoothstep(.12, .7, u) * .70 / (1. + (A.y - 1.) * .9) + .12); c *= .60 + .22 * sin(u * 71. + a * 2. + t * 2.6) + .10 * sin(a * 9. - t * 3. + u * 30.); } vC = c * A.z; gl_Position = vec4(p * S.xy * vec2(1., -1.), 0., 1.); }`;
const FN = 'precision highp float; varying vec3 vC; varying float vS; void main() { float y = vS; gl_FragColor = vec4(vC * (exp(-y * y * 12.) * 1.15 + exp(-y * y * 2.2) * .26 * smoothstep(1., .7, abs(y))), 0.); }';

// ---------------- motore ----------------
let box = null, cv = null, gl = null, P = {}, bq, bl, bn, bi, ni = [0, 0], W = 0, H = 0, k = 1, MW = 960, MH = 540, ora = 0;
const NL = 13, MAXV = 7200, dl = new Float32Array(MAXV * NL); let nl = 0;
function prog(v, f) { const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn('portale', gl.getShaderInfoLog(o)); return o; }, p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); const u = {}; for (const n of ['S', 'A', 'B', 'F']) u[n] = gl.getUniformLocation(p, n); return { p, u, a: n => gl.getAttribLocation(p, n) }; }
const fondoP = n => P[n] || (P[n] = prog(VF, TESTA + FONDI[n]));
function init() {
  if (!box) { box = el('div'); box.id = 'ingresso'; box.className = 'hidden'; box.innerHTML = '<canvas></canvas>'; document.getElementById('app').append(box); cv = box.firstChild; cv.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; P = {}; }); }
  if (gl) return true; gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) return false;
  P = { luci: prog(VL, FL), linee: prog(VN, FN) }; bq = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bq); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); bl = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bl); gl.bufferData(gl.ARRAY_BUFFER, dl.byteLength, gl.DYNAMIC_DRAW);
  // anello: 22 linee blu e viola, 10 cremisi
  const N = 150, V = [], I = []; let b = 0; [22, 10].forEach((L, f) => { ni[f] = I.length; for (let l = 0; l < L; l++) { for (let i = 0; i <= N; i++) V.push(i / N, l / (L - 1), -1, i / N, l / (L - 1), 1); for (let i = 0; i < N; i++) { const o = b + i * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } b += (N + 1) * 2; } }); ni[2] = I.length;
  bn = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bn); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW); bi = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); return true;
}
function misura() { const d = Math.min(devicePixelRatio || 1, document.body.classList.contains('leggera') ? .8 : 1.5); W = box.clientWidth || innerWidth; H = box.clientHeight || innerHeight; k = Math.min(H / 1080, W / 800); MW = W / k / 2; MH = H / k / 2; const w = Math.round(W * d), h = Math.round(H * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); box.style.setProperty('--k', k + 'px'); }
const usa = o => { gl.useProgram(o.p); for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i); gl.uniform4f(o.u.S, 1 / MW, 1 / MH, 0, 0); if (o.u.B) gl.uniform4f(o.u.B, foro.r, foro.s, foro.a, ora % 1000); };
const attr = (o, n, c, st, of) => { const l = o.a(n); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, st * 4, of * 4); };
const foro = { r: 0, s: 1, a: 1 };
function fondo(n, A) { luci(); const o = fondoP(n); usa(o); gl.bindBuffer(gl.ARRAY_BUFFER, bq); attr(o, 'aP', 2, 2, 0); if (o.u.A) gl.uniform4f(o.u.A, ...A); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
function linee(t, n, s, a, w) { luci(); const o = P.linee; usa(o); gl.bindBuffer(gl.ARRAY_BUFFER, bn); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi); attr(o, 'aL', 3, 3, 0); gl.uniform4f(o.u.S, 1 / MW, 1 / MH, n, 0); for (const f of [1, 0]) { gl.uniform1f(o.u.F, f); gl.uniform4f(o.u.A, t, s, a, w * (f ? .8 : 1)); gl.drawElements(gl.TRIANGLES, ni[f + 1] - ni[f], gl.UNSIGNED_SHORT, ni[f] * 2); } }
function luci() { if (!nl) return; const o = P.luci; usa(o); gl.bindBuffer(gl.ARRAY_BUFFER, bl); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dl.subarray(0, nl * NL)); attr(o, 'aP', 3, NL, 0); attr(o, 'aU', 2, NL, 3); attr(o, 'aC', 4, NL, 5); attr(o, 'aD', 4, NL, 9); gl.drawArrays(gl.TRIANGLES, 0, nl); nl = 0; }
const UQ = [[-1, -1], [1, -1], [1, 1], [-1, 1]], ORD = [0, 1, 2, 0, 2, 3];
// quadrato: 4 vertici [x, y, profondità], 4 coordinate, colore, opacità (una o quattro), forma e numeri
function q4(V, U, c, a, D) { if (nl + 6 > MAXV) luci(); for (const j of ORD) { const v = V[j], u = U[j], i = nl++ * NL; dl[i] = v[0]; dl[i + 1] = v[1]; dl[i + 2] = v[2] || 1; dl[i + 3] = u[0]; dl[i + 4] = u[1]; dl[i + 5] = c[0]; dl[i + 6] = c[1]; dl[i + 7] = c[2]; dl[i + 8] = typeof a === 'number' ? a : a[j]; dl[i + 9] = D[0]; dl[i + 10] = D[1] || 0; dl[i + 11] = D[2] || 0; dl[i + 12] = D[3] || 0; } }
const bb = (x, y, hw, hh, rot, c, a, D) => { if (a <= .003) return; const s = Math.sin(rot), o = Math.cos(rot); q4(UQ.map(([u, v]) => [x + u * hw * o - v * hh * s, y + u * hw * s + v * hh * o]), UQ, c, a, D); };
function nastro(pts, w, c, a, D) { const m = pts.length - 1, N = pts.map((p, i) => { const A = pts[Math.max(0, i - 1)], B = pts[Math.min(m, i + 1)], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; return [-(B[1] - A[1]) / l, (B[0] - A[0]) / l]; }); for (let i = 0; i < m; i++) { const u = i / m, v = (i + 1) / m, a0 = a(u), a1 = a(v); if (a0 + a1 < .01) continue; const wa = w(u), wb = w(v), A = pts[i], B = pts[i + 1]; q4([[A[0] - N[i][0] * wa, A[1] - N[i][1] * wa], [B[0] - N[i + 1][0] * wb, B[1] - N[i + 1][1] * wb], [B[0] + N[i + 1][0] * wb, B[1] + N[i + 1][1] * wb], [A[0] + N[i][0] * wa, A[1] + N[i][1] * wa]], [[u, -1], [v, -1], [v, 1], [u, 1]], c, [a0, a1, a1, a0], D); } }

// ---------------- portale ----------------
const VERDE = [.10, 1, .06], CX = 6, CY = 28;
// rombi che si allargano uno dentro l'altro: [nasce, muore, semidiagonale di partenza, pixel al secondo, colore, velo]
const ROMBI = [[3.60, 3.77, 74, -90, [.72, .74, .76], .62], [3.77, 3.875, 131, 0, [1, .05, .07], .60], [3.875, 3.975, 44, 0, [.86, .86, .88], .60], [3.98, 4.275, 66, 1306, VERDE, .44], [4.08, 4.345, 60, 1365, [.10, .16, 1], .46], [4.18, 4.475, 78, 1311, [.10, 1, .30], .26]];
// trattini che si allungano e si assottigliano: [nasce, x, y, larghezza da, a, altezza da, a, colore]
const TRATTI = [[3.88, -8, -132, 13, 52, 9, 7, [1, 1, 1]], [3.88, 30, 53, 57, 112, 9, 3, VERDE], [3.97, -62, -31, 57, 96, 6, 2, [.12, .12, 1]], [3.985, 62, 116, 23, 98, 9, 3, [1, 1, 1]], [4.085, 58, -214, 100, 215, 17, 3, VERDE], [4.085, -38, -49, 57, 86, 9, 4, [.55, 1, .75]], [4.085, 84, 95, 10, 50, 9, 7, [1, 1, 1]], [4.18, -112, -248, 225, 425, 32, 4, VERDE], [4.185, 54, -44, 13, 60, 9, 6, [1, 1, 1]], [4.285, -222, -21, 213, 395, 27, 3, [.40, .44, 1]], [4.29, 92, 98, 20, 62, 9, 6, [1, 1, 1]], [4.385, 74, 85, 98, 175, 15, 4, [1, .22, .24]], [4.415, 74, -53, 20, 62, 9, 6, [1, 1, 1]], [4.485, 112, 210, 60, 150, 14, 2, [.14, .14, 1]], [4.50, 96, -53, 14, 58, 9, 5, [1, 1, 1]]];
const NT = [4.00, 4.054, 4.088, 4.121, 4.188, 4.255, 4.321, 4.388, 4.455, 4.522, 4.62], NV = [.10, .20, .26, .37, .46, .56, .72, .87, .96, 1.0, 1]; // anello che nasce
let BR = [], BO = [], SC = [];
function semina() {
  const C = [[.42, .98, 1], [.42, .98, 1], [1, .46, .96], [.34, .62, 1], [.72, .48, 1]], leg = document.body.classList.contains('leggera');
  BR = Array.from({ length: leg ? 26 : 44 }, (_, i) => { const g = i < 19; return { a: i * 2.399 + rr(-.3, .3), tw: rr(.52, .84), P: g ? rr(1.0, 1.7) : rr(1.3, 2.4), f: (i * .618 + rr(0, .2)) % 1, w: g ? rr(7, 17) : rr(3, 5.5), c: C[g ? i % 4 === 1 ? 2 : 0 : 2 + i % 3], r1: g ? rr(290, 400) : rr(360, 450), k: g ? 1 : .62 }; });
  BO = Array.from({ length: 118 }, (_, i) => ({ a: i / 118 * TAU + rr(-.02, .02), s: rr(2.6, 5.6) * (R() < .3 ? 1.7 : 1), f: rr(0, TAU), o: R() < .22 ? rr(14, 86) : rr(-9, 9), v: rr(.4, 1) }));
  SC = Array.from({ length: leg ? 34 : 72 }, (_, i) => ({ a: rr(0, TAU), tw: rr(.5, .8), P: rr(1.4, 2.8), f: R(), s: rr(.040, .085), l: rr(1.2, 2.1), c: C[[0, 2, 1, 4][i % 4]] }));
}
// punto a distanza r su un braccio della spirale (la stessa curva per tutti: più si va fuori più gira)
const suBraccio = (a, tw, r) => { const g = a + tw * Math.log(r / 12); return [CX + Math.cos(g) * r, CY + Math.sin(g) * r]; };
// t = orologio del portale (secondi), n = quanto è nato (0..1), s = ingrandimento, v = luce della spirale
function portale(t, n, s, v) {
  const g = Math.pow(s, .32);
  if (v > 0) {
    bb(CX * s, CY * s, 235 * s, 235 * s, 0, [.36, .44, 1], v * 1.25 * Math.max(n, .5), [8]); bb(CX * s, CY * s, 350 * s, 350 * s, 0, [.10, .17, .62], v * .70 * Math.max(n, .4), [0, 0]);
    for (const b of BR) { const f = (t / b.P + b.f) % 1, si = 1.15 - 4 * f, so = 1.75 - 2.6 * f; if (so < .02) continue; const Q = []; for (let i = 0; i <= 15; i++) Q.push(suBraccio(b.a, b.tw, 11 * Math.pow(b.r1 / 11, i / 15)).map(x => x * s)); nastro(Q, u => (b.w * Math.pow(u, 1.1) * (1 - su(so - .10, so + .12, u) * .6) + 1.3) * s ** .6, b.c, u => v * b.k * su(si, si + .22, u) * (1 - su(so - .13, so, u)) * (1 - su(.84, 1, u)) * su(0, .12, u) * .92, [7, .62]); }
    for (const p of SC) { const f = (t / p.P + p.f) % 1, r = 330 * Math.pow(.10, f), [x, y] = suBraccio(p.a, p.tw, r), [x1, y1] = suBraccio(p.a, p.tw, r * 1.06); bb(x * s, y * s, r * p.s * p.l * s, r * p.s * s, Math.atan2(y1 - y, x1 - x), p.c, v * Math.max(n, .3) * su(0, .12, f) * (1 - su(.8, 1, f)) * 1.2, [0, .9]); }
  }
  linee(t, n, s, su(.1, 1, n) * .95, 5.2 * g);
  for (const o of BO) { const r = (292 + 17 * Math.sin(4 * o.a + t * .7) + 14 * Math.sin(3 * o.a - t * .5 + 2) + 11 * Math.sin(7 * o.a + t * .9) + o.o * (1 + .25 * Math.sin(t * 1.3 + o.f))) * s * n, q = .55 + .45 * Math.sin(t * 3 * o.v + o.f); bb(Math.cos(o.a) * r, Math.sin(o.a) * r - 2, o.s * 1.4 * g, o.s * 1.4 * g, 0, [.10, .98, .22], q * n, [4, .34]); }
}

// ---------------- galleria ----------------
// strisce nello spazio: raggio sullo schermo = 1 / z, z cala nel tempo (si va in avanti)
const TINTE = [[.18, .96, 1], [.16, .52, 1], [.10, .13, 1], [.74, .72, 1], [.92, .34, 1], [.10, .80, .72], [.20, .70, 1]];
let ST = [], CU = [];
function strisce() {
  const leg = document.body.classList.contains('leggera');
  ST = Array.from({ length: leg ? 50 : 76 }, (_, i) => { const g = i % 5 < 2, m = i % 5 === 4, c = R() * TINTE.length | 0; return { a: rr(0, TAU), z: R(), Z: m ? .09 : .026, v: rr(.030, .052), d: g ? rr(.0025, .0080) : rr(.0010, .0034), w: g ? rr(.026, .054) : rr(.034, .070), c: TINTE[c], k: g ? 1.15 : rr(.8, 1.1), b: c === 3 ? .85 : R() < .2 ? .45 : .06 }; });
  CU = Array.from({ length: 16 }, (_, i) => ({ a: i * 2.399 + rr(-.3, .3), z: R(), v: rr(.55, 1.1), d: rr(.004, .014), w: rr(.10, .30), c: [[.05, .16, .50], [.19, .05, .38], [.03, .18, .26], [.06, .06, .52]][i % 4], k: rr(.35, .8) }));
}
// raggio e direzione della testa della scia rossa (quella blu è dalla parte opposta), poi ogni sfera resta ferma nella galleria e ci viene incontro
const TT = [10.40, 10.5, 10.8, 11.0, 11.3, 11.6, 12.0, 12.5, 12.8, 13.0, 13.05, 13.15, 13.2, 13.25, 13.3, 13.35, 13.42], TR = [1500, 990, 400, 212, 129, 133, 141, 127, 131, 149, 160, 200, 237, 286, 372, 538, 1100], TA = [6, -30, -142, -216, -302, -374, -466, -584, -657, -704.5, -715.7, -743.5, -752.6, -761, -770, -774, -777];
const avanti = t => .022 * (t - 10) + (t > 12.8 ? .025 * (t - 12.8) ** 2 : 0); // strada fatta nella galleria
let SF = null; const sfere = () => { if (!SF) { SF = []; for (let t = 10.42, i = 0; t < 13.36; t += .023, i++) for (const l of [0, 1]) SF.push({ t, l, s: (i % 3 === 1 ? 1.2 : .82) * rr(.120, .165), da: rr(-3, 3), n: rr(0, 9) }); } return SF; };
const scia = (t, l) => [chiavi(t, TT, TR, true), (chiavi(t, TT, TA) + (l ? 180 + 4 * Math.sin(t * 3) : 0)) / 360 * TAU];
function galleria(t, a) {
  const far = 1.25 * Math.hypot(MW, MH);
  for (const s of CU) { const f = ((s.z + s.v * (t - 9.7)) % 1 + 1) % 1, z = .0042 * (1 - f), r0 = 1 / (z + s.d), r1 = Math.min(far * 1.6, 1 / Math.max(z, 1e-4)), co = Math.cos(s.a), si = Math.sin(s.a);
    q4([[co * r0 + si * r0 * s.w, si * r0 - co * r0 * s.w, 100 / r0], [co * r1 + si * r1 * s.w, si * r1 - co * r1 * s.w, 100 / r1], [co * r1 - si * r1 * s.w, si * r1 + co * r1 * s.w, 100 / r1], [co * r0 - si * r0 * s.w, si * r0 + co * r0 * s.w, 100 / r0]], UQ, s.c, a * s.k * Math.sin(f * Math.PI) * 1.25, [2]); }
  for (const s of ST) { const z1 = s.z * s.Z - s.v * (t - 9.7), z = ((z1 % s.Z) + s.Z) % s.Z, r0 = 1 / (z + s.d), r1 = Math.min(far * 3, 1 / Math.max(z, 1e-4)); if (r0 > far) continue; const co = Math.cos(s.a), si = Math.sin(s.a), w0 = r0 * s.w, w1 = r1 * s.w, m = 1 / (z + s.d * .5), al = a * s.k * su(s.Z, s.Z * .55, z) * (m > far ? .8 : 1);
    q4([[co * r0 + si * w0, si * r0 - co * w0, 100 / r0], [co * r1 + si * w1, si * r1 - co * w1, 100 / r1], [co * r1 - si * w1, si * r1 + co * w1, 100 / r1], [co * r0 - si * w0, si * r0 + co * w0, 100 / r0]], UQ, s.c, al, [1, s.b, 1]); }
  const f = 1 - su(13.36, 13.46, t); if (t < 10.4 || f <= 0) return;
  for (const l of [1, 0]) { const c = l ? [.10, .08, 1] : [1, .03, .09]; const L = []; for (const p of sfere()) { if (p.l !== l || p.t > t) continue; const [re, an] = scia(p.t, l), z = 1 / re - avanti(t) + avanti(p.t); if (z < 1 / (far * 1.7)) continue; L.push([1 / z, an + p.da / 180 * Math.PI, p, t - p.t]); }
    for (const [r, an, p, e] of L) { const v = r * p.s * su(-.03, .05, e), s = v / .60 * 1.12, al = f * mix(.65, 1, su(.02, .25, e)); bb(Math.cos(an) * r, Math.sin(an) * r, v * 3.4, v * 3.4, 0, c, al * .40, [0, 0]); bb(Math.cos(an) * r, Math.sin(an) * r, s, s, 0, c, al * .80, [3, .55, .88, p.n]); }
    const [r, an] = scia(t, l), x = Math.cos(an) * r, y = Math.sin(an) * r, v = r * chiavi(t, [10.5, 10.8, 11.05, 11.3, 13.2, 13.35], [.09, .13, .20, .255, .255, .30]), s = v / .60; bb(x, y, v * 2.6, v * 2.6, 0, c, f * .34, [0, 0]); bb(x, y, s, s, 0, c, f * .72, [3, .62, .0, 1]); bb(x + v * .10, y - v * .08, s * .62, s * .62, 0, c, f * .72, [3, .45, .92, 4.2]); }
}

// ---------------- regia ----------------
let corsa = null; // ingresso o uscita in corso
export const attivo = () => !!corsa;
// Dal menu al campo. o = { menu: schermata di partenza, pronto: Promise del caricamento, cambia(): si passa alla schermata del duello, apri(): il cerchio comincia ad aprirsi, minimo: secondi di portale }
// Ritorna una Promise che si risolve quando il cerchio è tutto aperto (falso se qualcuno ha interrotto).
export function entra({ menu, pronto, cambia, apri, minimo = 1.15 } = {}) {
  ferma(); if (!init()) { if (cambia) cambia(); return Promise.resolve(pronto).then(() => { if (apri) apri(); return true; }); }
  semina(); strisce(); box.className = 'entra'; misura(); for (const e of box.querySelectorAll('.car')) e.remove(); const dom = el('div', 'car', `<div class="con"><svg viewBox="-17 -22 34 44"><path d="M-14.5 -20.5H14.5V20.5H-14.5Z"/><g><ellipse rx="10.4" ry="14.6"/><path d="M-2 -13.6C7 -11 9.4 -2 5.4 4.6M2 13.6C-7 11 -9.4 2 -5.4 -4.6M-7.6 6.6C-1.4 9.6 4.8 8 7.6 3M7.6 -6.6C1.4 -9.6 -4.8 -8 -7.6 -3"/></g></svg><span>CONNECTING</span></div>${GIRO}`); box.append(dom);
  const C = corsa = { vivo: true }; let cambiato = false, aperto = false, fatto = false, salta = false; Promise.resolve(pronto).catch(() => {}).then(() => { fatto = true; });
  const tocco = () => { salta = true; }; box.addEventListener('click', tocco); if (menu) menu.classList.add('esce');
  return new Promise(ok => { let t0 = performance.now(), t = 3, tp = 0, via = 0, suono = 0;
    const chiudi = v => { box.removeEventListener('click', tocco); if (corsa === C) { corsa = null; box.className = 'hidden'; } dom.remove(); if (menu) menu.classList.remove('esce'); ok(v); };
    const giro = z => { if (!C.vivo || !gl) return chiudi(false); const d = Math.min(.06, Math.max(0, (z - t0) / 1000)); t0 = z; tp += d; ora = tp;
      if (!via) { t += d; if (t > 3.86 && !cambiato) { cambiato = true; if (menu) menu.classList.remove('esce'); if (cambia) cambia(); } if (cambiato && fatto && (t > 4.5 + minimo || salta)) { via = 1; t = 9.6; dom.querySelector('.con').remove(); } }
      else { t += d; if (salta && t < 13.15 && t > 9.7) { t = 13.15; salta = false; } if (!suono && t > 10.0) { suono = 1; play('galleria'); } if (t >= 13.18 && !aperto) { aperto = true; if (apri) apri(); } if (t >= 13.72) return chiudi(true); }
      disegna(via, t, tp); requestAnimationFrame(giro); }; requestAnimationFrame(giro); });
}
// un fotogramma dell'ingresso: t = secondi del video, tp = orologio del portale
function disegna(via, t, tp) {
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); nl = 0; foro.r = 0; foro.s = 1; foro.a = 1;
  if (!via) {
    const nato = chiavi(t, NT, NV); foro.a = su(3.62, 3.80, t); fondo('cielo', [su(4.1, 4.6, t), su(4.3, 4.9, t), 1, 0]); const sp = su(3.97, 4.35, t); if (sp > 0) portale(tp, Math.max(.001, nato), 1, sp);
    for (const [a, b, d, v, c, ve] of ROMBI) if (t >= a && t < b) { const r = d + v * (t - a), f = v > 0 ? 1 - su(b - .05, b, t) * .72 : 1, q = r * Math.SQRT1_2; bb(0, 0, q, q, Math.PI / 4, c, f, [5, Math.min(.5, 6 / q), ve, a < 3.7 ? mix(1, -1, lin(3.61, 3.745, t)) : -2]); }
    for (const [a, x, y, w0, w1, h0, h1, c] of TRATTI) { const f = (t - a) / .085; if (f >= 0 && f < 1) bb(x, y, mix(w0, w1, f) / 2, mix(h0, h1, f) / 2, 0, c, .95, [6]); }
  } else if (t < 10.32) { const e = t - 9.6, z = 1 - 2.2 * e * e, s = 1 / Math.max(.02, z), b = su(10.0, 10.2, t); foro.a = 1; fondo('cielo', [1, 1 + .5 * su(9.9, 10.1, t), s, 0]); if (b > 0) velo(b); galleria(t, su(9.9, 10.25, t)); if (z > .03) portale(tp, 1, s, 1 - su(9.86, 10.10, t)); }
  else { const r = chiavi(t, [13.18, 13.2, 13.3, 13.35, 13.4, 13.45, 13.5, 13.55, 13.6, 13.65, 13.7], [.5, 4, 16, 31, 55, 94, 153, 263, 435, 780, 1300], true) * Math.max(1, Math.hypot(MW, MH) / 1101); foro.r = t > 13.18 ? r : 0; foro.s = Math.max(3, r * .16); fondo('nero', [0, 0, 0, 0]); galleria(t, 1 - su(13.36, 13.54, t)); }
  luci();
}
// nero che copre il cielo quando si entra nel portale
function velo(a) { const b = foro.a; foro.a = a; fondo('nero', [0, 0, 0, 0]); foro.a = b; }
// Dal campo al menu: il cerchio si chiude, galleria viola, cambia() mentre è tutto coperto, il cerchio si riapre.
export function esci(cambia, { corta = false } = {}) {
  ferma(); if (!init()) { cambia(); return Promise.resolve(true); }
  box.className = 'esce'; misura(); const C = corsa = { vivo: true }; let fatto = false; const durata = corta ? .35 : .75;
  return new Promise(ok => { let t0 = performance.now(), t = 0;
    const chiudi = v => { if (corsa === C) { corsa = null; box.className = 'hidden'; } ok(v); };
    const giro = z => { if (!C.vivo || !gl) { if (!fatto) cambia(); return chiudi(false); } t += Math.min(.06, Math.max(0, (z - t0) / 1000)); t0 = z; ora = t; if (t > .42 && !fatto) { fatto = true; cambia(); }
      const g = Math.max(1, Math.hypot(MW, MH) / 1101), a = .42 + durata, fine = a + .35; if (t >= fine) return chiudi(true); disegnaUscita(t, a, g); requestAnimationFrame(giro); }; requestAnimationFrame(giro); });
}
function disegnaUscita(t, a, g) {
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); nl = 0; const r = t < a ? chiavi(t, [0, .05, .10, .15, .20, .30, .40], [1250, 345, 153, 98, 63, 17, .5], true) : chiavi(t, [a, a + .05, a + .10, a + .15, a + .20, a + .30], [6, 40, 110, 208, 480, 1500], true);
  foro.r = t > .40 && t < a ? 0 : r * g; foro.s = Math.max(4, r * .22); foro.a = 1; const f = lin(.05, a + .1, t); fondo('viola', [f, .35 + .65 * su(.10, .75, t), 0, 0]);
}
export function ferma() { if (corsa) { corsa.vivo = false; corsa = null; if (box) box.className = 'hidden'; } }
// rotella del caricamento: triangolo doppio, poi cerchio con le tacche
const arco = (r, a, b) => { const p = g => (Math.cos(g * TAU / 360) * r).toFixed(1) + ' ' + (Math.sin(g * TAU / 360) * r).toFixed(1); return `M${p(a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${p(b)}`; };
const GIRO = `<svg class="giro" viewBox="-100 -112 200 200"><g class="ce" transform="translate(0 -12)"><path stroke-width="4.2" d="${arco(88, -128, -52)}${arco(88, -44, 58)}${arco(88, 74, 168)}"/><path stroke-width="4.2" d="${arco(80, 172, 232)}"/><path stroke-width="10.5" stroke-dasharray="2.6 2.75" d="${arco(75, -125, -48)}${arco(75, -40, 166)}${arco(68, 176, 226)}"/><path stroke-width="2" d="${arco(61, -98, -38)}${arco(63, 120, 176)}"/></g><g class="tr"><path stroke-width="7.6" d="M-87 -56H87L0 70Z"/><path stroke-width="3" d="M-69 -46.5H69L0 53.5Z"/><path class="pi" d="M-39 -29H39L0 28Z"/></g></svg>`;
// per le prove: disegna un solo istante
export function prova(via, t, tp, uscita) { if (!init()) return; if (!BR.length) { semina(); strisce(); } box.className = 'entra'; misura(); ora = tp; if (uscita) disegnaUscita(t, 1.17, Math.max(1, Math.hypot(MW, MH) / 1101)); else disegna(via, t, tp); gl.finish(); return cv.toDataURL('image/jpeg', .9); }
