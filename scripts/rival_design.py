"""Build four original fantasy rivals around the existing attack and stance pivots."""
import math

import bpy
from mathutils import Vector

from hero_design import Part, band, coat_panel, ellipse, finish_material, woven_normal
from rival_faces import face, skin_colors

STYLES = {
    "raider": {
        "name": "Ember Scout", "cloth": (.229,.039,.051), "lining": (.113,.026,.030),
        "leather": (.060,.028,.035), "armor": (.123,.074,.079), "brass": (.55,.267,.113),
        "accent": (.72,.162,.028), "skin": (.49,.264,.172), "hair": (.081,.029,.016),
        "iris": (.28,.124,.042), "waist": .294, "shoulders": .359,
    },
    "striker": {
        "name": "Jade Duelist", "cloth": (.035,.205,.186), "lining": (.021,.094,.105),
        "leather": (.022,.062,.066), "armor": (.47,.70,.64), "brass": (.56,.48,.26),
        "accent": (.049,.61,.49), "skin": (.63,.390,.295), "hair": (.38,.49,.52),
        "iris": (.049,.216,.205), "waist": .240, "shoulders": .316,
    },
    "bruiser": {
        "name": "Foundry Sentinel", "cloth": (.186,.126,.067), "lining": (.155,.060,.026),
        "leather": (.058,.040,.032), "armor": (.32,.165,.061), "brass": (.63,.378,.128),
        "accent": (.845,.262,.052), "skin": (.31,.135,.078), "hair": (.037,.023,.022),
        "iris": (.30,.137,.035), "waist": .336, "shoulders": .404,
    },
    "boss": {
        "name": "Dusk Regent", "cloth": (.095,.036,.153), "lining": (.126,.035,.183),
        "leather": (.033,.029,.057), "armor": (.38,.42,.57), "brass": (.61,.423,.20),
        "accent": (.46,.14,.78), "skin": (.59,.376,.310), "hair": (.56,.57,.65),
        "iris": (.19,.084,.26), "waist": .312, "shoulders": .378,
    },
}


def palette_for(style, kind):
    def material(name, color, roughness, metal=0, glow=0):
        return finish_material(name, color, roughness, metal, glow, prefix=style["name"])

    s = style["skin"]
    h = style["hair"]
    part = {
        "Cloth": material("Twill", style["cloth"], .76),
        "Lining": material("Lining", style["lining"], .70),
        "Leather": material("Leather", style["leather"], .61),
        "Armor": material("Plate", style["armor"], .36, .44),
        "Steel": material("Blackened steel", (.059,.080,.110), .38, .48),
        "Brass": material("Gilding", style["brass"], .42, .40),
        "Accent": material("Inlay", style["accent"], .33, .17, .17),
        "Skin": material("Skin", s, .53),
        "Face skin": material("Complexion", s, .50),
        "Warm skin": material("Skin shade", (s[0]*.43,s[1]*.32,s[2]*.31), .64),
        "Ear shadow": material("Ear shade", (s[0]*.72,s[1]*.58,s[2]*.52), .64),
        "Sclera": material("Sclera", (.49,.445,.401), .39),
        "Iris": material("Iris", style["iris"], .37),
        "Line": material("Lash and pupil", (.021,.013,.018), .56),
        "Eye light": material("Catchlight", (.75,.78,.80), .35),
        "Brow": material("Brow", tuple(channel*.48 for channel in h) if kind in {"raider","bruiser"} else (.102,.093,.113), .65),
        "Lip": material("Upper lip", (s[0]*.73,s[1]*.60,s[2]*.65), .57),
        "Lip lower": material("Lower lip", (s[0]*.84,s[1]*.70,s[2]*.74), .52),
        "Scar": material("Scar", (s[0]*.79,s[1]*.51,s[2]*.54), .63),
        "Mark": material("War paint", (.129,.144,.164), .84),
        "Hair": material("Hair", h, .54),
        "Hair light": material("Hair highlights", tuple(channel*1.21 + .012 for channel in h), .55),
    }
    part["Face skin"].node_tree.nodes.get("Principled BSDF").inputs["Subsurface Weight"].default_value = .035
    return part


def loft(part, sections, bones, material, *, steps=32, folds=0):
    rings = []
    for j, (z, x, y, width, front, back) in enumerate(sections):
        ring = []
        for i in range(steps):
            a = i*math.tau/steps
            fold = 1 + folds*(.56*math.cos(a*5 + j*.83) + .44*math.sin(a*9 - j*.71))
            ring.append(ellipse(a,width*fold,front*fold,back*fold,z,center_x=x,center_y=y))
        rings.append(ring)
    part.surface(rings, bones if isinstance(bones,list) else [bones]*len(rings), material, loop=True)
    return rings


def gem(part, x, y, z, width, height, bone, material="Accent"):
    part.plate([(x,y,z+height),(x+width,y,z),(x,y,z-height),(x-width,y,z)],
               (0,-.025,0), bone, material, trim=.23)


def torso(part, kind, style):
    w, s = style["waist"], style["shoulders"]
    mid = (s+w)/2
    hem = 1.703 if kind == "striker" else 1.605
    sections = [
        (hem,0,0,w+.048,.230,.171), ((hem+1.768)/2,0,0,w+.051,.241,.180),
        (1.768,0,0,w+.014,.253,.190), (1.843,0,0,w,.254,.187),
        (1.945,0,0,mid-.010,.261,.208), (2.045,0,0,mid+.022,.273,.219),
        (2.154,0,0,s-.007,.255,.211), (2.274,0,0,s,.227,.189),
        (2.375,0,.005,s-.021,.183,.163), (2.452,0,.005,s-.097,.142,.123),
        (2.468,0,-.025,.120,.104,.108), (2.463,0,-.025,.093,.089,.084),
    ]
    weights = []
    for z,*_ in sections:
        hips = max(0,min(1,(1.94-z)/.28))
        weights.append({"Pelvis": hips, "Spine": 1-hips})
    loft(part,sections,weights,"Cloth",folds=.036)
    loft(part,[(2.360,0,-.024,.118,.112,.105),(2.448,0,-.043,.105,.101,.100),
               (2.528,0,-.041,.102,.098,.095)], [{"Spine":1},{"Head":.62,"Spine":.38},"Head"],"Skin")
    band(part,(0,-.007),[(1.711,w+.046,.247,.196),(1.729,w+.049,.257,.205),
                        (1.790,w+.031,.259,.209),(1.806,w+.025,.255,.203)],"Pelvis","Leather")
    for z in (1.729,1.789):
        band(part,(0,-.007),[(z,w+.051,.262,.209),(z+.008,w+.050,.262,.209)],"Pelvis","Brass")
    gem(part,0,-.279,1.763,.047,.042,"Pelvis")

    if kind == "raider":
        for i in range(3):
            z = 2.10 - .088*i
            part.plate([(-.213,-.209,z+.050),(-.094,-.282,z+.023),(.146,-.252,z-.031),
                        (.176,-.231,z-.082),(-.085,-.281,z-.036),(-.238,-.194,z-.005)],
                       (0,-.017,0),"Spine","Leather","Leather")
            part.cord([(-.196,-.230,z+.032),(-.089,-.303,z+.009),(.035,-.301,z-.023),(.143,-.272,z-.053)],
                      .005,"Spine","Brass")
        gem(part,-.153,-.249,2.211,.031,.038,"Spine")
    elif kind == "striker":
        for direction in (-1,1):
            part.plate([(direction*.06,-.249,2.299),(direction*.240,-.149,2.356),
                        (direction*.276,-.161,2.255),(direction*.209,-.223,2.186),
                        (direction*.110,-.271,2.105),(direction*.036,-.267,2.157)],
                       (0,-.027,0),"Spine","Armor",trim=.13)
        part.plate([(-.122,-.277,2.051),(.118,-.275,2.051),(.082,-.265,1.933),
                    (0,-.287,1.889),(-.083,-.266,1.942)],(0,-.022,0),"Spine","Leather",trim=.11)
        gem(part,0,-.282,2.163,.035,.047,"Spine")
    else:
        boss = kind=="boss"
        for direction in (-1,1):
            part.plate([(direction*.014,-.206,2.407),(direction*(s-.061),-.101,2.405),
                        (direction*(s-.025),-.155,2.307),(direction*(s-.079),-.213,2.134),
                        (direction*.116,-.278,2.058),(direction*.017,-.280,2.136)],
                       (direction*.010,-.049,.012),"Spine","Armor",trim=.11)
            if boss:
                part.cord([(direction*.163,-.220,2.403),(direction*.214,-.257,2.324),
                           (direction*.145,-.305,2.224),(direction*.065,-.325,2.169)],
                          .007,"Spine","Brass")
        for i in range(3):
            z=2.093-i*.069
            part.plate([(-.203,-.243,z+.023),(0,-.306,z+.009),(.203,-.242,z+.023),
                        (.182,-.254,z-.033),(0,-.304,z-.066),(-.179,-.253,z-.036)],
                       (0,-.030,0),"Spine","Armor" if boss else "Steel",trim=.09)
        gem(part,0,-.310,2.251,.052,.061,"Spine")
    if kind != "raider":
        band(part,(0,-.018),[(2.414,.155,.155,.129),(2.455,.147,.147,.124),
                            (2.507 if kind=="boss" else 2.467,.132,.119,.117)],"Spine",
             "Steel" if kind=="boss" else "Leather")
    for side in (-1,1):
        x = side*.241
        gem(part,x,-.201,1.772,.019,.024,"Pelvis","Brass")


def arms(part, kind):
    for side, suffix in ((-1,"L"),(1,"R")):
        upper, lower = f"UpperArm_{suffix}", f"Forearm_{suffix}"
        x = side*.373
        width = .108 if kind == "striker" else .128 if kind == "bruiser" else .116
        loft(part,[(2.369,x,.010,width,.103,.108),(2.319,x,.008,width*1.15,.118,.117),
                   (2.203,x,.008,width,.109,.105),(2.090,x,.007,width*.90,.094,.099),
                   (1.998,x,.005,width*.79,.076,.083),(1.952,x,.003,width*.75,.070,.075),
                   (1.895,x,.004,width*.83,.078,.082),(1.790,x,.006,width*.69,.072,.075),
                   (1.642,x,.003,width*.57,.061,.061)],
             [upper,upper,upper,upper,{"Forearm_"+suffix:.17,upper:.83},{upper:.5,lower:.5},
              {upper:.12,lower:.88},lower,lower], "Skin" if kind in ("raider","bruiser") else "Leather",steps=26)

        length = .25 if kind in ("boss","bruiser") else .176
        top = 1.875
        low = top-length
        fw = width*1.03
        band(part,(x,-.004),[(low-.015,fw*.67,.085,.078),(low+.018,fw*.78,.092,.085),
                              (top-.018,fw,.120,.109),(top,fw*.91,.114,.101)],lower,"Leather")
        part.plate([(x-fw*.78,-.102,top-.028),(x+fw*.85,-.104,top-.007),
                    (x+fw,-.081,top-.072),(x+fw*.59,-.093,low-.007),
                    (x,-.109,low-.045),(x-fw*.66,-.101,low-.003)],
                   (0,-(.065 if kind=="bruiser" else .037),0),lower,"Armor",
                   "Brass" if kind!="raider" else "Steel")
        if kind in ("boss","bruiser"):
            gem(part,x,-.162,top-.109,.020,.042,lower)
        # The tapered knuckles and cupped thumb read as a gloved fist.
        loft(part,[(1.464,x,-.027,0,0,0),(1.470,x,-.024,.039,.035,.036),
                   (1.484,x,-.023,.059,.050,.047),(1.495,x,-.019,.069,.059,.054),
                   (1.530,x,-.013,.077,.063,.060),(1.568,x,-.005,.076,.060,.062),
                   (1.621,x,.005,.065,.053,.058),(1.666,x,.009,.060,.052,.055)],
             lower,"Leather",steps=22)
        thumb = x-side*.056
        loft(part,[(1.495,thumb,-.038,0,0,0),(1.501,thumb,-.039,.012,.014,.013),
                   (1.52,thumb,-.048,.023,.024,.021),
                   (1.562,thumb,-.024,.026,.023,.025),(1.611,x-side*.047,-.013,.020,.020,.019)],
             lower,"Leather",steps=12)
        for finger in (-1,0,1):
            k=x+finger*.033
            part.plate([(k-.013,-.071,1.553),(k+.014,-.071,1.552),(k+.015,-.082,1.519),
                        (k-.014,-.082,1.514)],(0,-.006,0),lower,"Steel","Leather")

        if kind=="raider" and side==1:
            for z in (2.246,2.346):
                band(part,(x,.008),[(z,width+.010,.133,.131),(z+.033,width+.008,.130,.126)],upper,"Lining")
            continue
        tier_count = 3 if kind=="boss" else 2 if kind!="striker" else 1
        for tier in range(tier_count):
            angles = [-1.46 + 2.92*i/22 for i in range(23)]
            rows = []
            spread = .240 if kind in ("boss","bruiser") else .189
            peak = 2.603 if kind=="boss" else 2.568 if kind=="bruiser" else 2.511
            for row in range(9):
                t = row/8
                grid = []
                for a in angles:
                    arch = math.cos(a)**.68
                    edge = math.sin(t*math.pi*.54)
                    u = side*(.304 + spread*(.27 + .78*edge)*arch)
                    y = .006 + (.192 - tier*.009)*math.sin(a)*(.55 + .52*edge)
                    z = peak - .182*t - .084*tier - .075*abs(math.sin(a))
                    if kind=="boss":
                        z += .073*arch*edge
                        u += side*.042*arch*edge
                    grid.append((u,y,z))
                rows.append(grid if side<0 else grid[::-1])
            part.surface(rows, [upper]*len(rows), "Armor" if tier%2==0 else "Steel")
            part.cord(rows[-1], .006 if kind=="striker" else .009, upper,"Brass")
            if tier==0:
                for edge in (0,-1):
                    part.cord([row[edge] for row in rows],.006,upper,"Brass")
        if kind=="bruiser":
            for dz, width in ((0,.043),(-.069,.035)):
                strand(part,[(side*.435,-.095,2.46+dz),(side*.49,-.098,2.59+dz),
                             (side*.575,-.079,2.57+dz),(side*.607,-.061,2.545+dz)],
                       width,.031,"Brass",upper,rows=14,seal=False)


def legs(part, kind):
    for side, suffix in ((-1,"L"),(1,"R")):
        x = side*.165
        thigh, shin, foot = f"Thigh_{suffix}", f"Shin_{suffix}", f"Foot_{suffix}"
        width = .121 if kind=="striker" else .152 if kind=="bruiser" else .138
        loft(part,[(.35,x,.034,width*.73,.096,.101),(.468,x,.023,width*.81,.104,.113),
                   (.590,x,.003,width*.92,.126,.128),(.758,x,0,width*.91,.132,.124),
                   (.891,x,-.007,width*.89,.130,.112),(1.018,x,.000,width*.98,.148,.121),
                   (1.173,x,.005,width*1.12,.159,.141),(1.354,x,.004,width*1.17,.171,.156),
                   (1.493,x,0,width*1.12,.170,.155),(1.606,x*.94,0,width*1.15,.169,.153),
                   (1.679,x*.81,0,width*1.08,.162,.142)],
             [shin,shin,shin,shin,{shin:.53,thigh:.47},thigh,thigh,thigh,thigh,
              {thigh:.61,"Pelvis":.39},"Pelvis"],"Leather",folds=.079)
        loft(part,[(.005,x,-.068,0,0,0),(.005,x,.013,.107,.266,.117),(.025,x,.013,.121,.283,.135),
                   (.064,x,.016,.122,.281,.143),(.106,x,.026,.108,.268,.135),
                   (.151,x,.035,.100,.186,.123),(.212,x,.039,.096,.109,.118),
                   (.296,x,.042,.094,.094,.110),(.369,x,.034,width*.74,.096,.107)],
             [foot,foot,foot,foot,foot,{foot:.86,shin:.14},{foot:.42,shin:.58},shin],"Leather",folds=.035)
        plate_top = .844 if kind in ("striker","boss") else .794
        part.plate([(x-width*.60,-.120,plate_top),(x+width*.50,-.126,plate_top+.039),
                    (x+width*.76,-.125,.714),(x+width*.49,-.094,.377),(x,-.104,.285),
                    (x-width*.50,-.092,.389),(x-width*.71,-.116,.674)],
                   (0,-.036,0),shin,"Armor" if kind!="raider" else "Steel",trim=.12)
        for z in (.397,.562):
            band(part,(x,.023),[(z,width*.95,.125,.116),(z+.018,width*.95,.127,.117)],shin,"Lining")
        if kind != "raider":
            gem(part,x,-.166,.735,.021,.039,shin,"Brass")
        part.plate([(x-.086,-.224,.116),(x+.081,-.224,.114),(x+.106,-.246,.069),
                    (x+.050,-.274,.043),(x-.086,-.252,.049)], (0,-.012,.014),foot,"Steel","Steel")
        if kind in ("boss","bruiser"):
            part.plate([(x-.115,-.139,1.071),(x+.101,-.125,1.083),
                        (x+.125,-.137,.969),(x+.027,-.154,.919),(x-.086,-.144,.957)],
                       (0,-.034,0),thigh,"Armor",trim=.17)


def cap(part, lower, radii, material, center=(-.054,2.631)):
    rows=[]
    for i in range(16):
        ring=[]
        for j in range(56):
            a=j*math.tau/56
            lat=.015+i/15*lower(a)
            x=radii[0]*math.sin(a)*math.sin(lat)
            y=center[0]-radii[1]*math.cos(a)*math.sin(lat)
            z=center[1]+radii[2]*math.cos(lat)
            ring.append((x,y,z))
        rows.append(ring)
    part.surface(rows,["Head"]*len(rows),material,loop=True)
    return rows[-1]


def strand(part, controls, width, thickness, material, bone="Head", rows=20, *, seal=True):
    a,b,c,d=(Vector(p) for p in controls)
    grid=[]
    for i in range(rows):
        t=i/(rows-1)
        s=1-t
        point=s**3*a+3*s*s*t*b+3*s*t*t*c+t**3*d
        tangent=(3*s*s*(b-a)+6*s*t*(c-b)+3*t*t*(d-c)).normalized()
        across=tangent.cross(Vector((0,1,0))).normalized()
        normal=across.cross(tangent)
        root = min(1,t*9) if seal else 1
        taper=root*(.54+.52*math.sin(math.pi*t))*(1-t**4)
        grid.append([point+taper*(across*width*math.cos(j*math.tau/12)+normal*thickness*math.sin(j*math.tau/12))
                     for j in range(12)])
    part.surface(grid,[bone]*len(grid),material,loop=True)


def headwear(part, kind):
    if kind=="raider":
        cap(part,lambda a: 1.32-.48*math.cos(a),(.156,.144,.184),"Hair")
        rim=cap(part,lambda a: 1.72-.91*math.cos(a)+.028*math.cos(3*a),
                (.191,.191,.222),"Cloth",(-.034,2.619))
        part.cord(rim,.007,"Head","Brass",closed=True)
        part.cord([(x*1.015,y+.012,z+.015) for x,y,z in rim],.009,"Head","Lining",closed=True)
        for i in range(5):
            x=-.107+.043*i
            strand(part,[(x,.009,2.758),(x+.005,-.101,2.764),(x+.018,-.162,2.733),(x+.018,-.173,2.680+.011*i)],
                   .023,.010,"Hair light" if i%2 else "Hair")
        return
    if kind=="striker":
        cap(part,lambda a: 1.98-1.02*math.cos(a)+.12*math.sin(a),(.158,.159,.182),"Hair")
        for i in range(12):
            a=1.13+(math.tau-2.26)*i/11
            x=.151*math.sin(a)
            y=-.053-.145*math.cos(a)
            strand(part,[(x*.30,y*.45,2.798),(x*1.08,y*1.06,2.830),
                         (x*1.23,y*1.05,2.665),(x*.98,y+.014,2.490+.026*math.cos(2*a))],
                   .032,.014,"Hair light" if i in (1,6,9) else "Hair")
        for i in range(6):
            x=-.086+.032*i
            strand(part,[(x*.60,.021,2.801),(x+.078,-.078,2.845),
                         (x-.026,-.183,2.767),(x-.078,-.173, max(2.649,2.695-.011*i))],
                   .033,.011,"Hair light" if i in (1,4) else "Hair")
        strand(part,[(.091,-.116,2.782),(.158,-.166,2.738),(.147,-.151,2.658),(.113,-.134,2.574)],
               .020,.011,"Hair")
        return
    if kind=="bruiser":
        cap(part,lambda a: .97-.38*math.cos(a),(.158,.145,.182),"Hair")
        for x in (-.059,-.027,.009,.045):
            strand(part,[(x,-.154,2.748),(x-.016,-.114,2.810),(x+.020,.084,2.804),(x*.81,.109,2.710)],
                   .024,.015,"Hair light" if x==.009 else "Hair")
        for x in (-.048,.048):
            strand(part,[(x,.088,2.735),(x*1.4,.133,2.676),(x*1.16,.145,2.549),(x*1.63,.103,2.503)],
                   .024,.021,"Hair")
            gem(part,x,.091,2.550,.015,.022,"Head","Brass")
        band(part,(0,-.040),[(2.685,.164,.151,.155),(2.716,.164,.150,.155)],"Head","Leather")
        gem(part,0,-.196,2.706,.029,.028,"Head","Armor")
        return

    cap(part,lambda a: 1.96-.85*math.cos(a),(.171,.171,.195),"Hair",(-.041,2.642))
    for i in range(13):
        a=.76+(math.tau-1.52)*i/12
        x=.154*math.sin(a)
        y=-.038-.143*math.cos(a)
        strand(part,[(x*.4,y*.45,2.827),(x*1.22,y*1.16,2.844),(x*1.27,y*1.20,2.615),
                     (x*.91,y+.057,2.402+.041*math.sin(2*a))],.034,.016,"Hair light" if i%4==2 else "Hair")
    lower = [(-.154,-.094,2.706),(-.126,-.149,2.714),(-.070,-.199,2.719),
             (0,-.211,2.702),(.070,-.199,2.719),(.126,-.149,2.714),(.154,-.094,2.706)]
    upper = [(x,y+.012,z+.028+.030*abs(x)/.154) for x,y,z in lower]
    part.surface([lower,upper],["Head"]*2,"Steel")
    part.cord(lower,.0055,"Head","Brass")
    part.cord(upper,.0043,"Head","Brass")
    for side in (-1,1):
        for i in range(2):
            x=side*(.087+.031*i)
            strand(part,[(x*-.28,-.071,2.823),(x*.76,-.160,2.833),(x*1.18,-.175,2.744),
                         (x*1.22,-.119,2.539-.063*i)],.033,.015,"Hair light" if i==0 else "Hair")
        for i in range(3):
            cx=side*(.063 + i*.040)
            z=2.754-i*.009
            part.plate([(cx-.029,-.177+i*.026,z-.024),(cx+.027,-.172+i*.025,z-.020),
                        (cx+side*.047,-.136+i*.019,z+.096-i*.015),
                        (cx+side*.014,-.170+i*.024,z+.061)],(0,-.017,0),"Head","Steel")
    gem(part,0,-.204,2.723,.029,.048,"Head")


def textiles(part, kind):
    if kind=="raider":
        band(part,(0,-.031),[(2.315,.227,.209,.155),(2.374,.199,.176,.154),
                            (2.439,.159,.141,.133),(2.479,.147,.139,.135)],"Spine","Lining")
        coat_panel(part,[(-.16,.182,2.382,.115),(-.169,.229,2.186,.131),(-.231,.254,2.039,.103),
                         (-.303,.300,1.865,.075),(-.359,.342,1.701,.005)],-1,"Cloth",True)
        # This scarf stays on the torso; the longer waist strips follow the skirt joints.
        part.weights[:] = ["Spine"] * len(part.weights)
        coat_panel(part,[(-.226,-.258,1.778,.091),(-.250,-.272,1.581,.082),(-.300,-.255,1.388,.064),
                         (-.331,-.226,1.235,.031),(-.357,-.205,1.153,.002)],-1,"Lining",False)
    elif kind=="striker":
        for side in (-1,1):
            coat_panel(part,[(side*.224,.178,1.792,.123),(side*.262,.224,1.598,.115),
                             (side*.314,.243,1.398,.092),(side*.353,.239,1.236,.054),
                             (side*.400,.238,1.114,.003)],side,"Cloth",True)
    elif kind=="bruiser":
        for side in (-1,1):
            for i in range(3):
                x=side*(.150+.066*i)
                part.plate([(x-.040,-.250+i*.044,1.762),(x+.039,-.246+i*.044,1.766),
                            (x+.062,-.206+i*.037,1.527+i*.048),(x-.046,-.219+i*.036,1.499+i*.046)],
                           (0,-.028,0),"Pelvis","Steel" if i%2 else "Armor")
    else:
        cape=[]
        width=(.319,.348,.389,.423,.463,.495,.519,.553,.573)
        depth=(.135,.196,.220,.247,.279,.332,.386,.429,.469)
        heights=(2.435,2.316,2.153,1.968,1.773,1.516,1.267,.978,.719)
        for row,(w,y,z) in enumerate(zip(width,depth,heights)):
            t=row/(len(width)-1)
            line=[]
            for j in range(29):
                u=2*j/28-1
                drape=.038*math.sin(u*math.pi*3.25+ t*.7)*t
                line.append((u*w,y-.108*(u*u)+drape,z+(.13*u*u+.045*u)*t))
            cape.append(line)
        weights=[]
        for row in range(len(cape)):
            swing=max(0,(row-2)/(len(cape)-3))*.72
            weights.append({"Spine":1-swing,"Sash":swing})
        part.surface(cape,weights,"Cloth")
        for j,k in ((0,1),(28,27)):
            stripe=[]
            for row in cape:
                a,b=Vector(row[j]),Vector(row[k])
                stripe.append([a+Vector((0,.004,0)),a.lerp(b,.47)+Vector((0,.004,0))])
            part.surface(stripe,weights,"Brass")
        for side in (-1,1):
            coat_panel(part,[(side*.182,-.247,1.785,.099),(side*.228,-.276,1.596,.091),
                             (side*.275,-.268,1.428,.072),(side*.306,-.246,1.277,.056),
                             (side*.343,-.212,1.137,.003)],side,"Lining",False)
        for side in (-1,1):
            gem(part,side*.174,-.164,2.410,.031,.039,"Spine","Brass")


def model_rivals(rig):
    cloth_materials = []
    for kind, style in STYLES.items():
        name = style["name"]
        collection = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(collection)
        palette = palette_for(style, kind)
        cloth_materials.extend((palette["Cloth"],palette["Lining"]))
        body = Part(collection,rig,palette,f"{name} · Tailored body")
        torso(body,kind,style)
        arms(body,kind)
        legs(body,kind)
        body.commit(cloth_uv=True,wardrobe=kind)

        cloth = Part(collection,rig,palette,f"{name} · Draped cloth")
        textiles(cloth,kind)
        cloth.commit(cloth_uv=True,wardrobe=kind)

        head = Part(collection,rig,palette,f"{name} · Sculpted face")
        landmarks = face(head,kind)
        head_obj = head.commit(wardrobe=kind)
        skin_colors(head_obj,palette["Face skin"],style["skin"],landmarks,kind)

        hair = Part(collection,rig,palette,f"{name} · Hair and headwear")
        headwear(hair,kind)
        hair.commit(cloth_uv=(kind=="raider"),wardrobe=kind)
    woven_normal(cloth_materials)
