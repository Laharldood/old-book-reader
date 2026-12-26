"""Builds the player's loudhailer, right hand and sleeve in Blender, with a little screen you can switch with a number.
Run:  blender --background --python build_hailer.py     (or with the bpy module: python build_hailer.py)
Writes hailer.blend. The bell points to the front view. After editing hailer.blend by hand, run export_game.py."""
import bpy, math, os, sys
from mathutils import Vector as V
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import hailer_textures as X, kit as K
from kit import Part, material
X.write(HERE)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; tau = math.tau; K.TILES.update(X.TILES); K.SIZE[:] = 256, 128
K.SUN = V((0.45, 0.5, 0.8)).normalized()                    # lit for the player, who looks from behind and above
BODY, _ = material('Hailer colour', 'hailer_color.png'); SCREEN, screen_map = material('Hailer screen', 'hailer_screens.png', 4, 2); K.DEFAULT[0] = BODY
P = {}; J = {'grip': (V((0, 0.12, -0.1)), V((0, 0.12, 0.1)), None), 'bell': (V((0, 0.0, 0)), V((0, -0.3, 0)), 'grip')}
def part(name, bone=None): P[name] = Part(name, bone or name); return P[name]
UP = V((0, 0, 1))

# ---------- bell ----------
q = part('bell'); along = lambda ys, rs, tile, n=12, ends=None: q.tube([(0, y, 0) for y in ys], rs, tile, n, ends, UP, 0.5)
along([-0.43, -0.415, -0.36, -0.26, -0.13, 0.0], [0.262, 0.262, 0.195, 0.138, 0.105, 0.095], 'bell')
along([-0.43, -0.34, -0.22, -0.08], [0.246, 0.165, 0.11, 0.05], 'inner'); along([-0.10, -0.25, -0.285], [0.062, 0.062, 0.035], 'ink', 8, ('ink', 'cyan'))
rows = [[V((r * math.sin(tau * (j + 0.5) / 12), -0.43, r * math.cos(tau * (j + 0.5) / 12))) for j in range(12)] for r in (0.262, 0.246)]; q.grid(rows, lambda i, j: (0.5, 0.5), 'pale', True)
# ---------- body, screen, grip ----------
q = part('grip'); along([-0.02, 0.0, 0.24, 0.28], [0.095, 0.118, 0.128, 0.105], 'body', 8, ('ink', 'ink'))
q.loft([(0.15, 0.022, 0.09, 0, 0.12), (0.115, 0.034, 0.11, 0, 0.12)], 'cyan', 6, 'cyan')                                      # sight rail
q.tube([(0, 0.09, -0.08), (0, 0.13, -0.27), (0, 0.155, -0.44), (0, 0.158, -0.465)], [0.05, 0.046, 0.05, 0.062], 'grip', 6, ('ink', 'cyan'))
q = part('screen', 'grip'); q.mat = SCREEN; g = [[V((x, 0.287, z)) for x in (0.064, 0.0, -0.064)] for z in (0.064, 0.0, -0.064)]; q.grid(g, lambda i, j: (j / 2 / 4, 1 - i / 2 / 2), None, False)
# ---------- right hand round the grip, and the sleeve ----------
q = part('hand', 'grip')
q.tube([(-0.050, 0.150, -0.135), (-0.066, 0.165, -0.19), (-0.066, 0.185, -0.30), (-0.056, 0.215, -0.385)], [(0.030, 0.060), (0.048, 0.090), (0.050, 0.092), (0.046, 0.066)], 'glove', 6, ('navy', 'navy'), V((0, 1, 0)), 0.5)
for k in range(4):
    z, r = -0.165 - k * 0.062, 0.033 - k * 0.002; tip = (0.05, -0.02, z + 0.012) if k == 0 else (0.052, 0.155, z)                # the first finger rests on the trigger
    q.tube([(-0.080, 0.125, z), (-0.052, 0.055, z), (0.018, 0.028 if k else 0.022, z), (0.060, 0.080 if k else 0.012, z), tip][: 5 if k else 4], [r, r, r, r, r * 0.8][: 5 if k else 4], 'finger', 5, ('navy', 'pale'), UP)
q.tube([(-0.050, 0.235, -0.27), (0.004, 0.232, -0.215), (0.052, 0.205, -0.175), (0.070, 0.150, -0.160)], [0.036, 0.037, 0.034, 0.024], 'finger', 5, ('navy', 'pale'), UP)
q.tube([(-0.056, 0.200, -0.350), (-0.064, 0.300, -0.420)], [0.055, 0.060], 'navy', 6, ('navy', 'navy'), UP)
q.tube([(-0.062, 0.275, -0.400), (-0.066, 0.330, -0.440), (-0.074, 0.470, -0.545), (-0.092, 0.800, -0.800)], [0.095, 0.108, 0.120, 0.150], 'sleeve', 8, ('ink', 'ink'), UP)

# ---------- skeleton, screen switch, save ----------
arm = bpy.data.objects.new('Hailer rig', bpy.data.armatures.new('Hailer rig')); scene.collection.objects.link(arm); bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
for k, (h, t, p) in J.items(): b = arm.data.edit_bones.new(k); b.head, b.tail = h, t; b.parent = arm.data.edit_bones[p] if p else None
bpy.ops.object.mode_set(mode='OBJECT'); arm.show_in_front = True; arm.data.display_type = 'STICK'
for k, q in P.items(): o = q.build(getattr(q, 'mat', None)); o.parent = arm; m = o.modifiers.new('Rig', 'ARMATURE'); m.object = arm; o['bone'] = q.bone
K.face_switch(arm, 'Screen', X.SCREENS, screen_map, 4, 2)
scene.view_settings.view_transform = 'Standard'; w = bpy.data.worlds.new('Night'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.012, 0.025, 0.63, 1)
for sc in bpy.data.screens:                                 # open with textures showing
    for a in sc.areas:
        if a.type == 'VIEW_3D': a.spaces.active.shading.type = 'MATERIAL'
print('triangles', sum(len(p.vertices) - 2 for o in arm.children for p in o.data.polygons), 'parts', len(P))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'hailer.blend'), compress=True)
