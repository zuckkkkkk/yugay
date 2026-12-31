# Arena del simulatore ("Piazza delle Due Torri"), costruita tutta da codice con Blender (pip install bpy).
# La camera è la stessa del campo in CSS (public/campo.js): piano inclinato di 22°, focale 2167 px su 1080 di altezza,
# 1 unità = larghezza di una zona = 172,43 px, perno a 47,2 px sotto la linea di mezzo. Asse X a destra, Y verso l'avversario, Z verso chi guarda.
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Matrix
F, TILT, U, OY = 2167.0, math.radians(22), 172.43, 47.2
R = random.Random(7)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    return sc

def camera(sc, w, h, k=1.0):
    """w x h = pixel "a 1080" inquadrati (il centro resta quello dello schermo); k = ingrandimento dell'immagine finale"""
    cam = bpy.data.cameras.new('cam'); ob = bpy.data.objects.new('cam', cam); sc.collection.objects.link(ob); sc.camera = ob
    D = F / U; P = Vector((0, -OY / U, 0))
    ob.location = P + Vector((0, -D * math.sin(TILT), D * math.cos(TILT))); ob.rotation_euler = (TILT, 0, 0)
    cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36; cam.lens = F / w * 36; cam.clip_end = 200
    sc.render.resolution_x = round(w * k); sc.render.resolution_y = round(h * k); sc.render.resolution_percentage = 100
    return ob

# ---------------- materiali ----------------
def mat(name, color=(.5, .5, .5), rough=.6, metal=0, emit=None, estr=0, spec=.5, coat=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Specular IOR Level'].default_value = spec; b.inputs['Coat Weight'].default_value = coat
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = estr
    return m
def nt(m): t = m.node_tree; return t, t.nodes, t.links, t.nodes['Principled BSDF']
def noise(t, scale, detail=6, rough=.6, dist=0, vec=None):
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = dist
    if vec: t.links.new(vec, n.inputs['Vector'])
    return n
def ramp(t, fac, stops):
    r = t.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for x, (p, c) in zip(e, stops): x.position = p; x.color = (*c, 1)
    t.links.new(fac, r.inputs['Fac']); return r
def mix(t, a, b, fac, mode='MIX'):
    n = t.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode; n.clamp_result = False
    fs, fa, fb = n.inputs[0], n.inputs[6], n.inputs[7]
    for s, v in ((fs, fac), (fa, a), (fb, b)):
        if hasattr(v, 'links') or isinstance(v, bpy.types.NodeSocket): t.links.new(v, s)
        elif isinstance(v, (int, float)): s.default_value = v
        else: s.default_value = (*v, 1)
    return n.outputs[2]
def bump(t, height, strength=.4, dist=.02, normal=None):
    n = t.nodes.new('ShaderNodeBump'); n.inputs['Strength'].default_value = strength; n.inputs['Distance'].default_value = dist; t.links.new(height, n.inputs['Height'])
    if normal: t.links.new(normal, n.inputs['Normal'])
    return n.outputs['Normal']
def pos(t): return t.nodes.new('ShaderNodeNewGeometry').outputs['Position']
def attr(t, name='tono'): a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = name; return a.outputs['Fac']

def stone(name, dark, light, scale=2.2, rough=.75, bstr=.5, tone=False, cracks=.6):
    m = mat(name, rough=rough); t, N, L, b = nt(m); p = pos(t)
    n1 = noise(t, scale, 9, .62, .3, p); n2 = noise(t, scale * 7, 8, .7, 0, p); n3 = noise(t, scale * .45, 3, .5, 0, p)
    c = ramp(t, n1.outputs['Fac'], [(.3, dark), (.7, light)]).outputs['Color']
    c = mix(t, c, ramp(t, n2.outputs['Fac'], [(.35, (.55, .55, .55)), (.65, (1.15, 1.15, 1.15))]).outputs['Color'], .55, 'MULTIPLY')
    c = mix(t, c, ramp(t, n3.outputs['Fac'], [(.35, (.62, .6, .6)), (.62, (1.08, 1.06, 1.02))]).outputs['Color'], .8, 'MULTIPLY')
    if tone: c = mix(t, c, ramp(t, attr(t), [(0, (.62, .6, .6)), (1, (1.25, 1.2, 1.15))]).outputs['Color'], .9, 'MULTIPLY')
    v = N.new('ShaderNodeTexVoronoi'); v.feature = 'DISTANCE_TO_EDGE'; v.inputs['Scale'].default_value = scale * .55; w = mix(t, p, n1.outputs['Color'], .12); L.new(w, v.inputs['Vector'])
    cr = ramp(t, v.outputs['Distance'], [(0, (.35, .35, .35)), (.018, (1, 1, 1))]).outputs['Color']; c = mix(t, c, cr, cracks, 'MULTIPLY')
    L.new(c, b.inputs['Base Color']); h = mix(t, n2.outputs['Fac'], cr, .5 * cracks); L.new(bump(t, h, bstr, .03), b.inputs['Normal'])
    r2 = ramp(t, n1.outputs['Fac'], [(.3, (rough + .12,) * 3), (.7, (rough - .15,) * 3)]); L.new(r2.outputs['Color'], b.inputs['Roughness']); return m
def brass(name='ottone', col=(.78, .5, .19), rough=.3, dirt=.5):
    m = mat(name, col, rough, 1); t, N, L, b = nt(m); p = pos(t); n = noise(t, 9, 8, .7, .5, p); n2 = noise(t, 60, 4, .6, 0, p)
    c = mix(t, tuple(x * .32 for x in col), col, ramp(t, n.outputs['Fac'], [(.36, (0, 0, 0)), (.55, (1, 1, 1))]).outputs['Color']); c = mix(t, col, c, dirt); L.new(c, b.inputs['Base Color'])
    L.new(ramp(t, n.outputs['Fac'], [(.3, (rough + .3,) * 3), (.65, (rough,) * 3)]).outputs['Color'], b.inputs['Roughness']); L.new(bump(t, n2.outputs['Fac'], .15, .01), b.inputs['Normal']); return m
def wood(name, dark, light, along='Y', scale=1.0, rough=.55):
    m = mat(name, rough=rough); t, N, L, b = nt(m); tc = N.new('ShaderNodeTexCoord').outputs['Object']; mp = N.new('ShaderNodeMapping'); L.new(tc, mp.inputs['Vector'])
    s = {'X': (1.2, 14, 14), 'Y': (14, 1.2, 14), 'Z': (14, 14, 1.2)}[along]; mp.inputs['Scale'].default_value = tuple(x * scale for x in s)
    n = noise(t, 1.6, 8, .65, .8, mp.outputs['Vector']); c = ramp(t, n.outputs['Fac'], [(.32, dark), (.68, light)]).outputs['Color']
    c = mix(t, c, ramp(t, attr(t), [(0, (.6, .58, .55)), (1, (1.25, 1.2, 1.15))]).outputs['Color'], .8, 'MULTIPLY')
    L.new(c, b.inputs['Base Color']); L.new(bump(t, n.outputs['Fac'], .45, .02), b.inputs['Normal']); return m
def brickwall(name='mattoni', c1=(.36, .12, .06), c2=(.52, .2, .09), mortar=(.22, .17, .13), scale=5.2):
    m = mat(name, rough=.85); t, N, L, b = nt(m); tc = N.new('ShaderNodeTexCoord').outputs['UV']; br = N.new('ShaderNodeTexBrick'); L.new(tc, br.inputs['Vector'])
    br.inputs['Color1'].default_value = (*c1, 1); br.inputs['Color2'].default_value = (*c2, 1); br.inputs['Mortar'].default_value = (*mortar, 1); br.inputs['Scale'].default_value = scale
    br.inputs['Mortar Size'].default_value = .035; br.inputs['Brick Width'].default_value = .62; br.inputs['Row Height'].default_value = .26; br.inputs['Bias'].default_value = -.1
    n = noise(t, 7, 8, .7, 0, pos(t)); c = mix(t, br.outputs['Color'], ramp(t, n.outputs['Fac'], [(.3, (.5, .48, .46)), (.7, (1.3, 1.22, 1.15))]).outputs['Color'], .8, 'MULTIPLY'); L.new(c, b.inputs['Base Color'])
    h = mix(t, n.outputs['Fac'], br.outputs['Fac'], .75); L.new(bump(t, h, .8, -.02), b.inputs['Normal']); return m

# ---------------- forme ----------------
def link(ob, sc=None): (sc or bpy.context.scene).collection.objects.link(ob); return ob
def tone(me, v):
    a = me.attributes.get('tono') or me.attributes.new('tono', 'FLOAT', 'POINT')
    for d in a.data: d.value = v
def bevel(ob, w, seg=2): m = ob.modifiers.new('b', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(40); return ob
def prism(name, pts, z0, z1, m, bw=0, rot=0, at=(0, 0), t=None):
    """poligono (antiorario) estruso da z0 a z1"""
    bm = bmesh.new(); lo = [bm.verts.new((x, y, z0)) for x, y in pts]; hi = [bm.verts.new((x, y, z1)) for x, y in pts]; n = len(pts)
    bm.faces.new(hi); bm.faces.new(lo[::-1])
    for i in range(n): bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); tone(me, R.random() if t is None else t)
    ob = link(bpy.data.objects.new(name, me)); me.materials.append(m); ob.rotation_euler[2] = rot; ob.location = (*at, 0)
    if bw: bevel(ob, bw)
    return ob
def box(name, x0, x1, y0, y1, z0, z1, m, bw=.012, **k): return prism(name, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1, m, bw, **k)
def cut(w, h, c): a, b = w / 2, h / 2; return [(-a + c, -b), (a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c)]
def circ(r, n=48, a0=0): return [(r * math.cos(a0 + 2 * math.pi * i / n), r * math.sin(a0 + 2 * math.pi * i / n)) for i in range(n)]
def lathe(name, prof, m, n=64, at=(0, 0, 0), smooth=True, t=None):
    """profilo [(r, z), ...] fatto ruotare attorno a Z"""
    bm = bmesh.new(); rings = [[bm.verts.new((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z)) for i in range(n)] if r > 1e-6 else [bm.verts.new((0, 0, z))] for r, z in prof]
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n; q = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]; u = []
            for v in q:
                if v not in u: u.append(v)
            if len(u) > 2: bm.faces.new(u)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); tone(me, R.random() if t is None else t); me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    ob = link(bpy.data.objects.new(name, me)); ob.location = at
    if smooth: mo = ob.modifiers.new('e', 'EDGE_SPLIT'); mo.split_angle = math.radians(38)
    return ob
def wire(name, pts, r, m, z=0, closed=True, at=(0, 0), rot=0, flat=.55):
    """filo (tondo, un po' schiacciato) lungo una spezzata"""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 2; s = cu.splines.new('POLY'); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (q[0], q[1], (q[2] if len(q) > 2 else 0), 1)
    s.use_cyclic_u = closed; cu.materials.append(m); ob = link(bpy.data.objects.new(name, cu)); ob.location = (*at, z); ob.rotation_euler[2] = rot; ob.scale[2] = flat; return ob
def strip(name, outer, w, z0, z1, m, bw=.006, at=(0, 0), rot=0):
    """cornice piatta: poligono esterno meno lo stesso rientrato di w"""
    n = len(outer); inn = []
    for i in range(n):
        p0, p1, p2 = (Vector(outer[(i + k) % n]) for k in (-1, 0, 1)); d1 = (p1 - p0).normalized(); d2 = (p2 - p1).normalized(); n1 = Vector((-d1.y, d1.x)); n2 = Vector((-d2.y, d2.x)); b = (n1 + n2).normalized(); inn.append(tuple(p1 + b * (w / max(.3, b.dot(n1)))))
    bm = bmesh.new(); V = {}
    for k, z in ((0, z0), (1, z1)):
        for j, P in ((0, outer), (1, inn)): V[k, j] = [bm.verts.new((*p, z)) for p in P]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((V[1, 0][i], V[1, 0][j], V[1, 1][j], V[1, 1][i])); bm.faces.new((V[0, 0][i], V[0, 0][j], V[1, 0][j], V[1, 0][i])); bm.faces.new((V[1, 1][i], V[1, 1][j], V[0, 1][j], V[0, 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); tone(me, .5); me.materials.append(m); ob = link(bpy.data.objects.new(name, me)); ob.location = (*at, 0); ob.rotation_euler[2] = rot
    if bw: bevel(ob, bw, 1)
    return ob
def uvbox(ob, scale=1.0):
    """UV per i muri: u lungo il perimetro, v in altezza (facce orizzontali: x, y)"""
    me = ob.data; uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        n = p.normal
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            u, v = (c.x, c.y) if abs(n.z) > .7 else ((c.y, c.z) if abs(n.x) > abs(n.y) else (c.x, c.z)); uv.data[li].uv = (u * scale, v * scale)
    return ob
def lamp(kind, at, power, color, size=.3, rot=None, spread=None, shape=None):
    l = bpy.data.lights.new('luce', kind); l.energy = power; l.color = color
    if kind == 'AREA':
        l.size = size
        if shape: l.shape = 'RECTANGLE'; l.size, l.size_y = shape
        if spread: l.spread = spread
    else: l.shadow_soft_size = size
    ob = link(bpy.data.objects.new('luce', l)); ob.location = at
    if rot: ob.rotation_euler = rot
    return ob
