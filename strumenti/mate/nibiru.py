# Nibiru il gatto, il compagno sul piedistallo: modello fatto da codice (pip install bpy), stessa camera e stesse luci dell'arena.
# Uso: python nibiru.py <uscita/> <posa> <fotogrammi, es. 0 oppure 0-47> [k] [campioni]     posa: riposo (48) | mossa (24) | triste (8)
import bpy, bmesh, math, random, sys, os, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'arena'))
from mathutils import Vector, Matrix, Euler, noise as nz
from scena import reset, camera, mat, nt, ramp, mix, noise, bump, attr, lamp, link
CENTRO = (-4.53, -.83)
S = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - a) / (b - a))))
lerp = lambda a, b, k: tuple(x + (y - x) * k for x, y in zip(a, b))
# colori del pelo (lineari): grigio bruno tigrato, crema sul muso, petto e zampe
BASE, SCURO, CREMA, CALDO, ROSA = (.335, .290, .235), (.042, .034, .029), (.80, .73, .63), (.42, .27, .15), (.62, .36, .29)

def palle(nome, L, ris=.022, liscia=2):
    mb = bpy.data.metaballs.new(nome); mb.resolution = mb.render_resolution = ris; mb.threshold = .55; ob = link(bpy.data.objects.new(nome, mb))
    for t in L:
        c, r = t[0], t[1]; e = mb.elements.new(type='ELLIPSOID' if len(t) > 2 and t[2] else 'BALL'); e.co = c; e.radius = r * 1.62; e.stiffness = 2
        if len(t) > 2 and t[2]: e.size_x, e.size_y, e.size_z = t[2]
        if len(t) > 3: e.rotation = Euler(t[3]).to_quaternion()
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob); me.name = nome
    bm = bmesh.new(); bm.from_mesh(me)
    for _ in range(liscia): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(me); bm.free(); [setattr(p, 'use_smooth', True) for p in me.polygons]; return link(bpy.data.objects.new(nome, me))
def tinta(ob, f):
    # colore per angolo e a 8 bit: è l'unico tipo che Cycles passa anche ai ciuffi di pelo
    me = ob.data; c = me.color_attributes.new('pelo', 'BYTE_COLOR', 'CORNER'); V = [(*f(v.co, v.normal), 1) for v in me.vertices]
    for l in me.loops: c.data[l.index].color = V[l.vertex_index]
    me.color_attributes.active_color = c
def pelo_mat():
    m = mat('pelo', rough=.78, spec=.25); t, N, L, b = nt(m); a = N.new('ShaderNodeVertexColor'); a.layer_name = 'pelo'; tc = N.new('ShaderNodeTexCoord').outputs['Object']
    n = noise(t, 55, 5, .7, 0, tc); n2 = noise(t, 14, 4, .6, .4, tc); c = mix(t, a.outputs['Color'], ramp(t, n.outputs['Fac'], [(.3, (.62, .62, .62)), (.7, (1.35, 1.33, 1.3))]).outputs['Color'], .75, 'MULTIPLY'); c = mix(t, c, ramp(t, n2.outputs['Fac'], [(.35, (.82, .82, .82)), (.65, (1.15, 1.13, 1.1))]).outputs['Color'], .7, 'MULTIPLY')
    L.new(c, b.inputs['Base Color']); L.new(bump(t, n.outputs['Fac'], .35, .012), b.inputs['Normal']); b.inputs['Sheen Weight'].default_value = .55; b.inputs['Sheen Roughness'].default_value = .45; b.inputs['Sheen Tint'].default_value = (1, .93, .84, 1); return m
def capelli_mat():
    m = bpy.data.materials.new('ciuffi'); m.use_nodes = True; t = m.node_tree; N, L = t.nodes, t.links; b = N['Principled BSDF']; a = N.new('ShaderNodeVertexColor'); a.layer_name = 'pelo'; h = N.new('ShaderNodeHairInfo')
    c = mix(t, a.outputs['Color'], ramp(t, h.outputs['Random'], [(0, (.6, .6, .6)), (1, (1.5, 1.47, 1.42))]).outputs['Color'], .8, 'MULTIPLY'); c = mix(t, mix(t, c, (.62, .62, .62), 1, 'MULTIPLY'), mix(t, c, (1.35, 1.33, 1.3), 1, 'MULTIPLY'), h.outputs['Intercept'])
    L.new(c, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .62; b.inputs['Specular IOR Level'].default_value = .3; return m
def pelliccia(ob, n, lung, slot, giu=(0, 0, 0), figli=14, seme=3, gruppo=None):
    m = ob.modifiers.new('pelo', 'PARTICLE_SYSTEM'); ps = ob.particle_systems[-1]; s = ps.settings; s.type = 'HAIR'; s.count = n; s.hair_length = lung; s.hair_step = 3; s.render_step = 3; s.display_step = 3; ps.seed = seme
    s.emit_from = 'FACE'; s.use_emit_random = True; s.use_even_distribution = True; s.normal_factor = .006; s.object_align_factor = giu; s.factor_random = .006; s.child_type = 'INTERPOLATED'; s.rendered_child_count = figli; s.child_length = 1; s.child_radius = .035; s.clump_factor = .18; s.roughness_1 = .005; s.roughness_endpoint = .008; s.root_radius = .9; s.tip_radius = .15; s.radius_scale = .0030; s.material = slot
    if gruppo: ps.vertex_group_density = gruppo
    ob.show_instancer_for_render = True

# ---------------- testa: guarda verso -Y, origine al centro del cranio ----------------
def testa(M):
    R0 = .20; T = palle('testa', [((0, 0, 0), .200, (1.06, 1.0, .93)), ((-.085, -.075, -.055), .105), ((.085, -.075, -.055), .105), ((-.040, -.150, -.072), .062), ((.040, -.150, -.072), .062), ((0, -.135, -.030), .062), ((0, -.120, -.108), .052), ((-.10, .04, .10), .075), ((.10, .04, .10), .075)], .014, 3)
    occhi = [Vector((s * .087, -.152, .020)) for s in (-1, 1)]
    def col(p, n):
        x, y, z = p; ax = abs(x); q = nz.noise(Vector((x * 9, y * 9, z * 9))) * .5; c = lerp(BASE, CALDO, .25 * S(.05, -.12, y))
        # fronte: la M e le righe che vanno all'indietro
        f = S(.035, .075, z) * S(.10, .16, -y + z * .6 + .02); u = ax * 46 + q * 1.1; r = .5 + .5 * math.cos(u); c = lerp(c, SCURO, S(.52, .80, r) * f * S(.150, .110, ax) * .92)
        g = S(.02, .10, y + z * .5); r = .5 + .5 * math.cos(ax * 40 + q * 1.4); c = lerp(c, SCURO, S(.55, .85, r) * g * .85)
        # guance: due righe dall'angolo dell'occhio
        for z0, k in ((-.010, .42), (-.062, .30)):
            d = z - (z0 - (ax - .13) * k); c = lerp(c, SCURO, S(.016, .006, abs(d) + q * .006) * S(.120, .150, ax) * .85)
        # muso, mento e contorno occhi crema
        m = S(.125, .085, math.hypot(ax * .88, (z + .080) * 1.05)) * S(-.085, -.125, y); c = lerp(c, CREMA, m); c = lerp(c, CREMA, S(-.115, -.155, z) * S(.03, -.05, y) * .9)
        for o in occhi:
            d = math.hypot(x - o.x, (z - o.z)); c = lerp(c, CREMA, S(.092, .072, d) * S(-.05, -.12, y) * .8); c = lerp(c, SCURO, S(.060, .054, d) * S(-.05, -.12, y))
        d = math.hypot(ax * 1.5, z + .012); c = lerp(c, CALDO, S(.05, .02, d) * S(-.13, -.17, y) * .8)   # canna del naso
        if m > .5 and .016 < ax < .075: c = lerp(c, SCURO, S(.007, .003, abs(((z + .078) * 60 + ax * 8) % 1 - .5) * .03) * .0)
        return c
    tinta(T, col); T.data.materials.append(M['pelo']); T.data.materials.append(M['ciuffi']); g = T.vertex_groups.new(name='folto')
    for v in T.data.vertices:
        w = 1.0
        for o in occhi: w *= S(.056, .070, math.hypot(v.co.x - o.x, v.co.z - o.z)) if v.co.y < -.08 else 1
        w *= S(.022, .034, math.hypot(v.co.x, v.co.z + .036)) if v.co.y < -.15 else 1
        if v.co.y < -.14: w *= S(.006, .016, min(math.hypot(v.co.x, max(0, abs(v.co.z + .060) - .014)), abs(v.co.z + .072 + .5 * min(abs(v.co.x), .03)) if abs(v.co.x) < .056 else 9))
        g.add([v.index], w, 'REPLACE')
    pelliccia(T, 4200, .017, 2, (0, .009, .002), 20, 3, 'folto')
    P = [T]
    # orecchie: coni piegati, dentro rosa
    for s in (-1, 1):
        bm = bmesh.new(); n, m_ = 18, 12; V = []
        for i in range(m_ + 1):
            v = i / m_; r = .112 * (1 - v ** 1.25) ** .86 + .004; V.append([bm.verts.new((r * math.cos(a) * 1.0, r * math.sin(a) * .40 - .030 * v * v, v * .235)) for a in [2 * math.pi * j / n for j in range(n)]])
        for i in range(m_):
            for j in range(n): bm.faces.new((V[i][j], V[i][(j + 1) % n], V[i + 1][(j + 1) % n], V[i + 1][j]))
        # la faccia davanti si incava
        for i in range(m_ + 1):
            for v in V[i]:
                y0 = -.030 * (i / m_) ** 2; R = .112 * (1 - (i / m_) ** 1.25) ** .86 + .004
                if v.co.y < y0 - .001: v.co.y = y0 + (.030 * (1 - (v.co.x / R) ** 2) ** .5 * (R / .112)) - .006 * (1 - i / m_)
        bm.normal_update(); me = bpy.data.meshes.new('orecchio'); bm.to_mesh(me); bm.free(); [setattr(p, 'use_smooth', True) for p in me.polygons]; O = link(bpy.data.objects.new('orecchio' + 'sd'[s > 0], me))
        dentro = lambda p, n: S(-.02, -.25, n.y) * S(1.0, .86, abs(p.x) / (.112 * max(0, 1 - (max(0, p.z) / .235) ** 1.25) ** .86 + .004))
        tinta(O, lambda p, n: lerp(lerp(BASE, SCURO, S(.13, .22, p.z) * .65), lerp(ROSA, CREMA, .45 * S(.10, .0, p.z)), dentro(p, n))); O.data.materials.append(M['pelo']); O.data.materials.append(M['ciuffi']); g = O.vertex_groups.new(name='folto')
        for v in O.data.vertices: g.add([v.index], 1 - dentro(v.co, v.normal), 'REPLACE')
        sd = O.modifiers.new('s', 'SUBSURF'); sd.levels = sd.render_levels = 1; pelliccia(O, 900, .015, 2, (0, .004, .008), 12, 5, 'folto'); O.parent = T; O.location = (s * .112, .020, .120); O.rotation_euler = (math.radians(14), math.radians(s * 20), math.radians(s * -14)); O['lato'] = s; P.append(O)
    # occhi: bulbo lucido con la pupilla grande, palpebra che si chiude
    for s, o in zip((-1, 1), occhi):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.0605, segments=48, ring_count=32); E = bpy.context.object; E.name = 'occhio' + 'sd'[s > 0]; bpy.ops.object.shade_smooth()
        def iride(p, n):
            d = math.hypot(p.x, p.z) / .0605
            if p.y > 0: return (.02, .02, .02)
            if d < .60: return (.003, .003, .004)
            if d < .65: return lerp((.003, .003, .004), (.62, .68, .40), (d - .60) / .05)
            return lerp((.62, .68, .40), (.30, .34, .17), S(.66, .78, d)) if d < .79 else (.010, .008, .007)
        tinta(E, iride); E.data.materials.append(M['occhio']); E.parent = T; E.location = o + Vector((0, .012, 0)); E.rotation_euler = (math.radians(-15), 0, math.radians(s * 8)); P.append(E)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.0655, segments=40, ring_count=24); Pp = bpy.context.object; Pp.name = 'palpebra' + 'sd'[s > 0]; bm = bmesh.new(); bm.from_mesh(Pp.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -.004], context='VERTS'); bm.to_mesh(Pp.data); bm.free(); bpy.ops.object.shade_smooth()
        tinta(Pp, lambda p, n: lerp(lerp(BASE, CREMA, .25), SCURO, S(.020, .006, p.z) * .97)); Pp.data.materials.append(M['pelo']); Pp.data.materials.append(M['ciuffi']); pelliccia(Pp, 500, .010, 2, (0, .004, -.006), 10, 9); Pp.parent = T; Pp.location = E.location; P.append(Pp)
    # naso, bocca, baffi
    N = palle('naso', [((-.012, 0, .006), .017), ((.012, 0, .006), .017), ((0, -.001, -.010), .013)], .006, 1); N.data.materials.append(M['naso']); N.parent = T; N.location = (0, -.206, -.034); P.append(N)
    def filo(nome, pts, r, m, r2=None):
        cu = bpy.data.curves.new(nome, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 2; sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1); sp.use_endpoint_u = True; sp.order_u = 3
        for i, (p, q) in enumerate(zip(sp.points, pts)): p.co = (*q, 1); p.radius = 1 if r2 is None else 1 + (r2 - 1) * i / (len(pts) - 1)
        cu.materials.append(m); ob = link(bpy.data.objects.new(nome, cu)); ob.parent = T; P.append(ob); return ob
    filo('bocca', [(0, -.216, -.050), (0, -.217, -.072)], .0046, M['bocca']); [filo('bocca', [(0, -.217, -.072), (s * .022, -.216, -.090), (s * .052, -.200, -.084)], .0046, M['bocca'], .5) for s in (-1, 1)]
    rr = random.Random(4)
    for s in (-1, 1):
        for k in range(6): a = -.30 + k * .13; L = .19 + rr.uniform(-.02, .03); z0 = -.058 - (k % 3) * .012; filo('baffo', [(s * (.048 + .006 * (k % 2)), -.186, z0), (s * (.048 + L * .5), -.196 + .02 * k / 6, z0 + L * .5 * a + .012), (s * (.048 + L), -.165 + .02 * k / 6, z0 + L * a - .012)], .0017, M['baffi'], .15)
    return T, P

# ---------------- corpo accovacciato, muso verso -Y, terra a z = 0 ----------------
def corpo(M):
    C = palle('corpo', [((0, .26, .215), .245, (.98, 1.12, .92)), ((0, .02, .235), .215, (.94, 1.15, .95)), ((0, -.17, .260), .170, (.95, .9, 1.1)), ((0, -.24, .355), .115), ((-.175, .33, .150), .150, (.75, 1.2, 1)), ((.175, .33, .150), .150, (.75, 1.2, 1)), ((-.165, -.10, .150), .105, (.7, 1.1, 1.2)), ((.165, -.10, .150), .105, (.7, 1.1, 1.2)),
        ((-.105, -.30, .070), .066, (.95, 1.5, .85)), ((.105, -.30, .070), .066, (.95, 1.5, .85)), ((-.105, -.40, .050), .060, (1.05, 1.0, .8)), ((.105, -.40, .050), .060, (1.05, 1.0, .8)), ((-.225, .12, .050), .055, (.9, 1.5, .75)), ((.225, .12, .050), .055, (.9, 1.5, .75))], .022, 3)
    def col(p, n):
        x, y, z = p; q = nz.noise(Vector((x * 5, y * 5, z * 5))); c = lerp(BASE, CALDO, .18 * S(.3, .05, z))
        # riga lungo la schiena e tigrature sui fianchi
        c = lerp(c, SCURO, S(.045, .018, abs(x) + q * .012) * S(.30, .40, z) * .95)
        u = (y * 1.0 - abs(x) * .30 + q * .045) * 37; r = .5 + .5 * math.cos(u); c = lerp(c, SCURO, S(.55, .82, r) * S(.02, .07, abs(x)) * S(.05, .13, z) * .9)
        c = lerp(c, CREMA, S(.15, .02, z) * S(-.18, -.30, y) * .95); c = lerp(c, CREMA, S(-.24, -.30, y) * S(.40, .28, z) * S(.12, .05, abs(x)) * .9); c = lerp(c, CREMA, S(.075, .03, z) * .5)
        for k in (0, 1):
            d = y + .30 - k * .07; c = lerp(c, SCURO, S(.013, .006, abs(d)) * S(-.26, -.22, -abs(y + .27)) * S(.05, .09, z) * .55)
        return c
    tinta(C, col); C.data.materials.append(M['pelo']); C.data.materials.append(M['ciuffi']); pelliccia(C, 7000, .025, 2, (0, .016, -.004), 22, 8); return C
def coda(M, fase, su=0.0):
    """tubo che parte da dietro, gira sul fianco destro e muove la punta; fase 0..1 = ciclo"""
    w = 2 * math.pi * fase; pts = []
    for i in range(15):
        t = i / 14; a = 1.50 - t * 2.30 + .24 * math.sin(w - t * 2.4) * t * t; r = .40 + .13 * t + .03 * math.sin(w * 2 - t * 3) * t; pts.append(Vector((r * math.cos(a), .10 + r * math.sin(a), .10 - .035 * min(1, t * 3) + (.06 + .09 * (.5 + .5 * math.sin(w - 1.2))) * max(0, t - .72) / .28 + su * t)))
    bm = bmesh.new(); n = 14; V = []; prev = Vector((0, 0, 1))
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, 14)] - pts[max(i - 1, 0)]).normalized(); b = d.cross(Vector((0, 0, 1))).normalized(); u = b.cross(d); t = i / 14; r = .050 * (1 - .25 * t) * (1 if i < 14 else .45); V.append([bm.verts.new(p + (b * math.cos(a) + u * math.sin(a)) * r) for a in [2 * math.pi * j / n for j in range(n)]])
    for i in range(14):
        for j in range(n): bm.faces.new((V[i][j], V[i][(j + 1) % n], V[i + 1][(j + 1) % n], V[i + 1][j]))
    bm.faces.new(V[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=1, smooth=1.0); me = bpy.data.meshes.new('coda'); bm.to_mesh(me); bm.free(); [setattr(p, 'use_smooth', True) for p in me.polygons]
    O = link(bpy.data.objects.new('coda', me)); idx = {}
    def col(p, n_):
        k = min(range(15), key=lambda i: (pts[i] - p).length_squared); t = k / 14; j = min(k + 1, 14); d = pts[j] - pts[k]; t += max(0, min(1, (p - pts[k]).dot(d) / max(1e-6, d.length_squared))) / 14 if j > k else 0; return lerp(lerp(BASE, SCURO, S(.5, .8, .5 + .5 * math.cos(t * 44)) * .95), SCURO, S(.86, .93, t))
    tinta(O, col); O.data.materials.append(M['pelo']); O.data.materials.append(M['ciuffi']); pelliccia(O, 2200, .026, 2, (0, 0, 0), 16, 11); return O

def materiali():
    M = {'pelo': pelo_mat(), 'ciuffi': capelli_mat(), 'naso': mat('naso', (.30, .105, .080), .34, spec=.6), 'bocca': mat('bocca', (.05, .025, .02), .8), 'baffi': mat('baffi', (.85, .82, .76), .5)}
    m = mat('occhio', rough=.06, spec=.8, coat=1); t, N, L, b = nt(m); a = N.new('ShaderNodeVertexColor'); a.layer_name = 'pelo'; L.new(a.outputs['Color'], b.inputs['Base Color']); L.new(a.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = .18; M['occhio'] = m; return M

def luci(centro):
    lamp('AREA', (0, .4, 7.5), 300, (1, .87, .70), rot=(0, 0, 0), shape=(6.4, 5.0)); lamp('AREA', (-7, 7, 8), 95, (.60, .70, 1), 5, rot=(math.radians(-42), math.radians(-38), 0)); lamp('AREA', (7.5, -6.5, 6), 90, (1, .62, .35), 4, rot=(math.radians(45), math.radians(45), 0))
    x, y = centro; l = lamp('AREA', (x + 2.0, y + .9, 3.6), 92, (1, .84, .64), .9); l.rotation_euler = (Vector((x, y, .3)) - l.location).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.125, .12, .125, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1

# ---------------- movimento: ciclo di 48 fotogrammi (4 secondi) ----------------
def onda(t, *C):   # C = (tempo, valore)...: curva morbida tra i punti
    for (a, x), (b, y) in zip(C, C[1:]):
        if a <= t <= b: return x + (y - x) * S(a, b, t)
    return C[-1][1]
def posa(nome, f):
    t = f / 48
    if nome == 'riposo':
        return dict(coda=t, su=0, respiro=math.sin(2 * math.pi * t * 2), giro=onda(t, (0, 0), (.10, 0), (.20, 24), (.46, 24), (.56, -10), (.74, -10), (.86, 0), (1, 0)), alza=onda(t, (0, 0), (.10, 0), (.20, -9), (.46, -9), (.58, 5), (.74, 5), (.86, 0), (1, 0)), piega=onda(t, (0, 0), (.56, 0), (.64, 9), (.74, 9), (.84, 0), (1, 0)),
            chiusi=max(onda(t, (0, 0), (.50, 0), (.525, 1), (.56, 0), (1, 0)), onda(t, (0, 0), (.90, 0), (.92, 1), (.95, 0), (1, 0))), os=onda(t, (0, 0), (.28, 0), (.30, 1), (.33, 0), (.36, .8), (.40, 0), (1, 0)), od=onda(t, (0, 0), (.66, 0), (.68, 1), (.72, 0), (1, 0)), salto=0)
    if nome == 'triste':   # duello perso: si accuccia, orecchie basse, muso tra le zampe. L'ultimo fotogramma resta fermo
        u = S(0, 7, f); return dict(coda=0, su=-.0, respiro=-u, giro=14 * u, alza=-22 * u, piega=8 * u, chiusi=.55 * u, os=0, od=0, salto=0, giu=u)
    # mossa: si accorge di chi lo tocca, fa le fusa con gli occhi chiusi e la testa che ondeggia
    u = f / 24; return dict(coda=u, su=.10 * math.sin(math.pi * u), respiro=math.sin(2 * math.pi * u * 3) * .8, giro=onda(u, (0, 0), (.25, -14), (.55, 14), (.8, -6), (1, 0)), alza=onda(u, (0, 0), (.2, 13), (.8, 13), (1, 0)), piega=onda(u, (0, 0), (.25, 13), (.55, -13), (.8, 6), (1, 0)), chiusi=onda(u, (0, 0), (.14, 1), (.82, 1), (.94, 0), (1, 0)), os=.35 * S(0, .2, u) * S(1, .8, u), od=.35 * S(0, .2, u) * S(1, .8, u), salto=.05 * abs(math.sin(2 * math.pi * u)) * S(1, .85, u))

def monta(M, P):
    x, y = CENTRO; G = link(bpy.data.objects.new('gatto', None)); G.location = (x - .01, y - .035, 0); G.rotation_euler[2] = math.radians(26); G.scale = (1.0,) * 3
    C = corpo(M); T, parti = testa(M); K = coda(M, P['coda'], P['su']); 
    for o in (C, K): o.parent = G
    b = P['respiro']; C.scale = (1 + .012 * b, 1, 1 + .016 * b - .10 * P.get('giu', 0)); C.location[2] = 0
    T.parent = G; g = P.get('giu', 0); T.location = (0, -.330 - .06 * g, .505 - .20 * g + .006 * b + P['salto']); T.rotation_mode = 'XYZ'; T.scale = (1.20,) * 3
    T.rotation_euler = (math.radians(-(48 + P['alza'])), math.radians(P['piega']), math.radians(P['giro'] - 8))
    for o in parti:
        if o.name.startswith('orecchio'): s = o['lato']; k = P['os' if s < 0 else 'od']; o.rotation_euler[2] += math.radians(s * 34 * k); o.rotation_euler[0] += math.radians(10 * k); o.rotation_euler[1] += math.radians(s * 38 * g)
        if o.name.startswith('palpebra'): o.rotation_euler[0] = math.radians(-96 + 176 * P['chiusi'])
    return G

def disegna(centro, materiali, luci, monta, posa, W=250, H=250, SU=-10):
    """argomenti da riga di comando: uscita posa fotogrammi [k] [campioni]; riquadro W x H "a 1080" attorno al piedistallo, alzato di SU"""
    from bpy_extras.object_utils import world_to_camera_view as wv
    out, nome, F = sys.argv[1], sys.argv[2], sys.argv[3]; k = float(sys.argv[4]) if len(sys.argv) > 4 else 1.5; spp = int(sys.argv[5]) if len(sys.argv) > 5 else 20; a, *b = F.split('-'); out = os.path.abspath(out); os.makedirs(out, exist_ok=True)
    for f in range(int(a), int(b[0] if b else a) + 1, int(os.environ.get('PASSO', 1))):
        dest = os.path.join(out, f'{nome}-{f:02d}.png')
        if os.path.exists(dest) and not os.environ.get('RIFAI'): continue
        t0 = time.time(); sc = reset(); camera(sc, 1920, 1080, k); M = materiali(); luci(centro); monta(M, posa(nome, f))
        bpy.ops.mesh.primitive_plane_add(size=3, location=(*centro, 0)); bpy.context.object.is_shadow_catcher = True
        bpy.context.view_layer.update(); c = wv(sc, sc.camera, Vector((*centro, .20))); x, y = c.x * 1920, c.y * 1080; r = sc.render; r.use_border = r.use_crop_to_border = True; r.border_min_x = (x - W / 2) / 1920; r.border_max_x = (x + W / 2) / 1920; r.border_min_y = (y - H / 2 + SU) / 1080; r.border_max_y = (y + H / 2 + SU) / 1080
        r.film_transparent = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; cy = sc.cycles; cy.samples = spp; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 5; cy.diffuse_bounces = 2; cy.glossy_bounces = 2; cy.caustics_reflective = cy.caustics_refractive = False; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .03; cy.seed = 1
        r.threads_mode = 'FIXED' if os.environ.get('FILI') else 'AUTO'; r.threads = int(os.environ.get('FILI', 4)); r.filepath = dest; bpy.ops.render.render(write_still=True)
        open(os.path.join(out, 'centro.txt'), 'w').write(f'{x} {1080 - y} {W} {H} {SU}'); print(nome, f, round(time.time() - t0, 1), 's scena', flush=True)

if __name__ == '__main__': disegna(CENTRO, materiali, luci, monta, posa)
