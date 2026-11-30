import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const cube = new RoundedBoxGeometry(1, 1, 1, 2, .13)
const oval = new THREE.SphereGeometry(.5, 16, 12)
const tube = new THREE.CylinderGeometry(.49, .4, 1, 12)
const chin = new THREE.LatheGeometry([
  [0, -.51], [.2, -.49], [.33, -.40], [.44, -.25], [.49, -.06],
  [.5, .13], [.47, .31], [.34, .45], [0, .51]
].map(([x, y]) => new THREE.Vector2(x, y)), 24)
const shadowShape = new THREE.PlaneGeometry(1, 1)
shadowShape.rotateX(-Math.PI / 2)
const ramp = new THREE.DataTexture(new Uint8Array([54, 126, 199, 255]), 4, 1, THREE.RedFormat)
ramp.minFilter = ramp.magFilter = THREE.NearestFilter
ramp.needsUpdate = true
const ink = new THREE.MeshBasicMaterial({ color: 0x121621, side: THREE.BackSide })

const styles = {
  player: { coat: 0x3fadb3, trim: 0xadf4e7, clothes: 0x253d59, gear: 0x233044, skin: 0xe5a785, hair: 0xa7c2e7, streak: 0xe0f5ff, eyes: 0x177c92 },
  raider: { coat: 0xb54f68, trim: 0xffa4a9, clothes: 0x432e4c, gear: 0x392433, skin: 0xb8755d, hair: 0x382b50, streak: 0x6d4572, eyes: 0x743249 },
  striker: { coat: 0x8973bf, trim: 0xe2c0ff, clothes: 0x393451, gear: 0x24263d, skin: 0xf0b99d, hair: 0x575385, streak: 0x9278bc, eyes: 0x6b417f },
  bruiser: { coat: 0xc18552, trim: 0xffc590, clothes: 0x4d3c48, gear: 0x50323c, skin: 0xa96d4f, hair: 0x3c252d, streak: 0x80473d, eyes: 0x824633 },
  boss: { coat: 0x9d3d45, trim: 0xffb758, clothes: 0x402834, gear: 0x351f32, skin: 0xd69071, hair: 0xa3a3bd, streak: 0xe0cad8, eyes: 0x903346 }
}

const locks = {
  player: [
    [[-.29,.58,.13],[-.3,.76,.17],[-.41,.57,.25]],
    [[-.26,.63,.18],[-.18,.80,.28],[-.25,.43,.41]],
    [[-.13,.67,.18],[.02,.79,.29],[-.07,.46,.43]],
    [[.02,.66,.16],[.21,.76,.29],[.16,.49,.43]],
    [[.13,.64,.12],[.35,.73,.19],[.37,.53,.30]],
    [[.03,.64,-.06],[.19,.80,-.09],[.36,.82,-.19]]
  ],
  raider: [
    [[-.27,.56,.02],[-.34,.71,.14],[-.40,.37,.13]],
    [[-.24,.62,.15],[-.21,.77,.23],[-.27,.48,.38]],
    [[-.14,.66,.17],[.05,.78,.30],[.09,.51,.41]],
    [[.03,.66,.13],[.27,.75,.28],[.31,.55,.35]]
  ],
  striker: [
    [[-.26,.56,.06],[-.37,.52,.18],[-.39,.19,.22]],
    [[-.19,.65,.16],[-.09,.76,.31],[-.18,.45,.39]],
    [[-.06,.65,.17],[.19,.68,.31],[.28,.45,.35]],
    [[.18,.60,.11],[.36,.50,.15],[.36,.23,.19]],
    [[0,.56,-.22],[.09,.73,-.39],[.19,.28,-.55]]
  ],
  bruiser: [
    [[-.2,.60,.12],[-.2,.72,.20],[-.32,.55,.26]],
    [[-.11,.64,.14],[.08,.77,.21],[.04,.54,.37]],
    [[.06,.63,.06],[.25,.71,.16],[.34,.54,.25]]
  ],
  boss: [
    [[-.28,.55,.19],[-.28,.73,.18],[-.34,.70,-.19]],
    [[-.15,.58,.19],[-.13,.77,.19],[-.10,.74,-.26]],
    [[.01,.58,.2],[.08,.78,.16],[.17,.72,-.27]],
    [[.15,.57,.18],[.27,.72,.09],[.4,.62,-.2]]
  ]
}

function hairLock(points) {
  const path = new THREE.QuadraticBezierCurve3(...points.map(p => new THREE.Vector3(...p)))
  const vertices = []
  const indices = []
  const cross = new THREE.Vector3()
  const axis = new THREE.Vector3(0, 0, 1)
  for (let i = 0; i <= 8; i++) {
    const t = i / 8
    const point = path.getPoint(t)
    cross.crossVectors(path.getTangent(t), axis).normalize()
    const width = .124 * (1 - t) ** .65 + .003
    for (let j = 0; j < 8; j++) {
      const angle = j * Math.PI / 4
      vertices.push(point.x + cross.x * Math.cos(angle) * width, point.y + cross.y * Math.cos(angle) * width, point.z + Math.sin(angle) * width * .71)
      if (i > 0) {
        const a = (i - 1) * 8 + j
        const b = (i - 1) * 8 + (j + 1) % 8
        indices.push(a, a + 8, b, b, a + 8, b + 8)
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

const hairMeshes = Object.fromEntries(Object.entries(locks).map(([type, paths]) => [type, paths.map(hairLock)]))

export function makeFighter(scene, glow, type) {
  const style = styles[type]
  const isPlayer = type === 'player'
  const isBoss = type === 'boss'
  const toon = color => new THREE.MeshToonMaterial({ color, gradientMap: ramp })
  const coat = toon(style.coat)
  const trim = toon(style.trim)
  const clothes = toon(style.clothes)
  const gear = toon(style.gear)
  const skin = toon(style.skin)
  const hair = toon(style.hair)
  const streak = toon(style.streak)
  const stitch = toon(0x172036)
  const eyes = new THREE.MeshBasicMaterial({ color: style.eyes })
  const white = new THREE.MeshBasicMaterial({ color: 0xfff4ea })
  const eyebrow = new THREE.MeshBasicMaterial({ color: isPlayer ? 0x42516d : 0x302030 })
  const lips = new THREE.MeshBasicMaterial({ color: isBoss ? 0x7d3d43 : 0x8b4b51 })
  const root = new THREE.Group()
  scene.add(root)

  function part(parent, geometry, material, pos, size, rz = 0, outline = false) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...pos)
    mesh.scale.set(...size)
    mesh.rotation.z = rz
    parent.add(mesh)
    if (outline) {
      const border = new THREE.Mesh(geometry, ink)
      border.scale.set(1 + .018 / size[0], 1 + .018 / size[1], 1 + .018 / size[2])
      mesh.add(border)
    }
    return mesh
  }
  function joint(parent, x, y, z = 0) {
    const group = new THREE.Group()
    parent.add(group)
    group.position.set(x, y, z)
    return group
  }

  const chest = joint(root, 0, 1.63)
  const legs = []
  const arms = []
  const outerwear = isBoss ? 1.19 : type === 'bruiser' ? 1.12 : 1
  part(chest, oval, clothes, [0, .035, 0], [.77, .44, .54], 0, true)
  part(chest, tube, coat, [0, .47, -.006], [1.02 * outerwear, .91, .66], 0, true)
  part(chest, oval, coat, [0, .71, -.03], [1.14 * outerwear, .47, .7], 0, true)
  part(chest, cube, clothes, [0, .48, .299], [.37, .74, .144])
  part(chest, cube, gear, [0, .155, .297], [.79, .104, .102])
  part(chest, cube, trim, [0, .154, .36], [.16, .086, .051])
  part(chest, cube, stitch, [0, .154, .386], [.093, .039, .021])
  for (const side of [-1, 1]) {
    part(chest, cube, trim, [side * .191, .66, .373], [.126, .44, .09], side * -.4)
    part(chest, cube, trim, [side * .169, .306, .354], [.027, .251, .029], side * .05)
    part(chest, cube, gear, [side * .307, .366, .293], [.169, .055, .05], side * .22)
    if (isBoss) {
      part(chest, oval, gear, [side * .41, .737, -.104], [.52, .34, .67], side * .15, true)
      part(chest, cube, trim, [side * .405, .78, .233], [.24, .059, .07], side * -.15)
      part(chest, oval, coat, [side * .338, -.14, -.19], [.35, .61, .31], side * .14, true)
    }
    const arm = joint(chest, side * .5 * outerwear, .773, .01)
    const elbow = joint(arm, 0, -.43, 0)
    arms.push({ arm, elbow })
    part(arm, oval, coat, [0, -.12, 0], [.37 * outerwear, .59, .418], side * .07, true)
    part(arm, oval, trim, [side * .038, -.305, .012], [.347 * outerwear, .124, .388], 0, true)
    part(elbow, oval, skin, [0, -.128, 0], [.257, .446, .287], 0, true)
    part(elbow, oval, gear, [0, -.285, .017], [.302 * outerwear, .285, .327], 0, true)
    part(elbow, cube, trim, [0, -.26, .163], [.183 * outerwear, .042, .039], side * -.13)
    part(elbow, oval, gear, [0, -.451, .038], [.306 * outerwear, .266, .343], 0, true)
    part(elbow, oval, skin, [side * -.117, -.408, .122], [.106, .152, .136], side * .29)

    const hip = joint(root, side * .23, 1.6, 0)
    const knee = joint(hip, 0, -.66, 0)
    const foot = joint(knee, 0, -.704, 0)
    legs.push({ hip, knee, foot })
    part(hip, oval, clothes, [0, -.245, 0], [.413 * outerwear, .779, .465], side * .05, true)
    part(hip, cube, coat, [side * .103, -.25, .175], [.165, .373, .098], side * .11)
    part(hip, cube, trim, [side * .119, -.139, .22], [.15, .04, .03], side * .11)
    part(knee, oval, clothes, [0, -.29, .014], [.334 * outerwear, .73, .382], 0, true)
    part(knee, oval, gear, [0, -.11, .129], [.327, .261, .18], 0, true)
    part(knee, cube, trim, [side * .075, -.41, .185], [.043, .23, .037], side * -.09)
    part(foot, cube, gear, [0, -.093, .107], [.361, .249, .573], 0, true)
    part(foot, cube, trim, [0, -.191, .126], [.361, .061, .582], 0, true)
    part(foot, oval, coat, [0, -.064, .263], [.309, .144, .264])
  }

  const head = joint(chest, 0, .969, .005)
  part(head, oval, skin, [0, .053, .014], [.28, .34, .335])
  part(head, chin, skin, [0, .383, .02], [.638, .692, .607], 0, true)
  part(head, oval, hair, [0, .53, -.104], [.686, .47, .64], 0, true)
  part(head, oval, skin, [0, .34, .317], [.095, .109, .114])
  part(head, oval, lips, [0, .224, .294], [.139, .021, .032], -.055)
  for (const side of [-1, 1]) {
    part(head, oval, skin, [side * .3, .347, .007], [.136, .2, .141], side * -.19, true)
    const eye = joint(head, side * .135, .424, .291)
    eye.rotation.y = side * .47
    part(eye, oval, eyebrow, [0, 0, .006], [.191, .102, .042], side * .13)
    part(eye, oval, white, [0, -.009, .024], [.168, .071, .024], side * .13)
    part(eye, oval, eyes, [-side * .012, -.009, .039], [.066, .067, .022])
    part(eye, oval, white, [-side * .027, .008, .051], [.023, .021, .014])
    part(eye, cube, eyebrow, [0, .078, .015], [.18, .033, .032], side * .21)
    if (isPlayer || type === 'striker') part(head, oval, trim, [side * .342, .302, .053], [.057, .09, .062])
  }
  if (isBoss) part(head, cube, lips, [-.2, .325, .251], [.025, .105, .024], -.42)
  hairMeshes[type].forEach((geometry, i) => part(head, geometry, i % 3 === 1 ? streak : hair, [0, 0, 0], [1, 1, 1]))

  let sash
  if (isPlayer || type === 'raider') {
    part(head, oval, trim, [0, .103, -.004], [.488, .181, .425], -.09, true)
    sash = joint(chest, -.25, .985, -.202)
    part(sash, cube, trim, [-.245, -.138, -.053], [.61, .152, .062], .33, true)
    part(sash, cube, coat, [-.515, -.23, -.073], [.225, .137, .05], .42, true)
    if (isPlayer) part(sash, cube, trim, [-.265, -.26, -.116], [.467, .11, .057], .52, true)
  }

  const shadow = new THREE.Mesh(shadowShape, new THREE.MeshBasicMaterial({
    map: glow, color: 0x010609, transparent: true, opacity: .48, depthWrite: false
  }))
  shadow.position.y = .027
  scene.add(shadow)

  const hitMaterials = [coat, trim, skin, clothes]
  const size = isBoss ? 1.34 : type === 'bruiser' ? 1.13 : type === 'striker' ? .92 : 1
  function pose(actor, clock, dt, portraitYaw) {
    root.visible = shadow.visible = !actor.hidden
    if (actor.hidden) return
    const step = Math.min(1, Math.hypot(actor.vx, actor.vz) / 3.9)
    const phase = actor.stride
    const idle = Math.sin(clock * 3.5 + actor.phase)
    let lean = 0.02 + step * .13
    let turn = portraitYaw ?? actor.face * (.67 + step * .18)
    let crouch = 0
    let roll = 0
    let fall = 0
    chest.rotation.set(-.04, 0, idle * .014)
    head.rotation.set(.035, 0, 0)
    if (sash) {
      sash.rotation.x = -.12 - step * .62 + idle * .15
      sash.rotation.y = .3 * actor.face + Math.sin(clock * 5 + actor.phase) * .17
      sash.rotation.z = step * .46 + idle * .11
    }

    for (let i = 0; i < 2; i++) {
      const sign = i ? 1 : -1
      const run = Math.sin(phase + i * Math.PI)
      const { hip, knee, foot } = legs[i]
      hip.rotation.set(run * .66 * step - .065, 0, sign * .065)
      knee.rotation.x = Math.max(0, -run) * .64 * step + .08
      foot.rotation.x = -hip.rotation.x * .34 - knee.rotation.x * .4
      const { arm, elbow } = arms[i]
      arm.rotation.set(-.41 - run * .43 * step + idle * .038, 0, sign * .23)
      elbow.rotation.set(-.76 - idle * .04, 0, 0)
    }

    if (actor.attack) {
      const { config, elapsed } = actor.attack
      const windup = Math.min(1, elapsed / config.windup)
      const strike = elapsed < config.windup ? 0 : Math.max(0, 1 - (elapsed - config.windup) / (config.duration - config.windup))
      const side = actor.swing
      const { arm, elbow } = arms[side]
      const other = arms[1 - side]
      const mirror = side ? 1 : -1
      const history = windup * (1 - strike)
      other.arm.rotation.x = -.64 - strike * .2
      if (config.move === 'hook') {
        arm.rotation.x = -.46 + .55 * history - strike * 2.65
        arm.rotation.z = mirror * (.22 + history * .27 - strike * .48)
        elbow.rotation.x = -.93 - strike * .35
        chest.rotation.y = mirror * (-.44 * history + 1.01 * strike)
        lean -= strike * .21
        crouch = .17 * history
      } else if (config.move === 'kick') {
        const front = legs[actor.face > 0 ? 0 : 1]
        front.hip.rotation.x = -.09 - history * .65 - strike * 1.53
        front.hip.rotation.z = -actor.face * strike * .32
        front.knee.rotation.x = .12 + history * 1.45 + strike * .19
        front.foot.rotation.x = .17 + strike * .54
        arm.rotation.x = -.55 + strike * .85
        other.arm.rotation.x = -.74 - strike * .86
        turn += actor.face * (.48 * history + strike * 1.12)
        lean -= strike * .36
        roll = actor.face * strike * .19
      } else if (config.heavy) {
        arm.rotation.x = -.53 - history * 2.33 - strike * .81
        arm.rotation.z = mirror * (.24 + history * .31)
        elbow.rotation.x = -.71 - history * .34 + strike * .6
        chest.rotation.x = -.29 * history + strike * .47
        chest.rotation.y = mirror * (-.45 * history + .63 * strike)
        lean += strike * .31
        crouch = .14 * history + strike * .24
      } else {
        arm.rotation.x = -.45 + history * .55 - strike * 1.38
        arm.rotation.z = mirror * (.18 - strike * .16)
        elbow.rotation.x = -.82 - history * .51 + strike * .74
        chest.rotation.y = mirror * (-.27 * history + strike * .67)
        lean += strike * .19
        crouch = .08 * history
      }
      if (config.move !== 'kick') turn += actor.face * strike * .35
      if (sash) sash.rotation.y += actor.face * strike * .57
    }

    if (actor.dodge > 0) {
      const t = 1 - actor.dodge / .32
      crouch = Math.sin(t * Math.PI) * .88
      lean = .23 + t * .55
      legs[0].hip.rotation.x -= crouch
      legs[1].hip.rotation.x -= crouch
      legs[0].knee.rotation.x += crouch
      legs[1].knee.rotation.x += crouch
    }
    if (actor.stun > 0) {
      lean -= actor.stun * .8
      roll = actor.face * actor.stun * .47
    }
    if (actor.dead) {
      fall = Math.min(1, actor.deadTime / .4)
      roll = actor.face * fall * 1.42
      crouch = fall * .14
      lean = -.2 * fall
    }
    const bob = idle * .025 + Math.abs(Math.sin(phase)) * .105 * step
    root.position.set(actor.x, .025 + bob - crouch + fall * .05, actor.z)
    root.rotation.order = 'YXZ'
    root.rotation.x = lean
    root.rotation.y = portraitYaw === undefined
      ? THREE.MathUtils.lerp(root.rotation.y, turn, 1 - Math.exp(-19 * dt))
      : turn
    root.rotation.z = roll
    const remaining = actor.dead ? Math.max(.01, 1 - Math.max(0, actor.deadTime - .75) * 2.2) : 1
    root.scale.setScalar(size * remaining * (portraitYaw === undefined ? 1 : 1.13))
    shadow.position.x = actor.x
    shadow.position.z = actor.z - .041
    shadow.material.opacity = actor.dead ? Math.max(0, .48 - actor.deadTime * .39) : .48
    shadow.scale.set((1.86 + fall) * size, 1, 1.39 * size)
    for (const material of hitMaterials) {
      material.emissive.setHex(actor.flash > 0 ? 0xffbba1 : 0x000000)
      material.emissiveIntensity = actor.flash > 0 ? .37 : 0
    }
  }

  return { pose }
}
