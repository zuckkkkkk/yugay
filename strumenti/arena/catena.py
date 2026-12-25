# Catena d'acciaio per le scene CHAIN / RESOLVE (fondo trasparente): python catena.py dritta|angolo out.png [scala] [campioni]
import bpy, sys, math, random
from mathutils import Vector, Matrix
cosa, out = sys.argv[1], sys.argv[2]; scala = float(sys.argv[3]) if len(sys.argv) > 3 else 1; camp = int(sys.argv[4]) if len(sys.argv) > 4 else 64
random.seed(4); bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene

def anello(L=1.0, W=.62, r=.115, n=40, m=14):
    """maglia a forma di stadio, lungo X"""
    a = (L - W) / 2; R = W / 2 - r; P = []
    for i in range(n):
        t = i / n * 2 * math.pi; c, s = math.cos(t), math.sin(t); x = (a if c > 0 else -a) + R * c
        P.append((Vector((x, R * s, 0)), Vector((c, s, 0))))
    v = []; f = []
    for i, (p, d) in enumerate(P):
        for j in range(m):
            u = j / m * 2 * math.pi; v.append(p + d * (r * math.cos(u)) + Vector((0, 0, r * math.sin(u))))
    for i in range(n):
        for j in range(m): f.append((i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + (j + 1) % m, i * m + (j + 1) % m))
    me = bpy.data.meshes.new('maglia'); me.from_pydata(v, [], f); me.update()
    for p in me.polygons: p.use_smooth = True
    return me

mat = bpy.data.materials.new('acciaio'); mat.use_nodes = True; N = mat.node_tree.nodes; K = mat.node_tree.links; b = N['Principled BSDF']
b.inputs['Metallic'].default_value = 1; b.inputs['Base Color'].default_value = (.42, .44, .47, 1); b.inputs['Roughness'].default_value = .24
ns = N.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 7; cr = N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (.16, .16, .16, 1); cr.color_ramp.elements[1].color = (.42, .42, .42, 1); K.new(ns.outputs['Fac'], cr.inputs['Fac']); K.new(cr.outputs['Color'], b.inputs['Roughness'])
M = anello(); M.materials.append(mat)

def lungo(P, passo=.72, gira=0, scossa=.0):
    """mette le maglie lungo una linea spezzata fitta"""
    d = [0]
    for i in range(1, len(P)): d.append(d[-1] + (P[i] - P[i - 1]).length)
    n = int(d[-1] / passo); k = 0
    for i in range(n + 1):
        s = i * passo
        while k < len(d) - 2 and d[k + 1] < s: k += 1
        u = (s - d[k]) / max(1e-6, d[k + 1] - d[k]); p = P[k].lerp(P[k + 1], min(1, u)); t = (P[min(len(P) - 1, k + 1)] - P[k]).normalized(); z = Vector((0, 0, 1)); y = z.cross(t).normalized(); z2 = t.cross(y)
        R = Matrix((t, y, z2)).transposed().to_4x4(); giro = gira + (math.pi / 2 if i % 2 else 0) + random.uniform(-.28, .28)
        o = bpy.data.objects.new('m', M); o.matrix_world = Matrix.Translation(p + Vector((0, random.uniform(-scossa, scossa), 0))) @ R @ Matrix.Rotation(giro, 4, 'X'); S.collection.objects.link(o)

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam; cam.location = (0, 0, 20); cam.data.type = 'ORTHO'
if cosa == 'dritta':
    lungo([Vector((x * .1 - 8, .05 * math.sin(x * .13), 0)) for x in range(161)], gira=.35); cam.data.ortho_scale = 14.4; S.render.resolution_x, S.render.resolution_y = 1440, 110
else:
    # due giri di catena attorno a un angolo: due archi vicini, un po' irregolari
    for R0, a0, a1, z in ((2.25, 58, 214, 0), (3.05, 66, 206, .25)):
        P = []
        for i in range(61):
            a = math.radians(a0 + (a1 - a0) * i / 60); R1 = R0 + .10 * math.sin(i * .21 + R0); P.append(Vector((R1 * math.cos(a) + 1.45, R1 * math.sin(a) - 1.45, z + .12 * math.sin(i * .3))))
        lungo(P, gira=.5 + R0, scossa=.03)
    cam.data.ortho_scale = 6.4; S.render.resolution_x = S.render.resolution_y = 440

w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; wn = w.node_tree.nodes; wl = w.node_tree.links; bg = wn['Background']
tc = wn.new('ShaderNodeTexCoord'); mp = wn.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (.7, .3, .5); wv = wn.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value = .9; wv.inputs['Distortion'].default_value = 2.4; wr = wn.new('ShaderNodeValToRGB'); wr.color_ramp.elements[0].position = .35; wr.color_ramp.elements[0].color = (.004, .005, .007, 1); wr.color_ramp.elements[1].position = .93; wr.color_ramp.elements[1].color = (1.0, 1.0, 1.05, 1)
wl.new(tc.outputs['Generated'], mp.inputs['Vector']); wl.new(mp.outputs['Vector'], wv.inputs['Vector']); wl.new(wv.outputs['Fac'], wr.inputs['Fac']); wl.new(wr.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = .95
for loc, en, sz in (((-6, 8, 9), 900, 3), ((7, 3, 8), 500, 2)):
    l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA')); l.data.energy = en; l.data.size = sz; l.location = loc; l.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(l)
S.render.engine = 'CYCLES'; S.cycles.samples = camp; S.cycles.use_denoising = True; S.render.film_transparent = True; S.render.resolution_percentage = int(100 * scala); S.view_settings.view_transform = 'Standard'; S.view_settings.exposure = .1; S.view_settings.look = 'None'
S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.filepath = out; bpy.ops.render.render(write_still=True)
