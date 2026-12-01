"""Fit licensed, UV-mapped human and garment surfaces to the game's existing rig."""
import math
from collections import defaultdict

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector

ASSETS = {
    "base_body.glb": {"Body", "Eyebrows", "Eyelashes", "Eyes"},
    "clothing_jacket.glb": {"Cloth_jacket"},
    "clothing_tshirt.glb": {"Cloth_tshirt"},
    "clothing_jeans.glb": {"Cloth_jeans"},
    "clothing_boots.glb": {"Cloth_boots"},
    "hair_ponytail01.glb": {"Hair_ponytail01"},
    "hair_short04.glb": {"Hair_short04"},
}
STATURE = 1.76
FACE = {
    "face_nose_width_decr": .26, "face_nose_length_decr": .1,
    "face_nose_height_decr": .15, "face_jaw_width_decr": .32,
    "face_chin_incr": .13, "face_cheekbones_incr": .18,
    "face_eye_size_incr": .48, "face_lips_incr": .23,
    "face_mouth_width_incr": .18, "face_forehead_incr": .22,
}
SHAPES = {
    "gender_male": 1, "muscle_max": .19, "corr_gender_male__muscle_max": .19,
    "weight_min": .10, "corr_gender_male__weight_min": .10,
    **FACE,
}

MATERIALS = {
    "Skin": ("Skin", (.81, .49, .34), .63, 0),
    "Iris": ("Iris", (.27, .14, .085), .29, 0),
    "Eye": ("Sclera", (.73, .69, .65), .43, 0),
    "Eyebrow": ("Eyebrow", (.08, .065, .057), .79, 0),
    "Eyelash": ("Eyelash", (.067, .055, .047), .68, 0),
    "Cloth_jacket": ("Jacket", (.066, .205, .18), .71, 0),
    "Cloth_tshirt": ("FittedShirt", (.067, .19, .157), .86, 0),
    "Cloth_jeans": ("Trousers", (.061, .075, .079), .86, 0),
    "Cloth_boots": ("Boots", (.086, .072, .062), .68, 0),
    "Hair_ponytail01": ("HairTied", (.079, .067, .06), .56, 0),
    "Hair_short04": ("HairShort", (.073, .062, .053), .58, 0),
}

def import_parts(asset_directory):
    parts, temporary = [], []
    for filename, names in ASSETS.items():
        existing = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(asset_directory / filename))
        imported = set(bpy.data.objects) - existing
        rig = next(obj for obj in imported if obj.type == "ARMATURE")
        curl_fingers(rig)
        for obj in sorted(imported, key=lambda item: item.name):
            if obj.type != "MESH" or obj.name not in names:
                temporary.append(obj)
                continue
            keys = obj.data.shape_keys
            if keys:
                for name, amount in SHAPES.items():
                    if name in keys.key_blocks:
                        keys.key_blocks[name].value = amount
            parts.append((obj, rig))
    return parts, temporary

def curl_fingers(rig):
    # Form a relaxed closed fist before remapping the source hand to a forearm.
    for side in ("l", "r"):
        bones = rig.pose.bones
        hand = bones[f"hand_{side}"]
        index = bones[f"index_01_{side}"]
        pinky = bones[f"pinky_01_{side}"]
        across = (index.head - pinky.head).normalized()
        direction = (bones[f"middle_01_{side}"].head - hand.head).normalized()
        # Palm flexes toward the thumb side of the hand's existing bent fingertips.
        bend = direction.cross(across).normalized()
        if side == "r":
            bend.negate()
        reference = (bones[f"middle_03_{side}"].tail - bones[f"middle_01_{side}"].head).normalized()
        if bend.dot(reference) < 0:
            bend.negate()
        axis = direction.cross(bend).normalized()
        for digit in ("index", "middle", "ring", "pinky"):
            for i, angle in enumerate((1.12, 1.05, .61), 1):
                bone = bones[f"{digit}_{i:02}_{side}"]
                local_axis = bone.bone.matrix_local.to_3x3().inverted() @ axis
                bone.rotation_mode = "QUATERNION"
                bone.rotation_quaternion = Quaternion(local_axis, angle)
        thumb = bones[f"thumb_02_{side}"]
        local_axis = thumb.bone.matrix_local.to_3x3().inverted() @ axis
        thumb.rotation_mode = "QUATERNION"
        thumb.rotation_quaternion = Quaternion(local_axis, .47)

def fit_transforms(source, target):
    points = {bone.name: bone.head_local.copy() for bone in source.data.bones}
    d = Vector((0, 0, -1))
    torso_origin = points["pelvis"]
    torso_height = (target["Head"] - target["Pelvis"]).z
    torso_factor = torso_height / (points["head"] - torso_origin).z
    torso = Matrix.Diagonal((STATURE * .92, STATURE * .81, torso_factor)).to_4x4()
    torso.translation = target["Pelvis"] - torso.to_3x3() @ torso_origin
    head = Matrix.Scale(STATURE, 4)
    head.translation = target["Head"] + Vector((0, -.032, .012)) - points["head"] * STATURE
    transforms = {
        **{name: ("Spine", torso) for name in ("Root", "spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r")},
        "pelvis": ("Pelvis", torso),
        "neck_01": ("Spine", torso),
        "head": ("Head", head),
    }

    def segment(start, end, dest, length, girth=1):
        direction = end - start
        turn = direction.normalized().rotation_difference(d).to_matrix()
        stretch = Matrix.Diagonal((STATURE * girth, STATURE * girth, length / direction.length))
        transform = (stretch @ turn).to_4x4()
        transform.translation = dest - transform.to_3x3() @ start
        return transform

    for source_side, target_side in (("l", "R"), ("r", "L")):
        def src(name):
            return f"{name}_{source_side}"

        def dst(name):
            return f"{name}_{target_side}"

        for top, bottom, destination, next_bone in (
            ("upperarm", "lowerarm", "UpperArm", "Forearm"),
            ("thigh", "calf", "Thigh", "Shin"),
            ("calf", "foot", "Shin", "Foot"),
        ):
            name, end = src(top), src(bottom)
            dest = target[dst(destination)]
            length = (dest - target[dst(next_bone)]).length
            transforms[name] = (dst(destination), segment(points[name], points[end], dest, length, .87))

        wrist = target[dst("Forearm")] + Vector((0, 0, -.342))
        lower = segment(points[src("lowerarm")], points[src("hand")], target[dst("Forearm")], .342, .87)
        transforms[src("lowerarm")] = (dst("Forearm"), lower)
        hand = lower.copy()
        hand.translation = wrist - hand.to_3x3() @ points[src("hand")]
        transforms[src("hand")] = (dst("Forearm"), hand)
        for name in points:
            if name.endswith(f"_{source_side}") and name.startswith(("index_", "middle_", "ring_", "pinky_", "thumb_")):
                transforms[name] = (dst("Forearm"), hand)

        foot = Matrix.Scale(STATURE, 4)
        foot.translation = target[dst("Foot")] - foot.to_3x3() @ points[src("foot")]
        foot.translation.z += .015
        for name in ("foot", "ball"):
            transforms[src(name)] = (dst("Foot"), foot)
    return transforms, torso

def style_material(material):
    if material.name not in MATERIALS:
        return
    name, hue, roughness, metallic = MATERIALS[material.name]
    material.name = name
    material.diffuse_color = (*hue, 1)
    nodes = material.node_tree.nodes
    shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    color = shader.inputs["Base Color"]
    if not color.is_linked:
        color.default_value = (*hue, 1)
        return
    original = color.links[0].from_socket
    if original.node.type == "MIX" and original.node.blend_type == "MULTIPLY":
        tint = next(socket for socket in original.node.inputs if socket.enabled and socket.name == "B")
        tint.default_value = (*hue, 1)
    else:
        multiply = nodes.new("ShaderNodeMix")
        multiply.data_type = "RGBA"
        multiply.blend_type = "MULTIPLY"
        factor, texel, tint = (socket for socket in multiply.inputs if socket.enabled and socket.name in {"Factor", "A", "B"})
        factor.default_value = 1
        material.node_tree.links.new(original, texel)
        tint.default_value = (*hue, 1)
        result = next(socket for socket in multiply.outputs if socket.enabled)
        material.node_tree.links.new(result, color)


def hide_covered_faces(obj, mesh, original, influence_names):
    work = bmesh.new()
    work.from_mesh(mesh)
    work.faces.ensure_lookup_table()
    remove = []
    for face in work.faces:
        coordinates = [original[v.index] for v in face.verts]
        if obj.name == "Body":
            # The hidden torso, arms and legs do not need rendering under the clothes.
            visible = all(
                p.z > 1.475 or (p.z > 1.386 and abs(p.x) < .109) or (
                    abs(p.x) > .23 and any(
                        name.startswith(("upperarm", "lowerarm", "hand", "thumb", "index", "middle", "ring", "pinky"))
                        for name in influence_names[v.index]
                    )
                )
                for p, v in zip(coordinates, face.verts)
            )
            if not visible:
                remove.append(face)
        elif obj.name == "Eyes" and any(word in mesh.materials[face.material_index].name for word in ("Cornea", "Occlusion")):
            remove.append(face)
    bmesh.ops.delete(work, geom=remove, context="FACES")
    if obj.name in {"Cloth_jacket", "Cloth_tshirt", "Cloth_jeans"}:
        bmesh.ops.remove_doubles(work, verts=list(work.verts), dist=.0001)
    work.to_mesh(mesh)
    work.free()

def garment_weights(names, coordinate, transforms):
    shoulder = max(0, min(1, (abs(coordinate.x) - .125) / .108))
    shoulder = shoulder * shoulder * (3 - 2 * shoulder)
    if shoulder == 0 and coordinate.z > 1.04:
        return {"spine_03": 1}
    if not any(name.startswith(("upperarm_", "lowerarm_")) for name in names):
        return names
    normalized = defaultdict(float)
    side = "l" if coordinate.x > 0 else "r"
    for name, value in names.items():
        if name == "clavicle_" + side:
            name = "upperarm_" + side
        if name in transforms and name.startswith(("upperarm_", "lowerarm_")):
            normalized[name] += value
        else:
            normalized["spine_03"] += value
    arm = sum(value for name, value in normalized.items() if name != "spine_03")
    if arm:
        return {
            **{name: shoulder * value / arm for name, value in normalized.items() if name != "spine_03"},
            "spine_03": 1 - shoulder,
        }
    return names

def finish_object(obj, source, rig, targets, gloves):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(depsgraph)
    mesh = bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True, depsgraph=depsgraph)
    key_mesh = obj.data.shape_keys
    rest = []
    for v in obj.data.vertices:
        co = v.co.copy()
        if key_mesh:
            for name, amount in SHAPES.items():
                if name in key_mesh.key_blocks:
                    co += (key_mesh.key_blocks[name].data[v.index].co - v.co) * amount
        rest.append(co)
    transforms, torso = fit_transforms(source, targets)
    if obj.name == "Eyes":
        front = Matrix.Translation((0, -.010, -.001))
        transforms["head"] = ("Head", front @ transforms["head"][1])
    if obj.name in {"Hair_ponytail01", "Hair_short04"}:
        outer = Matrix.Translation((0, -.002, .007))
        transforms["head"] = ("Head", outer @ transforms["head"][1])
    original_names = [group.name for group in obj.vertex_groups]
    mapped_weights = []
    source_weights = []
    for vertex in mesh.vertices:
        original = obj.data.vertices[vertex.index]
        coordinate = obj.matrix_world @ vertex.co
        if obj.name in {"Body", "Eyebrows", "Eyelashes", "Eyes"} and coordinate.y < -.087:
            influence = math.exp(-((coordinate.z - 1.548) / .038) ** 2 - ((abs(coordinate.x) - .032) / .032) ** 2)
            coordinate.z += (coordinate.z - 1.548) * influence * .37
        fit = Vector()
        total = 0
        weights = defaultdict(float)
        source_weights.append([original_names[group.group] for group in original.groups if group.weight > .15])
        weighted = {original_names[group.group]: group.weight for group in original.groups if group.weight >= .001}
        if obj.name in {"Cloth_jacket", "Cloth_tshirt"}:
            weighted = garment_weights(weighted, rest[vertex.index], transforms)
        for name, weight in weighted.items():
            if name not in transforms:
                continue
            dest, matrix = transforms[name]
            if obj.name in {"Cloth_jacket", "Cloth_tshirt"} and dest.startswith(("Thigh", "Shin", "Foot")):
                dest, matrix = "Pelvis", torso
            fit += (matrix @ coordinate) * weight
            weights[dest] += weight
            total += weight
        vertex.co = fit / total if total else torso @ coordinate
        if obj.name in {"Cloth_jacket", "Cloth_tshirt"}:
            upper_torso = max(0, min(1, (.255 - abs(rest[vertex.index].x)) / .1))
            vertex.co.y *= 1 - .17 * upper_torso
        mapped_weights.append({name: weight / total for name, weight in weights.items()} if total else {"Spine": 1})

    # Store the new skin in a deform layer before removing covered faces.
    result = bpy.data.objects.new({
        "Body": "Face and arms", "Cloth_jacket": "Waxed jacket", "Cloth_tshirt": "Cotton shirt",
        "Cloth_jeans": "Work trousers", "Cloth_boots": "Leather boots",
        "Hair_ponytail01": "HeroHair", "Hair_short04": "RivalHair",
    }.get(obj.name, obj.name + " fitted"), mesh)
    bpy.context.scene.collection.objects.link(result)
    groups = {name: result.vertex_groups.new(name=name) for name in targets}
    for i, weights in enumerate(mapped_weights):
        for name, weight in weights.items():
            groups[name].add([i], weight, "REPLACE")
    if obj.name == "Body":
        arms = mesh.materials[0].copy()
        arms.name = "ArmSkin"
        mesh.materials.append(arms)
        arm_slot = len(mesh.materials) - 1
        mesh.materials.append(gloves)
        for face in mesh.polygons:
            if all(abs(rest[i].x) > .206 for i in face.vertices):
                glove = all(abs(rest[i].x) > .427 and any(
                    name.startswith(("hand", "thumb", "index", "middle", "ring", "pinky"))
                    for name in source_weights[i]
                ) for i in face.vertices)
                face.material_index = arm_slot + int(glove)
    hide_covered_faces(obj, mesh, rest, source_weights)
    for face in mesh.polygons:
        face.use_smooth = True
    if mesh.has_custom_normals:
        mesh.normals_split_custom_set([(0, 0, 0)] * len(mesh.loops))
    if obj.name in {"Cloth_jacket", "Cloth_tshirt", "Cloth_jeans"}:
        smoothing = result.modifiers.new("Even fabric folds", "SMOOTH")
        smoothing.factor = .35
        smoothing.iterations = 2
        bpy.context.view_layer.objects.active = result
        bpy.ops.object.modifier_apply(modifier=smoothing.name)
    deform = result.modifiers.new("Fighter weights", "ARMATURE")
    deform.object = rig
    return result

def sash_strip(rig, pivot):
    vertices, faces, coords = [], [], []
    for i in range(14):
        t = i / 13
        x = -.37 * t
        y = .45 * t
        z = .015 + .13 * math.sin(t * math.pi) - .3 * t
        width = (.09 - .055 * t) * (1 - .36 * t**5)
        for j in range(5):
            w = j / 4 - .5
            offset = Vector((x + width * w, y + .033 * math.sin(9 * t + w * 2), z + .024 * math.cos(w * 5 + t * 3)))
            vertices.append(pivot + offset)
            coords.append((j / 4, t))
            if i and j:
                idx = i * 5 + j
                faces.append((idx - 6, idx - 5, idx, idx - 1))
    mesh = bpy.data.meshes.new("Hip sash")
    mesh.from_pydata(vertices, [], faces)
    material = solid_material("Sash", (.37, .05, .032), .85)
    material.use_backface_culling = False
    mesh.materials.append(material)
    uv = mesh.uv_layers.new()
    for loop in mesh.loops:
        uv.data[loop.index].uv = coords[loop.vertex_index]
    for face in mesh.polygons:
        face.use_smooth = True
    cloth = bpy.data.objects.new("Red sash", mesh)
    bpy.context.scene.collection.objects.link(cloth)
    cloth.vertex_groups.new(name="Sash").add(list(range(len(vertices))), 1.0, "REPLACE")
    cloth.modifiers.new("Fighter weights", "ARMATURE").object = rig

def solid_material(name, color, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    mat.diffuse_color = (*color, 1)
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = roughness
    return mat

def fit_character(asset_directory, rig):
    parts, temporary = import_parts(asset_directory)
    targets = {bone.name: bone.head_local.copy() for bone in rig.data.bones}
    gloves = solid_material("Gloves", (.085, .096, .09), .68)
    bpy.context.view_layer.update()
    for obj, skin in parts:
        for material in obj.data.materials:
            style_material(material)
        finish_object(obj, skin, rig, targets, gloves)
    for obj, _ in parts:
        bpy.data.objects.remove(obj, do_unlink=True)
    for obj in temporary:
        bpy.data.objects.remove(obj, do_unlink=True)
    sash_strip(rig, targets["Sash"])
    bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=False, do_recursive=True)
