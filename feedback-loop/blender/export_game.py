"""Turns a character or rocket .blend into files the games can use. Run after editing a model by hand:
blender --background rival.blend --python export_game.py       (same for rocket.blend)
Writes ../rival.js for the browser game (plain data, no loader) and rival.glb for Unity, Godot and others."""
import bpy, os, sys, json, base64, array
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
if not bpy.data.filepath: bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, sys.argv[1]))
NAME = os.path.splitext(os.path.basename(bpy.data.filepath))[0]
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); b64 = lambda a: base64.b64encode(a.tobytes()).decode()
game = lambda v: (-v[0], v[2], v[1])                         # Blender faces -Y with Z up; the game faces -Z with Y up
bones = {b.name: {'at': [round(c, 4) for c in game(b.head_local)], 'parent': b.parent.name if b.parent else None} for b in rig.data.bones}
def texture(img):
    """Pixels as palette numbers, bottom row first, 255 = see-through."""
    w, h = img.size; px = array.array('f', [0]) * (w * h * 4); img.pixels.foreach_get(px); pal, idx = {}, array.array('B')
    for k in range(w * h):
        if px[k * 4 + 3] < 0.5: idx.append(255); continue
        idx.append(pal.setdefault(tuple(round(c * 255) for c in px[k * 4:k * 4 + 3]), len(pal)))
    assert len(pal) < 255; return {'w': w, 'h': h, 'pal': [c for p in pal for c in p], 'px': b64(idx)}
parts, images = {}, {}
for o in rig.children:
    if o.type != 'MESH': continue
    me = o.data; me.calc_loop_triangles(); uv = me.uv_layers['UVMap'].data; sh = me.color_attributes['Shade'].data; bone = o.vertex_groups[0].name; o0 = rig.data.bones[bone].head_local
    P, U, C = array.array('h'), array.array('H'), array.array('B')
    for t in me.loop_triangles:
        for li in t.loops:
            P.extend(round(c * 8192) for c in game(me.vertices[me.loops[li].vertex_index].co - o0)); U.extend(round(min(1, max(0, c)) * 65535) for c in uv[li].uv); C.extend(round(c * 255) for c in sh[li].color[:3])
    img = next(n.image for n in me.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE'); images[img.name.split('.')[0]] = img
    parts[o.name] = {'bone': bone, 'tex': img.name.split('.')[0], 'p': b64(P), 'u': b64(U), 'c': b64(C)}
out = os.path.join(HERE, '..', NAME + '.js')
with open(out, 'w') as f: f.write('// Made by blender/export_game.py from ' + NAME + '.blend. Do not edit by hand.\nself.' + NAME.upper() + ' = ' + json.dumps({'bones': bones, 'parts': parts, 'tex': {n: texture(i) for n, i in images.items()}}, separators=(',', ':')) + ';\n')
bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, NAME + '.glb'), export_vertex_color='NAME', export_vertex_color_name='Shade')
print(NAME + '.js', os.path.getsize(out) // 1024, 'KB, .glb', os.path.getsize(os.path.join(HERE, NAME + '.glb')) // 1024, 'KB')
