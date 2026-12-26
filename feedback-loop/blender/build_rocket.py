"""Builds the rocket in Blender: low-poly parts, pixel materials and a face you can switch with two numbers.
Run:  blender --background --python build_rocket.py     (or with the bpy module: python build_rocket.py)
Writes rocket.blend. It stands nose up; its belly faces the front view. After editing rocket.blend by hand, run export_game.py."""
import bpy, math, os, sys
from mathutils import Vector as V, bvhtree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import rocket_textures as X, kit as K
from kit import Part, material
X.write(HERE)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; tau = math.tau; K.TILES.update(X.TILES); K.SIZE[:] = 256, 128
K.SUN = V((-0.4, 0.8, 0.45)).normalized()                   # in flight the back is up, so the light comes from there
BODY, _ = material('Rocket colour', 'rocket_color.png'); EYES, eye_map = material('Rocket eyes', 'rocket_eyes.png', 4, 2); MOUTH, mouth_map = material('Rocket mouth', 'rocket_mouths.png', 2, 4); FLAME, flame_map = material('Rocket flame', 'rocket_flame.png', 4, 1)
K.DEFAULT[0] = BODY
P = {}; J = {'body': (V((0, 0, 0)), V((0, 0, 0.2)), None), 'warhead': (V((0, 0, 0.18)), V((0, 0, 0.6)), 'body'), 'flame': (V((0, 0, -0.5)), V((0, 0, -0.8)), 'body')}
def part(name, bone=None): P[name] = Part(name, bone or name); return P[name]

# ---------- body, nozzle, fins ----------
q = part('body'); q.loft([(0.22, 0.165, 0.165), (0.05, 0.175, 0.175), (-0.22, 0.165, 0.165), (-0.42, 0.125, 0.125)], 'shell', 12, 'ink', 'ink')
q.loft([(-0.40, 0.09, 0.09), (-0.45, 0.115, 0.115), (-0.55, 0.165, 0.165)], 'nozzle', 10); q.loft([(-0.46, 0.09, 0.09), (-0.55, 0.15, 0.15)], 'glow', 10, 'glow')
for k in range(4):                                          # an X, so no fin hides the face
    a = tau * (k + 0.5) / 4; o, t = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0)); rows = []
    for r, lead, trail, thick in ((0.13, -0.02, -0.40, 0.030), (0.30, -0.17, -0.50, 0.026), (0.47, -0.36, -0.62, 0.016)):
        m = lead * 0.45 + trail * 0.55; rows.append([o * r + V((0, 0, lead)), o * r + t * thick + V((0, 0, m)), o * r + V((0, 0, trail)), o * r - t * thick + V((0, 0, m))])
    q.grid(rows, lambda i, j: ((0, 0.5, 1, 0.5, 0)[j], i / 2), 'fin', True); q.cap(rows[-1], 'ink')
# ---------- warhead ----------
q = part('warhead'); PROFILE = [(0.765, 0.02), (0.75, 0.045), (0.728, 0.072), (0.675, 0.158), (0.585, 0.222), (0.47, 0.262), (0.34, 0.275), (0.24, 0.25), (0.19, 0.17)]
q.loft([(z, r, r) for z, r in PROFILE[2:]], 'nose', 12, None, 'reddark'); q.loft([(z, r, r) for z, r in PROFILE[:3]], 'white', 12, 'white')
skin = bvhtree.BVHTree.FromPolygons(q.v, q.f)
def decal(name, patches, nx, nz, cols, rows_, mat):
    """patches: (angle of the left edge, angle of the right edge, z at the bottom, z at the top, turned). Angle 0 is the belly, half a turn is the back."""
    d = part(name, 'warhead')
    for a0, a1, z0, z1, turned in patches:
        g = []
        for j in range(nz + 1):
            r = []
            for i in range(nx + 1):
                u, v = i / nx, j / nz                       # u runs right and v down in the drawing
                a, z = (a0 + (a1 - a0) * v, z0 + (z1 - z0) * u) if turned else (a0 + (a1 - a0) * u, z1 + (z0 - z1) * v)
                o = V((math.sin(a), -math.cos(a), 0)); hit, nrm = skin.ray_cast(o + V((0, 0, z)), -o)[:2]; r.append(hit + (nrm if nrm.dot(o) > 0 else -nrm) * 0.007)
            g.append(r)
        d.grid(g, lambda i, j: (j / nx / cols, 1 - i / nz / rows_), None, False)
    d.mat = mat
R = math.radians
decal('eyes', [(R(166), R(93), 0.40, 0.712, True), (R(-166), R(-93), 0.40, 0.712, True)], 12, 12, 4, 2, EYES)
decal('mouth', [(R(-91), R(91), 0.35, 0.715, False)], 30, 12, 2, 4, MOUTH)
# ---------- flame: a hollow tongue, four frames ----------
q = part('flame'); n = 6; F = [(-0.52, 0.12), (-0.62, 0.15), (-0.86, 0.105), (-1.20, 0.02)]
for turn in (0, 1):
    pts = [[V((r * (0.55 if turn else 1) * math.sin(tau * (j + turn / 2) / n), r * (0.55 if turn else 1) * math.cos(tau * (j + turn / 2) / n), z * (1.0 if not turn else 0.93) - (0 if not turn else 0.036))) for j in range(n)] for z, r in F]
    q.grid(pts, lambda i, j: (j / n / 4, 1 - (F[0][0] - F[i][0]) / (F[0][0] - F[-1][0])), None, True)
q.mat = FLAME

# ---------- skeleton, face switches, save ----------
arm = bpy.data.objects.new('Rocket rig', bpy.data.armatures.new('Rocket rig')); scene.collection.objects.link(arm); bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
for k, (h, t, p) in J.items(): b = arm.data.edit_bones.new(k); b.head, b.tail = h, t; b.parent = arm.data.edit_bones[p] if p else None
bpy.ops.object.mode_set(mode='OBJECT'); arm.show_in_front = True; arm.data.display_type = 'STICK'
for k, q in P.items(): o = q.build(getattr(q, 'mat', None)); o.parent = arm; m = o.modifiers.new('Rig', 'ARMATURE'); m.object = arm; o['bone'] = q.bone
K.face_switch(arm, 'Eyes', X.EYES, eye_map, 4, 2); K.face_switch(arm, 'Mouth', X.MOUTHS, mouth_map, 2, 4); K.face_switch(arm, 'Flame', ['1', '2', '3', '4'], flame_map, 4, 1)
scene.view_settings.view_transform = 'Standard'; w = bpy.data.worlds.new('Night'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.012, 0.025, 0.63, 1)
for sc in bpy.data.screens:                                 # open with textures showing
    for a in sc.areas:
        if a.type == 'VIEW_3D': a.spaces.active.shading.type = 'MATERIAL'
print('triangles', sum(len(p.vertices) - 2 for o in arm.children for p in o.data.polygons), 'parts', len(P))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'rocket.blend'), compress=True)
