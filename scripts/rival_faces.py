"""Sculpt original rival heads with continuous skin surfaces and separate eye geometry."""
import math

# Chin, cheekbone and cranium widths, feature proportions, and eye expression.
FACES = {
    "raider": (.91, 1.00, .98, 1.06, .93, .93, .012),
    "striker": (.75, .93, .96, .88, .84, 1.10, .013),
    "bruiser": (1.28, 1.14, 1.06, 1.08, 1.35, .73, .001),
    "boss": (.85, 1.02, .96, 1.25, .88, .79, .008),
}

# Normalized height, half width, frontal depth and posterior depth of the skull.
SKULL = (
    (0, .028, .083, .067), (.028, .067, .118, .097), (.090, .091, .134, .111),
    (.175, .110, .133, .127), (.270, .125, .132, .140), (.390, .138, .126, .150),
    (.510, .144, .124, .158), (.630, .142, .132, .162), (.750, .138, .133, .160),
    (.850, .126, .123, .145), (.925, .101, .103, .122), (.975, .063, .066, .076),
    (1, .001, .001, .001),
)


def section(t):
    for i, (a, b) in enumerate(zip(SKULL, SKULL[1:])):
        if t <= b[0]:
            break
    previous = SKULL[max(0, i - 1)]
    following = SKULL[min(len(SKULL) - 1, i + 2)]
    span = b[0] - a[0]
    u = (t - a[0]) / span
    return tuple(
        (2*u**3 - 3*u*u + 1)*a[j] + (u**3 - 2*u*u + u)*span*(b[j]-previous[j])/(b[0]-previous[0])
        + (-2*u**3 + 3*u*u)*b[j] + (u**3 - u*u)*span*(following[j]-a[j])/(following[0]-a[0])
        for j in (1, 2, 3)
    )


def face(part, kind):
    jaw, cheek, temple, bridge, tip_width, eye_open, slant = FACES[kind]
    center_y = -.050
    base_z, height, eye_level, nose_level, mouth = {
        "raider": (2.454,.332,.563,.395,.044),
        "striker": (2.465,.322,.562,.385,.037),
        "bruiser": (2.441,.342,.552,.375,.055),
        "boss": (2.431,.380,.566,.386,.043),
    }[kind]
    nose_z = base_z + height*nose_level
    eye_z = base_z + height*eye_level
    lip_z = base_z + height*.233
    eye_x = .063 * cheek
    eye_half = .032 if kind in ("bruiser","raider") else .034

    def profile(t):
        width, front, back = section(t)
        scale = jaw if t < .24 else cheek if t < .59 else temple
        # Blend the widths along the cheek and jaw so they remain one smooth surface.
        if .18 < t < .34:
            mix = (t - .18) / .16
            scale = jaw + (cheek - jaw)*mix*mix*(3 - 2*mix)
        if .52 < t < .69:
            mix = (t - .52) / .17
            scale = cheek + (temple - cheek)*mix*mix*(3 - 2*mix)
        return width*scale, front, back

    def form(x, z):
        a = abs(x)
        def pad(px, pz, sx, sz):
            return math.exp(-((a-px)/sx)**2 - ((z-pz)/sz)**2)
        return (
            (.029 if kind=="boss" else .023)*pad(.082*cheek,eye_z-.042,.035,.029)
            - .021*pad(eye_x,eye_z+.003,.037,.023)                 # eye socket
            + (.023 if kind=="bruiser" else .016)*pad(.052,eye_z+.030,.046,.016)
            + .033*bridge*pad(0,nose_z+.034,.022*tip_width,.054)   # nose bridge
            + .062*bridge*pad(0,nose_z,.021*tip_width,.021)        # nose tip
            + .024*pad(.023*tip_width,nose_z-.013,.014,.013)      # nose wings
            + .013*pad(0,lip_z+.011,.042,.025)                   # muzzle
            + .013*jaw*pad(0,base_z+.029,.058,.024)               # chin
            - (.017 if kind in ("raider","boss") else .009)*pad(.078*cheek,lip_z+.010,.029,.036)
        )

    def front(x, z, lift=0):
        width, depth, _ = profile(max(0, min(1, (z - base_z)/height)))
        curve = math.sqrt(max(0, 1 - (x / width)**2))
        return (x, center_y - depth*curve - form(x,z)*curve - lift, z)

    vertices = []
    for row in range(55):
        t = row / 54
        width, depth, back = profile(t)
        z = base_z + height*t
        ring = []
        for i in range(80):
            angle = i * math.tau / 80
            cosine = math.cos(angle)
            x = math.sin(angle)*width
            if cosine >= 0:
                ring.append(front(x,z))
            else:
                ring.append((x, center_y - back*cosine, z))
        vertices.append(ring)
    part.surface(vertices, ["Head"]*len(vertices), "Face skin", loop=True)

    def ellipsoid(position, radii, material):
        rows = []
        for row in range(13):
            latitude = math.pi * row / 12
            rows.append([(position[0] + radii[0]*math.sin(latitude)*math.sin(i*math.tau/24),
                          position[1] - radii[1]*math.sin(latitude)*math.cos(i*math.tau/24),
                          position[2] + radii[2]*math.cos(latitude)) for i in range(24)])
        part.surface(rows, ["Head"]*len(rows), material, loop=True)

    for side in (-1, 1):
        ellipsoid((side*.130*cheek,.008,eye_z-.051), (.023,.028,.043), "Skin")
        ellipsoid((side*.145*cheek,-.012,eye_z-.051), (.006,.010,.019), "Ear shadow")
        if kind in ("striker", "boss"):
            part.cord([(side*.147*cheek,-.023,eye_z-.074),
                       (side*.161*cheek,-.022,eye_z-.101),
                       (side*.150*cheek,-.021,eye_z-.123)], .0036, "Head", "Brass")
            ellipsoid((side*.150*cheek,-.021,eye_z-.124), (.008,.008,.010), "Accent")
        rows = []
        for row in range(7):
            points = []
            for column in range(23):
                t = column / 22
                x = eye_x +(2*t-1)*eye_half
                arch = math.sin(math.pi*t)**.86
                z = eye_z + slant*(t-.5) + ((.027 if kind == "striker" else .024)*row/6-.009)*eye_open*arch
                points.append(front(side*x,z,.002 + .009*arch))
            rows.append(points)
        part.surface(rows, ["Head"]*len(rows), "Sclera")
        part.cord(rows[-1], .00165 if kind != "striker" else .00215, "Head", "Line")
        part.cord(rows[0][3:-3], .00075, "Head", "Ear shadow")

        def eye_disc(material, rx, rz, lift, cx=eye_x-.003, cz=eye_z+.003):
            rings = []
            for scale in (0, .58, 1):
                rings.append([front(side*(cx + rx*scale*math.cos(i*math.tau/24)),
                                    cz + rz*scale*math.sin(i*math.tau/24), lift) for i in range(24)])
            part.surface(rings, ["Head"]*3, material, loop=True)

        eye_disc("Line", .0118, .0106*eye_open, .013)
        eye_disc("Iris", .0099, .0093*eye_open, .014)
        eye_disc("Line", .0055, .0065*eye_open, .015)
        eye_disc("Eye light", .0014, .0014, .016, eye_x-.006, eye_z+.006)
        brow = []
        for row in (0, 1):
            points = []
            for i in range(14):
                t = i / 13
                x = eye_x + (2*t-1)*eye_half*1.13
                arch = math.sin(math.pi*t)**.66
                lift = {"raider": .010, "striker": .017, "bruiser": .003, "boss": .008}[kind]
                angle = {"raider": .020, "striker": .016, "bruiser": .021, "boss": .024}[kind]
                z = eye_z + .024 + angle*(t-.5) + lift*arch + row*(.009 if kind=="bruiser" else .005)*arch
                points.append(front(side*x,z,.004))
            brow.append(points)
        part.surface(brow, ["Head"]*2, "Brow")
        x = side*.022*tip_width
        part.cord([front(x+side*d,nose_z-.014 + z,.0012) for d,z in
                   ((-.005,0),(-.001,-.003),(.004,-.002),(.007,.001))], .0012, "Head", "Warm skin")

    lips = []
    for row in (0,1,2):
        points = []
        for i in range(27):
            u = 2*i/26 - 1
            arch = (1-u*u)**.78
            shape = .0015*math.cos(2.4*math.pi*u)*arch
            corner = .003 if kind=="striker" else -.0025 if kind in ("bruiser","boss") else .0005
            z = lip_z + corner*u*u + shape + (row - 1)*(.008 if kind=="striker" else .006)*arch
            points.append(front(u*mouth,z,(.005 if row==1 else .0014)*arch+.001))
        lips.append(points)
    part.surface(lips[:2], ["Head"]*2, "Lip lower")
    part.surface(lips[1:], ["Head"]*2, "Lip")
    part.cord(lips[1][1:-1], .00075, "Head", "Warm skin")

    if kind == "raider":
        part.cord([front(.097 + .018*t,eye_z-.019 - .053*t,.001) for t in (0,.23,.5,.76,1)],
                  .0018, "Head", "Scar")
    if kind == "bruiser":
        for side in (-1, 1):
            for stripe in range(2):
                rows = [[front(side*(.092 + .031*t),eye_z-.033-.014*stripe-.025*t + row*.007*(1-t*.75),.002)
                         for t in (0,.22,.48,.75,1)] for row in (0,1)]
                part.surface(rows, ["Head"]*2, "Mark")
    if kind == "boss":
        part.cord([front(-.075-.024*t,eye_z-.018-.041*t,.001) for t in (0,.23,.5,.76,1)],
                  .0016, "Head", "Scar")
    return base_z, height, eye_z, lip_z


def skin_colors(obj, material, base, landmarks, kind):
    base_z, height, eye_z, lip_z = landmarks
    mesh = obj.data
    colors = mesh.color_attributes.new(name="Face complexion", type="BYTE_COLOR", domain="POINT")
    rgba = []
    for vertex in mesh.vertices:
        x,y,z = vertex.co
        frontal = max(0, min(1,(-y-.075)*10))
        x = abs(x)
        t = (z-base_z)/height
        blush = frontal*math.exp(-((x-.092)/.050)**2 - ((z-(eye_z-.054))/.033)**2)
        socket = frontal*math.exp(-((x-.064)/.055)**2 - ((z-eye_z)/.027)**2)
        beard = frontal*math.exp(-((z-lip_z+.034)/.067)**2) if kind in ("bruiser","raider") else 0
        shadow = .11*socket + .19*beard + .03*max(0,.4-t)
        rgba.extend((base[0]*(1-shadow+.074*blush),base[1]*(1-shadow-.101*blush),
                     base[2]*(1-shadow-.057*blush+.11*beard),1))
    colors.data.foreach_set("color", rgba)
    nodes = material.node_tree.nodes
    attr = nodes.new("ShaderNodeVertexColor")
    attr.layer_name = colors.name
    material.node_tree.links.new(attr.outputs["Color"], nodes.get("Principled BSDF").inputs["Base Color"])
