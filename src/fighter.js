import * as THREE from 'three'
import { buildFighterModel } from './fighter-model.js'

const shadowShape = new THREE.PlaneGeometry(1, 1)
shadowShape.rotateX(-Math.PI / 2)
const { clamp, lerp, smoothstep } = THREE.MathUtils
const bootEnds = [-.118, .23]
const bootPoint = new THREE.Vector3()
const fistLocal = new THREE.Vector3(0, -.478, .06)
const heelLocal = new THREE.Vector3(0, -.07, .18)

const guards = {
  player: { span: .195, leadKnee: .6, rearKnee: .32, hand: -.84, center: .085 },
  raider: { span: .235, leadKnee: .43, rearKnee: .27, hand: -.68, center: .055 },
  striker: { span: .165, leadKnee: .65, rearKnee: .38, hand: -.91, center: .105 },
  bruiser: { span: .29, leadKnee: .46, rearKnee: .34, hand: -.61, center: .09 },
  boss: { span: .24, leadKnee: .35, rearKnee: .26, hand: -.52, center: .075 }
}

function attackPose({ attack, swing, face }, rig, leading) {
  const { config, elapsed } = attack
  const impact = elapsed >= config.windup
  const attackProgress = smoothstep(elapsed, 0, config.windup)
  const recovery = impact ? (elapsed - config.windup) / (config.duration - config.windup) : 0
  const power = impact ? 1 - smoothstep(recovery, .06, 1) : attackProgress
  const follow = impact ? 1 - smoothstep(recovery, .29, 1) : 0
  const { chest, head, hips, arms, legs } = rig
  const actingArm = config.heavy ? leading : swing
  const { arm, elbow } = arms[actingArm]
  const guard = arms[1 - actingArm].arm
  const side = actingArm ? 1 : -1
  const leadLeg = legs[leading]
  const rearLeg = legs[1 - leading]
  let turn = 0
  let sway = 0

  if (config.move === 'kick') {
    const { hip, knee, foot } = leadLeg
    hip.rotation.x = lerp(hip.rotation.x, impact ? -1.56 : -.9, power)
    hip.rotation.y += face * (impact ? .49 : -.24) * power
    hip.rotation.z += face * (impact ? .28 : -.05) * power
    knee.rotation.x = lerp(knee.rotation.x, impact ? .16 : 1.69, power)
    foot.rotation.x += power * (impact ? -.56 : .18)
    rearLeg.knee.rotation.x += .17 * power
    rearLeg.foot.rotation.y += face * .44 * power
    arm.rotation.x += .94 * power
    guard.rotation.x -= .65 * power
    chest.rotation.x -= .37 * power
    chest.rotation.y += face * (impact ? -.34 : .35) * power
    head.rotation.y -= chest.rotation.y * .42
    turn = face * (impact ? .83 : -.30) * power
    sway = -face * .13 * power
  } else if (config.heavy) {
    arm.rotation.x = lerp(arm.rotation.x, impact ? -1.19 : -2.73, power)
    arm.rotation.z = lerp(arm.rotation.z, side * (impact ? .14 : .37), power)
    elbow.rotation.x = lerp(elbow.rotation.x, impact ? -.17 : -.96, power)
    guard.rotation.x += .34 * power
    hips.rotation.y += face * (impact ? .19 : -.32) * power
    leadLeg.hip.rotation.x -= .34 * follow
    leadLeg.knee.rotation.x += .44 * follow
    rearLeg.knee.rotation.x += .47 * follow
    chest.rotation.x += (impact ? .56 : -.34) * power
    chest.rotation.y += side * (impact ? -.41 : .56) * power
    head.rotation.x -= .13 * follow
    turn = face * .27 * power
    sway = face * .16 * follow
  } else if (config.move === 'hook') {
    arm.rotation.x = lerp(arm.rotation.x, impact ? -2.36 : -.49, power)
    arm.rotation.y += (impact ? -side * .48 : side * .36) * power
    arm.rotation.z = lerp(arm.rotation.z, side * (impact ? .33 : .47), power)
    elbow.rotation.x = lerp(elbow.rotation.x, impact ? -.96 : -1.12, power)
    guard.rotation.x -= .14 * power
    leadLeg.knee.rotation.x += (impact ? .04 : .29) * power
    rearLeg.knee.rotation.x += .21 * power
    hips.rotation.y += face * (impact ? .23 : -.23) * power
    chest.rotation.x -= .19 * follow
    chest.rotation.y += face * (impact ? .49 : -.59) * power
    turn = face * .25 * follow
  } else {
    arm.rotation.x = lerp(arm.rotation.x, impact ? -1.62 : -.27, power)
    arm.rotation.z = lerp(arm.rotation.z, side * (impact ? .12 : .26), power)
    elbow.rotation.x = lerp(elbow.rotation.x, impact ? -.06 : -1.38, power)
    guard.rotation.x -= .17 * power
    leadLeg.hip.rotation.x -= .22 * follow
    leadLeg.knee.rotation.x += .22 * follow
    hips.rotation.y += face * (impact ? .22 : -.18) * power
    chest.rotation.y += face * (impact ? .32 : -.29) * power
    chest.rotation.x += .16 * follow
    turn = face * .31 * follow
    sway = face * .12 * follow
  }
  return { turn, sway, wave: follow + attackProgress * (impact ? 0 : .4) }
}

function groundHeight(root, hips, legs) {
  let low = Infinity
  for (const { hip, knee, foot } of legs) {
    for (const z of bootEnds) {
      bootPoint.set(0, -.162, z)
        .applyQuaternion(foot.quaternion).add(foot.position)
        .applyQuaternion(knee.quaternion).add(knee.position)
        .applyQuaternion(hip.quaternion).add(hip.position)
        .applyQuaternion(hips.quaternion).add(hips.position)
        .applyQuaternion(root.quaternion)
      low = Math.min(low, bootPoint.y)
    }
  }
  return low
}

export function makeFighter(scene, glow, type, rig = buildFighterModel(type)) {
  const { root, hips, chest, head, arms, legs, loose, size, width = 1, hitMaterials } = rig
  root.rotation.order = 'YXZ'
  scene.add(root)

  const shadow = new THREE.Mesh(shadowShape, new THREE.MeshBasicMaterial({
    map: glow, color: 0x010609, transparent: true, opacity: .49, depthWrite: false
  }))
  shadow.position.y = .027
  scene.add(shadow)

  const guard = guards[type]
  let stance = 0
  function pose(actor, clock, dt, portraitYaw) {
    root.visible = shadow.visible = !actor.hidden
    if (actor.hidden) return
    const portrait = portraitYaw !== undefined
    const { face, stride } = actor
    const activity = clamp(Math.hypot(actor.vx, actor.vz) / 4.5, 0, 1)
    const running = actor.attack || actor.dodge || actor.dead ? 0 : activity
    const pulse = Math.sin(clock * 4.45 + actor.phase)
    const shift = Math.sin(clock * 2.37 + actor.phase)
    const leading = face > 0 ? 0 : 1
    stance = portrait ? leading : lerp(stance, leading, 1 - Math.exp(-23 * dt))
    const toward = actor.vz > .35 ? -.24 : actor.vz < -.35 ? .31 : 0
    let yaw = portraitYaw ?? face * (.68 + running * (.39 + toward))
    let lean = .025 + running * .1
    let roll = -.026 * face
    let fall = 0
    let sway = .025 * face * shift
    let wave = 0
    hips.position.z = -.011 - shift * .019
    hips.rotation.set(.041 - running * .06, -face * .064 + Math.sin(stride) * running * .13, pulse * .027)
    chest.rotation.set(guard.center + pulse * .027, face * .115 - hips.rotation.y * .36, -pulse * .023)
    head.rotation.set(.035 - pulse * .014, face * (portrait ? -.25 : .19), -face * (.051 + shift * .024))

    for (let i = 0; i < 2; i++) {
      const sign = i ? 1 : -1
      const lead = i ? stance : 1 - stance
      const pace = stride + i * Math.PI
      const swing = Math.sin(pace)
      const { hip, knee, foot } = legs[i]
      const opening = lerp(.235, -.39, lead)
      const bend = lerp(guard.rearKnee, guard.leadKnee, lead)
      hip.rotation.set(lerp(opening + pulse * .024, swing * .63 - .09, running), -sign * .077,
        sign * lerp(guard.span, .087, running))
      knee.rotation.set(lerp(bend + pulse * .023, .16 + Math.max(0, -Math.cos(pace)) * .86, running), 0, 0)
      foot.rotation.set(-hip.rotation.x - knee.rotation.x - hips.rotation.x + swing * .24 * running,
        sign * .12 + lerp(-face * .21, .03, lead), -hip.rotation.z * .72)
      const { arm, elbow } = arms[i]
      arm.rotation.set(lerp(guard.hand + lerp(.055, -.21, lead) + pulse * .06, -.5 - swing * .5, running),
        sign * lerp(-.32, -.11, lead), sign * lerp(.31, .22, lead) + shift * .035)
      elbow.rotation.set(lerp(lerp(-1.64, -1.22, lead), -.91 - Math.max(0, swing) * .22, running) - .054 * pulse,
        sign * .12, -sign * lerp(.25, .12, lead))
    }

    if (actor.attack) {
      const attack = attackPose(actor, rig, leading)
      yaw += attack.turn
      sway += attack.sway
      wave = attack.wave
    }
    if (actor.dodge > 0) {
      const t = 1 - actor.dodge / .32
      const tuck = Math.sin(t * Math.PI)
      lean += tuck * .23
      chest.rotation.x += tuck * .61
      chest.rotation.y -= face * tuck * .34
      head.rotation.x -= tuck * .29
      legs[leading].hip.rotation.x -= tuck * .68
      legs[leading].knee.rotation.x += tuck * .81
      legs[1 - leading].hip.rotation.x -= tuck * .27
      legs[1 - leading].knee.rotation.x += tuck * .72
      arms[leading].arm.rotation.x -= tuck * .57
      arms[1 - leading].arm.rotation.x += tuck * .82
      sway += face * tuck * .21
      wave = tuck
    }
    if (actor.stun > 0) {
      const recoil = Math.min(1, actor.stun * 2.6)
      chest.rotation.x -= recoil * .37
      chest.rotation.y -= face * recoil * .31
      head.rotation.x -= recoil * .19
      roll += face * recoil * .26
      wave = recoil * .64
    }
    if (actor.dead) {
      fall = smoothstep(actor.deadTime, 0, .43)
      roll = face * fall * 1.46
      lean = -.17 * fall
      chest.rotation.x = -.16 * fall
      arms[leading].arm.rotation.x += fall * .87
    }

    loose.forEach((fabric, i) => {
      const rhythm = Math.sin(clock * 5.4 + actor.phase + i * .8)
      fabric.rotation.set(.06 + rhythm * .11 + running * .49, face * (.18 + wave * .52), -face * (rhythm * .13 + running * .34))
    })
    if (!actor.dodge && !actor.stun && !actor.dead) rig.applyClips?.(actor, clock, running, portrait)
    root.rotation.x = lean
    root.rotation.y = portrait ? yaw : lerp(root.rotation.y, yaw, 1 - Math.exp(-24 * dt))
    root.rotation.z = roll
    const remaining = actor.dead ? Math.max(.01, 1 - Math.max(0, actor.deadTime - .75) * 2.2) : 1
    const scale = size * remaining
    root.scale.set(scale * width, scale, scale)
    const groundedY = .023 - groundHeight(root, hips, legs) * scale
    root.position.set(actor.x + sway, lerp(groundedY, .27, fall), actor.z)
    shadow.position.x = actor.x + sway * .62
    shadow.position.z = actor.z - .041
    shadow.material.opacity = actor.dead ? Math.max(0, .49 - actor.deadTime * .39) : .49
    shadow.scale.set((1.64 + fall) * size, 1, 1.29 * size)
    for (const material of hitMaterials) {
      material.emissive.copy(material.color)
      material.emissiveIntensity = Math.min(.22, actor.flash * 1.8)
    }
  }

  function strikePoint(actor) {
    const leading = actor.face > 0 ? 0 : 1
    const { config } = actor.attack
    if (config.move === 'kick') return legs[leading].foot.localToWorld(heelLocal.clone())
    return arms[config.heavy ? leading : actor.swing].elbow.localToWorld(fistLocal.clone())
  }

  return { pose, strikePoint }
}
