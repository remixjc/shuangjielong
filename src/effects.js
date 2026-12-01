import * as THREE from 'three'

const mint = 0x72ffea
const blue = 0x90cbff
const violet = 0xbda0ff
const gold = 0xff9b40
const hot = 0xffdf9a
const red = 0xff5f7b
const white = 0xf1ffff
const lightColors = { jab: mint, hook: blue, kick: violet }

function slashShape() {
  const vertices = []
  const indices = []
  for (let i = 0; i <= 32; i++) {
    const t = i / 32
    const angle = (t - .5) * Math.PI * 1.25
    const width = Math.sin(Math.PI * t) ** .8 * (.31 - t * .18)
    for (const radius of [1 - width, 1]) vertices.push(Math.cos(angle) * radius, Math.sin(angle) * radius, 0)
    const a = i * 2
    if (i) indices.push(a - 2, a - 1, a, a - 1, a + 1, a)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  return geometry
}

function flashShape() {
  const shape = new THREE.Shape()
  for (let i = 0; i <= 16; i++) {
    const angle = i * Math.PI / 8
    const radius = i % 2 ? .19 : i % 4 ? .6 : 1
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (i) shape.lineTo(x, y)
    else shape.moveTo(x, y)
  }
  return new THREE.ShapeGeometry(shape)
}

export function makeEffects(scene, glow) {
  const pools = [
    ['spark', 112, new THREE.BoxGeometry(1, 1, 1)],
    ['debris', 36, new THREE.IcosahedronGeometry(.5, 0)],
    ['ring', 18, new THREE.RingGeometry(.86, 1, 40)],
    ['slash', 22, slashShape()],
    ['flash', 14, flashShape()]
  ]
  const slots = pools.flatMap(([kind, count, geometry]) => Array.from({ length: count }, () => {
    const material = new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      side: kind === 'debris' ? THREE.FrontSide : THREE.DoubleSide,
      blending: kind === 'debris' ? THREE.NormalBlending : THREE.AdditiveBlending
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.visible = false
    scene.add(mesh)
    return { kind, mesh, age: Infinity, life: 0, speed: new THREE.Vector3(), scale: new THREE.Vector3(), spin: 0 }
  }))
  const makeGlow = () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
    }))
    sprite.visible = false
    scene.add(sprite)
    return sprite
  }
  const bursts = Array.from({ length: 7 }, () => ({ sprite: makeGlow(), age: Infinity, life: .32, size: 1 }))
  const impactLight = new THREE.PointLight(mint, 0, 5.5)
  scene.add(impactLight)
  const chargeGlow = makeGlow()
  chargeGlow.material.color.setHex(gold)
  const chargeState = { actor: null, elapsed: 0, duration: 0 }

  function use(kind, x, y, z, color, life, sx, sy = sx, sz = sx) {
    const slot = slots.find(item => item.kind === kind && item.age >= item.life)
    if (!slot) return null
    const { mesh } = slot
    slot.age = 0
    slot.life = life
    slot.spin = 0
    slot.speed.set(0, 0, 0)
    slot.scale.set(sx, sy, sz)
    mesh.position.set(x, y, z)
    mesh.rotation.set(0, 0, 0)
    mesh.material.color.setHex(color)
    mesh.material.opacity = 1
    mesh.scale.copy(slot.scale)
    mesh.visible = true
    return slot
  }

  function burst(x, y, z, color, size) {
    const slot = bursts.find(item => item.age >= item.life)
    if (!slot) return
    slot.age = 0
    slot.size = size
    slot.sprite.position.set(x, y, z)
    slot.sprite.material.color.setHex(color)
    slot.sprite.material.opacity = .9
    slot.sprite.scale.setScalar(size)
    slot.sprite.visible = true
  }

  function sparks(x, y, z, color, count, force, bias = 0) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * (2 * Math.PI)
      const speed = force * (.5 + Math.random() * .75)
      const spark = use('spark', x, y, z, i % 3 ? color : white, .17 + Math.random() * .29, .7 + Math.random() * .67)
      if (!spark) break
      spark.speed.set(Math.cos(angle) * speed + bias, Math.sin(angle) * speed + 1.3, (Math.random() - .5) * 3.3)
    }
  }

  function groundRing(x, z, color, size, life) {
    const ring = use('ring', x, .055, z, color, life, size)
    if (ring) ring.mesh.rotation.x = -Math.PI / 2
  }

  function illuminate(x, y, z, color, strength) {
    impactLight.position.set(x, y, z + .38)
    impactLight.color.setHex(color)
    impactLight.intensity = strength
  }

  function lightSwing(actor, move, contact) {
    const { x, z, face } = actor
    if (move === 'jab') {
      for (let i = 0; i < 4; i++) {
        const line = use('flash', contact.x + face * (i - 1.25) * .18, contact.y + (i - 1.5) * .11, contact.z + .18, i % 2 ? white : mint, .17, .58 - i * .074, .09)
        if (line) line.speed.x = face * 3.4
      }
      return
    }
    const hook = move === 'hook'
    const arc = use('slash', (x + contact.x) * .5, contact.y - (hook ? .26 : .1), z + .35, lightColors[move], hook ? .26 : .34, hook ? 1.16 : 1.82)
    if (arc) {
      arc.mesh.rotation.set(hook ? -.1 : -1.11, face * .21, face > 0 ? -.58 : Math.PI + .58)
      arc.speed.set(face * 2.82, hook ? 2.5 : .2, 0)
      arc.spin = face * (hook ? 3.1 : -2.1)
    }
    if (!hook) {
      const echo = use('slash', x + face * .36, 1.48, z + .27, blue, .24, 1.49)
      if (echo) {
        echo.mesh.rotation.set(-1.16, face * .23, face > 0 ? -.47 : Math.PI + .47)
        echo.speed.x = face * 2.8
        echo.spin = -face * 2.3
      }
    }
  }

  function lightImpact(x, y, z, move, face) {
    const color = lightColors[move]
    const size = move === 'kick' ? .91 : move === 'hook' ? .7 : .52
    const flash = use('flash', x, y, z, color, .22, size, move === 'hook' ? size * 1.47 : size * .83)
    if (flash) flash.mesh.rotation.z = face * (move === 'hook' ? .35 : -.22)
    burst(x, y, z, color, size * 2)
    illuminate(x, y, z, color, move === 'kick' ? 36 : 24)
    sparks(x, y, z, color, move === 'kick' ? 19 : 12, move === 'kick' ? 5.25 : 3.9, face * 1.1)
  }

  function charge(actor, duration) {
    chargeState.actor = actor
    chargeState.elapsed = 0
    chargeState.duration = duration
    chargeGlow.visible = true
    chargeGlow.material.opacity = .25
    chargeGlow.position.set(actor.x + actor.face * .33, 2.5, actor.z + .27)
    chargeGlow.scale.setScalar(.8)
  }

  function cancelCharge() {
    chargeState.actor = null
    chargeGlow.visible = false
  }

  function heavySwing(actor, contact) {
    cancelCharge()
    const { x, z, face } = actor
    const arc = use('slash', contact.x, contact.y + .21, contact.z + .15, gold, .34, 1.69, 2.13)
    if (arc) {
      arc.mesh.rotation.set(-.08, face * .13, face > 0 ? .59 : Math.PI - .59)
      arc.speed.set(face * 2.9, -2.52, 0)
      arc.spin = -face * 4.5
    }
    const groundX = x + face * 1.38
    groundRing(groundX, z, gold, 1.61, .33)
    sparks(groundX, .22, z + .22, gold, 13, 4.2, face)
  }

  function heavyImpact(x, y, z) {
    use('flash', x, y, z, hot, .29, 1.42, 1.68)
    use('flash', x, y - .11, z + .03, gold, .38, .75, 1.97)
    burst(x, y, z, gold, 3.9)
    illuminate(x, y, z, gold, 74)
    groundRing(x, z, hot, 1.91, .4)
    groundRing(x, z, gold, 2.9, .54)
    sparks(x, y, z, gold, 31, 8.2)
    for (let i = 0; i < 16; i++) {
      const chip = use('debris', x + (Math.random() - .5) * .85, .15, z + (Math.random() - .5) * 1.05, i % 3 ? 0xaa6245 : gold, .34 + Math.random() * .38, .075 + Math.random() * .15)
      if (!chip) break
      chip.speed.set((Math.random() - .5) * 6.2, 1.8 + Math.random() * 3.6, (Math.random() - .5) * 5.8)
      chip.spin = (Math.random() - .5) * 19
    }
  }

  function enemySwing(actor, heavy) {
    const arc = use('slash', actor.x + actor.face * .64, 1.79, actor.z + .26, red, .22, heavy ? 1.29 : .84)
    if (arc) {
      arc.mesh.rotation.set(-.73, 0, actor.face > 0 ? -.6 : Math.PI + .6)
      arc.speed.x = actor.face * 2.7
    }
  }

  function enemyImpact(x, y, z, heavy) {
    use('flash', x, y, z, red, .25, heavy ? .95 : .61)
    burst(x, y, z, red, heavy ? 2.13 : 1.5)
    illuminate(x, y, z, red, heavy ? 45 : 26)
    sparks(x, y, z, red, heavy ? 21 : 13, heavy ? 6 : 4)
  }

  function dodge(actor) {
    groundRing(actor.x, actor.z, mint, 1.45, .29)
  }

  function update(dt) {
    impactLight.intensity *= Math.exp(-dt * 19)
    if (chargeState.actor) {
      chargeState.elapsed += dt
      const t = Math.min(1, chargeState.elapsed / chargeState.duration)
      const actor = chargeState.actor
      chargeGlow.position.copy(actor.rig.strikePoint(actor))
      chargeGlow.position.z += .14
      chargeGlow.material.opacity = .32 + t * .58
      chargeGlow.scale.setScalar(.72 + t * 1.9)
    }
    for (const slot of slots) {
      if (slot.age >= slot.life) continue
      slot.age += dt
      const { mesh, speed, scale, kind } = slot
      const t = Math.min(1, slot.age / slot.life)
      mesh.visible = t < 1
      mesh.material.opacity = (1 - t) ** 1.4
      mesh.position.addScaledVector(speed, dt)
      mesh.rotation.z += slot.spin * dt
      if (kind === 'spark') {
        speed.y -= dt * 9
        mesh.rotation.z = Math.atan2(speed.y, speed.x)
        mesh.scale.set((.12 + speed.length() * .036) * scale.x * (1 - t * .7), .032 * scale.y, .035)
      } else if (kind === 'debris') {
        speed.y -= dt * 12
        if (mesh.position.y <= .035) {
          mesh.position.y = .035
          speed.y = Math.max(0, -speed.y * .24)
          speed.x *= .72
          speed.z *= .72
        }
        mesh.rotation.x += slot.spin * dt
      } else {
        const growth = kind === 'ring' ? .28 + 1.14 * t : .73 + t * .43
        mesh.scale.copy(scale).multiplyScalar(growth)
      }
    }
    for (const slot of bursts) {
      if (slot.age >= slot.life) continue
      slot.age += dt
      const t = Math.min(1, slot.age / slot.life)
      slot.sprite.visible = t < 1
      slot.sprite.material.opacity = .99 * (1 - t) ** 2
      slot.sprite.scale.setScalar(slot.size * (.72 + t * .59))
    }
  }

  function clear() {
    cancelCharge()
    impactLight.intensity = 0
    for (const slot of slots) {
      slot.age = Infinity
      slot.mesh.visible = false
    }
    for (const slot of bursts) {
      slot.age = Infinity
      slot.sprite.visible = false
    }
  }

  return { lightSwing, lightImpact, charge, cancelCharge, heavySwing, heavyImpact, enemySwing, enemyImpact, dodge, update, clear }
}

export function makeAudio() {
  let context
  let master
  let enabled = false
  let impactNoise
  function toggle() {
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext
      if (!Audio) return false
      context = new Audio()
      master = context.createGain()
      master.gain.value = 0
      master.connect(context.destination)
      impactNoise = context.createBuffer(1, Math.floor(context.sampleRate * .33), context.sampleRate)
      const noise = impactNoise.getChannelData(0)
      for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
      const data = buffer.getChannelData(0)
      let low = 0
      for (let i = 0; i < data.length; i++) {
        low = .96 * low + .04 * (Math.random() * 2 - 1)
        data[i] = low
      }
      const rain = context.createBufferSource()
      rain.buffer = buffer
      rain.loop = true
      const gain = context.createGain()
      gain.gain.value = .27
      rain.connect(gain).connect(master)
      rain.start()
    }
    enabled = !enabled
    if (enabled) context.resume().catch(() => {})
    master.gain.setTargetAtTime(enabled ? .45 : 0, context.currentTime, .035)
    return enabled
  }

  function playImpactNoise(kind, time) {
    const spec = {
      jab: [1300, .065, .15], hook: [900, .082, .18], kick: [630, .12, .28],
      slam: [280, .2, .52], hurt: [550, .115, .22]
    }[kind]
    if (!spec) return
    const [cutoff, duration, volume] = spec
    const noise = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const level = context.createGain()
    noise.buffer = impactNoise
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(cutoff, time)
    filter.frequency.exponentialRampToValueAtTime(cutoff * .4, time + duration)
    level.gain.setValueAtTime(volume, time)
    level.gain.exponentialRampToValueAtTime(.0001, time + duration)
    noise.connect(filter).connect(level).connect(master)
    noise.start(time)
    noise.stop(time + duration)
  }

  function play(kind) {
    if (!enabled) return
    const spec = {
      swing: ['triangle', 181, 71, .105, .14],
      jab: ['triangle', 237, 81, .113, .24],
      hook: ['sawtooth', 158, 69, .151, .21],
      kick: ['triangle', 201, 46, .189, .29],
      charge: ['sine', 91, 245, .24, .18],
      heavyMiss: ['sawtooth', 133, 39, .24, .16],
      slam: ['sine', 89, 29, .31, .35],
      hurt: ['triangle', 163, 46, .22, .31],
      dodge: ['sine', 224, 56, .15, .13],
      clear: ['triangle', 392, 592, .36, .18],
      start: ['triangle', 220, 330, .18, .17],
      win: ['triangle', 330, 659, .53, .22]
    }[kind]
    if (!spec) return
    const [type, start, end, duration, level] = spec
    const time = context.currentTime
    playImpactNoise(kind, time)
    const wave = context.createOscillator()
    const envelope = context.createGain()
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = kind === 'slam' ? 360 : 720
    wave.type = type
    wave.frequency.setValueAtTime(start, time)
    wave.frequency.exponentialRampToValueAtTime(end, time + duration * .78)
    envelope.gain.setValueAtTime(.0001, time)
    envelope.gain.exponentialRampToValueAtTime(level, time + .012)
    envelope.gain.exponentialRampToValueAtTime(.0001, time + duration)
    wave.connect(envelope).connect(filter).connect(master)
    wave.start(time)
    wave.stop(time + duration)
  }
  return { toggle, play }
}
