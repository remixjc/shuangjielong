"""Model the player's tailored armor and hair on the shared fighter skeleton."""
import math
from collections import defaultdict

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def finish_material(name, color, roughness, metal=0, glow=0, *, prefix="Hero"):
    material = bpy.data.materials.new(f"{prefix} {name}")
    material.diffuse_color = (*color, 1)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = material.diffuse_color
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    if glow:
        shader.inputs["Emission Color"].default_value = material.diffuse_color
        shader.inputs["Emission Strength"].default_value = glow
    return material


def woven_normal(materials):
    size = 128
    image = bpy.data.images.new("Hero · diagonal twill", width=size, height=size, alpha=False)
    image.colorspace_settings.name = "Non-Color"
    pixels = []
    for row in range(size):
        v = row * math.tau / size
        for column in range(size):
            u = column * math.tau / size
            warp = math.cos(38*u + 9*v) * (.62 + .38*math.sin(23*v))
            weft = math.cos(35*v - 7*u) * (.64 + .36*math.sin(19*u))
            slant = math.sin(25*(u + v))
            normal = Vector((.18*warp + .045*slant, .16*weft + .042*slant, 1)).normalized()
            pixels.extend((.5 + normal.x*.5, .5 + normal.y*.5, .5 + normal.z*.5, 1))
    image.pixels.foreach_set(pixels)
    image.pack()
    for material in materials:
        nodes = material.node_tree.nodes
        links = material.node_tree.links
        texture = nodes.new("ShaderNodeTexImage")
        texture.image = image
        normal = nodes.new("ShaderNodeNormalMap")
        normal.inputs["Strength"].default_value = .39
        links.new(texture.outputs["Color"], normal.inputs["Color"])
        links.new(normal.outputs["Normal"], nodes.get("Principled BSDF").inputs["Normal"])


class Part:
    def __init__(self, collection, rig, palette, name):
        self.collection = collection
        self.rig = rig
        self.palette = palette
        self.name = name
        self.vertices = []
        self.weights = []
        self.faces = []

    def surface(self, rows, weights, material, *, loop=False):
        width = len(rows[0])
        first = len(self.vertices)
        for row, binding in zip(rows, weights):
            self.vertices.extend(row)
            self.weights.extend([binding] * width)
        for index in range(len(rows) - 1):
            for col in range(width if loop else width - 1):
                a = first + index * width + col
                b = first + index * width + (col + 1) % width
                self.faces.append(((a, b, b + width, a + width), material, True))

    def cord(self, points, radius, bone, material, *, closed=False, sides=6):
        points = [Vector(point) for point in points]
        rows = []
        for i, point in enumerate(points):
            before = points[(i - 1) % len(points)] if closed or i else point
            after = points[(i + 1) % len(points)] if closed or i + 1 < len(points) else point
            direction = (after - before).normalized()
            across = direction.cross(Vector((0, 1, 0))).normalized()
            if not across.length_squared:
                across = direction.cross(Vector((1, 0, 0))).normalized()
            normal = across.cross(direction)
            rows.append([point + radius * (
                across * math.cos(j * math.tau / sides) + normal * math.sin(j * math.tau / sides)
            ) for j in range(sides)])
        if closed:
            rows.append(rows[0])
        self.surface(rows, [bone] * len(rows), material, loop=True)

    def plate(self, corners, rise, bone, material, rim="Brass", trim=.12):
        outline = [Vector(point) for point in corners]
        center = sum(outline, Vector()) / len(outline)
        lift = Vector(rise)
        start = len(self.vertices)
        rings = [(0.98, -.22), (1, 0), (1 - trim, .33), (.45, .82)]
        for scale, height in rings:
            for point in outline:
                self.vertices.append(center.lerp(point, scale) + height * lift)
                self.weights.append(bone)
        self.vertices.append(center + lift)
        self.weights.append(bone)
        count = len(outline)
        for j in range(len(rings) - 1):
            for i in range(count):
                a = start + j * count + i
                b = start + j * count + (i + 1) % count
                self.faces.append(((a, b, b + count, a + count), rim if j < 2 else material, j == 2))
        inner = start + (len(rings) - 1) * count
        for i in range(count):
            self.faces.append(((inner + i, inner + (i + 1) % count, inner + count), material, True))

    def commit(self, *, cloth_uv=False, wardrobe="hero"):
        vertices, bindings, indices, remap = [], [], {}, []
        for vertex, weights in zip(self.vertices, self.weights):
            key = (tuple(round(value, 7) for value in vertex),
                   weights if isinstance(weights, str) else tuple(sorted(weights.items())))
            if key not in indices:
                indices[key] = len(vertices)
                vertices.append(vertex)
                bindings.append(weights)
            remap.append(indices[key])
        faces = []
        for face, material, smooth in self.faces:
            corners = tuple(dict.fromkeys(remap[index] for index in face))
            if len(corners) >= 3:
                faces.append((corners, material, smooth))
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(vertices, [], [corners for corners, _, _ in faces])
        mesh.update()
        slots = {}
        for polygon, (_, material, smooth) in zip(mesh.polygons, faces):
            if material not in slots:
                slots[material] = len(mesh.materials)
                mesh.materials.append(self.palette[material])
            polygon.material_index = slots[material]
            polygon.use_smooth = smooth
        if cloth_uv:
            uv = mesh.uv_layers.new(name="Garment")
            for polygon in mesh.polygons:
                coords = []
                for loop_index in polygon.loop_indices:
                    x, y, z = vertices[mesh.loops[loop_index].vertex_index]
                    coords.append((.5 + math.atan2(x, -y) / math.tau, (z - 1) * .94))
                crosses_seam = max(u for u, _ in coords) - min(u for u, _ in coords) > .5
                for loop_index, (u, v) in zip(polygon.loop_indices, coords):
                    uv.data[loop_index].uv = (u + int(crosses_seam and u < .5), v)
        obj = bpy.data.objects.new(self.name, mesh)
        self.collection.objects.link(obj)
        obj["wardrobe"] = wardrobe
        groups = defaultdict(lambda: defaultdict(list))
        for index, weights in enumerate(bindings):
            for bone, weight in ({weights: 1} if isinstance(weights, str) else weights).items():
                if weight:
                    groups[bone][weight].append(index)
        for bone, values in groups.items():
            vertex_group = obj.vertex_groups.new(name=bone)
            for weight, indices in values.items():
                vertex_group.add(indices, weight, "REPLACE")
        obj.modifiers.new("Fighter weights", "ARMATURE").object = self.rig
        return obj


def ellipse(angle, x, front, back, z, *, center_x=0, center_y=0):
    depth = front if math.cos(angle) >= 0 else back
    return (center_x + x * math.sin(angle), center_y - depth * math.cos(angle), z)


def band(part, center, sections, bone, material, steps=40):
    rows = []
    for z, width, front, back in sections:
        rows.append([ellipse(i * math.tau / steps, width, front, back, z,
                             center_x=center[0], center_y=center[1]) for i in range(steps)])
    part.surface(rows, [bone] * len(rows), material, loop=True)


def jacket(part):
    sections = [
        (1.726, .373, .277, .201, .00), (1.755, .373, .279, .204, .00),
        (1.820, .344, .282, .200, .00), (1.865, .329, .302, .240, .00),
        (1.925, .327, .312, .253, .00), (1.990, .336, .312, .253, .00),
        (2.070, .345, .293, .249, .00), (2.145, .356, .271, .237, .00),
        (2.213, .374, .248, .225, .00), (2.300, .391, .227, .212, .00),
        (2.395, .362, .193, .182, .014), (2.464, .272, .161, .147, .019),
        (2.470, .168, .166, .121, .045),
    ]
    steps = 48
    rows = []
    for z, width, front, back, slope in sections:
        row = []
        for i in range(steps):
            angle = i * math.tau / steps
            x, y, _ = ellipse(angle, width, front, back, z)
            drape = .006 * math.sin(5 * angle + z * 7) * (1 - abs(math.cos(angle)))
            row.append((x, y + drape, z - slope * math.cos(angle)))
        rows.append(row)
    for index, (low, high) in enumerate(zip(rows, rows[1:])):
        bindings = []
        for row in (index, index + 1):
            pelvis = max(0, min(1, (1.88 - sections[row][0]) / .14))
            bindings.append({"Pelvis": pelvis, "Spine": 1 - pelvis})
        for i in range(steps):
            angle = (i + .5) * math.tau / steps
            cloth = "Tunic" if abs(math.sin(angle)) < .81 else "Leather"
            j = (i + 1) % steps
            part.surface([[low[i], low[j]], [high[i], high[j]]], bindings, cloth)
    collar = []
    for height, width, front, back in [
        (2.410, .197, .167, .138), (2.462, .176, .169, .145), (2.547, .155, .164, .135),
        (2.556, .156, .165, .136),
    ]:
        row = []
        for i in range(31):
            angle = .60 + i / 30 * (math.tau - 1.20)
            x, y, _ = ellipse(angle, width, front, back, 0, center_y=-.026)
            row.append((x, y, height - .061 * math.cos(angle)))
        collar.append(row)
    part.surface(collar[:-1], ["Spine"] * 3, "Leather")
    part.surface(collar[-2:], ["Spine"] * 2, "Brass")
    for side in (0, -1):
        part.cord([row[side] for row in collar[:-1]], .006, "Spine", "Brass")

    # Unequal wrap lapels and a lower rib panel break up the broad tunic.
    part.plate([(-.233,-.198,2.363), (-.116,-.191,2.432), (.012,-.253,2.250),
                (.187,-.240,2.142), (.061,-.286,2.138), (-.111,-.256,2.265)],
               (0,-.018,0), "Spine", "Leather", "Leather")
    part.cord([(-.190,-.197,2.409), (-.123,-.220,2.365), (-.080,-.244,2.316),
               (-.008,-.270,2.248), (.071,-.279,2.204), (.159,-.259,2.162)], .008, "Spine", "Brass")
    part.cord([(.163,-.197,2.397), (.118,-.229,2.344), (.086,-.253,2.289),
               (.054,-.270,2.239)], .006, "Spine", "Brass")
    for i in range(3):
        z = 2.085 - .064 * i
        y = -.300 - .009 * i
        part.cord([(-.238 + i*.040,y+.044,z+.027), (-.113+i*.023,y+.008,z),
                   (.022+i*.026,y,z+.018)], .006, "Spine", "Piping")
    clasp = [(.120,-.256,2.183), (.158,-.246,2.146), (.124,-.265,2.105), (.086,-.278,2.145)]
    part.plate(clasp, (0,-.031,0), "Spine", "Crystal", "Brass", trim=.25)
    for x, y, z in ((-.138,-.251,2.307), (-.092,-.278,2.269), (-.047,-.293,2.233)):
        part.plate([(x-.010,y,z), (x,y,z+.011), (x+.010,y,z), (x,y,z-.011)],
                   (0,-.007,0), "Spine", "Brass", trim=.2)

    band(part, (0, 0), [(1.74,.367,.296,.211),(1.751,.379,.303,.22),
                       (1.827,.365,.304,.218),(1.843,.355,.306,.219)], "Pelvis", "Leather")
    for z in (1.749, 1.835):
        band(part, (0, 0), [(z,.380,.311,.225),(z+.007,.377,.309,.224)], "Pelvis", "Piping")
    part.plate([(-.053,-.310,1.837), (.050,-.310,1.837), (.080,-.305,1.797),
                (.053,-.313,1.746), (-.053,-.313,1.746), (-.083,-.305,1.790)],
               (0,-.026,0), "Pelvis", "Gunmetal", trim=.25)
    part.plate([(-.030,-.338,1.792), (0,-.342,1.823), (.030,-.338,1.791),
                (0,-.342,1.762)], (0,-.018,0), "Pelvis", "Crystal", trim=.26)


def coat_panel(part, rows, side, material, rear):
    grid = []
    for j, (x, y, z, width) in enumerate(rows):
        t = j / (len(rows) - 1)
        grid.append([(x + width * u, y + (-1 if rear else 1) * (
            width * .48 * u * u + .016 * math.sin(u * 8 + t * 4)
        ), z + u * t * .067 * side) for u in (-1,-.77,-.4,0,.4,.77,1)])
    weights = []
    suffix = "L" if side < 0 else "R"
    for j in range(len(rows)):
        influence = min(1, j * .31)
        thigh = influence * (.11 if rear else .77)
        weights.append({"Pelvis": 1 - influence, f"Skirt_{suffix}": influence - thigh, f"Thigh_{suffix}": thigh})
    part.surface(grid, weights, material)
    # Narrow piping stays on the same deformation rows as the cloth.
    for index, inner in ((0, 1), (6, 5)):
        strip = []
        for row in grid:
            a, b = Vector(row[index]), Vector(row[inner])
            offset = Vector((0, .003 if rear else -.003, 0))
            strip.append([a + offset, a.lerp(b, .33) + offset])
        if index == 6:
            strip = [row[::-1] for row in strip]
        part.surface(strip, weights, "Brass")


def armor(part):
    for sign, side in ((-1,"L"), (1,"R")):
        upper = f"UpperArm_{side}"
        forearm = f"Forearm_{side}"
        shin = f"Shin_{side}"
        foot = f"Foot_{side}"
        # Wrap the shoulder from front to back. The left has three overlapping lames.
        band(part, (sign*.374,.008), [(2.229,.114,.111,.119),(2.244,.122,.119,.125),
                                       (2.366,.125,.125,.119),(2.393,.115,.119,.117)], upper, "Leather")
        layers = ((.28,.92),(.72,1.24),(1.05,1.57)) if sign < 0 else ((.26,1.04),)
        for tier, (start, end) in enumerate(layers):
            angles = [-1.35 + 2.70 * i / 16 for i in range(17)]
            rows = []
            for t in (0,.055,.24,.53,.79,.94,1):
                latitude = start + (end - start) * t
                row = []
                for a in angles:
                    width = .222 - tier*.016
                    depth = .194 - tier*.009
                    x = sign * (.342 + width * math.sin(latitude) * math.cos(a)**.77)
                    y = .003 + depth * math.sin(a) * math.sin(latitude*.83 + .37)
                    z = 2.306 + .248 * math.cos(latitude) - .032 * abs(math.sin(a)) - tier*.017
                    if sign > 0:
                        x = .356 + (x - .342) * .58
                        y *= .91
                        z = 2.337 + (z - 2.306) * .73
                    row.append((x, y, z))
                rows.append(row)
            for i in range(len(rows) - 1):
                for j in range(len(angles) - 1):
                    edge = (i == len(rows) - 2 or (tier == 0 and i == 0) or j in (0,len(angles)-2))
                    section = [[row[j], row[j+1]] for row in rows[i:i+2]]
                    if sign < 0:
                        section = [row[::-1] for row in section]
                    part.surface(section, [upper] * 2, "Brass" if edge else "Ivory" if sign < 0 else "Gunmetal")
        x = sign * .411
        part.plate([(x-.048,-.128,2.441),(x+.033,-.132,2.451),(x+.055,-.143,2.411),
                    (x+.029,-.158,2.383),(x-.036,-.157,2.392)],
                   (0,-.016,0), upper, "Gunmetal" if sign < 0 else "Ivory", trim=.15)

        band(part, (sign*.364,-.003), [(1.666,.095,.084,.083),(1.691,.100,.092,.09),
                                         (1.802,.124,.117,.111),(1.835,.116,.114,.111)], forearm, "Leather")
        x = sign * .370
        part.plate([(x-.079,-.113,1.833),(x+.057,-.113,1.848),(x+.107,-.080,1.766),
                    (x+.067,-.096,1.645),(x-.045,-.100,1.631),(x-.088,-.106,1.697)],
                   (0,-.039,0), forearm, "Ivory" if sign > 0 else "Gunmetal", trim=.15)
        for z, v in ((1.697,.094), (1.812,.124)):
            band(part, (sign*.366,.002), [(z,v,v,v),(z+.017,v+.004,v+.004,v+.004)],
                 forearm, "Piping")
        for offset in (-.036,.005,.046):
            px = x + offset
            part.plate([(px-.019,-.102,1.597),(px+.014,-.101,1.600),
                        (px+.023,-.111,1.561),(px-.012,-.117,1.548)],
                       (0,-.015,0), forearm, "Gunmetal", "Leather", trim=.15)

        x = sign * .167
        part.plate([(x-.096,-.127,.776),(x+.042,-.145,.787),(x+.120,-.121,.687),
                    (x+.085,-.088,.353),(x+.014,-.112,.294),(x-.075,-.098,.382)],
                   (0,-.042,0), shin, "Gunmetal", trim=.15)
        part.plate([(x-.068,-.171,.782),(x+.037,-.174,.808),(x+.077,-.170,.735),
                    (x+.012,-.181,.668),(x-.073,-.168,.711)],
                   (0,-.022,0), shin, "Ivory", trim=.155)
        part.cord([(x-.025,-.164,.684),(x-.011,-.160,.597),(x+.010,-.147,.460),
                   (x-.005,-.136,.388)], .007, shin, "Piping")
        for z, w, y in ((.371,.120,.052),(.510,.127,.039)):
            band(part, (x,y), [(z,w,.139,.113),(z+.031,w+.003,.141,.116)], shin, "Leather")
        part.plate([(x-.092,-.239,.158),(x+.060,-.236,.169),(x+.107,-.278,.105),
                    (x+.069,-.311,.071),(x-.079,-.309,.076)],
                   (0,-.019,.011), foot, "Gunmetal", trim=.11)


def swept_hair(part):
    segments = 48
    cap = []
    for row in range(12):
        ring = []
        for i in range(segments):
            angle = i * math.tau / segments
            front = math.cos(angle)
            temple = .082 * math.cos(3 * angle + .9) + .037 * math.sin(5 * angle)
            end = 1.59 - .57 * front + temple
            latitude = .025 + row / 11 * end
            ring.append((.162 * math.sin(angle) * math.sin(latitude),
                         -.066 - .198 * front * math.sin(latitude),
                         2.618 + .216 * math.cos(latitude)))
        cap.append(ring)
    part.surface(cap, ["Head"] * len(cap), "Hair", loop=True)

    def lock(points, width, depth, material):
        a,b,c,d = (Vector(point) for point in points)
        rows = []
        for i in range(14):
            t = i / 13
            f = 1 - t
            point = f**3 * a + 3*f*f*t * b + 3*f*t*t * c + t**3 * d
            tangent = (3*f*f * (b-a) + 6*f*t * (c-b) + 3*t*t * (d-c)).normalized()
            normal = Vector((point.x*.8, (point.y+.05)*.75, (point.z-2.62)*1.4)).normalized()
            across = tangent.cross(normal).normalized()
            normal = across.cross(tangent).normalized()
            section = (.44 + .7 * math.sin(math.pi * t)) * (1 - .98 * t**3)
            rows.append([point + section * (
                across * width * math.cos(i*math.tau/10) + normal * depth * math.sin(i*math.tau/10)
            ) for i in range(10)])
        part.surface(rows, ["Head"] * len(rows), material, loop=True)

    locks = [
        ([(.104,.003,2.767),(.104,-.100,2.903),(-.031,-.244,2.821),(-.137,-.225,2.676)], .057,.012,"Hair"),
        ([(.075,.041,2.795),(.041,-.104,2.909),(-.102,-.216,2.845),(-.163,-.183,2.704)], .058,.014,"Hair sheen"),
        ([(.027,.065,2.801),(-.039,-.022,2.905),(-.158,-.166,2.834),(-.163,-.116,2.685)], .051,.012,"Hair"),
        ([(-.036,.071,2.793),(-.120,.017,2.868),(-.169,-.104,2.809),(-.146,-.072,2.695)], .044,.015,"Hair sheen"),
        ([(.116,.059,2.760),(.179,-.028,2.823),(.165,-.185,2.742),(.099,-.220,2.698)], .037,.012,"Hair sheen"),
        ([(.129,.066,2.741),(.183,-.025,2.770),(.172,-.106,2.724),(.142,-.113,2.638)], .029,.009,"Hair"),
        ([(-.116,.049,2.765),(-.172,.019,2.789),(-.167,-.058,2.736),(-.144,-.119,2.629)], .032,.010,"Hair"),
        ([(-.135,.049,2.730),(-.150,.137,2.726),(-.104,.167,2.633),(-.057,.128,2.548)], .032,.012,"Hair"),
        ([(.137,.053,2.728),(.155,.141,2.713),(.109,.164,2.625),(.069,.134,2.548)], .037,.013,"Hair"),
        ([(-.027,.102,2.777),(-.054,.154,2.733),(-.031,.173,2.637),(-.007,.134,2.522)], .043,.014,"Hair sheen"),
        ([(.057,-.105,2.860),(.022,-.195,2.854),(-.106,-.248,2.784),(-.147,-.221,2.704)], .013,.005,"Silver"),
        ([(.025,-.080,2.869),(-.029,-.151,2.876),(-.131,-.205,2.809),(-.156,-.190,2.748)], .008,.004,"Silver"),
    ]
    for points, width, depth, material in locks:
        lock(points, width, depth, material)


def eyes(part):
    head = bpy.data.objects["Face and arms"].data
    skin = BVHTree.FromPolygons([vertex.co for vertex in head.vertices],
                                [face.vertices for face in head.polygons if face.material_index == 0])
    direction = Vector((0, 1, 0))
    for side in (-1, 1):
        def eye_height(t):
            return 2.553 + .009 * t

        def position(x, z, offset=0):
            point, *_ = skin.ray_cast(Vector((side*x, -.4, z)), direction, .24)
            depth = -.248 + 12 * (x - .055)**2 + .12 * (x - .055)
            if point is not None:
                depth = min(depth, point.y - .0025)
            return (side*x, depth - offset, z)

        rows = []
        for row in range(8):
            fraction = row / 7
            points = []
            for i in range(23):
                t = i / 22
                arch = math.sin(math.pi * t)**.84
                points.append(position(.032 + .060 * t, eye_height(t) + (.016*fraction - .006) * arch))
            rows.append(points)
        part.surface(rows, ["Head"] * len(rows), "Sclera")
        part.cord(rows[-1], .0017, "Head", "Lash")

        def iris(radius_x, radius_z, material, offset, center_x=.061, center_z=2.559):
            rings = []
            for size in (.025, .58, 1):
                rings.append([position(center_x + size*radius_x*math.cos(i*math.tau/24),
                                       center_z + size*radius_z*math.sin(i*math.tau/24), offset)
                              for i in range(24)])
            part.surface(rings, ["Head"] * len(rings), material, loop=True)

        iris(.0100, .0076, "Lash", .001)
        iris(.0084, .0068, "Iris", .002)
        iris(.0047, .0051, "Lash", .003)
        iris(.0013, .0013, "Lid light", .004, .058, 2.561)


def model_hero(rig):
    palette = {
        "Tunic": finish_material("Midnight twill", (.035,.081,.113), .76),
        "Leather": finish_material("Carbon leather", (.025,.033,.046), .56),
        "Piping": finish_material("Warm braid", (.24,.13,.065), .55, .2),
        "Brass": finish_material("Brushed bronze", (.52,.285,.115), .38, .36),
        "Gunmetal": finish_material("Blue steel", (.079,.110,.153), .34, .44),
        "Ivory": finish_material("Ivory enamel", (.68,.62,.49), .36, .22),
        "Crystal": finish_material("Aquamarine", (.028,.44,.38), .27, .21, .16),
        "Burgundy": finish_material("Oxblood cloth", (.205,.027,.053), .78),
        "Burgundy dark": finish_material("Wine lining", (.109,.016,.031), .71),
        "Hair": finish_material("Graphite hair", (.019,.018,.024), .64),
        "Hair sheen": finish_material("Graphite highlights", (.028,.027,.035), .57),
        "Silver": finish_material("Ash hair", (.14,.157,.192), .56),
        "Sclera": finish_material("Eye white", (.45,.41,.36), .46),
        "Iris": finish_material("Sea glass iris", (.06,.135,.106), .45),
        "Lash": finish_material("Lash and pupil", (.024,.013,.013), .57),
        "Lid light": finish_material("Eye catchlight", (.78,.82,.77), .38),
    }
    woven_normal(palette[name] for name in ("Tunic", "Burgundy", "Burgundy dark"))
    collection = bpy.data.collections.new("Night Vanguard · hero wardrobe")
    bpy.context.scene.collection.children.link(collection)
    body = Part(collection, rig, palette, "A01 · High-collar wrap coat")
    jacket(body)
    body.commit(cloth_uv=True)

    tails = Part(collection, rig, palette, "A02 · Split coat and hip panels")
    for side in (-1,1):
        asymmetry = .13 if side > 0 else 0
        coat_panel(tails, [(side*.185,.176,1.816,.164),(side*.211,.214,1.677,.153),
                          (side*.236,.214,1.521,.134),(side*.274,.190,1.343+asymmetry,.107),
                          (side*.307,.174,1.151+asymmetry,.074),(side*.346,.144,1.020+asymmetry,.003)],
                   side, "Burgundy", True)
        coat_panel(tails, [(side*.197,-.274,1.779,.113),(side*.231,-.288,1.620,.102),
                          (side*.267,-.262,1.481,.082),(side*.306,-.226,1.352+asymmetry*.35,.051),
                          (side*.343,-.206,1.271+asymmetry*.35,.003)],
                   side, "Burgundy dark", False)
    tails.commit(cloth_uv=True)

    plates = Part(collection, rig, palette, "A03 · Etched enamel and steel armor")
    armor(plates)
    plates.commit()
    hair = Part(collection, rig, palette, "A04 · Swept graphite hair")
    swept_hair(hair)
    hair.commit()
    face = Part(collection, rig, palette, "A05 · Eyes and lashes")
    eyes(face)
    face.commit()

    for name in ("Face and arms", "Eyebrows fitted", "Leather boots", "Work trousers"):
        obj = bpy.data.objects[name]
        obj["wardrobe"] = "hero"
        bpy.context.scene.collection.objects.unlink(obj)
        collection.objects.link(obj)
