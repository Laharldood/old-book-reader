"""Shared by build_rival.py and build_rocket.py: pixel materials, low-poly mesh helpers and face switches."""
import bpy, math, os
from mathutils import Vector as V
HERE = os.path.dirname(os.path.abspath(__file__)); tau = math.tau
TILES, SIZE, DEFAULT = {}, [256, 128], [None]              # filled in by the build script: colour sheet tiles, its size, and the material parts get by default

def material(name, file, cols=1, rows=1):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; n = t.nodes; n.clear(); L = t.links.new
    out, em, img = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeEmission'), n.new('ShaderNodeTexImage')
    img.image = bpy.data.images.load(os.path.join(HERE, file)); img.image.pack(); img.interpolation = 'Closest'
    if cols == 1:
        mul, col = n.new('ShaderNodeMix'), n.new('ShaderNodeVertexColor'); col.layer_name = 'Shade'; mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
        L(img.outputs['Color'], mul.inputs[6]); L(col.outputs['Color'], mul.inputs[7]); L(mul.outputs[2], em.inputs['Color']); L(em.outputs[0], out.inputs[0])
    else:
        mix, clear = n.new('ShaderNodeMixShader'), n.new('ShaderNodeBsdfTransparent'); L(img.outputs['Color'], em.inputs['Color']); L(img.outputs['Alpha'], mix.inputs[0]); L(clear.outputs[0], mix.inputs[1]); L(em.outputs[0], mix.inputs[2]); L(mix.outputs[0], out.inputs[0])
        uv, mp = n.new('ShaderNodeUVMap'), n.new('ShaderNodeMapping'); uv.uv_map = 'UVMap'; L(uv.outputs[0], mp.inputs['Vector']); L(mp.outputs[0], img.inputs['Vector'])
    return m, (mp if cols > 1 else None)

SUN = V((-0.45, -0.7, 0.55)).normalized()
class Part:
    def __init__(s, name, bone): s.name, s.bone, s.v, s.f, s.uv, s.tile, s.soft = name, bone, [], [], [], [], set()
    def grid(s, rows, uvs, tile, wrap):
        """rows: rings of points. uvs(i, j) -> 0..1 across, 0..1 down the tile."""
        b = len(s.v); n = len(rows[0]); [s.v.extend(r) for r in rows]
        for i in range(len(rows) - 1):
            for j in range(n if wrap else n - 1):
                k = (j + 1) % n; s.f.append((b + i * n + j, b + i * n + k, b + (i + 1) * n + k, b + (i + 1) * n + j)); s.uv.append([uvs(i, j), uvs(i, j + 1), uvs(i + 1, j + 1), uvs(i + 1, j)]); s.tile.append(tile)
        return b
    def cap(s, ring, tile, uv=(0.5, 0.5), spread=0.0):
        b = len(s.v); s.v.extend(ring); n = len(ring); s.f.append(tuple(range(b, b + n))); s.tile.append(tile)
        s.uv.append([(uv[0] + spread * math.cos(tau * k / n), uv[1] + spread * math.sin(tau * k / n)) for k in range(n)])
    def loft(s, rings, tile, n=10, top=None, bottom=None, turn=0.5):
        """rings from top to bottom: (z, half width, half depth, x, y). u = 0.5 faces the front."""
        z0, z1 = rings[0][0], rings[-1][0]
        pts = [[V((r[3] + r[1] * math.sin(tau * (j + turn) / n - math.pi), r[4] - r[2] * math.cos(tau * (j + turn) / n - math.pi), r[0])) for j in range(n)] for r in [(*q, 0, 0)[:5] if len(q) == 3 else q for q in rings]]
        s.grid(pts, lambda i, j: ((j + turn) / n, (z0 - rings[i][0]) / (z0 - z1)), tile, True)
        if top: s.cap(pts[0], top)
        if bottom: s.cap(pts[-1], bottom)
        return pts
    def tube(s, path, radii, tile, n=6, ends=None, up=V((0, 1, 0)), turn=0.0):
        path = [V(p) for p in path]; rows = []
        for i, p in enumerate(path):
            d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized(); a = d.cross(up).normalized(); b = d.cross(a)
            rx, ry = radii[i] if isinstance(radii[i], tuple) else (radii[i],) * 2; rows.append([p + a * rx * math.cos(tau * (j + turn) / n) + b * ry * math.sin(tau * (j + turn) / n) for j in range(n)])
        s.grid(rows, lambda i, j: (j / n, i / (len(path) - 1)), tile, True)
        if ends: s.cap(rows[0], ends[0]); s.cap(rows[-1], ends[1])
        return rows
    def lock(s, path, width, thick, tile='lock', centre=V((0, 0.02, 1.63))):
        """A blade of hair with a ridge, ending in a point."""
        path = [V(p) for p in path]; rows = []; n = len(path)
        for i, p in enumerate(path):
            d = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized(); o = (p - centre); o.z *= 0.35; o = (o - d * o.dot(d)).normalized(); a = d.cross(o).normalized()
            w = width * (0.75, 1.0, 0.8, 0.5, 0.0)[round(i / (n - 1) * 4)]; t = thick * (0.7, 1, 0.9, 0.6, 0.0)[round(i / (n - 1) * 4)]
            rows.append([p - a * w, p + o * t, p + a * w, p - o * t * 0.6])
        s.grid(rows, lambda i, j: ((0.02, 0.5, 0.98, 0.5, 0.02)[j], i / (n - 1)), tile, True); s.soft.update(len(s.f) - (n - 1) * 4 + i * 4 + k for i in range(n - 1) for k in (1, 2)); s.cap(rows[0], 'hairdark')
    def build(s, mat=None):
        me = bpy.data.meshes.new(s.name); me.from_pydata(s.v, [], s.f); uv = me.uv_layers.new(name='UVMap'); sh = me.color_attributes.new('Shade', 'BYTE_COLOR', 'CORNER')
        bm_fix(me, s)
        uv, sh = me.uv_layers['UVMap'], me.color_attributes['Shade']
        for p in me.polygons:
            t = s.tile[p.index]; dark = p.normal.dot(SUN) < -0.12 or p.normal.z < -0.75
            for li, q in zip(p.loop_indices, uv_order(me, p, s)):
                if t: x, y, w, h = TILES[t]; uv.data[li].uv = ((x + 0.5 + min(1, max(0, q[0])) * (w - 1)) / SIZE[0], 1 - (y + 0.5 + min(1, max(0, q[1])) * (h - 1)) / SIZE[1])
                else: uv.data[li].uv = q
                sh.data[li].color_srgb = (0.74, 0.70, 0.90, 1) if dark and t else (0.86, 0.80, 0.97, 1) if p.index in s.soft else (1, 1, 1, 1)
        o = bpy.data.objects.new(s.name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat or DEFAULT[0]); g = o.vertex_groups.new(name=s.bone); g.add(range(len(me.vertices)), 1, 'REPLACE'); return o
def bm_fix(me, s):
    """Point every face outwards, one connected shell at a time, and remember which corner is which."""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if s.name not in ('eyes', 'mouth') else None; bm.to_mesh(me); bm.free()
def uv_order(me, p, s):
    want = dict(); [want.setdefault(v, q) for v, q in zip(s.f[p.index], s.uv[p.index])]; return [want[v] for v in p.vertices]

def face_switch(arm, prop, names, mp, cols, rows):
    """Adds a number to the rig (Object Properties > Custom Properties) that picks a drawing from a sheet."""
    arm[prop] = 0; arm.id_properties_ui(prop).update(min=0, max=len(names) - 1, description=', '.join(f'{i} {n}' for i, n in enumerate(names)))
    for axis, expr in ((0, f'fmod(floor(v), {cols}) / {cols}'), (1, f'-floor(v / {cols}) / {rows}')):
        d = mp.inputs['Location'].driver_add('default_value', axis).driver; v = d.variables.new(); v.name = 'v'; v.targets[0].id = arm; v.targets[0].data_path = f'["{prop}"]'; d.expression = expr; assert d.is_simple_expression
