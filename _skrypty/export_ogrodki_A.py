"""Ogrodki budynku A (= blok I) z makieta_bloki_I-IV_v2.blend -> assets/ogrodki_A.glb dla strony sprzedazowej.
Zostaja: ogrodzenie panelowe, tarasy, trawniki, opaski, chodniki (przyciete do prostokata wokol bloku I)
oraz drzwi tarasowe dodane w bloku I (plan/drzwi_taras_I.py) - estate.glb ich nie ma.
Uzycie: blender -b makieta_bloki_I-IV_v2.blend --python export_ogrodki_A.py -- out.glb"""
import bpy, bmesh, sys
from mathutils import Vector
out = sys.argv[sys.argv.index('--') + 1]
KOL = ['PLAN_Ogrodzenia', 'PLAN_Tarasy', 'PLAN_Trawniki', 'PLAN_Opaski', 'PLAN_Chodniki', 'PLAN_Inne_utwardzone']
X0, X1, Y0, Y1 = -19.5, 16.4, -103.4, -34.9     # plot szczytowy od polnocy stoi na Y -35,08 - musi sie miescic
zostaw = set()
for cn in KOL:
    c = bpy.data.collections.get(cn)
    if not c: print('brak', cn); continue
    for o in c.objects:
        if o.type == 'MESH' and o.visible_get(): zostaw.add(o.name)
DRZWI = (7.25, 7.45, -76.10, -74.10, 0.05, 2.6)   # rama + szyba drzwi tarasowych (CEL_SR = -75,13 w drzwi_taras_I.py)
for zr, nm in (('Mesh_5', 'Drzwi_taras_A_rama'), ('Mesh_10', 'Drzwi_taras_A_szyba')):
    src = bpy.data.objects[zr]; me = src.data.copy(); me.transform(src.matrix_world)
    bm = bmesh.new(); bm.from_mesh(me)
    x0, x1, y0, y1, z0, z1 = DRZWI
    zle = [f for f in bm.faces if not all(x0 < v.co.x < x1 and y0 < v.co.y < y1 and z0 < v.co.z < z1 for v in f.verts)]
    bmesh.ops.delete(bm, geom=zle, context='FACES'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(nm, me); bpy.context.scene.collection.objects.link(o); zostaw.add(nm)
    print(nm, len(me.polygons), 'scian')
for o in list(bpy.data.objects):
    if o.name not in zostaw: bpy.data.objects.remove(o, do_unlink=True)
root = bpy.data.objects.new('Ogrodki_A', None); bpy.context.scene.collection.objects.link(root)
for nm in sorted(zostaw):
    o = bpy.data.objects[nm]
    if o.data.users > 1: o.data = o.data.copy()
    if not nm.startswith('Drzwi'): o.data.transform(o.matrix_world)
    o.matrix_world.identity()
    bm = bmesh.new(); bm.from_mesh(o.data)
    for co, no in (((X0, 0, 0), (-1, 0, 0)), ((X1, 0, 0), (1, 0, 0)), ((0, Y0, 0), (0, -1, 0)), ((0, Y1, 0), (0, 1, 0))):
        g = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=g, plane_co=Vector(co), plane_no=Vector(no), clear_outer=True)
    bm.to_mesh(o.data); bm.free()
    if len(o.data.polygons) == 0: bpy.data.objects.remove(o, do_unlink=True); continue
    o.parent = root; print(nm, len(o.data.polygons))
for im in bpy.data.images:
    if im.size[0] > 1024 or im.size[1] > 1024:
        s = 1024 / max(im.size); im.scale(max(1, int(im.size[0] * s)), max(1, int(im.size[1] * s)))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_visible=True, export_apply=True,
    export_image_format='JPEG', export_jpeg_quality=82, export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6, export_cameras=False, export_lights=False, export_yup=True)
print('EXPORTED', out)
