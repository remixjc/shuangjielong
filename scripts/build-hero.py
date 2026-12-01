"""Build the editable fighter rig and web asset from the game's model and pose source."""
import json
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from fit_character import fit_character
from hero_design import model_hero
from rival_design import STYLES, model_rivals

source, blend_path, glb_path, asset_directory = (Path(path).resolve() for path in sys.argv[sys.argv.index("--") + 1:])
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

fit_character(asset_directory, rig)
model_hero(rig)
model_rivals(rig)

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
bpy.ops.export_scene.gltf(
    filepath=str(glb_path), export_format="GLB",
    export_animation_mode="NLA_TRACKS", export_force_sampling=False,
    export_frame_range=False, export_yup=True, export_extras=True, export_tangents=True,
    export_all_vertex_colors=False
)

for style in STYLES.values():
    bpy.context.view_layer.layer_collection.children[style["name"]].hide_viewport = True
rig.select_set(False)
portrait = animation.nla_tracks["intro_right"].strips[0]
animation.action = portrait.action
animation.action_slot = portrait.action_slot
scene.frame_set(62)

for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.shading.color_type = "MATERIAL"
            space.shading.show_cavity = True
            space.overlay.show_overlays = False
            space.region_3d.view_location = (0, 0, 1.46)
            space.region_3d.view_rotation = Vector((0.70, -5.50, 0.78)).to_track_quat("Z", "Y")
            space.region_3d.view_perspective = "ORTHO"
            space.region_3d.view_distance = 5.1

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(blend_path), compress=True)
