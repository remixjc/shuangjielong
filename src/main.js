import * as THREE from 'three'
import { makeAudio, makeEffects } from './effects.js'
import { makeFighter } from './fighter.js'
import { loadFighters } from './hero.js'
import { heavy, lightChain } from './moves.js'
import { BACK_LANE, createStage, FRONT_LANE, LEFT_EDGE, makeRain, SECTOR_ENDS } from './stage.js'

const ui = Object.fromEntries([
  'view', 'cabinet', 'intro', 'start', 'sound', 'fullscreen', 'hud', 'hp-value', 'hp-bar', 'zone-label', 'zone-steps',
  'score', 'pause', 'boss-hud', 'boss-bar', 'combo', 'combo-count', 'callout', 'advance', 'damage',
  'modal', 'modal-kicker', 'modal-title', 'modal-detail', 'modal-action', 'home', 'touch', 'stick', 'stick-knob', 'load-error'
].map(id => [id.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()), document.getElementById(id)]))

const { clamp, lerp } = THREE.MathUtils
const keyboard = new Set()
const directions = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']
const actions = ['KeyJ', 'KeyK', 'Space']
const touch = { pointer: null, x: 0, z: 0 }
const enemyTypes = {
  raider: { health: 38, speed: 2.45, damage: 9, windup: .47, recovery: 1.32, points: 280 },
  striker: { health: 32, speed: 3.2, damage: 8, windup: .37, recovery: 1.12, points: 350 },
  bruiser: { health: 66, speed: 1.85, damage: 14, windup: .64, recovery: 1.64, points: 530 },
  boss: { health: 162, speed: 2.13, damage: 19, windup: .62, recovery: 1.28, points: 2200 }
}
const zones = [
  { name: '集装卸货区', opponents: [['raider', -.05, -.3], ['raider', 3.56, .8], ['striker', 6.15, -1.4]] },
  { name: '货运通道', opponents: [['raider', 14, .25], ['bruiser', 17.5, -1.1], ['striker', 21.6, 1.66], ['raider', 25, -1.72]] },
  { name: '末端装卸台', opponents: [['striker', 35, -.65], ['boss', 41, .18], ['raider', 44, 1.42]] }
]
const audio = makeAudio()
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

let mode = 'intro'
let renderer
let scene
let camera
let stage
let rain
let effects
let player
let opponents
let keyLight
let cameraX = -7.5
let score = 0
let combo = 0
let bestCombo = 0
let comboTime = 0
let clock = 0
let zoneIndex = 0
let unlocked = false
let calloutTime = 0
let endDelay = 0
let hitStop = 0
let shake = 0
let cameraImpact = 0
let introMix = 1
let queuedAction = null
let queueTime = 0
let lightStep = 0
let chainTime = 0
let pendingRender = 0

function makeActor(type, x, z, phase, model) {
  const actor = { type, rig: makeFighter(scene, stage.glow, type, model), phase }
  resetActor(actor, x, z)
  return actor
}

function resetActor(actor, x, z) {
  const spec = enemyTypes[actor.type]
  Object.assign(actor, {
    x, z, spawnX: x, spawnZ: z, hp: spec?.health ?? 100, vx: 0, vz: 0, stride: actor.phase,
    face: spec ? -1 : 1, hidden: false, dead: false, deadTime: 0, flash: 0, stun: 0,
    attack: null, dodge: 0, invulnerable: 0, dodgeWait: 0, knock: 0, swing: 0,
    cooldown: 1.22 + actor.phase * .13, activeAge: 0, dx: 0, dz: 0
  })
}

export async function createGame(report) {
  renderer = new THREE.WebGLRenderer({ canvas: ui.view, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.4 : 1.7))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.16
  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x18263c)
  scene.fog = new THREE.FogExp2(0x233147, .033)
  camera = new THREE.PerspectiveCamera(38, 1, .1, 100)
  scene.add(new THREE.HemisphereLight(0xc5d9ff, 0x50413f, 1.65))

  const moon = new THREE.DirectionalLight(0x91bfff, 2.02)
  moon.position.set(-4, 9, -5)
  scene.add(moon)
  const rim = new THREE.DirectionalLight(0x5bbdff, 1.95)
  rim.position.set(7, 3.6, -2.4)
  scene.add(rim)
  const fill = new THREE.DirectionalLight(0xffcfb8, 1.06)
  fill.position.set(5, 3, 7)
  scene.add(fill)
  keyLight = new THREE.PointLight(0xffddbf, 19, 12, 2)
  keyLight.position.set(-2, 3.5, 3.5)
  scene.add(keyLight)

  report('download')
  const buildModel = await loadFighters(transfer => report('download', transfer)).catch(error => {
    console.warn('Using the built-in hero and opponents after asset loading failed.', error)
  })
  report('stage')
  // Paint the preparation state before synchronous scene setup and the first draw.
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  if (renderer.getContext().isContextLost()) throw new Error('WebGL context lost during startup')
  stage = createStage(scene, renderer)
  rain = makeRain(scene)
  effects = makeEffects(scene, stage.glow)
  player = makeActor('player', -3.5, .25, .9, buildModel?.('player'))
  opponents = zones.map(zone => zone.opponents.map(([type, x, z], i) => makeActor(type, x, z, 1.2 + i * 1.84, buildModel?.(type))))
  let previousWidth = 0
  let previousHeight = 0
  const resize = () => {
    const width = ui.view.clientWidth
    const height = ui.view.clientHeight
    if (!width || !height || (width === previousWidth && height === previousHeight)) return
    previousWidth = width
    previousHeight = height
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    stage.wetFloor?.resize(width, height)
    render(0)
  }
  new ResizeObserver(resize).observe(ui.view)
  titleScreen()
  resize()
  if (renderer.getContext().isContextLost()) throw new Error('WebGL context lost on the first frame')
  let previous = performance.now()
  function frame(now) {
    pendingRender = requestAnimationFrame(frame)
    const dt = Math.min(.04, (now - previous) / 1000)
    previous = now
    if (mode === 'paused') return
    render(dt)
  }
  pendingRender = requestAnimationFrame(frame)
  return Boolean(buildModel)
}

function updateCamera(dt) {
  const narrow = camera.aspect < 1.35
  const portrait = camera.aspect < .93
  const displayPortrait = camera.aspect < .85
  const reduced = reducedMotion.matches
  if (mode === 'intro') introMix = 1
  else introMix = reduced ? 0 : Math.max(0, introMix - dt * 2.5)
  const opening = introMix * introMix * (3 - 2 * introMix)
  const combatCenter = clamp(player.x + (narrow ? .67 : 1.56), narrow ? -8 : -5.7, narrow ? 47 : 45.7)
  cameraX = lerp(cameraX, combatCenter, 1 - Math.exp(-dt * 5.0))
  shake = Math.max(0, shake - dt * 2.9)
  cameraImpact = Math.max(0, cameraImpact - dt * 2.1)
  const shakeX = reduced ? 0 : Math.sin(clock * 113) * shake
  const shakeY = reduced ? 0 : Math.cos(clock * 96) * shake * .64
  const push = reduced ? 0 : cameraImpact * cameraImpact * .95
  const drift = reduced ? 0 : Math.sin(clock * .83) * .17
  const closeDistance = displayPortrait ? 5.5 : narrow ? 6.85 : 6.6
  const titleFocusX = displayPortrait ? .13 : narrow ? 1.55 : 2.5
  const battleDepth = portrait ? 13.3 : narrow ? 11.82 : 10.8
  const fov = lerp(portrait ? 43 : narrow ? 40 : 39, displayPortrait ? 43 : 34, opening) - push * 2.8
  if (camera.fov !== fov) {
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
  camera.position.set(
    lerp(cameraX + .39, player.x + .59 + drift, opening) + shakeX,
    lerp(portrait ? 5.2 : 4.62, displayPortrait ? 2.26 : 2.46, opening) + shakeY,
    lerp(battleDepth - push, player.z + closeDistance, opening)
  )
  camera.lookAt(
    lerp(cameraX + .05, player.x - titleFocusX, opening),
    lerp(portrait ? 1.60 : 1.85, displayPortrait ? 1.16 : 1.65, opening),
    lerp(-.62, player.z, opening)
  )
}

function render(dt) {
  if (mode !== 'paused') {
    clock += dt
    if (mode === 'playing') {
      if (hitStop > 0) hitStop -= dt
      else updateGame(dt)
    }
  }
  updateCamera(dt)
  rain(dt, mode === 'intro' ? player.x : cameraX, !reducedMotion.matches)
  keyLight.position.set(player.x + .85, 3.5, player.z + 3.35)
  stage.gates.forEach(gate => {
    if (gate) gate.userData.stripe.opacity = .31 + Math.sin(clock * 5) * .18
  })

  poseFighter(player, dt)
  for (const fighters of opponents) {
    for (const actor of fighters) poseFighter(actor, dt)
  }
  if (mode !== 'paused') effects.update(dt)
  ui.damage.style.opacity = mode === 'playing' ? Math.min(1, player.flash * 6) : 0
  stage.wetFloor?.render(scene, camera, reducedMotion.matches ? 0 : clock)
  renderer.render(scene, camera)
}

function poseFighter(actor, dt) {
  const portraitYaw = mode === 'intro'
    ? Math.atan2(camera.position.x - actor.x, camera.position.z - actor.z) + actor.face * .53
    : undefined
  actor.rig.pose(actor, clock, dt, portraitYaw)
}

function titleScreen() {
  mode = 'intro'
  resetInput()
  resetActor(player, -3.5, .36)
  introMix = 1
  stage.wetFloor?.refresh()
  opponents.forEach((fighters, index) => fighters.forEach((actor, i) => {
    resetActor(actor, actor.spawnX, actor.spawnZ)
    actor.hidden = index !== 0
    if (index === 0) {
      actor.x = [-5.95, -.5, 3.1][i]
      actor.z = [-2.7, -1.25, -1.66][i]
    }
  }))
  stage.gates.forEach(gate => { if (gate) gate.visible = true })
  effects.clear()
  ui.intro.hidden = false
  ui.hud.hidden = ui.modal.hidden = ui.bossHud.hidden = ui.combo.hidden = ui.callout.hidden = ui.advance.hidden = ui.touch.hidden = true
}

function startGame() {
  mode = 'playing'
  resetInput()
  effects.clear()
  resetActor(player, -4.8, .28)
  opponents.forEach((fighters, index) => fighters.forEach(actor => {
    resetActor(actor, actor.spawnX, actor.spawnZ)
    actor.hidden = index !== 0
  }))
  stage.gates.forEach(gate => { if (gate) gate.visible = true })
  score = combo = bestCombo = comboTime = zoneIndex = endDelay = hitStop = shake = cameraImpact = 0
  stage.wetFloor?.refresh()
  unlocked = false
  resetChain()
  ui.intro.hidden = ui.modal.hidden = ui.bossHud.hidden = ui.advance.hidden = true
  ui.hud.hidden = ui.touch.hidden = false
  ui.hud.inert = false
  cameraX = camera.aspect < 1.35 ? -4.2 : -3.4
  if (reducedMotion.matches) introMix = 0
  audio.play('start')
  announce('战斗开始', 1.15)
  updateHud()
  ui.cabinet.focus({ preventScroll: true })
}

function announce(message, duration) {
  ui.callout.textContent = message
  ui.callout.hidden = false
  calloutTime = duration
}

function updateHud() {
  ui.hpValue.textContent = player.hp
  ui.hpBar.style.transform = `scaleX(${player.hp / 100})`
  ui.zoneLabel.textContent = `区域 0${zoneIndex + 1} / 03`
  Array.from(ui.zoneSteps.children).forEach((step, i) => step.classList.toggle('active', i <= zoneIndex))
  ui.score.textContent = String(score).padStart(6, '0')
  ui.combo.hidden = combo < 2
  ui.comboCount.textContent = `${combo}×`
  const boss = opponents[zoneIndex].find(actor => actor.type === 'boss')
  ui.bossHud.hidden = !boss || boss.dead
  if (boss) ui.bossBar.style.transform = `scaleX(${boss.hp / enemyTypes.boss.health})`
}

function tickActor(actor, dt, minX, maxX) {
  actor.flash = Math.max(0, actor.flash - dt)
  actor.stun = Math.max(0, actor.stun - dt)
  actor.invulnerable = Math.max(0, actor.invulnerable - dt)
  actor.cooldown = Math.max(0, actor.cooldown - dt)
  actor.dodgeWait = Math.max(0, actor.dodgeWait - dt)
  actor.knock *= Math.exp(-dt * 7)
  actor.x = clamp(actor.x + (actor.vx + actor.knock) * dt, minX, maxX)
  actor.z = clamp(actor.z + actor.vz * dt, BACK_LANE, FRONT_LANE)
  actor.stride += Math.hypot(actor.vx, actor.vz) * dt * 2.36
  if (actor.dead) {
    actor.deadTime += dt
    actor.hidden = actor.deadTime > 1.21
  }
}

function updateGame(dt) {
  const current = opponents[zoneIndex]
  const minX = zoneIndex ? SECTOR_ENDS[zoneIndex - 1] - .75 : LEFT_EDGE
  const edge = SECTOR_ENDS[zoneIndex]
  const maxX = unlocked && zoneIndex < zones.length - 1 ? edge + .75 : edge - .27
  const active = current.filter(actor => !actor.dead)
  if (queuedAction) {
    queueTime -= dt
    if (queueTime <= 0) queuedAction = null
  }
  if (chainTime > 0) {
    chainTime -= dt
    if (chainTime <= 0) resetChain()
  }
  updatePlayer(active, dt)
  tickActor(player, dt, minX, maxX)
  for (const actor of current) {
    if (actor.hidden) continue
    updateEnemy(actor, active, dt)
    tickActor(actor, dt, minX + .25, edge - .32)
  }
  if (player.dead) {
    endDelay += dt
    if (endDelay > .74) showModal('lost')
  } else if (unlocked && zoneIndex < zones.length - 1 && player.x > edge + .11) {
    zoneIndex++
    resetChain()
    unlocked = false
    ui.advance.hidden = true
    opponents[zoneIndex].forEach(actor => { actor.hidden = false })
    announce(zones[zoneIndex].name, 1.35)
  } else if (!unlocked && current.every(actor => actor.dead)) {
    unlocked = true
    score += 650
    if (zoneIndex < zones.length - 1) {
      stage.gates[zoneIndex].visible = false
      player.hp = Math.min(100, player.hp + 32)
      ui.advance.hidden = false
      audio.play('clear')
      announce('区域清除', 1.2)
    }
  } else if (unlocked && zoneIndex === zones.length - 1) {
    endDelay += dt
    if (endDelay > 1.12) {
      score += player.hp * 20
      audio.play('win')
      showModal('won')
    }
  }
  if (comboTime > 0) {
    comboTime -= dt
    if (comboTime <= 0) combo = 0
  }
  if (calloutTime > 0) {
    calloutTime -= dt
    if (calloutTime <= 0) ui.callout.hidden = true
  }
  updateHud()
}

function moveInput() {
  const right = Number(keyboard.has('KeyD') || keyboard.has('ArrowRight'))
  const left = Number(keyboard.has('KeyA') || keyboard.has('ArrowLeft'))
  const down = Number(keyboard.has('KeyS') || keyboard.has('ArrowDown'))
  const up = Number(keyboard.has('KeyW') || keyboard.has('ArrowUp'))
  const x = right - left + touch.x
  const z = down - up + touch.z
  const size = Math.max(1, Math.hypot(x, z))
  return [x / size, z / size]
}

function beginAttack(actor, config) {
  actor.attack = { config, elapsed: 0, fired: false }
  actor.swing = 1 - actor.swing
}

function updatePlayer(active, dt) {
  player.vx = player.vz = 0
  if (player.dead) return
  const [x, z] = moveInput()
  const dir = Math.sign(x)
  if (player.dodge > 0) {
    player.dodge = Math.max(0, player.dodge - dt)
    player.vx = player.dx * 10.1
    player.vz = player.dz * 8.75
    return
  }
  if (queuedAction === 'Space' && !player.dodgeWait && (!player.attack || player.attack.fired)) {
    player.dodge = .32
    player.dodgeWait = .55
    player.invulnerable = .39
    player.stun = 0
    player.attack = null
    resetChain()
    player.dx = x || (z ? 0 : player.face)
    player.dz = z
    if (dir) player.face = dir
    queuedAction = null
    effects.dodge(player)
    audio.play('dodge')
    return
  }
  if (player.stun > 0) return
  if (player.attack) {
    player.vx = player.face * (player.attack.fired ? .72 : 2.15)
    advanceAttack(player, active, dt)
    return
  }
  if (dir) player.face = dir
  if (queuedAction === 'KeyJ' || queuedAction === 'KeyK') {
    const isHeavy = queuedAction === 'KeyK'
    const config = isHeavy ? heavy : lightChain[lightStep]
    const inRange = active.filter(actor => Math.abs(actor.z - player.z) < config.lane && Math.abs(actor.x - player.x) < config.range)
    const target = inRange.reduce((closest, actor) => {
      if (!closest) return actor
      const weight = rival => Math.abs(rival.x - player.x) + Math.abs(rival.z - player.z) * 1.2 + (Math.sign(rival.x - player.x) === player.face ? 0 : .67)
      return weight(actor) < weight(closest) ? actor : closest
    }, null)
    if (target && !dir && Math.abs(target.x - player.x) > .15) player.face = Math.sign(target.x - player.x)
    beginAttack(player, config)
    if (isHeavy) {
      resetChain()
      effects.charge(player, config.windup)
      audio.play('charge')
    } else {
      lightStep = (lightStep + 1) % lightChain.length
      chainTime = lightStep ? config.duration + .36 : 0
    }
    queuedAction = null
    return
  }
  player.vx = x * 6
  player.vz = z * 4.7
}

function updateEnemy(actor, active, dt) {
  actor.vx = actor.vz = 0
  if (actor.dead || actor.stun > 0 || player.dead) return
  actor.activeAge += dt
  if (actor.attack) {
    if (actor.attack.config.heavy && actor.attack.elapsed < actor.attack.config.windup * .55) {
      actor.vx = actor.face * .81
    }
    advanceAttack(actor, [player], dt)
    return
  }

  const spec = enemyTypes[actor.type]
  const x = player.x - actor.x
  const z = player.z - actor.z
  const dx = Math.abs(x)
  const dz = Math.abs(z)
  const isBoss = actor.type === 'boss'
  const range = isBoss ? 2.27 : actor.type === 'bruiser' ? 1.92 : 1.65
  const lane = isBoss ? 1.33 : .87
  if (dx > .11) actor.face = Math.sign(x)
  const limit = 1.6 + actor.phase * .13
  if (dx > 8 + actor.phase * .17 && actor.activeAge < limit) return
  const ready = actor.cooldown <= 0 && dx < range && dz < lane
  const attacking = active.some(other => other !== actor && other.attack && !other.attack.fired)
  if (ready && !attacking) {
    beginAttack(actor, {
      windup: spec.windup, duration: spec.windup + .31, damage: spec.damage,
      range, lane, knockback: isBoss ? 4.1 : 2.8, stun: isBoss ? .34 : .25,
      heavy: isBoss || actor.type === 'bruiser'
    })
    actor.cooldown = spec.windup + spec.recovery
    return
  }

  const targetLane = z + Math.sin(actor.phase * 2.2) * Math.min(.82, dx * .18)
  actor.vx = dx > range * .81 ? Math.sign(x) * spec.speed : dx < .66 ? -Math.sign(x) * .65 : 0
  actor.vz = clamp(targetLane * 2.35, -spec.speed * .78, spec.speed * .78)
  for (const other of active) {
    if (actor === other) continue
    const separationX = actor.x - other.x
    const separationZ = actor.z - other.z
    const distance = Math.hypot(separationX, separationZ)
    if (distance > .04 && distance < 1.05) {
      const repel = (1.05 - distance) * 2.3 / distance
      actor.vx += separationX * repel
      actor.vz += separationZ * repel
    }
  }
}

function advanceAttack(actor, targets, dt) {
  const attack = actor.attack
  attack.elapsed += dt
  const { config } = attack
  if (!attack.fired && attack.elapsed >= config.windup) {
    attack.fired = true
    const isPlayer = actor === player
    let contact
    if (isPlayer) {
      // Evaluate the exported contact pose before producing particles or scoring the hit.
      const elapsed = attack.elapsed
      attack.elapsed = config.windup
      actor.rig.pose(actor, clock, 0)
      contact = actor.rig.strikePoint(actor)
      if (config.heavy) effects.heavySwing(actor, contact)
      else effects.lightSwing(actor, config.move, contact)
      attack.elapsed = elapsed
    } else effects.enemySwing(actor, config.heavy)
    let touched = false
    for (const target of targets) {
      if (target.dead || target.invulnerable > 0) continue
      const x = (target.x - actor.x) * actor.face
      const z = Math.abs(target.z - actor.z)
      if (x < (config.heavy ? -.81 : -.42) || x > config.range || z > config.lane) continue
      strike(actor, target, config, contact)
      touched = true
    }
    if (isPlayer) {
      if (touched) attack.elapsed = config.windup
      audio.play(touched ? config.move : config.heavy ? 'heavyMiss' : 'swing')
    }
    else audio.play(touched ? 'hurt' : 'swing')
  }
  if (attack.elapsed >= config.duration) actor.attack = null
}

function strike(actor, target, config, contact) {
  const isPlayer = target === player
  target.hp = Math.max(0, target.hp - config.damage)
  target.flash = config.heavy ? .19 : .13
  target.stun = target.type === 'boss' ? config.stun * .62 : config.stun
  target.attack = null
  target.knock = actor.face * config.knockback
  target.vx = target.vz = 0
  if (isPlayer) {
    target.invulnerable = .57
    combo = comboTime = 0
    resetChain()
    effects.cancelCharge()
  } else {
    combo++
    comboTime = 2.2
    bestCombo = Math.max(bestCombo, combo)
    score += config.damage * 4 + Math.min(10, combo) * 10
  }
  if (target.hp === 0) {
    target.dead = true
    if (!isPlayer) score += enemyTypes[target.type].points
  }
  const finisher = config.move === 'kick'
  hitStop = Math.max(hitStop, config.heavy ? .067 : finisher ? .046 : .035)
  shake = Math.max(shake, config.heavy ? .23 : finisher ? .16 : .12)
  if (!isPlayer && (config.heavy || finisher)) cameraImpact = config.heavy ? 1 : .73
  const impactX = target.x - actor.face * .16
  const boss = target.type === 'boss'
  const impactY = contact ? clamp(contact.y + (boss ? .23 : 0), 1.45, boss ? 2.8 : 2.54) : 1.82
  const impactZ = target.z + .28
  if (isPlayer) effects.enemyImpact(impactX, impactY, impactZ, config.heavy)
  else if (config.heavy) effects.heavyImpact(impactX, impactY, impactZ)
  else effects.lightImpact(impactX, impactY, impactZ, config.move, actor.face)
}

function resetChain() {
  lightStep = 0
  chainTime = 0
}

function resetInput() {
  keyboard.clear()
  queuedAction = null
  touch.pointer = null
  touch.x = touch.z = 0
  ui.stickKnob.style.transform = ''
  for (const button of ui.touch.querySelectorAll('.pressed')) button.classList.remove('pressed')
}

function queueAction(code) {
  if (mode !== 'playing' || player.dead) return
  if (code === 'Space' && player.dodgeWait >= .16) return
  queuedAction = code
  queueTime = code === 'Space' ? .32 : .42
}

function showModal(next) {
  mode = next
  if (mode !== 'paused') effects.cancelCharge()
  resetInput()
  ui.touch.hidden = true
  ui.hud.inert = true
  ui.modal.hidden = false
  const copy = {
    paused: ['PAUSE', '游戏暂停', '按 Esc 或选择继续，返回战斗。', '继续战斗'],
    lost: ['GAME OVER', '战斗失利', `得分 ${score.toLocaleString('zh-CN')} · 最高连击 ${bestCombo}`, '再试一次'],
    won: ['STAGE CLEAR', '关卡完成', `码头已肃清 · 得分 ${score.toLocaleString('zh-CN')} · 最高连击 ${bestCombo}`, '再玩一次']
  }[mode]
  ui.modalKicker.textContent = copy[0]
  ui.modalTitle.textContent = copy[1]
  ui.modalDetail.textContent = copy[2]
  ui.modalAction.textContent = copy[3]
  ui.modalAction.focus({ preventScroll: true })
}

function resume() {
  mode = 'playing'
  ui.modal.hidden = true
  ui.touch.hidden = false
  ui.hud.inert = false
  ui.cabinet.focus({ preventScroll: true })
}

function togglePause() {
  if (mode === 'playing') showModal('paused')
  else if (mode === 'paused') resume()
}

ui.cabinet.tabIndex = -1
ui.start.addEventListener('click', startGame)
ui.pause.addEventListener('click', togglePause)
ui.modalAction.addEventListener('click', () => mode === 'paused' ? resume() : startGame())
ui.home.addEventListener('click', () => {
  titleScreen()
  ui.start.focus({ preventScroll: true })
})
ui.sound.addEventListener('click', () => {
  const on = audio.toggle()
  ui.sound.setAttribute('aria-pressed', String(on))
  ui.sound.title = on ? '关闭声音' : '开启声音'
  ui.sound.setAttribute('aria-label', ui.sound.title)
})

const exitFullscreen = ui.fullscreen.cloneNode(true)
exitFullscreen.removeAttribute('id')
exitFullscreen.classList.add('fullscreen-exit')
exitFullscreen.setAttribute('aria-label', '退出全屏')
exitFullscreen.title = '退出全屏'
exitFullscreen.hidden = true
ui.cabinet.append(exitFullscreen)
function syncFullscreen() {
  const full = document.fullscreenElement === ui.cabinet || ui.cabinet.classList.contains('fullscreen-fallback')
  exitFullscreen.hidden = !full
  ui.fullscreen.setAttribute('aria-pressed', String(full))
  ui.fullscreen.title = full ? '退出全屏' : '进入全屏'
  ui.fullscreen.setAttribute('aria-label', ui.fullscreen.title)
}
async function toggleFullscreen() {
  if (document.fullscreenElement === ui.cabinet) {
    await document.exitFullscreen()
  } else if (ui.cabinet.classList.contains('fullscreen-fallback')) {
    ui.cabinet.classList.remove('fullscreen-fallback')
  } else {
    try {
      await ui.cabinet.requestFullscreen()
    } catch {
      ui.cabinet.classList.add('fullscreen-fallback')
    }
  }
  syncFullscreen()
}
ui.fullscreen.addEventListener('click', toggleFullscreen)
exitFullscreen.addEventListener('click', toggleFullscreen)
document.addEventListener('fullscreenchange', syncFullscreen)

window.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  const { code } = event
  if (code === 'Tab' && !ui.modal.hidden) {
    event.preventDefault()
    const buttons = exitFullscreen.hidden ? [ui.modalAction, ui.home] : [ui.modalAction, ui.home, exitFullscreen]
    const current = buttons.indexOf(document.activeElement)
    buttons[(current + (event.shiftKey ? buttons.length - 1 : 1)) % buttons.length].focus()
    return
  }
  if (code === 'Escape' && !event.repeat && ui.loadError.hidden) {
    if (ui.cabinet.classList.contains('fullscreen-fallback')) toggleFullscreen()
    else togglePause()
    return
  }
  if (mode !== 'playing') return
  if (directions.includes(code)) {
    event.preventDefault()
    keyboard.add(code)
  } else if (actions.includes(code) && !(code === 'Space' && event.target instanceof HTMLButtonElement)) {
    event.preventDefault()
    if (!event.repeat) queueAction(code)
  }
})
window.addEventListener('keyup', event => keyboard.delete(event.code))
window.addEventListener('blur', resetInput)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'playing') togglePause()
})

function updateStick(event) {
  const bounds = ui.stick.getBoundingClientRect()
  const radius = bounds.width * .37
  const x = (event.clientX - bounds.left - bounds.width / 2) / radius
  const z = (event.clientY - bounds.top - bounds.height / 2) / radius
  const magnitude = Math.hypot(x, z)
  const scale = magnitude > .13 ? 1 / Math.max(1, magnitude) : 0
  touch.x = x * scale
  touch.z = z * scale
  ui.stickKnob.style.transform = `translate(${touch.x * radius}px, ${touch.z * radius}px)`
}
ui.stick.addEventListener('pointerdown', event => {
  if (touch.pointer !== null || mode !== 'playing') return
  touch.pointer = event.pointerId
  ui.stick.setPointerCapture(event.pointerId)
  updateStick(event)
})
ui.stick.addEventListener('pointermove', event => {
  if (event.pointerId === touch.pointer) updateStick(event)
})
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  ui.stick.addEventListener(type, event => {
    if (event.pointerId !== touch.pointer) return
    touch.pointer = null
    touch.x = touch.z = 0
    ui.stickKnob.style.transform = ''
  })
}
for (const button of ui.touch.querySelectorAll('button')) {
  button.addEventListener('pointerdown', event => {
    event.preventDefault()
    button.setPointerCapture(event.pointerId)
    button.classList.add('pressed')
    queueAction(button.dataset.action)
  })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, () => button.classList.remove('pressed'))
  }
  button.addEventListener('click', event => {
    if (!event.detail) queueAction(button.dataset.action)
  })
}

ui.view.addEventListener('webglcontextlost', event => {
  event.preventDefault()
  cancelAnimationFrame(pendingRender)
  if (ui.cabinet.hasAttribute('data-boot')) return
  if (mode === 'playing') togglePause()
  ui.loadError.textContent = '3D 画面已中断，请重新加载页面。'
  ui.loadError.hidden = false
  ui.start.disabled = true
  ui.modalAction.disabled = true
})
