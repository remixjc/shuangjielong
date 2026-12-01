"""Build the editable fighter rig and web asset from the game's model and pose source."""
import json
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

source, blend_path, glb_path = (Path(path).resolve() for path in sys.argv[sys.argv.index("--") + 1:])
data = json.loads(source.read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = data["fps"]
scene.frame_start = 0

# Three.js coordinates (right, up, front) to Blender (right, front is -Y, up).
to_blender = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
armature = bpy.data.armatures.new("Neon Breaker Skeleton")
rig = bpy.data.objects.new("Hero Rig", armature)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
for joint in data["bones"]:
    bone = armature.edit_bones.new(joint["name"])
    bone.head = to_blender @ Vector(joint["position"])
    bone.tail = bone.head + Vector((0, 0, .16))
    if "parent" in joint:
        bone.parent = armature.edit_bones[joint["parent"]]
bpy.ops.object.mode_set(mode="OBJECT")
rig.show_in_front = True
armature.display_type = "OCTAHEDRAL"

materials = {}
for entry in data["materials"]:
    name, color = entry["name"], (*entry["color"], 1)
    material = bpy.data.materials.new(name)
    material.diffuse_color = color
    material.use_backface_culling = True
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = .46 if name in {"Brass", "HairSheen"} else .84
    shader.inputs["Metallic"].default_value = .28 if name == "Brass" else 0
    materials[name] = material

# Keep the web mesh to one primitive per material across the whole character.
positions, normals, faces, slots, weights = [], [], [], [], []
joints = {joint["name"]: joint for joint in data["bones"]}
material_slots = {name: i for i, name in enumerate(materials)}
def weight_at(bone, material, y):
    for side in ("_L", "_R"):
        for surface, upper, lower, reach in (
            ("Skin", "UpperArm", "Forearm", .055),
            ("Trousers", "Thigh", "Shin", .075)
        ):
            top, bottom = upper + side, lower + side
            if material == surface and bone in (top, bottom):
                hinge = joints[bottom]["position"][1]
                t = min(1, max(0, .5 + (y - hinge) / (2 * reach)))
                return ((top, t), (bottom, 1 - t))
    return ((bone, 1),)

for part in data["meshes"]:
    matrix = Matrix([part["matrix"][i::4] for i in range(4)])
    normal_matrix = (to_blender @ matrix).to_3x3().inverted().transposed()
    offset = len(positions)
    inside_out = part["material"] == "Outline"
    for i in range(0, len(part["positions"]), 3):
        point = matrix @ Vector(part["positions"][i:i + 3])
        positions.append(to_blender @ point)
        normal = (normal_matrix @ Vector(part["normals"][i:i + 3])).normalized()
        normals.append(-normal if inside_out else normal)
        weights.append(weight_at(part["bone"], part["material"], point.y))
    for i in range(0, len(part["triangles"]), 3):
        triangle = tuple(offset + n for n in part["triangles"][i:i + 3])
        faces.append(triangle[::-1] if inside_out else triangle)
        slots.append(material_slots[part["material"]])

mesh = bpy.data.meshes.new("Jade fighter mesh")
mesh.from_pydata(positions, [], faces)
for material in materials.values():
    mesh.materials.append(material)
mesh.polygons.foreach_set("material_index", slots)
mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
mesh.normals_split_custom_set_from_vertices(normals)

body = bpy.data.objects.new("Jade fighter", mesh)
scene.collection.objects.link(body)
groups = {name: body.vertex_groups.new(name=name) for name in joints}
for i, influences in enumerate(weights):
    for name, weight in influences:
        if weight > 0:
            groups[name].add([i], weight, "REPLACE")
modifier = body.modifiers.new("Hero skin", "ARMATURE")
modifier.object = rig

animation = rig.animation_data_create()
bones = [rig.pose.bones[joint["name"]] for joint in data["bones"]]
for bone in bones:
    bone.rotation_mode = "QUATERNION"
    bone.matrix_basis.identity()

for clip in data["clips"]:
    action = bpy.data.actions.new(clip["name"])
    action.use_fake_user = True
    slot = action.slots.new("OBJECT", rig.name)
    layer = action.layers.new("Character motion")
    channelbag = layer.strips.new(type="KEYFRAME").channelbag(slot, ensure=True)
    for i, bone in enumerate(bones):
        rest = bone.bone.matrix_local
        parent = bone.parent
        local_rest = parent.bone.matrix_local.inverted() @ rest if parent else to_blender.inverted() @ rest
        positions = []
        rotations = []
        previous = None
        for pose in clip["poses"]:
            frame = pose[i]
            x, y, z, w = frame["rotation"]
            delta = local_rest.inverted() @ Matrix.LocRotScale(
                Vector(frame["position"]), Quaternion((w, x, y, z)), None
            )
            pos, quat, _ = delta.decompose()
            if previous:
                quat.make_compatible(previous)
            previous = quat
            positions.append(pos)
            rotations.append(quat)
        for property_name, values in (("location", positions), ("rotation_quaternion", rotations)):
            if property_name == "location" and max(v.length for v in values) < .00001:
                continue
            for axis in range(len(values[0])):
                curve = channelbag.fcurves.new(bone.path_from_id(property_name), index=axis)
                curve.keyframe_points.add(len(values))
                curve.keyframe_points.foreach_set(
                    "co", [coordinate for j, value in enumerate(values) for coordinate in (j, value[axis])]
                )
                for key in curve.keyframe_points:
                    key.interpolation = "LINEAR"
                curve.update()

    track = animation.nla_tracks.new()
    track.name = clip["name"]
    strip = track.strips.new(clip["name"], 0, action)
    strip.action_slot = slot
    track.mute = True

scene.frame_end = max(len(clip["poses"]) - 1 for clip in data["clips"])
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.shading.color_type = "MATERIAL"
            space.overlay.show_overlays = False
            space.region_3d.view_location = (0, 0, 1.5)
            space.region_3d.view_distance = 5.8

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(blend_path), compress=True)
bpy.ops.export_scene.gltf(
    filepath=str(glb_path), export_format="GLB",
    export_animation_mode="NLA_TRACKS", export_force_sampling=False,
    export_frame_range=False, export_yup=True, export_extras=False
)
