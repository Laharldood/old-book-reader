"""Builds the rival in Blender: mesh parts, skeleton, pixel materials and a face you can switch with two numbers.
Run:  blender --background --python build_rival.py     (or with the bpy module: python build_rival.py)
Writes rival.blend and rival.glb next to this file. After editing rival.blend by hand, run export_game.py instead."""
import bpy, math, os, sys
from mathutils import Vector as V, bvhtree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import rival_textures as X
X.write(HERE)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; tau = math.tau
HZ = 1.36                                                   # height of the chin; head measures are relative to it

# ---------- materials: colour x painted shadow, no lighting ----------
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
BODY, _ = material('Rival colour', 'rival_color.png'); EYES, eye_map = material('Rival eyes', 'rival_eyes.png', 2, 4); MOUTH, mouth_map = material('Rival mouth', 'rival_mouths.png', 4, 4)

# ---------- mesh helpers ----------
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
    def lock(s, path, width, thick, tile='lock', centre=V((0, 0.02, HZ + 0.27))):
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
                if t: x, y, w, h = X.TILES[t]; uv.data[li].uv = ((x + 0.5 + min(1, max(0, q[0])) * (w - 1)) / 256, 1 - (y + 0.5 + min(1, max(0, q[1])) * (h - 1)) / 128)
                else: uv.data[li].uv = q
                sh.data[li].color_srgb = (0.74, 0.70, 0.90, 1) if dark and t else (0.86, 0.80, 0.97, 1) if p.index in s.soft else (1, 1, 1, 1)
        o = bpy.data.objects.new(s.name, me); scene.collection.objects.link(o); me.materials.append(mat or BODY); g = o.vertex_groups.new(name=s.bone); g.add(range(len(me.vertices)), 1, 'REPLACE'); return o
def bm_fix(me, s):
    """Point every face outwards, one connected shell at a time, and remember which corner is which."""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if s.name not in ('eyes', 'mouth') else None; bm.to_mesh(me); bm.free()
def uv_order(me, p, s):
    want = dict(); [want.setdefault(v, q) for v, q in zip(s.f[p.index], s.uv[p.index])]; return [want[v] for v in p.vertices]

P = {}; J = {}                                              # parts, and joints: bone -> (head, tail, parent)
def part(name, bone=None): P[name] = Part(name, bone or name); return P[name]
def bone(name, head, tail, parent=None): J[name] = (V(head), V(tail), parent)

bone('hips', (0, 0, 0.84), (0, 0, 0.94)); bone('torso', (0, 0, 0.94), (0, 0, 1.32), 'hips'); bone('head', (0, 0.01, 1.36), (0, 0.01, 1.86), 'torso')
# ---------- body ----------
q = part('hips'); q.loft([(0.92, 0.16, 0.13), (0.80, 0.175, 0.145), (0.72, 0.17, 0.14)], 'ink', 10, 'ink', 'ink')
q = part('torso'); q.loft([(1.35, 0.085, 0.08), (1.315, 0.155, 0.12), (1.24, 0.19, 0.145), (1.08, 0.195, 0.155), (0.92, 0.225, 0.18), (0.80, 0.25, 0.205), (0.765, 0.235, 0.19)], 'coat', 12, None, 'ink')
q.loft([(1.45, 0.15, 0.145, 0, 0.02), (1.44, 0.165, 0.16, 0, 0.02), (1.36, 0.16, 0.145, 0, 0.01), (1.29, 0.13, 0.10, 0, 0)], 'ink', 10); q.loft([(1.45, 0.15, 0.145, 0, 0.02), (1.36, 0.12, 0.11, 0, 0.02)], 'violet', 10)
q.loft([(1.42, 0.05, 0.05, 0, 0.02), (1.30, 0.055, 0.055, 0, 0.01)], 'skin', 8)
for s, S in ((-1, 'R'), (1, 'L')):
    x = 0.205 * s; bone('arm' + S, (x, 0, 1.27), (x, 0, 1.02), 'torso'); bone('fore' + S, (x, 0, 1.02), (x, 0, 0.77), 'arm' + S)
    q = part('arm' + S); q.loft([(1.325, 0.035, 0.04, x * 0.92, 0), (1.30, 0.075, 0.08, x * 0.97, 0), (1.22, 0.088, 0.09, x, 0), (1.03, 0.078, 0.082, x, 0), (0.99, 0.06, 0.06, x, 0)], 'pale', 8, 'pale', 'pale')
    q = part('fore' + S); q.loft([(1.055, 0.06, 0.06, x, 0), (1.02, 0.08, 0.085, x, 0), (0.88, 0.098, 0.102, x, 0), (0.81, 0.10, 0.104, x, 0), (0.795, 0.08, 0.084, x, 0)], 'sleeve', 8, 'pale', 'ink')
    q.loft([(0.81, 0.035, 0.045, x, 0), (0.76, 0.045, 0.055, x, -0.005), (0.70, 0.038, 0.05, x, -0.012), (0.675, 0.02, 0.03, x, -0.015)], 'skin', 6, 'skin', 'skin')
    x = 0.098 * s; bone('leg' + S, (x, 0, 0.78), (x, 0, 0.43), 'hips'); bone('shin' + S, (x, 0, 0.43), (x, 0, 0.05), 'leg' + S)
    q = part('leg' + S); q.loft([(0.80, 0.085, 0.09, x, 0), (0.60, 0.078, 0.082, x, 0), (0.44, 0.062, 0.066, x, 0), (0.40, 0.045, 0.05, x, 0)], 'leg', 8, 'ink', 'ink')
    q = part('shin' + S); q.loft([(0.46, 0.045, 0.05, x, 0), (0.42, 0.062, 0.066, x, 0), (0.24, 0.056, 0.06, x, 0.005)], 'leg', 8, 'ink', 'ink')
    q.loft([(0.27, 0.085, 0.085, x, 0.005), (0.25, 0.095, 0.095, x, 0.005), (0.15, 0.088, 0.105, x, -0.005), (0.11, 0.098, 0.15, x, -0.045), (0.05, 0.108, 0.168, x, -0.05), (0.0, 0.104, 0.162, x, -0.05)], 'boot', 8, 'ink', 'ink')

# ---------- head ----------
q = part('head'); q.loft([(HZ + z, w, d, 0, y) for z, w, d, y in ((0.50, 0.05, 0.05, 0.02), (0.46, 0.14, 0.14, 0.02), (0.38, 0.215, 0.205, 0.012), (0.28, 0.238, 0.222, 0.008), (0.19, 0.236, 0.212, 0.0), (0.12, 0.205, 0.182, -0.015), (0.055, 0.128, 0.122, -0.052), (0.012, 0.052, 0.05, -0.096), (0.0, 0.02, 0.02, -0.105))], 'skin', 14, 'skin', 'skin')
skull = bvhtree.BVHTree.FromPolygons(q.v, q.f)
def decal(name, x0, x1, z0, z1, nx, nz, cols, rows, mat):
    d = part(name, 'head'); g = []
    for j in range(nz + 1):
        r = []
        for i in range(nx + 1):
            x, z = x0 + (x1 - x0) * i / nx, HZ + z1 + (z0 - z1) * j / nz; hit = skull.ray_cast(V((x, -1, z)), V((0, 1, 0)))[0]; r.append(V((x, (hit.y if hit else -0.08) - 0.006, z)))
        g.append(r)
    d.grid(g, lambda i, j: (j / nx / cols, 1 - i / nz / rows), None, False); d.f = [f[::-1] for f in d.f]; d.uv = [u[::-1] for u in d.uv]; d.mat = mat
decal('eyes', -0.215, 0.215, 0.112, 0.327, 28, 14, 2, 4, EYES); decal('mouth', -0.095, 0.095, 0.03, 0.125, 10, 6, 4, 4, MOUTH)

# ---------- hair ----------
q = part('hair', 'head'); n = 16; rows = 6; pts = []
CX, CY, CZ, RX, RY, RZ = 0, 0.022, HZ + 0.27, 0.268, 0.262, 0.272
for i in range(rows + 1):
    r = []
    for j in range(n):
        a = tau * (j + 0.5) / n - math.pi; back = (1 - math.cos(a)) / 2; low = 0.40 - 0.12 * min(1, back * 2) - 0.22 * max(0, back * 2 - 1); z = 0.535 + (low - 0.535) * (i / rows) ** 1.25
        k = math.sqrt(max(0.02, 1 - ((HZ + z - CZ) / RZ) ** 2)) if HZ + z > CZ else 1 - 0.12 * (CZ - HZ - z) / 0.27; r.append(V((CX + RX * k * math.sin(a), CY - RY * k * math.cos(a), HZ + z)))
    pts.append(r)
q.grid(pts, lambda i, j: ((j + 0.5) / n, i / rows), 'cap', True); q.cap(pts[0], 'violet')
def on(x, z, off=0.018):
    k = max(0.0, 1 - (x / RX) ** 2 - ((HZ + z - CZ) / RZ) ** 2); return (x, CY - RY * math.sqrt(k) - off, HZ + z)
FR = lambda pts, w, t: q.lock([on(*p) for p in pts], w, t)
FR([(0.02, 0.52), (-0.05, 0.455), (-0.115, 0.385), (-0.165, 0.315), (-0.205, 0.235)], 0.062, 0.03)
FR([(0.05, 0.525), (0.015, 0.455), (-0.03, 0.38), (-0.075, 0.31), (-0.105, 0.235)], 0.06, 0.036)
FR([(0.075, 0.52), (0.06, 0.45), (0.035, 0.375), (0.005, 0.30), (-0.01, 0.205)], 0.056, 0.042)
FR([(0.10, 0.515), (0.115, 0.44), (0.11, 0.365), (0.09, 0.30), (0.075, 0.24)], 0.056, 0.034)
FR([(0.13, 0.50), (0.17, 0.43), (0.185, 0.355), (0.18, 0.285), (0.165, 0.22)], 0.05, 0.03)
q.lock([(-0.20, -0.10, HZ + 0.43), (-0.245, -0.125, HZ + 0.32), (-0.255, -0.13, HZ + 0.19), (-0.235, -0.135, HZ + 0.06), (-0.185, -0.15, HZ - 0.07)], 0.055, 0.03)
q.lock([(0.21, -0.09, HZ + 0.42), (0.25, -0.115, HZ + 0.31), (0.262, -0.12, HZ + 0.20), (0.25, -0.125, HZ + 0.10), (0.215, -0.14, HZ + 0.0)], 0.052, 0.03)
for a, l, w in ((-1.95, 0.24, 0.07), (-2.45, 0.30, 0.08), (-2.95, 0.26, 0.085), (2.85, 0.32, 0.085), (2.35, 0.27, 0.08), (1.9, 0.22, 0.07)):
    s, c = math.sin(a), -math.cos(a); q.lock([(s * r, 0.02 + c * r, HZ + z) for r, z in ((0.235, 0.24), (0.262, 0.17), (0.262, 0.17 - l * 0.35), (0.262, 0.17 - l * 0.7), (0.29, 0.17 - l))], w, 0.035)
q.lock([(0.0, 0.03, HZ + 0.52), (-0.025, 0.0, HZ + 0.575), (-0.07, -0.02, HZ + 0.615), (-0.12, -0.03, HZ + 0.62), (-0.165, -0.035, HZ + 0.59)], 0.022, 0.014, centre=V((-0.05, 0.4, HZ + 0.3)))
# one long side tail, five links so it can swing
T = [V((0.215, 0.135, HZ + 0.41)), V((0.31, 0.21, HZ + 0.44)), V((0.385, 0.235, HZ + 0.29)), V((0.405, 0.235, HZ + 0.10)), V((0.40, 0.225, HZ - 0.10)), V((0.375, 0.21, HZ - 0.32))]
R_ = [0.05, 0.10, 0.112, 0.098, 0.07, 0.0]
for k in range(5):
    bone(f'tail{k + 1}', T[k], T[k + 1], f'tail{k}' if k else 'head'); q = part(f'tail{k + 1}'); a, b = T[k], T[k + 1]
    q.tube([a - (b - a) * 0.08, a.lerp(b, 0.45), b + (b - a) * (0.16 if k < 4 else 0)], [(R_[k], R_[k] * 0.7), ((R_[k] + R_[k + 1]) / 2 * 1.08,) * 2, (R_[k + 1] * 0.82 + (0 if k < 4 else 0.004), R_[k + 1] * 0.6 + (0 if k < 4 else 0.004))], 'tail', 6, ('hairdark', 'hairdark'), V((0, 1, 0)) if k else V((0, 0, 1)))
# ---------- headphones with little horns ----------
q = part('phones', 'head')
q.tube([(0.285 * math.cos(a), 0.03, HZ + 0.25 + 0.315 * math.sin(a)) for a in [math.pi * k / 10 for k in range(11)]], [(0.034, 0.016)] * 11, 'pale', 4, None, V((0, 1, 0)), 0.5)
for s in (-1, 1):
    r = q.tube([(0.245 * s, 0.02, HZ + 0.235), (0.30 * s, 0.02, HZ + 0.235), (0.325 * s, 0.02, HZ + 0.235)], [0.10, 0.10, 0.078], 'ink', 8, None, V((0, 0, 1)), 0.5); q.cap(r[-1], 'cup', spread=0.5)
    r = q.tube([(0.285 * s, 0.03, HZ + 0.36), (0.315 * s, 0.03, HZ + 0.46), (0.365 * s, 0.025, HZ + 0.60)], [0.03, 0.045, 0.095], 'horn', 4, None, V((0, 1, 0)), 0.5); r2 = [[p.copy() for p in r[-1]], [p.lerp(sum(r[-1], V()) / 4, 0.25) for p in r[-1]], [sum(r[1], V()) / 4 + V((0.015 * s, 0, 0.03))] * 4]
    q.grid(r2, lambda i, j: (0.5, 0.5), 'violet', True)
# ---------- loudhailer, held in the right hand. Its own part so the game can swap it ----------
bone('horn', (-0.205, -0.012, 0.72), (-0.205, -0.25, 0.72), 'foreR'); q = part('horn'); hx, hz = -0.205, 0.70
Y = lambda ys, rs, tile, n=10, ends=None: q.tube([(hx, y - 0.02, hz - 0.17) for y in ys], rs, tile, n, ends, V((0, 0, 1)))
Y([0.17, 0.15, -0.02, -0.03], [0.07, 0.085, 0.085, 0.07], 'ink', 8, ('violet', 'ink')); r = Y([-0.42, -0.36, -0.25, -0.12, -0.02], [0.225, 0.185, 0.12, 0.085, 0.075], 'horn')
Y([-0.42, -0.30, -0.12], [0.21, 0.13, 0.05], 'violet', 10); Y([-0.14, -0.27, -0.30], [0.055, 0.055, 0.03], 'ink', 8, ('ink', 'ink')); q.tube([(hx, 0.045, hz - 0.12), (hx, 0.03, hz + 0.08)], [0.032, 0.035], 'ink', 6, ('ink', 'ink'))

# ---------- skeleton ----------
arm = bpy.data.objects.new('Rival rig', bpy.data.armatures.new('Rival rig')); scene.collection.objects.link(arm); bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
for k, (h, t, p) in J.items(): b = arm.data.edit_bones.new(k); b.head, b.tail = h, t; b.parent = arm.data.edit_bones[p] if p else None
bpy.ops.object.mode_set(mode='OBJECT'); arm.show_in_front = True; arm.data.display_type = 'STICK'
objs = {}
for k, q in P.items(): o = objs[k] = q.build(getattr(q, 'mat', None)); o.parent = arm; m = o.modifiers.new('Rig', 'ARMATURE'); m.object = arm; o['bone'] = q.bone

# ---------- face switches: select the rig, then Object Properties > Custom Properties ----------
for prop, names, mp, cols, rows in (('Eyes', X.EYES, eye_map, 2, 4), ('Mouth', X.MOUTHS, mouth_map, 4, 4)):
    arm[prop] = 0; arm.id_properties_ui(prop).update(min=0, max=len(names) - 1, description=', '.join(f'{i} {n}' for i, n in enumerate(names)))
    for axis, expr in ((0, f'fmod(floor(v), {cols}) / {cols}'), (1, f'-floor(v / {cols}) / {rows}')):
        d = mp.inputs['Location'].driver_add('default_value', axis).driver; v = d.variables.new(); v.name = 'v'; v.targets[0].id = arm; v.targets[0].data_path = f'["{prop}"]'; d.expression = expr; assert d.is_simple_expression
scene.view_settings.view_transform = 'Standard'; w = bpy.data.worlds.new('Night'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.012, 0.025, 0.63, 1)
for sc in bpy.data.screens:                                 # open with textures showing
    for a in sc.areas:
        if a.type == 'VIEW_3D': a.spaces.active.shading.type = 'MATERIAL'
print('screens', len(bpy.data.screens), 'triangles', sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), 'parts', len(objs), 'bones', len(J))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'rival.blend'), compress=True)
