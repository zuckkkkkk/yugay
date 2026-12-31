# Disegna lo sfondo del campo: python arena.py orizzontale|verticale uscita.png [ingrandimento] [campioni]
# Con CORNICI=1 restano solo cornici, filetti e simboli delle zone su fondo trasparente (stanno sopra all'illustrazione delle carte Terreno)
import sys, os, math, random, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scena import *
import scena
FORMATI = {'orizzontale': (2600, 1180), 'verticale': (1300, 2900)}
XM = (-2, -1, 0, 1, 2)
# misure del campo, le stesse di GEO in public/campo.js. In verticale le file sono più alte: lì manca la larghezza, non l'altezza
GEO = {
    'orizzontale': dict(YM=1.112, YS=2.106, HM=.955, HS=.78, HE=.97, GY=(3.05, -1.70), BAN=(3.29, -.93), RG=.345, RB=.265, DECK=(3.17, -2.66), EXTRA=(-3.15, -2.70), ANG=25, VAS=1, MATE=(-4.53, -.83), FZ=(-2.9, -1.17), FW=.68, FH=.88, FASE=3.06,
        TAV=[(0, -2.80), (2.45, -2.80), (3.02, -2.20), (3.70, -2.20), (3.94, -1.90), (3.94, 0)]),
    'verticale': dict(YM=1.24, YS=2.36, HM=1.16, HS=.98, HE=1.12, GY=(3.03, -1.98), BAN=(3.13, -1.12), RG=.315, RB=.245, DECK=(3.03, -3.02), EXTRA=(-3.03, -2.92), ANG=8, VAS=.86, MATE=(-2.62, -4.05), FZ=(-2.96, -1.24), FW=.76, FH=1.04, FASE=3.04,
        TAV=[(0, -3.0), (2.42, -3.0), (2.56, -2.62), (3.62, -2.50), (3.74, -2.32), (3.74, 0)]),
}
flip = lambda p: (-p[0], -p[1])

def materiali():
    M = {}
    M['base'] = stone('base', (.075, .05, .034), (.25, .175, .115), 1.5, .72, .55, cracks=.75)
    M['tile'] = stone('tile', (.10, .034, .02), (.27, .10, .055), 2.6, .5, .32, tone=True, cracks=.35)
    M['tile2'] = stone('tile2', (.035, .035, .05), (.12, .115, .15), 2.6, .42, .3, tone=True, cracks=.35)
    M['bordo'] = stone('bordo', (.16, .125, .09), (.42, .34, .25), 3, .7, .6, tone=True, cracks=.5)
    M['pietra'] = stone('pietra', (.13, .105, .085), (.36, .30, .235), 2.4, .78, .6, tone=True)
    M['cotto'] = stone('cotto', (.09, .032, .02), (.23, .085, .048), 3.0, .72, .5, tone=True, cracks=0)
    M['ottone'] = brass(); M['ottone2'] = brass('ottone2', (.62, .36, .13), .38, .8); M['bronzo'] = brass('bronzo', (.36, .19, .075), .42, .3); M['ferro'] = brass('ferro', (.13, .125, .13), .5, .6); M['rame'] = brass('rame', (.75, .30, .14), .28, .6)
    M['legno'] = wood('legno', (.06, .024, .010), (.22, .10, .042)); M['legnoX'] = wood('legnoX', (.07, .028, .012), (.25, .115, .05), 'X'); M['legnoZ'] = wood('legnoZ', (.06, .024, .010), (.21, .095, .04), 'Z')
    M['mattoni'] = brickwall(); M['mattoni2'] = brickwall('mattoni2', (.30, .10, .05), (.44, .165, .08))
    M['nero'] = mat('nero', (.004, .004, .006), .9)
    M['birra'] = mat('birra', (.55, .20, .02), .15, emit=(1, .36, .03), estr=1.5, coat=.6); M['schiuma'] = foam(); M['vetro'] = glass()
    M['luce'] = mat('luce', (1, .6, .2), .5, emit=(1, .52, .16), estr=26); M['finestra'] = mat('finestra', (1, .6, .2), .5, emit=(1, .5, .14), estr=7)
    M['blu'] = mat('blu', (.03, .12, .6), .2, emit=(.05, .28, 1), estr=1.6, coat=1); M['viola'] = mat('viola', (.3, .03, .5), .2, emit=(.5, .06, 1), estr=1.5, coat=1); M['smalto'] = mat('smalto', (.012, .03, .10), .5); M['smaltoR'] = mat('smaltoR', (.13, .012, .016), .5); M['marmo'] = stone('marmo', (.008, .022, .03), (.03, .075, .085), 3, .3, .15, cracks=.2); M['marmoR'] = stone('marmoR', (.05, .008, .008), (.16, .03, .025), 3, .3, .15, cracks=.2)
    M['pasta'] = mat('pasta', (.72, .45, .16), .5); M['piatto'] = mat('piatto', (.62, .6, .55), .25, coat=.6); M['tenda'] = mat('tenda', (.22, .015, .015), .8)
    return M
def foam():
    m = mat('schiuma', (.9, .82, .66), .8); t, N, L, b = nt(m); p = pos(t); v = N.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 26; L.new(p, v.inputs['Vector']); n = noise(t, 9, 5, .6, 0, p)
    h = mix(t, v.outputs['Distance'], n.outputs['Fac'], .6); L.new(bump(t, h, .9, .05), b.inputs['Normal']); L.new(ramp(t, h, [(.2, (.62, .48, .28)), (.6, (.95, .88, .74))]).outputs['Color'], b.inputs['Base Color'])
    b.inputs['Subsurface Weight'].default_value = .2; b.inputs['Emission Color'].default_value = (1, .7, .35, 1); b.inputs['Emission Strength'].default_value = .05; return m
def glass():
    m = mat('vetro', (.95, .97, 1), .06); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Transmission Weight'].default_value = 1; b.inputs['IOR'].default_value = 1.12; return m

# ---------------- emblemi in ottone (altezza circa 1, centrati in 0,0) ----------------
def emb_torri():
    def torre(x, w, h, lean=0):
        y0 = -.46; T = lambda px, py: (x + px + lean * (py - y0), py); m = w * .62
        P = [T(-w * .95, y0), T(w * .95, y0), T(w * .95, y0 + .10), T(w / 2, y0 + .13), T(w / 2, y0 + h), T(m, y0 + h + .03), T(m, y0 + h + .10)]
        k = 5; s = 2 * m / k
        for i in range(k): a, b = m - i * s, m - (i + 1) * s; q = y0 + h + (.10 if i % 2 == 0 else .055); P += [T(a, q), T(b, q)]
        P += [T(-m, y0 + h + .03), T(-w / 2, y0 + h), T(-w / 2, y0 + .13), T(-w * .95, y0 + .10)]; out = []
        for q in P:
            if not out or (abs(q[0] - out[-1][0]) + abs(q[1] - out[-1][1])) > 1e-4: out.append(q)
        return out
    return [torre(-.15, .15, .80), torre(.17, .16, .42, -.13)]
def emb_boccale():
    body = [(-.24, -.42), (.18, -.42), (.20, .22), (-.26, .22)]; sch = [(-.30 + .13 * i + .075 * math.cos(a), .27 + .085 * math.sin(a)) for i in range(5) for a in [math.pi - j * math.pi / 5 for j in range(6)]]
    foamP = [(.27, .20), *sch[::-1], (-.33, .20)]; h = []
    for r in (.21, .125): h.append([(.20 + r * math.cos(a), -.10 + r * 1.05 * math.sin(a)) for a in [-math.pi / 2 + i * math.pi / 14 for i in range(15)]])
    return [body, foamP, h[0] + h[1][::-1]]
def emb_portico():
    out = []
    for x in (-.33, 0, .33): out.append([(x - .045, -.40), (x + .045, -.40), (x + .045, .08), (x - .045, .08)])
    for x in (-.165, .165): out.append([(x + r * math.cos(a), .08 + r * math.sin(a)) for r, A in ((.21, range(0, 13)), (.12, range(12, -1, -1))) for a in [i * math.pi / 12 for i in A]])
    out.append([(-.40, .32), (.40, .32), (.40, .40), (-.40, .40)]); return out
def emblema(kind, at, h, m, z=0, d=.008, rot=0):
    for i, P in enumerate({'torri': emb_torri, 'boccale': emb_boccale, 'portico': emb_portico}[kind]()): prism('emb', [(x * h, y * h) for x, y in P], z - .01, z + d, m, .003, rot=rot, at=at, t=.5)

# ---------------- pezzi ----------------
def zona(at, w, h, M, emb, eh, tile='tile', c=.10, up=1):
    prism('zona', cut(w, h, c), -.05, 0, M[tile], .012, at=at); strip('cornice', cut(w, h, c), .022, -.02, .012, M['ottone'], .004, at=at)
    wire('filo', cut(w - .13, h - .13, c * .75), .0055, M['ottone2'], .002, at=at); emblema(emb, at, eh, M['bronzo'], .0, .006, rot=0 if up > 0 else math.pi)
    for sx in (-1, 1):
        for sy in (-1, 1): lathe('borchia', [(0, .014), (.012, .012), (.018, .004), (.019, -.01)], M['ottone'], 12, (at[0] + sx * (w / 2 - .045), at[1] + sy * (h / 2 - .045), .0))
def botte(at, r, M, gem, z=.11):
    n = 18
    for i in range(n):
        a0, a1 = 2 * math.pi * (i + .03) / n, 2 * math.pi * (i + .97) / n; P = [(q * math.cos(a), q * math.sin(a)) for q, A in ((r, (a0, (a0 + a1) / 2, a1)), (r * .80, (a1, (a0 + a1) / 2, a0))) for a in A]; prism('doga', P, -.4, z + R.uniform(-.006, .006), M['legnoZ'], .008, at=at)
    lathe('cerchio', [(r * 1.0, z - .075), (r * 1.045, z - .07), (r * 1.045, z - .015), (r * 1.0, z - .01)], M['ferro'], 64, (*at, 0)); lathe('cerchio2', [(r * 1.0, -.16), (r * 1.06, -.155), (r * 1.06, -.09), (r * 1.0, -.085)], M['ferro'], 64, (*at, 0))
    lathe('gola', [(r * .81, z - .004), (r * .775, z + .004), (r * .75, z - .02), (r * .75, -.36)], M['ottone'], 64, (*at, 0)); lathe('fondo', [(0, -.34), (r * .8, -.34)], M['nero'], 48, (*at, 0))
    lathe('basam', [(r * 1.05, -.02), (r * 1.34, -.02), (r * 1.38, -.05), (r * 1.38, -.2)], M['bordo'], 48, (*at, 0)); wire('filob', circ(r * 1.24, 64), .008, M['ottone'], -.016, at=at)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2; prism('gemma', cut(.075, .05, .016), -.03, .012, M[gem], .008, rot=a + math.pi / 2, at=(at[0] + r * 1.21 * math.cos(a), at[1] + r * 1.21 * math.sin(a)))
def vassoio(at, rot, M, sm, k=1):
    S = lambda w, h, c: cut(w * k, h * k, c * k)
    prism('vas', S(.90, 1.16, .07), -.35, -.03, M['bordo'], .02, rot=rot, at=at); prism('vas2', S(.74, 1.0, .03), -.05, -.012, M[sm], .004, rot=rot, at=at); strip('vasc', S(.90, 1.16, .07), .075 * k, -.05, .03, M['ottone'], .012, at=at, rot=rot); strip('vasd', S(.72, .98, .03), .012, -.02, .004, M['ottone2'], .003, at=at, rot=rot)
    c, s = math.cos(rot), math.sin(rot)
    for sx in (-1, 1):
        for sy in (-1, 1): x, y = sx * .40 * k, sy * .53 * k; lathe('borchia', [(0, .055), (.028, .05), (.042, .03), (.044, 0)], M['rame'], 20, (at[0] + x * c - y * s, at[1] + x * s + y * c, 0))
def piedistallo(at, M, w=1.32, h=1.26):
    prism('pied', cut(w + .12, h + .12, .10), -.35, -.16, M['pietra'], .03, at=at); prism('pied1', cut(w, h, .06), -.2, -.03, M['bordo'], .02, at=at)
    k = 4
    for i in range(k):
        for j in range(k): s = (w - .26) / k; q = (h - .26) / k; box('lastra', at[0] - (w - .26) / 2 + i * s + .006, at[0] - (w - .26) / 2 + (i + 1) * s - .006, at[1] - (h - .26) / 2 + j * q + .006, at[1] - (h - .26) / 2 + (j + 1) * q - .006, -.06, R.uniform(-.004, .002), M['tile' if (i + j) % 2 else 'pietra'], .008)
    wire('cer', circ(.44, 64), .012, M['ottone'], .006, at=at); wire('cer2', circ(.37, 64), .006, M['ottone2'], .006, at=at); n = 6
    for i in range(n):
        for s in (-1, 1):
            x = -w / 2 + (i + .5) * w / n; box('merlo', at[0] + x - .062, at[0] + x + .062, at[1] + s * (h / 2 - .055) - .055, at[1] + s * (h / 2 - .055) + .055, -.05, .10 if i % 2 == 0 else .03, M['mattoni3'], .012)
            y = -h / 2 + (i + .5) * h / n
            if 0 < i < n - 1: box('merlo', at[0] + s * (w / 2 - .055) - .055, at[0] + s * (w / 2 - .055) + .055, at[1] + y - .06, at[1] + y + .06, -.05, .10 if i % 2 == 0 else .03, M['mattoni3'], .012)
def boccale(at, r, h, M, rot=0, z=-.35, lum=1.0):
    x, y = at; seg = 10
    lathe('vet', [(r * .92, z), (r * 1.02, z + .04), (r, z + h * .5), (r * 1.03, z + h), (r * .97, z + h + .01), (r * .94, z + h - .02)], M['vetro'], 40, (x, y, 0)); lathe('bir', [(0, z + .03), (r * .88, z + .04), (r * .92, z + h * .82), (0, z + h * .82)], M['birra'], 40, (x, y, 0))
    prof = [(0, z + h * 1.10), (r * .4, z + h * 1.10), (r * .75, z + h * 1.06), (r * .97, z + h * .99), (r * 1.0, z + h * .93), (r * .92, z + h * .80)]; f = lathe('sch', prof, M['schiuma'], 40, (x, y, 0)); d = f.modifiers.new('d', 'DISPLACE'); tx = bpy.data.textures.new('s', 'CLOUDS'); tx.noise_scale = r * .5; d.texture = tx; d.strength = r * .16; d.mid_level = .5
    for i in range(seg): a = 2 * math.pi * i / seg; prism('costa', [(-r * .13, -.012), (r * .13, -.012), (r * .13, .014), (-r * .13, .014)], z + .05, z + h * .9, M['vetro'], .01, rot=a - math.pi / 2, at=(x + r * math.cos(a), y + r * math.sin(a)))
    H = [(r * .95, 0, z + h * .84), (r * 1.45, 0, z + h * .82), (r * 1.72, 0, z + h * .62), (r * 1.70, 0, z + h * .36), (r * 1.42, 0, z + h * .18), (r * .95, 0, z + h * .16)]; wire('man', H, r * .13, M['vetro'], 0, False, at, rot, 1); lathe('sot', [(0, z + .02), (r * 1.45, z + .02), (r * 1.5, z)], M['legno'], 40, (x, y, 0)); wire('sotf', circ(r * 1.42, 48), .008, M['ottone'], z + .02, at=at)
    lamp('POINT', (x, y, z + h * 1.7 + .35), 7 * lum, (1, .5, .16), .15)
def torre(at, w, h, M, lean=(0, 0), k='mattoni', win=True, z=-.35):
    x, y = at; b = w / 2; t = b * .88; bm = bmesh.new(); N = 9; P = []
    for i in range(N + 1):
        u = i / N; q = b + (t - b) * u; cx, cy = lean[0] * u * h, lean[1] * u * h; P.append([bm.verts.new((cx + sx * q, cy + sy * q, z + u * h)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for a, c in zip(P, P[1:]):
        for i in range(4): bm.faces.new((a[i], a[(i + 1) % 4], c[(i + 1) % 4], c[i]))
    bm.faces.new(P[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('torre'); bm.to_mesh(me); bm.free(); tone(me, .5); me.materials.append(M[k]); ob = link(bpy.data.objects.new('torre', me)); ob.location = (x, y, 0); uvbox(ob); bevel(ob, .008)
    tx, ty = x + lean[0] * h, y + lean[1] * h; top = z + h
    prism('mensola', cut(w * 1.02, w * 1.02, .02), top - .05, top + .02, M['bordo'], .01, at=(tx, ty)); n = 5; s = w * 1.02 / n
    for i in range(n):
        for q in (-1, 1):
            if i % 2 == 0:
                c = -w * .51 + (i + .5) * s; e = w * .51 - .03
                uvbox(box('mer', tx + c - s * .45, tx + c + s * .45, ty + q * e - .032, ty + q * e + .032, top, top + .10, M[k], .006)); uvbox(box('mer', tx + q * e - .032, tx + q * e + .032, ty + c - s * .45, ty + c + s * .45, top, top + .10, M[k], .006))
    if win:
        for j in range(3):
            u = .25 + j * .24; q = b + (t - b) * u; cx, cy = lean[0] * u * h, lean[1] * u * h
            box('fin', x + cx - .022, x + cx + .022, y + cy - q - .004, y + cy - q + .01, z + u * h, z + u * h + .085, M['finestra'], 0); box('fin', x + cx + q - .01, x + cx + q + .004, y + cy - .022, y + cy + .022, z + u * h, z + u * h + .085, M['finestra'], 0)
    return tx, ty, top
def lanterna(at, M, h=.75, z=-.35, p=16):
    x, y = at; lathe('palo', [(.10, z), (.10, z + .05), (.045, z + .08), (.028, z + .14), (.022, z + h), (.05, z + h + .02), (.05, z + h + .04)], M['ferro'], 16, (x, y, 0)); q = z + h + .04
    lathe('lum', [(0, q), (.055, q), (.075, q + .15), (0, q + .15)], M['luce'], 6, (x, y, 0), False)
    for i in range(6): a = math.pi / 3 * i; wire('ast', [(x + .062 * math.cos(a), y + .062 * math.sin(a), q), (x + .085 * math.cos(a), y + .085 * math.sin(a), q + .16)], .006, M['ferro'], 0, False, flat=1)
    lathe('capp', [(.105, q + .155), (.10, q + .17), (.03, q + .25), (.012, q + .28), (0, q + .285)], M['ottone'], 6, (x, y, 0), False); lamp('POINT', (x, y, q + .36), p, (1, .56, .22), .08); lamp('POINT', (x, y, q - .1), p * .5, (1, .56, .22), .08)
def tavolo(at, M, r=.62, z=-.35):
    x, y = at; h = .42; n = 7
    for i in range(n):
        a = -r + 2 * r * i / n; b = a + 2 * r / n - .008; P = []
        for q in (a, b): P.append((q, -math.sqrt(max(0, r * r - q * q))))
        top = [(b - (b - a) * j / 6, math.sqrt(max(0, r * r - (b - (b - a) * j / 6) ** 2))) for j in range(7)]; bot = [(a + (b - a) * j / 6, -math.sqrt(max(0, r * r - (a + (b - a) * j / 6) ** 2))) for j in range(7)]; prism('asse', bot + top, z + h - .05, z + h + R.uniform(-.003, .003), M['legno'], .005, at=at)
    lathe('bordot', [(r * .995, z + h - .06), (r * 1.03, z + h - .05), (r * 1.03, z + h - .01), (r * .995, z + h + .004)], M['ferro'], 64, (x, y, 0)); lathe('gamba', [(.26, z), (.24, z + .04), (.07, z + .08), (.06, z + h - .06)], M['legnoZ'], 24, (x, y, 0)); T = z + h
    lathe('pia', [(0, T + .012), (.10, T + .012), (.155, T + .035), (.16, T + .032), (.10, T)], M['piatto'], 40, (x - .17, y + .22, 0))
    for i in range(17):
        a, q = R.uniform(0, 6.28), .105 * math.sqrt(R.random()); bpy.ops.mesh.primitive_torus_add(location=(x - .17 + q * math.cos(a), y + .22 + q * math.sin(a), T + .03 + R.uniform(0, .022)), rotation=(R.uniform(-.5, .5), R.uniform(-.5, .5), a), major_radius=.02, minor_radius=.0105, major_segments=16, minor_segments=8); o = bpy.context.object; o.data.materials.append(M['pasta']); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    boccale((x + .22, y + .10), .10, .25, M, .6, T, .25); boccale((x - .02, y - .28), .10, .25, M, 2.4, T, .25); boccale((x + .30, y - .22), .10, .25, M, -.7, T, .25)
def sgabello(at, M, z=-.35): x, y = at; lathe('sg', [(0, z + .27), (.15, z + .27), (.165, z + .255), (.165, z + .22), (.14, z + .21)], M['legnoX'], 32, (x, y, 0)); lathe('sgg', [(.12, z), (.05, z + .05), (.04, z + .21)], M['ferro'], 16, (x, y, 0))
def coricata(at, M, rot, r=.30, L=.8, z=-.35):
    """botte coricata"""
    prof = [(0, -L / 2 + .03), (r * .78, -L / 2 + .03), (r * .78, -L / 2), (r * .86, -L / 2), (r * .97, -L / 4), (r, 0), (r * .97, L / 4), (r * .86, L / 2), (r * .78, L / 2), (r * .78, L / 2 - .03), (0, L / 2 - .03)]; ob = lathe('bot', prof, M['legnoZ'], 40); hs = [lathe('bh', [(q * 1.0, a), (q * 1.035, a), (q * 1.035, a + .05), (q * 1.0, a + .05)], M['ferro'], 40) for q, a in ((r * .885, -L / 2 + .04), (r * .955, -L / 4 - .03), (r * .955, L / 4 - .02), (r * .885, L / 2 - .09))]
    for o in [ob, *hs]: o.rotation_euler = (math.pi / 2, 0, rot); o.location = (*at, z + r)
def portico(x, y0, y1, M, side, h=1.35, z=-.35, passo=1.15):
    """fila di colonne con archi lungo Y; side = verso la piazza (+1 a destra)"""
    n = round((y1 - y0) / passo); s = (y1 - y0) / n
    for i in range(n + 1): y = y0 + i * s; box('bas', x - .15, x + .15, y - .15, y + .15, z, z + .12, M['pietra'], .015); lathe('col', [(.115, z + .12), (.12, z + .16), (.10, z + .2), (.09, z + h * .72), (.13, z + h * .78), (.14, z + h * .8)], M['pietra'], 24, (x, y, 0)); box('cap', x - .15, x + .15, y - .15, y + .15, z + h * .8, z + h * .86, M['bordo'], .01)
    for i in range(n):
        y = y0 + i * s; r = s / 2 - .13; c = y + s / 2; zz = z + h * .86; A = [(c + r * math.cos(a), zz + r * math.sin(a)) for a in [math.pi * j / 16 for j in range(17)]]; out = [(y, zz), (y, zz + r + .28), (y + s, zz + r + .28), (y + s, zz)]; P = [(y + s, zz), *A, (y, zz), (y, zz + r + .28), (y + s, zz + r + .28)]
        ob = prism('arco', P, -.11, .11, M['mattoni2'], .008); ob.data.transform(Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))); ob.location = (x, 0, 0); uvbox(ob); lamp('POINT', (x - side * .55, c, z + h * .9), 5, (1, .5, .18), .15)
    top = z + h * .86 + s / 2 + .15; box('corn', x - .19, x + .19, y0 - .1, y1 + .1, top, top + .06, M['bordo'], .012); box('muro', x - side * .13 - .9 * (side > 0), x - side * .13 + .9 * (side < 0), y0 - .1, y1 + .1, top + .02, top + .05, M['cotto'], .01)
def piazza(M, x0, x1, y0, y1, buco):
    """cotto a spina di pesce"""
    a, b, g = .30, .10, .008; bm = bmesh.new(); ton = []; n = 0
    def brick(cx, cy, ang):
        c, s = math.cos(ang), math.sin(ang); zt = -.35 + R.uniform(-.006, .004); q = []; w, h, e = a / 2 - g / 2, b / 2 - g / 2, .007
        for (dx, dy, z) in [(-w, -h, zt - .03), (w, -h, zt - .03), (w, h, zt - .03), (-w, h, zt - .03), (-w + e, -h + e, zt), (w - e, -h + e, zt), (w - e, h - e, zt), (-w + e, h - e, zt)]: q.append(bm.verts.new((cx + dx * c - dy * s, cy + dx * s + dy * c, z)))
        bm.faces.new(q[4:]); [bm.faces.new((q[i], q[(i + 1) % 4], q[4 + (i + 1) % 4], q[4 + i])) for i in range(4)]; ton.extend([R.random()] * 8)
    # reticolo di lato b ruotato di 45 gradi: sulla diagonale nascono un mattone orizzontale e uno verticale, lunghi 3 caselle
    r2, K = math.sqrt(.5), int((x1 - x0 + y1 - y0) / b)
    for u in range(-K, K):
        for v in range(-K, K):
            q = (u - v) % 6
            if q not in (0, 5): continue
            px, py = (u * b + a / 2, v * b + b / 2) if q == 0 else (u * b + b / 2, v * b + a / 2); qx, qy = (px - py) * r2, (px + py) * r2
            if x0 < qx < x1 and y0 < qy < y1 and not buco(qx, qy): brick(qx, qy, math.pi / 4 + (0 if q == 0 else math.pi / 2))
    me = bpy.data.meshes.new('piazza'); bm.to_mesh(me); bm.free(); at = me.attributes.new('tono', 'FLOAT', 'POINT'); at.data.foreach_set('value', ton); me.materials.append(M['cotto']); link(bpy.data.objects.new('piazza', me)); box('sotto', x0, x1, y0, y1, -.6, -.365, M['nero'], 0)

def campo(M, g_):
    YM, YS, GY, BAN, DECK, EXTRA, MATE, FZ, XF, XT = (g_[k] for k in ('YM', 'YS', 'GY', 'BAN', 'DECK', 'EXTRA', 'MATE', 'FZ', 'FASE', 'TAV')); q = XT; XT = q[-1][0]; ym = (YM - g_['HM'] / 2 + g_['HE'] / 2) / 2; yl = (YM + g_['HM'] / 2 + YS - g_['HS'] / 2) / 2; B = q + [(x, -y) for x, y in q[::-1][1:]] ; B = B + [(-x, y) for x, y in B[::-1][1:-1]]
    prism('tavola', B, -.35, -.03, M['base'], .02); strip('bordo', B, .13, -.36, .035, M['bordo'], .014); wire('fbordo', [(x * .957, y * .943) for x, y in B], .012, M['ottone'], -.022); wire('fbordo2', [(x * 1.004, y * 1.004) for x, y in B], .014, M['ottone'], -.09)
    for s in (-1, 1):
        for x in XM: zona((x, s * YM), .955, g_['HM'], M, 'torri', .60, up=-s); zona((x, s * YS), .955, g_['HS'], M, 'boccale', .44, c=.09, up=-s)
        f = FZ if s < 0 else flip(FZ); zona(f, g_['FW'], g_['FH'], M, 'portico', .50, 'tile2', .09, up=-s); g, bn = (GY, BAN) if s < 0 else (flip(GY), flip(BAN)); botte(g, g_['RG'], M, 'blu'); botte(bn, g_['RB'], M, 'viola')
        d, e = (DECK, EXTRA) if s < 0 else (flip(DECK), flip(EXTRA)); r = math.radians(g_['ANG']); K = g_['VAS']; vassoio(d, r if s < 0 else r + math.pi, M, 'smalto' if s < 0 else 'smaltoR', K); vassoio(e, -r if s < 0 else math.pi - r, M, 'smalto' if s < 0 else 'smaltoR', K); piedistallo(MATE if s < 0 else flip(MATE), M)
        # intarsi tra le zone
        for x in (-1.5, -.5, .5, 1.5): prism('rombo', [(0, -.05), (.05, 0), (0, .05), (-.05, 0)], -.03, .008, M['ottone'], .004, at=(x, s * yl)); wire('ra', [(x, s * (YM - g_['HM'] / 2 + .08), 0), (x, s * (yl - .1), 0)], .006, M['ottone2'], -.026, False)
        wire('lin', [(-2.55, s * yl, 0), (2.55, s * yl, 0)], .006, M['ottone2'], -.026, False); wire('arcz', [(2.5 * math.cos(a), s * (ym + .0 * a)) for a in [math.pi * i / 40 for i in range(41)]], .007, M['ottone2'], -.024, False)
    for x in (-1, 1): zona((x, 0), .97, g_['HE'], M, 'torri', .58, 'tile2', .16)
    # archetti di portico incisi lungo i fianchi del tavolo e raggi attorno al tondo della fase
    for sx in (-1, 1):
        for i in range(-6, 7):
            y = i * .285
            if XT < 3.9 or abs(y) > 1.78 or (sx > 0 and abs(y) < .5): continue
            wire('arch', [(.11 * math.cos(a), .10 * math.sin(a)) for a in [math.pi * j / 10 for j in range(11)]], .0055, M['ottone2'], -.024, False, (sx * 3.66, y), math.pi / 2 * sx)
    for i in range(24):
        a = 2 * math.pi * i / 24; r0, r1 = .47, .53 + .04 * (i % 2); wire('rag', [(XF + r0 * math.cos(a), r0 * math.sin(a), 0), (XF + r1 * math.cos(a), r1 * math.sin(a), 0)], .006, M['ottone'], -.022, False)
    # rosone di marmo dietro al medaglione e losanghe ai lati delle Zone Extra
    for cx, w, h in ((0, 1.02, .98), (-2.12, 1.16, .74), (2.02, .98, .74)):
        L4 = [(0, -h / 2), (w * .14, -h * .14), (w / 2, 0), (w * .14, h * .14), (0, h / 2), (-w * .14, h * .14), (-w / 2, 0), (-w * .14, -h * .14)]; prism('stella', L4, -.04, -.012, M['marmo'], .004, at=(cx, 0)); strip('stellab', L4, .016, -.04, -.004, M['ottone'], .003, at=(cx, 0))
        k = .30; L5 = [(x * math.cos(math.pi / 4) * k / .5 - y * math.sin(math.pi / 4) * k / .5, x * math.sin(math.pi / 4) * k / .5 + y * math.cos(math.pi / 4) * k / .5) for x, y in [(0, -h / 2), (.08, -.08), (h / 2, 0), (.08, .08), (0, h / 2), (-.08, .08), (-h / 2, 0), (-.08, -.08)]]; prism('stella2', L5, -.04, -.016, M['marmoR'], .004, at=(cx, 0))
    n = len(B)
    for i in range(n):
        p, q = Vector(B[i]), Vector(B[(i + 1) % n]); d = q - p; L = d.length; m = max(1, round(L / .17)); an = math.atan2(d.y, d.x); nn = Vector((-d.y, d.x)).normalized() * .065
        for j in range(m): c = p + d * ((j + .5) / m) + nn; prism('dente', [(-.055, -.028), (.055, -.028), (.055, .028), (-.055, .028)], .02, .05, M['bordo'], .012, rot=an, at=tuple(c))
    # medaglione centrale e sbarra di mezzo
    lathe('med', [(0, -.004), (.40, -.004), (.415, .012), (.445, .012), (.46, -.004), (.46, -.04)], M['ottone'], 72); lathe('med2', [(0, .002), (.395, .002)], M['smalto'], 72); emblema('torri', (0, 0), .60, M['ottone'], .0, .02); wire('med3', circ(.365, 72), .006, M['ottone2'], .004)
    for a, b in ((-7.6, -1.52), (1.52, XF - .46), (XF + .46, 7.6)): box('sbarra', a, b, -.035, .035, -.03, .035, M['ottone'], .014)
    for x in (-XT, XT, -1.5, 1.5): prism('nodo', cut(.16, .16, .05), -.03, .05, M['bordo'], .014, at=(x, 0)); prism('nodo2', cut(.09, .09, .03), .04, .062, M['ottone'], .008, at=(x, 0))
    lathe('sedefase', [(.30, -.03), (.33, .02), (.395, .022), (.42, .0), (.42, -.04)], M['bordo'], 64, (XF, 0, 0)); lathe('sedefase2', [(0, -.022), (.31, -.022)], M['nero'], 64, (XF, 0, 0)); return B

def dentro(B):
    def f(x, y):
        if abs(x) < 3.6 and abs(y) < 2.1 or abs(x) < 2.4 and abs(y) < 2.7: return True
        return False
    return f
def scenografia(M, formato):
    if formato == 'verticale':
        torre((-1.30, 6.0), 1.0, 4.2, M); torre((.95, 5.4), 1.06, 2.1, M, lean=(.07, .05), k='mattoni2')
        for x in (-2.75, 2.75): lanterna((x * 1.12, 6.6), M, 1.1, p=30)
        boccale((-2.75, 4.7), .24, .56, M, -2.75); boccale((3.1, 5.35), .24, .56, M, .6); botte((-3.9, 3.9), .34, M, 'blu', .2)
        for x in (-1.9, .05, 1.62): lanterna((x, 3.72), M, .5, p=7)
        tavolo((2.45, -4.75), M); sgabello((1.6, -4.45), M); sgabello((3.2, -5.6), M); coricata((-2.9, -6.2), M, .5); boccale((-1.05, -4.55), .22, .5, M, 2.6); boccale((.45, -5.35), .24, .55, M, .4); lanterna((-1.7, -5.9), M, .8, p=16); lanterna((.6, -4.1), M, .5, p=8); lanterna((3.42, -3.9), M, .5, p=8)
        return
    torre((-4.62, 1.30), .50, 1.55, M); torre((-5.28, .72), .54, .86, M, lean=(-.10, .10), k='mattoni2')
    tavolo((4.86, -1.62), M); sgabello((4.42, -.98), M); sgabello((5.42, -1.02), M); sgabello((4.35, -2.25), M)
    for p, r in (((-4.02, -2.12), .5), ((4.10, -2.86), 2.2), ((-4.10, 2.68), 3.4), ((4.04, 2.10), -.6)): boccale(p, .19, .46, M, r)
    lanterna((-5.45, -1.95), M); lanterna((5.35, 2.02), M); lanterna((-4.02, .42), M, .55, p=8); lanterna((4.02, -.42), M, .55, p=8)
    coricata((-5.15, -2.75), M, .5); coricata((4.95, 2.72), M, -.4); coricata((5.72, 2.95), M, -.1); botte((-6.0, -.9), .3, M, 'blu', .2)
    portico(-6.75, -4.6, 4.6, M, 1); portico(6.75, -4.6, 4.6, M, -1)
def luci(V):
    lamp('AREA', (0, .4, 7.5), 300, (1, .87, .70), rot=(0, 0, 0), shape=(6.4, 5.0), spread=math.radians(110)); lamp('AREA', (-7, 7, 8), 160, (.45, .6, 1), 5, rot=(math.radians(-42), math.radians(-38), 0)); lamp('AREA', (7.5, -6.5, 6), 90, (1, .62, .35), 4, rot=(math.radians(45), math.radians(45), 0))
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.045, .06, .12, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
    if V: lamp('AREA', (0, 7.5, 8), 220, (1, .75, .5), 6)

if __name__ == '__main__':
    fm, out = sys.argv[1], sys.argv[2]; k = float(sys.argv[3]) if len(sys.argv) > 3 else .35; spp = int(sys.argv[4]) if len(sys.argv) > 4 else 24
    t0 = time.time(); sc = reset(); w, h = FORMATI[fm]; camera(sc, w, h, k); M = materiali(); M['mattoni3'] = stone('mattoni3', (.16, .06, .032), (.40, .165, .085), 3, .75, .6, tone=True, cracks=.3)
    V = fm == 'verticale'; B = campo(M, GEO[fm]); piazza(M, -7.2 if V else -9.2, 7.2 if V else 9.2, -8.2 if V else -4.6, 12.5 if V else 4.8, dentro(B)); scenografia(M, fm); luci(V)
    c = sc.cycles; c.samples = spp; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 6; c.diffuse_bounces = 3; c.glossy_bounces = 3; c.transmission_bounces = 6; c.sample_clamp_indirect = 4; c.caustics_reflective = c.caustics_refractive = False; c.use_adaptive_sampling = True; c.adaptive_threshold = .02
    sc.render.threads_mode = 'AUTO'; sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = os.path.abspath(out); print('scena pronta', round(time.time() - t0, 1), 's', len(bpy.data.objects), 'oggetti', flush=True)
    if os.environ.get('CORNICI'):
        oro = {'ottone', 'ottone2', 'bronzo'}; sc.render.film_transparent = True; sc.render.image_settings.color_mode = 'RGBA'
        for o in bpy.data.objects:
            if o.type in ('MESH', 'CURVE'): m = o.data.materials[0].name if len(o.data.materials) and o.data.materials[0] else ''; o.visible_camera = m in oro and o.name.split('.')[0] in ('cornice', 'filo', 'emb', 'borchia', 'rombo', 'ra', 'lin', 'arcz', 'stellab', 'med', 'med3', 'arch')
    if os.environ.get('BLEND'): bpy.ops.wm.save_as_mainfile(filepath=os.environ['BLEND'])
    bpy.ops.render.render(write_still=True); print('fatto', round(time.time() - t0, 1), 's')
