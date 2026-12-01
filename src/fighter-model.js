import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const softBox = new RoundedBoxGeometry(1, 1, 1, 2, .13)
if (!softBox.index) {
  const indices = Uint16Array.from({ length: softBox.getAttribute('position').count }, (_, i) => i)
  softBox.setIndex(new THREE.BufferAttribute(indices, 1))
}
const oval = new THREE.SphereGeometry(.5, 16, 12)
const ramp = new THREE.DataTexture(new Uint8Array([24, 75, 148, 231]), 4, 1, THREE.RedFormat)
ramp.minFilter = ramp.magFilter = THREE.NearestFilter
ramp.needsUpdate = true
const ink = new THREE.MeshBasicMaterial({ name: 'Outline', color: 0x111420, side: THREE.BackSide })

const wardrobes = {
  player: { jacket: 0x26716d, lining: 0x1b3543, accent: 0x9ddbd0, pants: 0x313d4a, boots: 0x1c2631, skin: 0xe0a17c, hair: 0x221d23, shine: 0x49363a, iris: 0x4c2f28, arms: 'bare', build: 1, size: 1 },
  raider: { jacket: 0x94334e, lining: 0x4e263a, accent: 0xd98689, pants: 0x382e40, boots: 0x282334, skin: 0xad6951, hair: 0x282332, shine: 0x624655, iris: 0x7e3a38, arms: 'rolled', build: .96, size: 1 },
  striker: { jacket: 0x644ba1, lining: 0x403061, accent: 0xbda9f4, pants: 0x313043, boots: 0x25243e, skin: 0xe3a388, hair: 0x332d49, shine: 0x6d5387, iris: 0x653b81, arms: 'sleeves', build: .86, size: .96 },
  bruiser: { jacket: 0xa6603d, lining: 0x704535, accent: 0xe9a46a, pants: 0x473e4a, boots: 0x35292d, skin: 0xaa6749, hair: 0x332724, shine: 0x653d38, iris: 0x733e29, arms: 'bare', build: 1.23, size: 1.1 },
  boss: { jacket: 0x642839, lining: 0x38232e, accent: 0xd99555, pants: 0x312b39, boots: 0x281e29, skin: 0xcd8b70, hair: 0x594f5d, shine: 0xcac2cd, iris: 0x763d40, arms: 'sleeves', build: 1.14, size: 1.24 }
}

const signedPow = (x, p) => Math.sign(x) * Math.abs(x) ** p

// Each section describes the width and depth of a horizontal slice, from the bottom up.
function loft(sections, exponent = .95, segments = 16) {
  const positions = []
  const triangles = []
  sections.forEach(([y, width, front, back, offset = 0], ring) => {
    for (let i = 0; i < segments; i++) {
      const a = i / segments * Math.PI * 2
      const frontness = signedPow(Math.cos(a), exponent)
      positions.push(
        width * signedPow(Math.sin(a), exponent),
        y,
        offset + frontness * (frontness >= 0 ? front : back)
      )
      if (ring === 0) continue
      const previous = (ring - 1) * segments
      const current = ring * segments
      const next = (i + 1) % segments
      triangles.push(previous + i, previous + next, current + i, current + i, previous + next, current + next)
    }
  })
  for (let i = 1; i < segments - 1; i++) {
    const last = (sections.length - 1) * segments
    triangles.push(0, i + 1, i, last, last + i, last + i + 1)
  }
  return meshGeometry(positions, triangles)
}

function meshGeometry(positions, triangles) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(triangles)
  geometry.computeVertexNormals()
  return geometry
}

const vestSections = [
  [.01,.29,.17,.17], [.15,.31,.205,.186], [.36,.305,.195,.176],
  [.52,.36,.226,.192], [.68,.436,.235,.219], [.79,.414,.198,.19],
  [.86,.29,.164,.15], [.89,.153,.122,.116]
]
const torsoCurve = .82
const vest = loft(vestSections, torsoCurve)

function vestDepth(x, y) {
  const upper = vestSections.findIndex(([height]) => height >= y)
  const [low, high] = [vestSections[upper - 1], vestSections[upper]]
  const t = (y - low[0]) / (high[0] - low[0])
  const width = THREE.MathUtils.lerp(low[1], high[1], t)
  const front = THREE.MathUtils.lerp(low[2], high[2], t)
  return front * (1 - (Math.abs(x) / width) ** (2 / torsoCurve)) ** (torsoCurve / 2)
}

function linedOpening() {
  const rows = [[.097,.081], [.15,.088], [.36,.107], [.52,.137], [.68,.181], [.79,.17], [.851,.107]]
  const vertices = []
  const triangles = []
  rows.forEach(([y, halfWidth], row) => {
    for (let i = 0; i <= 8; i++) {
      const x = (i / 4 - 1) * halfWidth + .013
      vertices.push(x, y, vestDepth(x, y) + .008)
      if (i && row) {
        const k = row * 9 + i
        triangles.push(k - 10, k - 9, k - 1, k - 1, k - 9, k)
      }
    }
  })
  return meshGeometry(vertices, triangles)
}

const vestOpening = linedOpening()
const pelvis = loft([[-.17,.197,.168,.172],[-.087,.285,.19,.21],[.043,.32,.19,.197],[.147,.29,.171,.171]], .8)
const thigh = loft([[-.765,.116,.103,.112],[-.63,.127,.13,.133],[-.446,.144,.131,.148],[-.21,.174,.141,.172],[.015,.177,.158,.164]], .83)
const shin = loft([[-.716,.087,.088,.081],[-.56,.098,.099,.101],[-.376,.112,.127,.139],[-.224,.12,.126,.148],[-.065,.115,.118,.117],[.043,.114,.11,.11]], .87)
const sleeve = loft([[-.47,.098,.095,.095],[-.335,.103,.109,.105],[-.17,.114,.12,.117],[.016,.13,.132,.12],[.123,.077,.077,.068]])
const bicep = loft([[-.476,.079,.083,.091],[-.36,.09,.088,.093],[-.255,.107,.127,.093],[-.13,.123,.12,.113],[-.014,.124,.115,.113],[.083,.077,.077,.07]])
const forearm = loft([[-.403,.066,.077,.066],[-.304,.074,.085,.078],[-.20,.091,.105,.095],[-.098,.102,.107,.102],[.023,.083,.089,.084]], .93)
const fist = loft([
  [-.525,.058,.066,.047,.042],[-.502,.095,.09,.075,.035],[-.442,.097,.097,.084,.019],
  [-.382,.075,.079,.071,.003],[-.354,.067,.076,.063]
], .65, 12)
const heroSkirt = loft([[-.39,.142,.045,.052],[-.32,.172,.061,.064],[-.18,.158,.071,.077],[.065,.13,.079,.078]], .72)
const heroRibbing = loft([[-.404,.078,.084,.072],[-.32,.086,.095,.091],[-.246,.102,.114,.111],[-.18,.109,.115,.111]], .87)
const coatTail = loft([[-.65,.111,.052,.071],[-.566,.16,.061,.073],[-.21,.148,.069,.08],[.086,.135,.076,.08]], .52)
const headShape = loft([
  [.041,.054,.14,.057,.038], [.067,.101,.175,.105,.028], [.111,.146,.181,.151,.017],
  [.19,.182,.199,.183,.006], [.273,.214,.203,.195], [.339,.216,.193,.201],
  [.409,.202,.185,.199], [.481,.17,.149,.162], [.528,.081,.068,.083]
], .78, 24)

const playerHeadShape = loft([
  [.024,.047,.071,.061,.054], [.044,.092,.126,.095,.039],
  [.071,.129,.153,.128,.025], [.109,.153,.166,.154,.017],
  [.152,.174,.178,.177,.009], [.207,.196,.191,.19,.003],
  [.26,.208,.195,.202], [.318,.213,.182,.208],
  [.375,.207,.176,.202], [.428,.188,.166,.185],
  [.481,.161,.133,.154], [.523,.092,.077,.091]
], .88, 32)

function playerDepth(x, y) {
  const width = THREE.MathUtils.lerp(.153, .208, THREE.MathUtils.clamp((y - .109) / .151, 0, 1))
  const center = THREE.MathUtils.lerp(.183, .196, THREE.MathUtils.clamp((y - .109) / .151, 0, 1))
  return center * (1 - (Math.abs(x) / width) ** (2 / .88)) ** .44
}

function faceDetail(outline, lift) {
  return panel(outline.map(([x, y]) => [x, y, playerDepth(x, y) + lift]))
}

const smile = faceDetail([
  [-.071,.155],[-.042,.145],[-.015,.144],[.012,.145],[.042,.15],[.072,.159],
  [.048,.128],[.019,.119],[-.012,.119],[-.043,.127]
].reverse(), .012)
const smileInterior = faceDetail([
  [-.058,.153],[-.026,.146],[.018,.147],[.063,.156],[.04,.138],[.008,.132],[-.027,.135]
].reverse(), .017)
const smileHighlight = faceDetail([
  [-.047,.15],[-.021,.146],[.02,.147],[.05,.152],[.035,.143],[.005,.139],[-.026,.141]
].reverse(), .02)

function hairCap(player = false) {
  const positions = []
  const triangles = []
  const steps = 24
  for (let row = 0; row <= 8; row++) {
    const t = row / 8
    for (let i = 0; i < steps; i++) {
      const angle = i * Math.PI * 2 / steps
      const front = Math.cos(angle)
      const edge = 1.03 + (1 - front) * .58 + .053 * Math.sin(angle * 3)
      const frontHairline = .72 + (1 - front) * .75 + .11 * Math.sin(angle * 3) - .05 * Math.sin(angle * 6)
      const latitude = .025 + t * (player ? frontHairline : edge)
      positions.push(
        Math.sin(angle) * Math.sin(latitude) * (player ? .226 : .248),
        .306 + Math.cos(latitude) * (player ? .263 : .259),
        -.009 + front * Math.sin(latitude) * (player ? .229 : .246)
      )
      if (row) {
        const a = (row - 1) * steps
        const b = row * steps
        const next = (i + 1) % steps
        triangles.push(a + i, b + i, a + next, a + next, b + i, b + next)
      }
    }
  }
  return meshGeometry(positions, triangles)
}

const cap = hairCap()
const playerCap = hairCap(true)
const hairDesigns = {
  player: [
    [[-.119,.459,.136],[-.141,.577,.091],[-.123,.529,-.137],.052],
    [[-.037,.501,.127],[-.078,.595,.035],[-.088,.527,-.163],.064],
    [[.025,.492,.139],[.016,.585,.036],[.011,.531,-.195],.062],
    [[.079,.479,.126],[.128,.578,.048],[.123,.517,-.178],.069],
    [[.135,.448,.106],[.201,.541,.028],[.171,.459,-.179],.067],
    [[.181,.404,.104],[.235,.462,.016],[.186,.389,-.163],.051],
    [[-.17,.419,.109],[-.223,.449,.012],[-.191,.377,-.165],.055],
    [[-.058,.487,.158],[-.086,.437,.183],[-.135,.369,.162],.019],
    [[.061,.481,.146],[.119,.447,.16],[.156,.41,.138],.016],
    [[-.17,.405,.111],[-.217,.368,.117],[-.218,.255,.063],.028]
  ],
  raider: [
    [[-.12,.49,.11],[-.243,.57,.132],[-.243,.344,.131],.073],
    [[-.08,.527,.12],[-.02,.575,.225],[-.124,.36,.221],.084],
    [[.009,.543,.105],[.125,.587,.215],[.093,.387,.226],.098],
    [[.063,.524,.057],[.205,.574,.16],[.206,.424,.144],.077]
  ],
  striker: [
    [[-.12,.49,.127],[-.22,.53,.193],[-.215,.284,.148],.08],
    [[-.067,.527,.137],[.048,.569,.21],[-.048,.345,.228],.085],
    [[.045,.533,.126],[.185,.534,.197],[.191,.332,.149],.089]
  ],
  bruiser: [
    [[-.113,.495,.13],[-.2,.542,.174],[-.189,.393,.204],.086],
    [[-.04,.54,.132],[.041,.587,.186],[.073,.455,.241],.09],
    [[.065,.539,.074],[.186,.564,.129],[.224,.436,.139],.086]
  ],
  boss: [
    [[-.134,.429,.182],[-.219,.575,.119],[-.219,.472,-.169],.085],
    [[-.077,.47,.169],[-.11,.629,.065],[-.102,.545,-.197],.089],
    [[.016,.473,.169],[.027,.645,.058],[.03,.557,-.225],.093],
    [[.098,.467,.144],[.166,.621,.049],[.174,.502,-.188],.088],
    [[.16,.43,.104],[.244,.535,.031],[.237,.408,-.114],.072]
  ]
}

function lock(points, width) {
  const path = new THREE.QuadraticBezierCurve3(...points.map(p => new THREE.Vector3(...p)))
  const positions = []
  const triangles = []
  const across = new THREE.Vector3()
  const depth = new THREE.Vector3()
  const forward = new THREE.Vector3(0, 0, 1)
  for (let i = 0; i <= 9; i++) {
    const t = i / 9
    const center = path.getPoint(t)
    const tangent = path.getTangent(t)
    across.crossVectors(tangent, forward).normalize()
    depth.crossVectors(across, tangent).normalize()
    const radius = .001 + width * (1 - t) ** .76
    for (let j = 0; j < 8; j++) {
      const angle = j * Math.PI / 4
      const offset = center.clone()
        .addScaledVector(across, Math.cos(angle) * radius)
        .addScaledVector(depth, Math.sin(angle) * radius * .52)
      positions.push(offset.x, offset.y, offset.z)
      if (i) {
        const a = (i - 1) * 8 + j
        const b = (i - 1) * 8 + (j + 1) % 8
        triangles.push(a, a + 8, b, b, a + 8, b + 8)
      }
    }
  }
  return meshGeometry(positions, triangles)
}

const strands = Object.fromEntries(Object.entries(hairDesigns).map(([type, sections]) => [
  type, sections.map(([start, control, end, width]) => lock([start, control, end], width))
]))
const ponytail = lock([[0,.05,.025],[.065,-.064,-.19],[.164,-.44,-.244]], .121)
const playerTail = lock([[0,.007,.017],[.01,-.084,-.067],[.023,-.202,-.066]], .076)

function panel(points) {
  const positions = points.flat()
  const triangles = []
  for (let i = 1; i < points.length - 1; i++) triangles.push(0, i, i + 1)
  return meshGeometry(positions, triangles)
}

function joint(parent, x, y, z = 0) {
  const group = new THREE.Group()
  group.position.set(x, y, z)
  parent.add(group)
  return group
}

function part(parent, geometry, material, pos, size, rz = 0, outline = 0) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(...pos)
  mesh.scale.set(...size)
  mesh.rotation.z = rz
  parent.add(mesh)
  if (outline) {
    const border = new THREE.Mesh(geometry, ink)
    border.scale.set(...size.map(value => 1 + outline / value))
    mesh.add(border)
  }
  return mesh
}

const unit = [1, 1, 1]
const origin = [0, 0, 0]

function line(parent, material, start, end, width, thickness = width) {
  const from = new THREE.Vector3(...start)
  const to = new THREE.Vector3(...end)
  const center = from.clone().lerp(to, .5)
  const mesh = part(parent, softBox, material, center.toArray(), [width, from.distanceTo(to), thickness])
  mesh.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, to.sub(from).normalize())
}

// Bake details on the same bone and material together while leaving articulated parts independent.
function batchParts(root) {
  const bones = []
  root.traverse(object => { if (object.isGroup) bones.push(object) })
  for (const bone of bones) {
    const groups = new Map()
    for (const mesh of bone.children.filter(object => object.isMesh)) {
      mesh.updateMatrix()
      const collect = (part, matrix) => {
        const geometry = new THREE.BufferGeometry()
        const source = part.geometry
        for (const name of ['position', 'normal']) geometry.setAttribute(name, source.getAttribute(name).clone())
        if (source.index) geometry.setIndex(source.index.clone())
        geometry.applyMatrix4(matrix)
        const parts = groups.get(part.material) ?? []
        parts.push(geometry)
        groups.set(part.material, parts)
      }
      collect(mesh, mesh.matrix)
      for (const child of mesh.children) {
        child.updateMatrix()
        collect(child, mesh.matrix.clone().multiply(child.matrix))
      }
      bone.remove(mesh)
    }
    for (const [material, geometries] of groups) {
      bone.add(new THREE.Mesh(mergeGeometries(geometries), material))
      geometries.forEach(geometry => geometry.dispose())
    }
  }
}

export function buildFighterModel(type) {
  const style = wardrobes[type]
  const { build, size } = style
  const isPlayer = type === 'player'
  const isBoss = type === 'boss'
  const bare = style.arms === 'bare'
  const cloth = (color, name) => new THREE.MeshToonMaterial({ color, name, gradientMap: ramp })
  const dark = new THREE.MeshBasicMaterial({ name: 'Brow', color: 0x27212b })
  const eyeWhite = new THREE.MeshBasicMaterial({ name: 'EyeWhite', color: 0xe7d1c6 })
  const iris = new THREE.MeshBasicMaterial({ name: 'Iris', color: style.iris })
  const scar = new THREE.MeshBasicMaterial({ name: 'LipShade', color: 0x87544d })
  const accent = cloth(style.accent, 'Jade')
  const jacket = cloth(style.jacket, 'Jacket')
  const lining = cloth(style.lining, 'Lining')
  const pants = cloth(style.pants, 'Trousers')
  const boots = cloth(style.boots, 'Leather')
  const skin = cloth(style.skin, 'Skin')
  const hair = cloth(style.hair, 'Hair')
  const shine = cloth(style.shine, 'HairSheen')
  const wraps = cloth(isPlayer ? 0xdfcdb1 : style.accent, 'Wraps')
  const sole = cloth(isPlayer ? 0x969ca2 : 0x625d6a, 'Soles')
  const brass = isPlayer ? cloth(0xdab278, 'Brass') : accent
  const sash = isPlayer ? cloth(0xbd4c42, 'Sash') : lining
  const root = new THREE.Group()
  root.name = isPlayer ? 'Hero' : type
  const hips = joint(root, 0, 1.65)
  const chest = joint(hips, 0, 0)
  hips.name = 'Pelvis'
  chest.name = 'Spine'
  const arms = []
  const legs = []
  const loose = []

  part(hips, pelvis, pants, [0, -.04, 0], [build, 1, 1], 0, .014)
  part(hips, pelvis, isPlayer ? sash : boots, [0, .072, .016], [build * 1.026, isPlayer ? .46 : .23, 1.06], 0, .007)
  part(hips, softBox, brass, [.067, .087, .23], [.146, .081, .041], -.09)
  part(hips, softBox, dark, [.066, .09, .253], [.086, .041, .012], -.08)

  part(chest, vest, jacket, origin, [build, 1, 1], 0, .016)
  part(chest, vestOpening, boots, origin, [build, 1, 1])
  if (isPlayer) {
    line(chest, brass, [-.151,.583,.238],[.081,.376,.226], .026, .017)
    line(chest, sash, [-.159,.558,.241],[.07,.35,.229], .043, .02)
    line(chest, brass, [.259,.645,.225],[.304,.667,.218], .023)
    line(chest, brass, [.269,.597,.231],[.314,.619,.222], .023)
    line(chest, accent, [-.13,.736,-.212],[0,.616,-.237], .039)
    line(chest, accent, [.13,.736,-.212],[0,.616,-.237], .039)
    line(chest, sash, [-.088,.642,-.232],[0,.56,-.246], .028)
    line(chest, sash, [.088,.642,-.232],[0,.56,-.246], .028)
  }
  for (const side of [-1, 1]) {
    const x = side * build
    const opening = [[.107,.148], [.116,.36], [.146,.52], [.19,.68], [.176,.79], [.119,.851]]
    for (let i = 1; i < opening.length; i++) {
      const [first, last] = [opening[i - 1], opening[i]].map(([width, y]) => {
        const relativeX = width * side + .013
        return [relativeX * build, y, vestDepth(relativeX, y) + .014]
      })
      line(chest, brass, first, last, isPlayer ? .028 : .02, .016)
    }
    line(chest, lining, [.285*x,.29,.171], [.183*x,.386,.215], .043)
    line(chest, boots, [.235*x,.373,.207], [.28*x,.377,.18], .021)
    line(chest, accent, [.277*x,.13,.175], [.305*x,.212,.167], .024)
    if (isPlayer) {
      const skirt = joint(hips, .207 * side, .054, -.043)
      skirt.name = side < 0 ? 'Skirt_L' : 'Skirt_R'
      part(skirt, heroSkirt, jacket, [.042 * side, 0, 0], unit, .125 * side, .008)
      line(skirt, brass, [.08 * side,-.361,.045],[.15 * side,-.298,.046], .025)
      loose.push(skirt)
    }
    if (isBoss || type === 'striker') {
      const tail = joint(chest, .25*x, .094, -.085)
      part(tail, coatTail, jacket, [.048*side, 0, 0], unit, side*.115, .011)
      line(tail, accent, [-.027*side,-.53,.059], [-.032*side,-.203,.069], .016)
      loose.push(tail)
    }

    const arm = joint(chest, .431*x, .749, -.009)
    const elbow = joint(arm, 0, -.447, 0)
    const suffix = side < 0 ? '_L' : '_R'
    arm.name = 'UpperArm' + suffix
    elbow.name = 'Forearm' + suffix
    const armWidth = bare ? 1.035 : 1.08
    arms.push({ arm, elbow })
    part(arm, bare ? bicep : sleeve, bare ? skin : jacket, origin, [armWidth * build, 1, build], 0, .013)
    if (bare) {
      part(arm, oval, jacket, [.009*side,.037,-.023], [.243*build,.16,.249], side*.18, .008)
      line(arm, accent, [.055*side,.073,.098], [.096*side,-.051,.105], .025)
      if (isPlayer) {
        part(arm, oval, lining, [.058*side,.035,.018], [.22,.171,.267], side*.23)
        line(arm, brass, [.094*side,.09,.12],[.144*side,-.02,.107], .027)
      } else part(arm, softBox, lining, [.01*side,-.193,.004], [.239*build,.078,.25], side*.09)
    } else {
      const cuff = style.arms === 'rolled'
      part(arm, softBox, lining, [.007*side,cuff ? -.331 : -.22,.006], [.237*build,.085,.234], side*.1, .006)
      line(arm, accent, [.061*side,.031,.123], [.08*side,-.204,.108], .019)
    }
    part(elbow, forearm, style.arms === 'sleeves' ? jacket : skin, origin, [build, 1, build], 0, .011)
    if (isPlayer) part(elbow, heroRibbing, wraps, origin, unit, 0, .008)
    else part(elbow, softBox, style.arms === 'sleeves' ? lining : wraps, [0,-.304,.004], [.172*build,.169,.17*build], .02*side)
    for (let i = 0; i < 3; i++) {
      const depth = isPlayer ? .113 - i * .01 : .091 * build
      line(elbow, isPlayer ? lining : accent, [-.072,-.245-i*.043,depth], [.072,-.264-i*.043,depth], .013)
    }
    part(elbow, fist, boots, origin, [build, 1, build], -.04*side, .009)
    part(elbow, oval, lining, [0,-.467,.118*build], [.158*build,.079,.048], -.05*side)
    line(elbow, wraps, [-.065,-.455,.132*build], [.061,-.439,.132*build], .022, .015)
    part(elbow, oval, bare ? skin : boots, [-.071*side,-.414,.071], [.067,.105,.093], .25*side)

    const hip = joint(hips, .165*x, -.049, 0)
    const knee = joint(hip, 0, -.71, 0)
    const foot = joint(knee, 0, -.725, 0)
    hip.name = 'Thigh' + suffix
    knee.name = 'Shin' + suffix
    foot.name = 'Foot' + suffix
    legs.push({ hip, knee, foot })
    part(hip, thigh, pants, origin, [build, 1, build], 0, .013)
    part(hip, softBox, lining, [.10*side,-.305,.03], [.097,.302,.224], side*.075, .007)
    line(hip, jacket, [.139*side,-.168,.114], [.116*side,-.51,.122], .024)
    line(hip, sole, [.146*side,-.226,.145], [.069*side,-.257,.149], .012)
    part(knee, shin, pants, origin, [build, 1, build], 0, .013)
    part(knee, softBox, lining, [0,-.086,.108], [.164*build,.141,.081], side*.091, .008)
    line(knee, jacket, [.094*side,-.206,.105], [.078*side,-.506,.084], .016)
    part(foot, softBox, boots, [0,-.054,.041], [.205*build,.182,.354], side*.028, .01)
    part(foot, softBox, sole, [0,-.137,.058], [.217*build,.05,.361], side*.028, .007)
    part(foot, oval, lining, [0,-.051,.154], [.196*build,.127,.171], side*.022)
    line(foot, jacket, [.101*side,-.068,-.054], [.1*side,-.094,.135], .023, .02)
    for (let i = 0; i < 3; i++) {
      const z = .065 + i*.035
      line(foot, accent, [-.057,.026-i*.009,z], [.057,.026-i*.009,z+.012], .014)
    }
  }

  const head = joint(chest, 0, .884, .012)
  head.name = 'Head'
  part(head, oval, skin, [0,.029,.022], [.224,.282,.222], 0, .009)
  part(head, isPlayer ? playerHeadShape : headShape, skin, origin, unit, 0, .013)
  part(head, isPlayer ? playerCap : cap, hair, origin, unit, 0, .01)
  if (isPlayer) {
    part(head, oval, skin, [.001,.252,.192], [.053,.111,.071], -.045)
    part(head, oval, skin, [.002,.219,.216], [.074,.046,.058], -.03)
    part(head, smile, cloth(0xcc8273, 'Lips'), origin, unit)
    part(head, smileInterior, scar, origin, unit)
    part(head, smileHighlight, eyeWhite, origin, unit)
  } else {
    const nose = meshGeometry([-.034,.247,.197, .034,.247,.197, .019,.244,.239, -.014,.242,.239, 0,.308,.206, 0,.212,.215],
      [0,3,4,3,2,4,2,1,4,0,5,3,3,5,2,2,5,1])
    part(head, nose, skin, origin, unit)
    line(head, scar, [-.047,.147,.195], [.038,.151,.201], .011, .009)
  }
  for (const side of [-1, 1]) {
    part(head, oval, skin, [side*.207,.238,.013], [.075,.123,.089], -.15*side, .006)
    if (type === 'striker') part(head, softBox, accent, [side*.222,.205,.048], [.022,.038,.024], -.15*side)
    const eye = joint(head, side * (isPlayer ? .093 : .088), isPlayer ? .286 : .294, isPlayer ? .191 : .202)
    eye.rotation.y = side * (isPlayer ? .25 : .34)
    eye.rotation.z = side * (isPlayer ? .074 : .17)
    if (isPlayer) eye.scale.y = .81
    part(eye, panel([[-.054,-.014,0],[.044,-.012,0],[.059,.007,0],[.037,.022,0],[-.043,.016,0]]), dark, origin, unit)
    part(eye, panel([[-.042,-.01,.003],[.037,-.009,.003],[.047,.006,.003],[.022,.015,.003],[-.033,.009,.003]]), eyeWhite, origin, unit)
    part(eye, oval, iris, [-.007*side, .003, .007], [.033,.027,.011])
    part(eye, oval, dark, [-.01*side,.004,.012], [.013,.02,.008])
    part(eye, oval, eyeWhite, [-.016*side,.009,.016], [.01,.008,.007])
    if (isPlayer) {
      line(eye, dark, [-.047,.055,.012],[.006,.068,.012], .02, .012)
      line(eye, dark, [.002,.068,.012],[.053,.052,.009], .014, .01)
      part(head, oval, skin, [side*.029,.216,.207], [.037,.026,.037], side*.14)
    } else {
      line(eye, dark, [-.051,.044,.004],[.046,.049,.008], isBoss ? .016 : .013, .009)
      line(head, scar, [.132*side,.235,.194], [.162*side,.245,.173], .007)
    }
  }
  if (isBoss) line(head, scar, [-.157,.215,.167], [-.13,.281,.188], .014, .012)
  if (type === 'bruiser') line(head, dark, [.033,.112,.168], [-.015,.103,.177], .014, .01)
  strands[type].forEach((geometry, i) => {
    part(head, geometry, i % 3 === 1 || (isBoss && i % 2 === 0) ? shine : hair, origin, unit)
  })

  if (isPlayer) {
    const tie = joint(head, -.006,.301,-.2)
    tie.name = 'HairTie'
    part(tie, oval, hair, origin, [.151,.153,.148])
    part(tie, playerTail, hair, origin, unit)
    loose.push(tie)
    part(head, oval, lining, [0,.061,-.01], [.264,.126,.231], -.1, .008)
    const knot = joint(hips, -.231,.082,-.117)
    part(knot, oval, sash, origin, [.213,.151,.145], -.27)
    const ribbon = joint(knot, -.037, .02, -.067)
    ribbon.name = 'Sash'
    part(ribbon, lock([[0,0,0],[-.333,.12,-.295],[-.618,-.24,-.409]], .115), sash, origin, unit)
    part(ribbon, lock([[.027,-.053,-.013],[-.186,.056,-.30],[-.436,-.36,-.453]], .089), brass, origin, unit)
    loose.push(ribbon)
  }
  if (type === 'striker') {
    const tail = joint(head, .022,.438,-.2)
    part(tail, ponytail, hair, origin, unit)
    part(tail, oval, accent, [0,.016,-.009], [.13,.074,.114], .2)
    loose.push(tail)
  }

  if (isPlayer) {
    // Order matches the motion accents for hair, sash and the two jacket panels.
    loose.unshift(...loose.splice(2))
  }
  batchParts(root)
  return { root, hips, chest, head, arms, legs, loose, size, hitMaterials: [jacket, accent, skin, pants] }
}
