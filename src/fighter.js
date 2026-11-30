import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const cube = new RoundedBoxGeometry(1, 1, 1, 2, .13)
const armor = new THREE.IcosahedronGeometry(.5, 1)
const pipe = new THREE.CylinderGeometry(.5, .5, 1, 8)
const taper = new THREE.CylinderGeometry(.52, .38, 1, 7)
const visor = new RoundedBoxGeometry(1, 1, 1, 2, .22)
const shadowShape = new THREE.PlaneGeometry(1, 1)
shadowShape.rotateX(-Math.PI / 2)

const styles = {
  player: { shell: 0x2c6d73, panel: 0x448c8e, accents: 0x9ce8d8, light: 0x62fff0, cloth: 0x1b333f, sole: 0x10232e },
  raider: { shell: 0x6a3845, panel: 0xae6169, accents: 0xe9b0a2, light: 0xff6474, cloth: 0x352835, sole: 0x231d2c },
  striker: { shell: 0x58507d, panel: 0x7b70ad, accents: 0xcfc1eb, light: 0xd4a0ff, cloth: 0x2c2b47, sole: 0x25243a },
  bruiser: { shell: 0x70524c, panel: 0xb58463, accents: 0xf4bd8c, light: 0xffad64, cloth: 0x392d32, sole: 0x28242b },
  boss: { shell: 0x71413d, panel: 0xb55d41, accents: 0xf2b181, light: 0xff8057, cloth: 0x372735, sole: 0x231d2b }
}

export function makeFighter(scene, glow, type) {
  const style = styles[type]
  const isPlayer = type === 'player'
  const isBoss = type === 'boss'
  const plate = color => new THREE.MeshStandardMaterial({ color, metalness: .29, roughness: .62 })
  const shell = plate(style.shell)
  const panel = plate(style.panel)
  const edge = plate(style.accents)
  const cloth = plate(style.cloth)
  const sole = plate(style.sole)
  const black = plate(0x15222d)
  const glowPlate = new THREE.MeshBasicMaterial({ color: style.light, toneMapped: false })
  const shine = new THREE.MeshBasicMaterial({ color: 0xe8fff9, toneMapped: false })
  const root = new THREE.Group()
  scene.add(root)

  function part(parent, geometry, mat, pos, size, rz = 0) {
    const mesh = new THREE.Mesh(geometry, mat)
    mesh.position.set(...pos)
    mesh.scale.set(...size)
    mesh.rotation.z = rz
    parent.add(mesh)
    return mesh
  }
  function joint(parent, x, y, z = 0) {
    const group = new THREE.Group()
    parent.add(group)
    group.position.set(x, y, z)
    return group
  }

  const chest = joint(root, 0, 1.62)
  const legs = []
  const arms = []
  const upperArmor = isBoss ? 1.16 : 1
  part(chest, cube, sole, [0, .015, -.018], [.72, .31, .44])
  part(chest, taper, cloth, [0, .49, -.01], [1.08 * upperArmor, .91, .68])
  part(chest, cube, shell, [0, .67, .17], [.85 * upperArmor, .53, .39])
  part(chest, cube, black, [0, .08, .073], [.75, .18, .4])
  part(chest, cube, glowPlate, [0, .08, .295], [.14, .075, .035])
  part(chest, cube, panel, [0, .37, .28], [.42, .2, .19])
  part(chest, cube, glowPlate, [0, .55, .382], [.18, .11, .04])
  part(chest, cube, shine, [0, .559, .405], [.065, .044, .026])
  part(chest, cube, sole, [0, .61, -.36], [.54, .63, .23])
  for (const side of [-1, 1]) {
    part(chest, cube, panel, [side * .245, .756, .342], [.36, .23, .23], side * -.28)
    part(chest, cube, edge, [side * .231, .79, .464], [.285, .032, .027], side * -.28)
    part(chest, cube, black, [side * .245, .22, .282], [.222, .14, .097])
    part(chest, cube, glowPlate, [side * .263, .615, -.496], [.044, .34, .024])
    if (isPlayer) part(chest, cube, panel, [side * .33, .2, -.326], [.19, .55, .09], side * .23)

    const arm = joint(chest, side * (isBoss ? .68 : .58), .8, .012)
    const elbow = joint(arm, 0, -.44, 0)
    arms.push({ arm, elbow })
    part(arm, armor, shell, [0, -.052, 0], [.5 * upperArmor, .48, .6])
    part(arm, cube, panel, [side * .086, -.061, .145], [.331 * upperArmor, .28, .31], side * .13)
    part(arm, cube, glowPlate, [side * .154, -.041, .309], [.118, .045, .027], side * .13)
    part(arm, pipe, cloth, [0, -.3, 0], [.23, .38, .245])
    part(elbow, armor, black, [0, 0, 0], [.29, .244, .29])
    const gauntlet = isBoss ? 1.32 : isPlayer ? 1.11 : 1
    part(elbow, cube, shell, [0, -.24, .062], [.32 * gauntlet, .43, .35 * gauntlet])
    part(elbow, cube, panel, [0, -.215, .238], [.251 * gauntlet, .28, .113])
    part(elbow, cube, glowPlate, [0, -.205, .302], [.043, .205, .023])
    part(elbow, cube, edge, [0, -.368, .246], [.219 * gauntlet, .039, .09])
    part(elbow, cube, sole, [0, -.486, .12], [.26 * gauntlet, .225, .283])
    part(elbow, cube, panel, [0, -.482, .243], [.22 * gauntlet, .105, .093])

    const hip = joint(root, side * .23, 1.62, 0)
    const knee = joint(hip, 0, -.65, 0)
    const foot = joint(knee, 0, -.72, 0)
    legs.push({ hip, knee, foot })
    part(hip, taper, cloth, [0, -.27, 0], [.385, .65, .395])
    part(hip, cube, shell, [side * .042, -.27, .142], [.27, .43, .174], side * .09)
    part(hip, cube, edge, [side * .14, -.24, .236], [.03, .29, .022], side * .09)
    part(knee, armor, panel, [0, -.028, .14], [.34, .33, .34])
    part(knee, pipe, sole, [0, -.378, -.015], [.295, .5, .31])
    part(knee, cube, shell, [0, -.386, .11], [.31, .44, .24])
    part(knee, cube, glowPlate, [side * .079, -.32, .244], [.039, .23, .027], side * -.06)
    part(foot, cube, black, [0, -.141, .064], [.355, .185, .55])
    part(foot, cube, panel, [0, -.085, .213], [.309, .144, .297])
    part(foot, cube, edge, [0, -.139, .356], [.239, .031, .034])
  }

  const head = joint(chest, 0, 1.024, .006)
  part(head, pipe, black, [0, .045, 0], [.32, .29, .34])
  part(head, armor, shell, [0, .398, -.034], [.64, .77, .66])
  part(head, cube, sole, [0, .292, .176], [.48, .42, .31])
  part(head, cube, panel, [0, .233, .303], [.38, .207, .133])
  part(head, cube, black, [0, .408, .29], [.526, .245, .15])
  part(head, visor, glowPlate, [0, .425, .376], [.464, isBoss ? .069 : .105, .065])
  part(head, cube, shine, [isBoss ? -.08 : .031, .439, .413], [.127, .024, .017])
  part(head, armor, panel, [0, .622, -.02], [.53, .272, .63])
  for (const side of [-1, 1]) {
    part(head, cube, shell, [side * .23, .32, .278], [.115, .287, .163], side * -.22)
    part(head, cube, edge, [side * .28, .45, .138], [.051, .182, .228], side * .2)
    if (isPlayer || isBoss) part(head, armor, cloth, [side * .232, .577, -.104], [.235, .47, .48], side * .26)
    if (isBoss) part(head, cube, panel, [side * .32, .665, -.012], [.116, .41, .18], side * -.29)
  }

  let sash
  if (isPlayer) {
    sash = joint(chest, -.22, .95, -.32)
    part(sash, cube, cloth, [-.18, -.33, -.13], [.19, .72, .073], -.31)
    part(sash, cube, edge, [-.29, -.63, -.13], [.15, .065, .08], -.31)
    part(chest, cube, edge, [.364, .8, .385], [.16, .043, .052], -.28)
  } else if (type === 'striker') {
    part(head, armor, panel, [0, .725, -.134], [.14, .38, .63], .12)
    part(head, cube, glowPlate, [0, .755, .035], [.045, .076, .045])
  }

  const flare = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glow, color: style.light, opacity: .64, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  }))
  flare.position.set(0, .427, .438)
  flare.scale.set(.86, .33, 1)
  head.add(flare)

  const shadow = new THREE.Mesh(shadowShape, new THREE.MeshBasicMaterial({
    map: glow, color: 0x010609, transparent: true, opacity: .48, depthWrite: false
  }))
  shadow.position.y = .027
  scene.add(shadow)

  const hitMaterials = [shell, panel, edge, cloth]
  const size = isBoss ? 1.34 : type === 'bruiser' ? 1.13 : type === 'striker' ? .92 : 1
  function pose(actor, clock, dt) {
    root.visible = shadow.visible = !actor.hidden
    if (actor.hidden) return
    const step = Math.min(1, Math.hypot(actor.vx, actor.vz) / 3.9)
    const phase = actor.stride
    const idle = Math.sin(clock * 3.5 + actor.phase)
    let lean = 0.02 + step * .13
    let turn = actor.face * (.67 + step * .18)
    let crouch = 0
    let roll = 0
    let fall = 0
    chest.rotation.set(-.04, 0, idle * .014)
    head.rotation.set(.035, 0, 0)
    if (sash) sash.rotation.x = -.12 - step * .75 + idle * .125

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
      arm.rotation.x = -.45 + windup * (config.heavy ? 1.12 : .62) - strike * (config.heavy ? 2.91 : 2.13)
      arm.rotation.z *= 1 - strike * .7
      if (config.heavy) arm.rotation.z += (side ? 1 : -1) * (.33 * windup - .45 * strike)
      elbow.rotation.x = -.98 - windup * .36 + strike * 1.26
      other.arm.rotation.x = -.75 - strike * .15
      chest.rotation.y = (side ? -1 : 1) * (windup * .27 - strike * .72)
      chest.rotation.x = config.heavy ? .17 * strike - .09 * windup : .08 * strike
      turn += actor.face * strike * .34
      lean += strike * .17
      crouch = .09 * windup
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
    root.rotation.y = THREE.MathUtils.lerp(root.rotation.y, turn, 1 - Math.exp(-19 * dt))
    root.rotation.z = roll
    root.scale.setScalar(size * (actor.dead ? Math.max(.01, 1 - Math.max(0, actor.deadTime - .75) * 2.2) : 1))
    shadow.position.x = actor.x
    shadow.position.z = actor.z - .041
    shadow.material.opacity = actor.dead ? Math.max(0, .48 - actor.deadTime * .39) : .48
    shadow.scale.set((1.86 + fall) * size, 1, 1.39 * size)
    flare.material.opacity = .52 + idle * .09
    for (const material of hitMaterials) {
      material.emissive.setHex(actor.flash > 0 ? 0xffa885 : 0x000000)
      material.emissiveIntensity = actor.flash > 0 ? .58 : 0
    }
  }

  return { pose }
}
