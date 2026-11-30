import * as THREE from 'three'

export function makeEffects(scene, glow) {
  const sparkShape = new THREE.BoxGeometry(1, 1, 1)
  const ringShape = new THREE.RingGeometry(.81, 1, 32)
  const arcShape = new THREE.RingGeometry(.64, 1, 24, 1, 0, Math.PI * 1.13)
  const palette = [0x75fff2, 0xffb36b, 0xff637c, 0xf5fff2]
  const slots = Array.from({ length: 107 }, (_, i) => {
    const geometry = i < 79 ? sparkShape : i < 93 ? ringShape : arcShape
    const material = new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.visible = false
    scene.add(mesh)
    return { mesh, age: Infinity, life: 0, speed: new THREE.Vector3(), size: 1, kind: i < 79 ? 'spark' : i < 93 ? 'ring' : 'arc' }
  })
  const bursts = Array.from({ length: 7 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
    }))
    sprite.visible = false
    scene.add(sprite)
    return { sprite, age: Infinity, life: .29, size: 1 }
  })
  function use(kind, x, y, z, color, life, size) {
    const slot = slots.find(item => item.kind === kind && item.age >= item.life)
    if (!slot) return null
    const { mesh } = slot
    slot.age = 0
    slot.life = life
    slot.size = size
    slot.speed.set(0, 0, 0)
    mesh.position.set(x, y, z)
    mesh.rotation.set(0, 0, 0)
    mesh.material.color.setHex(color)
    mesh.material.opacity = .82
    mesh.scale.setScalar(size)
    mesh.visible = true
    return slot
  }
  function impact(x, y, z, heavy, enemy) {
    const color = palette[enemy ? 2 : heavy ? 1 : 0]
    const ring = use('ring', x, y, z + .085, color, .28, heavy ? 1.25 : .76)
    if (ring) ring.mesh.rotation.y = -.24
    if (heavy) {
      const wave = use('ring', x, .046, z, color, .42, 2.15)
      if (wave) wave.mesh.rotation.x = -Math.PI / 2
    }
    const burst = bursts.find(item => item.age >= item.life)
    if (burst) {
      burst.age = 0
      burst.size = heavy ? 2.9 : 1.72
      burst.sprite.position.set(x, y, z + .11)
      burst.sprite.material.color.setHex(color)
      burst.sprite.material.opacity = .9
      burst.sprite.scale.set(burst.size, burst.size, 1)
      burst.sprite.visible = true
    }
    for (let i = 0; i < (heavy ? 26 : 14); i++) {
      const angle = Math.random() * 2 * Math.PI
      const speed = (heavy ? 3.6 : 1.7) + Math.random() * 5.5
      const spark = use('spark', x, y, z, i % 4 ? color : palette[3], .18 + Math.random() * .34, .5 + Math.random() * .8)
      if (spark) spark.speed.set(Math.cos(angle) * speed, Math.sin(angle) * speed + 1.2, (Math.random() - .5) * 3.6)
    }
  }
  function swing(actor, heavy, enemy) {
    const color = palette[enemy ? 2 : heavy ? 1 : 0]
    const arc = use('arc', actor.x + actor.face * .63, 1.87, actor.z + .18, color, heavy ? .26 : .15, heavy ? 1.43 : .95)
    if (!arc) return
    arc.mesh.rotation.set(-.82, actor.face * .34, actor.face > 0 ? -1.27 : 1.53)
    arc.speed.x = actor.face * 3.3
  }
  function dodge(actor) {
    const ring = use('ring', actor.x, .044, actor.z, palette[0], .29, 1.45)
    if (ring) ring.mesh.rotation.x = -Math.PI / 2
  }
  function update(dt) {
    for (const slot of slots) {
      if (slot.age >= slot.life) continue
      slot.age += dt
      const { mesh, speed, size, kind } = slot
      const t = Math.min(1, slot.age / slot.life)
      mesh.visible = t < 1
      mesh.material.opacity = (1 - t) ** 1.6 * .92
      mesh.position.addScaledVector(speed, dt)
      if (kind === 'spark') {
        speed.y -= dt * 9
        mesh.rotation.z = Math.atan2(speed.y, speed.x)
        mesh.scale.set((.09 + speed.length() * .028) * size * (1 - t * .7), .033 * size, .035)
      } else {
        mesh.scale.setScalar(size * (.29 + .89 * t))
        if (kind === 'arc') mesh.rotation.z += dt * 5
      }
    }
    for (const burst of bursts) {
      if (burst.age >= burst.life) continue
      burst.age += dt
      const t = burst.age / burst.life
      burst.sprite.visible = t < 1
      burst.sprite.material.opacity = .99 * (1 - t) ** 2
      burst.sprite.scale.setScalar(burst.size * (.72 + t * .59))
    }
  }
  function clear() {
    for (const slot of slots) {
      slot.age = Infinity
      slot.mesh.visible = false
    }
    for (const burst of bursts) {
      burst.age = Infinity
      burst.sprite.visible = false
    }
  }
  return { impact, swing, dodge, update, clear }
}

export function makeAudio() {
  let context
  let master
  let enabled = false
  function toggle() {
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext
      if (!Audio) return false
      context = new Audio()
      master = context.createGain()
      master.gain.value = 0
      master.connect(context.destination)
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

  function play(kind) {
    if (!enabled) return
    const spec = {
      swing: ['triangle', 181, 71, .105, .14],
      hit: ['sawtooth', 139, 51, .135, .23],
      heavy: ['square', 91, 31, .24, .24],
      hurt: ['triangle', 163, 46, .22, .31],
      dodge: ['sine', 224, 56, .15, .13],
      clear: ['triangle', 392, 592, .36, .18],
      start: ['triangle', 220, 330, .18, .17],
      win: ['triangle', 330, 659, .53, .22]
    }[kind]
    if (!spec) return
    const [type, start, end, duration, level] = spec
    const time = context.currentTime
    const wave = context.createOscillator()
    const envelope = context.createGain()
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = kind === 'heavy' ? 380 : 720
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
