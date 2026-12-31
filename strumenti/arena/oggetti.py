# Oggetti del campo disegnati a parte, con fondo trasparente: python oggetti.py fase-blu|fase-rossa uscita.png [campioni]
import sys, os, math, random, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scena import *
def frontale(sc, lato, px):
    """camera a piombo sull'oggetto, senza prospettiva"""
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = lato; ob = bpy.data.objects.new('c', cam); sc.collection.objects.link(ob); sc.camera = ob; ob.location = (0, 0, 10)
    sc.render.resolution_x = sc.render.resolution_y = px; sc.render.film_transparent = True
def fase(rossa):
    oro = brass('oro', (.95, .62, .16), .24, .35); n = 6 if rossa else 72; a0 = 0; P = lambda r: circ(r, n, a0)
    if not rossa:
        lathe('bordo', [(.352, -.02), (.36, .055), (.385, .075), (.47, .075), (.492, .05), (.5, 0), (.49, -.03)], oro, 96)
        for r, w in ((.372, .005), (.482, .005)): wire('f', circ(r, 96), w, oro, .078)
        for i in range(24):
            a = 2 * math.pi * i / 24; d = math.pi / 24; wire('zig', [((.388 if j % 2 else .466) * math.cos(a + d * j), (.388 if j % 2 else .466) * math.sin(a + d * j), 0) for j in range(3)], .0045, brass('scuro', (.35, .2, .05), .5, .7) if i == 0 else bpy.data.materials['scuro'], .077, False)
            lathe('p', [(0, .012), (.008, .01), (.012, 0)], oro, 12, (.443 * math.cos(a + d), .443 * math.sin(a + d), .072))
    else:
        strip('b1', P(.5), .02, -.03, .045, oro, .008); strip('b2', P(.482), .085, -.03, .078, oro, .016); strip('b3', P(.40), .018, -.03, .05, oro, .006)
        for i in range(6):
            a = math.pi / 3 * i; x, y = .455 * math.cos(a), .455 * math.sin(a); lathe('g', [(0, .03), (.02, .026), (.032, .01), (.034, 0)], oro, 24, (x, y, .068)); prism('gem', cut(.05, .05, .014), .06, .09, mat('rub', (.5, .01, .03), .12, emit=(1, .05, .08), estr=.6, coat=1), .008, rot=a + math.pi / 6, at=(.40 * math.cos(a + math.pi / 6), .40 * math.sin(a + math.pi / 6)))
    c = (.16, .006, .014) if rossa else (.008, .05, .17); v = mat('vetro', c, .22, coat=1); t, N, L, b = nt(v); p = pos(t); g = N.new('ShaderNodeVectorMath'); g.operation = 'LENGTH'; L.new(p, g.inputs[0])
    n1 = noise(t, 5, 5, .6, 1.2, p); s = [(.0, tuple(x * 2.6 for x in c)), (.30, c), (.40, tuple(x * .22 for x in c))]; r = ramp(t, g.outputs['Value'], s); L.new(mix(t, r.outputs['Color'], tuple(min(1, x * 5) for x in c), ramp(t, n1.outputs['Fac'], [(.55, (0, 0, 0)), (.85, (.6, .6, .6))]).outputs['Color']), b.inputs['Base Color'])
    e = ramp(t, g.outputs['Value'], [(0, tuple(min(1, x * 3) for x in c)), (.36, (0, 0, 0))]); L.new(e.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.1
    lathe('vetro', [(0, .05), (.15, .046), (.28, .03), (.36, -.005)], v, 72) if not rossa else prism('vetro', P(.40), -.03, .012, v, .03)
    lamp('AREA', (-1.2, 1.6, 2.6), 60, (1, .95, .85), 1.6, rot=(math.radians(-32), math.radians(-24), 0)); lamp('AREA', (1.4, -1.0, 2.2), 14, (1, .7, .4), 1.2, rot=(math.radians(26), math.radians(32), 0)); lamp('AREA', (0, 0, 4), 12, (.8, .9, 1), 3)
def rendi(sc, out, spp):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.10, .11, .14, 1)
    c = sc.cycles; c.samples = spp; c.use_denoising = True; c.max_bounces = 5; c.use_adaptive_sampling = True; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = os.path.abspath(out); bpy.ops.render.render(write_still=True)
if __name__ == '__main__':
    k, out = sys.argv[1], sys.argv[2]; spp = int(sys.argv[3]) if len(sys.argv) > 3 else 48; sc = reset(); frontale(sc, 1.08, 420); fase(k == 'fase-rossa'); rendi(sc, out, spp); print('fatto')
