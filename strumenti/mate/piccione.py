# Il piccione delle Due Torri, compagno dell'avversario: modello fatto da codice, stessa camera e stesse luci dell'arena.
# Uso: python piccione.py <uscita/> <posa> <fotogrammi> [k] [campioni]     posa: riposo (48) | mossa (24) | triste (8)
import bpy, bmesh, math, random, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector, Matrix, Euler, noise as nz
from nibiru import *
import nibiru as nb
CENTRO = (4.53, .83)
GRIGIO, CHIARO, TESTA, NERO, PALLIDO, VERDE, VIOLA, ZAMPE = (.165, .19, .235), (.285, .32, .375), (.085, .105, .145), (.014, .014, .020), (.52, .54, .58), (.035, .27, .15), (.27, .075, .27), (.62, .12, .09)
CZ, AX, AY, AZ = .235, .185, .315, .165        # corpo: centro in altezza e semiassi

def piume_mat():
    m = mat('piume', rough=.62, spec=.3); t, N, L, b = nt(m); a = N.new('ShaderNodeVertexColor'); a.layer_name = 'pelo'; tc = N.new('ShaderNodeTexCoord').outputs['Object']; mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (60, 14, 14); L.new(tc, mp.inputs['Vector']); n = noise(t, 3, 4, .6, 0, mp.outputs['Vector'])
    L.new(mix(t, a.outputs['Color'], ramp(t, n.outputs['Fac'], [(.3, (.78, .78, .78)), (.7, (1.18, 1.18, 1.18))]).outputs['Color'], .8, 'MULTIPLY'), b.inputs['Base Color']); L.new(bump(t, n.outputs['Fac'], .25, .006), b.inputs['Normal']); b.inputs['Sheen Weight'].default_value = .35; b.inputs['Sheen Roughness'].default_value = .4; return m
def piuma(L, W, col, M, curva=.05, gobba=.18):
    """foglia che parte da (0,0,0) e va verso +Y; col(v) = colore lungo la piuma"""
    bm = bmesh.new(); nu, nv = 10, 6; V = []
    for i in range(nu + 1):
        v = i / nu; w = W * (.55 + .45 * S(0, .35, v)) * (max(0, 1 - max(0, (v - .72) / .28) ** 2.2)) ** .5 + .0008; V.append([bm.verts.new((w * u, L * v - .10 * W * u * u * 2, -gobba * W * u * u + curva * L * math.sin(v * math.pi) )) for u in [-1 + 2 * j / nv for j in range(nv + 1)]])
    for i in range(nu):
        for j in range(nv): bm.faces.new((V[i][j], V[i][j + 1], V[i + 1][j + 1], V[i + 1][j]))
    me = bpy.data.meshes.new('piuma'); bm.normal_update(); bm.to_mesh(me); bm.free(); [setattr(p, 'use_smooth', True) for p in me.polygons]; O = link(bpy.data.objects.new('piuma', me)); tinta(O, lambda p, n: lerp(col(max(0, min(1, p.y / L))), (.8, .8, .8), .10 * S(.012, .004, abs(p.x)))); O.data.materials.append(M['piume']); so = O.modifiers.new('s', 'SOLIDIFY'); so.thickness = .003; return O
def orienta(O, p, dietro, fuori, alza=0):
    y = dietro.normalized(); z = (fuori - y * fuori.dot(y)).normalized(); x = y.cross(z); R = Matrix((x, y, z)).transposed(); O.matrix_world = Matrix.Translation(p) @ R.to_4x4() @ Matrix.Rotation(math.radians(alza), 4, 'X')
def ell(u, phi, s, k=1.0):
    f = max(0, 1 - u * u) ** .5; return Vector((s * AX * k * math.sin(phi) * f, AY * k * u, CZ + AZ * k * math.cos(phi) * f)), Vector((s * math.sin(phi) * f / AX, u / AY, math.cos(phi) * f / AZ)).normalized()

def ala_chiusa(s, M, G):
    rr = random.Random(5 + s); P = []
    FILE = [(-.62, .13, .046, 6, 14, 92, 0), (-.46, .14, .048, 7, 13, 98, 0), (-.30, .15, .050, 7, 12, 100, 0), (-.13, .17, .052, 7, 12, 100, 1), (.06, .20, .054, 7, 11, 98, 0), (.22, .25, .056, 6, 10, 92, 1)]
    for r, (u, L, W, n, a0, a1, barra) in enumerate(FILE):
        for i in range(n):
            phi = math.radians(a0 + (a1 - a0) * (i + .5 * (r % 2)) / (n - .5)); p, N = ell(u, phi, s, 1.05 + .012 * (5 - r)); q, _ = ell(min(.92, u + .30), phi * (.93 if r > 3 else 1), s, 1.05 + .012 * (5 - r)); d = (q - p).normalized(); via = (Vector((s * .045, .56, CZ - .02)) - p).normalized(); d = d.lerp(via, S(1.5, 4.5, r) * .75)
            c0 = lerp(CHIARO, GRIGIO, .25 + .5 * rr.random()); col = (lambda v, c0=c0: lerp(c0, NERO, S(.46, .56, v) * .96)) if barra else (lambda v, c0=c0: lerp(lerp(c0, GRIGIO, .4 * (1 - v)), CHIARO, S(.8, 1, v) * .5))
            O = piuma(L * (1 + .06 * rr.uniform(-1, 1)), W, col, M); orienta(O, p, d, N, 3.5); O.parent = G; P.append(O)
    for i in range(6):   # remiganti scure che si incrociano sopra la coda
        phi = math.radians(26 + i * 11); p, N = ell(.34, phi, s, 1.03 - .008 * i); O = piuma(.36 - .022 * i, .034, lambda v: lerp((.10, .105, .12), NERO, S(.25, .7, v)), M, .02); orienta(O, p, Vector((s * .015, .66 + .02 * i, CZ - .05 - .006 * i)) - p, N, 1); O.parent = G; P.append(O)
    return P
def ala_aperta(s, M, G, ang):
    """ventaglio di penne attorno alla spalla; ang = alzata in gradi"""
    E = link(bpy.data.objects.new('spalla', None)); E.parent = G; E.location = (s * .13, -.12, CZ + .085); E.rotation_euler = (math.radians(-8), math.radians(-s * ang), 0); E.scale = (.88,) * 3
    for i in range(17):
        t = i / 16; a = math.radians(4 + 92 * t); L = (.25 + .17 * S(.35, .85, t)); rad = Vector((s * (.03 + .24 * min(1, t * 1.25)), -.02 - .05 * math.sin(t * math.pi) + .05 * S(.7, 1, t), 0)); d = Vector((s * math.sin(a), math.cos(a), 0))
        O = piuma(L, .046, (lambda v, t=t: lerp(lerp(CHIARO, GRIGIO, t), NERO, max(S(.60, .68, v) * S(.92, .86, v) * (t < .55), S(.35, .9, v) * S(.4, .7, t)))), M, .03); orienta(O, rad + Vector((0, 0, .0016 * (16 - i))), d, Vector((0, 0, 1)), 0); O.parent = E
    for r in range(3):
        for i in range(9):
            t = (i + .5 * (r % 2)) / 9; rad = Vector((s * (.0 + .33 * t), -.055 - .05 * math.sin(t * math.pi) + .045 * r, .036 - .009 * r)); a = math.radians(4 + 60 * t); O = piuma(.12 + .02 * r, .040, lambda v: lerp(GRIGIO, CHIARO, v), M, .05); orienta(O, rad, Vector((s * math.sin(a), math.cos(a), -.06)), Vector((0, 0, 1)), 2); O.parent = E

def uccello(M, P):
    G = link(bpy.data.objects.new('corpo', None)); b = P['becco']; q = P['respiro']
    # la testa: posizione rispetto al corpo, il collo la segue
    H = Vector((0, -.300, .480 + .006 * q)).lerp(Vector((0, -.500, .150)), b) + Vector((0, -.045, -.006)) * P['avanti']; base = Vector((0, -.150, .285))
    L = [((0, .02, CZ), .200, (AX / .2, AY / .2 * 1.02, AZ / .2 * 1.02)), ((0, -.150, CZ + .012), .165 + .003 * q, (.98, .85, .98)), ((0, .24, CZ - .005), .10, (1.05, 1.5, .55))]
    for i in range(5): k = (i + 1) / 5; c = base.lerp(H, k); c.y -= .035 * math.sin(k * math.pi) * (1 - b); L.append((tuple(c), .112 - .020 * k))
    yaw, rol = math.radians(P['giro']), math.radians(P['piega']); R = Euler((math.radians(-50 + 104 * b), rol, yaw)).to_matrix(); testa = lambda v: H + R @ Vector(v)
    L += [(tuple(testa((0, -.005, .020))), .102, (1, 1, 1)), (tuple(testa((0, -.070, -.004))), .060), (tuple(testa((-.040, -.030, .010))), .070), (tuple(testa((.040, -.030, .010))), .070)]
    C = palle('uccello', L, .014, 3); asse = H - base; cam = Vector((0, -.375, .927))
    def col(p, n):
        t = (p - base).dot(asse) / asse.length_squared; d = (p - (base + asse * max(0, min(1, t)))).length; qn = nz.noise(Vector((p.x * 14, p.y * 14, p.z * 14)))
        c = lerp(GRIGIO, CHIARO, S(.1, .3, p.y) * .5 + .15 * qn); c = lerp(c, PALLIDO, S(.20, .30, p.y) * S(CZ, CZ + .06, p.z)); f = max(0, n.dot(cam)); k = .5 + .5 * math.sin(f * 5.5 + p.x * s_ir + qn * 1.2 + t * 4.2); iri = lerp(VIOLA, VERDE, S(.15, .85, k)); m = S(-.35, .05, t) * S(.80, .50, t) * S(.20, .13, d); c = lerp(c, iri, m * .85); return lerp(c, TESTA, S(.50, .72, t) * S(.21, .15, d))
    s_ir = 7.0; tinta(C, col); C.data.materials.append(M['piume2']); C.data.materials.append(M['ciuffi']); C.parent = G; pelliccia(C, 5200, .011, 2, (0, .008, -.003), 14, 4)
    # becco, narici chiare, occhi arancioni che guardano avanti: visto dall'alto deve riconoscersi subito
    def pezzo(nome, L, ris, mm): O = palle(nome, L, ris, 1); O.data.materials.append(mm); O.matrix_world = Matrix.Translation(H) @ R.to_4x4(); O.parent = G; return O
    pezzo('becco', [((0, -.140, -.018), .026, (.95, 1.4, .8)), ((0, -.172, -.026), .020, (.85, 1.5, .75)), ((0, -.200, -.038), .013, (.8, 1.2, .9))], .006, M['becco']); pezzo('cera', [((-.013, -.128, .004), .017), ((.013, -.128, .004), .017)], .005, M['cera'])
    for s in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.047, segments=64, ring_count=44); E = bpy.context.object; bpy.ops.object.shade_smooth(); chi = P['chiusi']; dov = Vector((s * .52, -.78, .34)).normalized()
        def iride(p, n):
            k = p.normalized().dot(dov)
            if chi > .5: return lerp(lerp(TESTA, GRIGIO, .5), NERO, S(.0085, .004, abs(p.z + .010 + .12 * abs(p.x))))
            return (.003, .003, .004) if k > .87 else (.90, .25, .025) if k > .56 else (.42, .43, .46) if k > .40 else TESTA
        tinta(E, iride); E.data.materials.append(M['piume2' if chi > .5 else 'occhio']); E.matrix_world = Matrix.Translation(testa((s * .072, -.068, .034))) @ R.to_4x4(); E.parent = G
    # coda a ventaglio
    for i in range(9):
        a = (i - 4) / 4; O = piuma(.44 - .02 * abs(a), .046, lambda v: lerp(lerp(GRIGIO, CHIARO, .3), NERO, S(.66, .74, v) * S(1.02, .95, v)), M, .02); orienta(O, Vector((a * .035, .235, CZ + .012 - .006 * abs(a))), Vector((a * (.10 + .16 * P['coda']), .32, -.040 + .05 * P['coda'])), Vector((a * .2, 0, 1)), 0); O.parent = G
    if P['ali'] < .5: ala_chiusa(-1, M, G); ala_chiusa(1, M, G)
    else: ala_aperta(-1, M, G, P['batti']); ala_aperta(1, M, G, P['batti'])
    return G
def zampe(M, G, su):
    for s in (-1, 1):
        def filo(pts, r, r2=.7):
            cu = bpy.data.curves.new('zampa', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 3; sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1); sp.use_endpoint_u = True; sp.order_u = 3
            for i, (p, q) in enumerate(zip(sp.points, pts)): p.co = (*q, 1); p.radius = 1 + (r2 - 1) * i / (len(pts) - 1)
            cu.materials.append(M['zampe']); O = link(bpy.data.objects.new('zampa', cu)); O.parent = G
        x = s * .075; filo([(x, .02, .13 + su), (x, .0, .06 + su), (x, -.01, .012 + su)], .013, .9)
        for a in (-32, 0, 32): filo([(x, -.01, .012 + su), (x + .055 * math.sin(math.radians(a)), -.01 - .055 * math.cos(math.radians(a)), .014 + su - .02 * (su > .01)), (x + .105 * math.sin(math.radians(a)), -.01 - .105 * math.cos(math.radians(a)), .006 + su - .05 * (su > .01))], .0105)
        filo([(x, -.01, .012 + su), (x, .055, .006 + su)], .009)

def materiali():
    M = nb.materiali(); M['piume'] = piume_mat(); m = pelo_mat(); m.name = 'piume2'; M['piume2'] = m; M['becco'] = mat('becco', (.045, .040, .045), .4); M['cera'] = mat('cera', (.78, .76, .72), .6); M['zampe'] = mat('zampe', ZAMPE, .55); return M

# ---------------- movimento: scatti rapidi della testa, una beccata, poi si guarda intorno ----------------
def posa(nome, f):
    t = f / 48
    if nome == 'riposo':
        return dict(respiro=math.sin(4 * math.pi * t), giro=onda(t, (0, 0), (.06, 0), (.10, 46), (.24, 46), (.28, -30), (.40, -30), (.44, 0), (.74, 0), (.78, 22), (.92, 22), (.96, 0), (1, 0)), piega=onda(t, (0, 0), (.13, 0), (.17, 16), (.24, 16), (.28, 0), (.78, 0), (.82, -20), (.92, -20), (.96, 0), (1, 0)),
            becco=max(onda(t, (0, 0), (.46, 0), (.52, 1), (.55, .72), (.58, 1), (.65, 0), (1, 0)), 0), avanti=onda(t, (0, 0), (.40, 0), (.44, 1), (.48, 0), (.66, 0), (.70, 1), (.74, 0), (1, 0)), chiusi=1 if f in (13, 37) else 0, coda=onda(t, (0, 0), (.84, 0), (.88, .8), (.94, 0), (1, 0)), ali=0, batti=0, salto=0)
    if nome == 'triste':   # duello perso: si gonfia, testa di lato sul petto, occhi chiusi
        u = S(0, 7, f); return dict(respiro=2 * u, giro=38 * u, piega=14 * u, becco=.42 * u, avanti=-1.2 * u, chiusi=1 if f > 3 else 0, coda=0, ali=0, batti=0, salto=0)
    # mossa: sbatte le ali, si alza e riatterra
    u = f / 24; a = 1 if 3 <= f <= 19 else 0; return dict(respiro=0, giro=onda(u, (0, 0), (.10, 0), (.85, 0), (.92, 20), (1, 0)), piega=0, becco=onda(u, (0, 0), (.08, .22), (.14, 0), (1, 0)), avanti=onda(u, (0, 0), (.2, 1), (.8, 1), (1, 0)), chiusi=0, coda=S(.08, .2, u) * S(.95, .8, u), ali=a, batti=8 + 50 * math.sin((f - 3) * 2 * math.pi / 3 + 1.2), salto=.34 * math.sin(math.pi * max(0, min(1, (u - .12) / .70))) ** .8 if .12 < u < .82 else 0)
def monta(M, P):
    x, y = CENTRO; T = link(bpy.data.objects.new('piccione', None)); T.location = (x - .04, y - .115, 0); T.rotation_euler[2] = math.radians(-30); T.scale = (1.12,) * 3
    G = uccello(M, P); G.parent = T; G.location = (0, 0, P['salto']); G.rotation_euler[0] = math.radians(30 * P['becco'] - 10 - 8 * (P['ali'] > .5)); zampe(M, T, P['salto']); return T

if __name__ == '__main__': disegna(CENTRO, materiali, luci, monta, posa)
