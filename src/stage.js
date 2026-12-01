import * as THREE from 'three'
import { makeWetFloor } from './wet-floor.js'

export const LEFT_EDGE = -11
export const SECTOR_ENDS = [9, 29, 49]
export const BACK_LANE = -2.65
export const FRONT_LANE = 3.05

export function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function glowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(.22, 'rgba(255,255,255,.55)')
  gradient.addColorStop(.52, 'rgba(255,255,255,.14)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(canvas)
}

function asphaltTexture() {
  const random = randomGenerator(514)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#505563'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 23000; i++) {
    const value = 48 + Math.floor(random() * 77)
    ctx.fillStyle = `rgba(${value},${value + 5},${value + 13},.42)`
    ctx.fillRect(random() * 512, random() * 512, 1 + random() * 4, 1 + random() * 2)
  }
  for (let i = 0; i < 62; i++) {
    const x = random() * 512
    const y = random() * 512
    ctx.fillStyle = i % 3 ? '#414957' : '#626d79'
    ctx.fillRect(x, y, random() * 44, 1)
    ctx.fillRect(x, y + 2, random() * 28, 1)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(17, 5)
  texture.anisotropy = 4
  return texture
}

function signTexture(title, label, tone) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 244
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#111c27'
  ctx.fillRect(0, 0, 768, 244)
  ctx.strokeStyle = tone
  ctx.lineWidth = 3
  ctx.strokeRect(8, 8, 752, 228)
  ctx.lineWidth = 1
  ctx.strokeRect(17, 17, 734, 210)
  ctx.fillStyle = tone
  ctx.fillRect(31, 44, 7, 156)
  ctx.shadowColor = tone
  ctx.shadowBlur = 13
  ctx.font = 'italic 900 101px system-ui'
  ctx.fillText(title, 55, 128, 656)
  ctx.shadowBlur = 0
  ctx.font = '700 29px monospace'
  ctx.fillText(label, 60, 187, 645)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function createStage(scene, renderer) {
  const random = randomGenerator(9402)
  const standard = (color, metalness = .22, roughness = .66) => new THREE.MeshStandardMaterial({ color, metalness, roughness })
  const basic = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, opacity, transparent: opacity < 1, depthWrite: opacity === 1, toneMapped: false })
  const materials = {
    wall: standard(0x263544), pillar: standard(0x374655), trim: standard(0x506372),
    steel: standard(0x263e4c, .54), pale: standard(0x718498, .5),
    black: standard(0x121e28), roof: standard(0x24333d), pipe: standard(0x44737f, .45),
    rust: standard(0x71483e), purple: standard(0x4d465c), container: standard(0x215564),
    yellow: standard(0xb47b43), paint: standard(0x8b9a96, .07, .84),
    cyan: basic(0x79f4f6), amber: basic(0xffb775), red: basic(0xff6477), violet: basic(0xb3a0ff),
    cyanDim: basic(0x479c9f, .56), amberDim: basic(0xb37454, .55),
    blueTube: basic(0x6dbdff), roseTube: basic(0xf272a5)
  }

  const asphalt = asphaltTexture()
  const floorGeometry = new THREE.PlaneGeometry(118, 36)
  const floor = new THREE.Mesh(
    floorGeometry,
    new THREE.MeshStandardMaterial({ map: asphalt, color: 0x838d97, metalness: .32, roughness: .47 })
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.set(19, -.025, -3)
  scene.add(floor)
  const wetFloor = makeWetFloor(renderer, floorGeometry, asphalt)
  if (wetFloor) scene.add(wetFloor.object)

  const batches = new Map()
  function box(mat, x, y, z, w, h, d, rotation = 0) {
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat).push([x, y, z, w, h, d, rotation])
  }

  const glow = glowTexture()
  const glowMaterials = new Map()
  function glowAt(color, x, y, z, width, height, opacity) {
    const key = `${color}:${opacity}`
    if (!glowMaterials.has(key)) {
      glowMaterials.set(key, new THREE.SpriteMaterial({
        map: glow, color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      }))
    }
    const sprite = new THREE.Sprite(glowMaterials.get(key))
    sprite.position.set(x, y, z)
    sprite.scale.set(width, height, 1)
    scene.add(sprite)
  }

  const reflections = new Map()
  const reflectedGeometry = new THREE.PlaneGeometry(1, 1)
  reflectedGeometry.rotateX(-Math.PI / 2)
  function reflection(color, x, z, width, length, opacity) {
    const key = `${color}:${opacity}`
    if (!reflections.has(key)) {
      reflections.set(key, {
        material: new THREE.MeshBasicMaterial({
          map: glow, color, opacity, transparent: true, depthWrite: false,
          blending: THREE.AdditiveBlending, toneMapped: false
        }),
        transforms: []
      })
    }
    reflections.get(key).transforms.push([x, .008 + random() * .011, z, width, 1, length, 0])
  }
  function lamp(kind, x, y, z, w = 1.1) {
    const color = kind === 'cyan' ? 0x44edf7 : kind === 'red' ? 0xff385e : 0xffa24e
    box(materials.black, x, y, z - .02, w + .17, .22, .19)
    box(materials[kind], x, y, z + .084, w, .069, .065)
    glowAt(color, x, y, z + .14, w * 2.3, w * 1.5, .62)
    reflection(color, x, -.72, w * 1.6, 8, .33)
    for (let i = 0; i < 12; i++) {
      reflection(color, x + (random() - .5) * w * 1.9, -3.5 + random() * 7, .25 + random() * 1.4, .035 + random() * .16, .18)
    }
  }

  for (const [x, warm] of [[-9, false], [1, true], [11, false], [21, true], [31, false], [41, true], [51, false]]) {
    const color = warm ? 0xff6da6 : 0x4aaeff
    const tube = warm ? materials.roseTube : materials.blueTube
    box(materials.black, x, 2.86, -4.46, .27, 5.12, .34)
    box(tube, x + .075, 3, -4.271, .071, 3.67, .056)
    box(tube, x + .45, 4.89, -4.271, .81, .058, .056)
    glowAt(color, x + .12, 3.05, -4.21, 2.43, 5.75, .54)
    reflection(color, x + .08, -1.85, .82, 6.8, .43)
    const light = new THREE.PointLight(color, 34, 13, 2)
    light.position.set(x + .22, 2.62, -3.86)
    scene.add(light)
  }

  const distant = [0x273c52, 0x333c57, 0x3e4764, 0x40516b].map(color => new THREE.MeshBasicMaterial({ color }))
  const windows = [0x437b92, 0x675d87, 0x98805e].map(color => basic(color, .7))
  for (let row = 0; row < 2; row++) {
    const z = -24 + row * 7
    for (let x = -46; x < 84; x += 3.2 + random() * 1.3) {
      const height = 5 + random() * (row ? 8 : 13)
      const w = 2.3 + random() * 2.1
      const mat = distant[(random() * distant.length) | 0]
      box(mat, x, height / 2 - 2, z, w, height, 2)
      box(mat, x, height - 1.91, z, w * .51, .39, 1.4)
      if (random() > .5) {
        box(mat, x, height - 1.2, z, .07, 1.4, .08)
        box(materials.red, x, height - .47, z, .1, .07, .1)
      }
      for (let y = 3; y < height - 2.3; y += .57) {
        for (let column = -w * .35; column < w * .39; column += .43) {
          if (random() > .69) box(windows[(random() * 3) | 0], x + column, y, z + 1.007, .14 + random() * .09, .086, .025)
        }
      }
    }
  }

  for (let x = -31; x < 76; x += 10) {
    const c = x + 5
    const isDoor = (x + 31) % 20 === 0
    box(materials.wall, c, 2.48, -6.1, 9.92, 4.96, 1.6)
    box(materials.steel, c, .46, -5.16, 9.96, .92, .3)
    box(materials.black, c, 5, -6.43, 9.95, .31, 2.58)
    box(materials.trim, c, 5.13, -5.04, 9.84, .11, .12)
    box(materials.pillar, x, 2.58, -4.93, .42, 5.16, .62)
    box(materials.trim, x + .17, 2.55, -4.57, .085, 4.98, .11)
    box(materials.pale, x, .3, -4.56, .56, .6, .22)
    box(materials.steel, c, 4.88, -4.95, 9.47, .18, .28)
    box(materials.pipe, c, 4.62, -4.99, 9.47, .1, .16)
    box(materials.trim, c, .88, -4.99, 9.77, .075, .16)
    for (let y = 1.06; y < 4.5; y += .73) box(materials.steel, c, y, -5.25, 9.64, .029, .09)

    if (isDoor) {
      box(materials.pillar, c + .81, 1.73, -4.99, 5.2, 3.47, .36)
      box(materials.black, c + .81, 1.64, -4.75, 4.75, 3.25, .15)
      box(materials.steel, c + .81, 1.66, -4.64, 4.35, 3.04, .09)
      for (let j = 0; j < 15; j++) {
        box(j % 3 ? materials.trim : materials.pillar, c + .81, .25 + j * .2, -4.573, 4.29, .055, .043)
      }
      for (const side of [-1, 1]) {
        const post = c + .81 + side * 2.4
        box(materials.yellow, post, 1.56, -4.56, .17, 2.75, .14)
        for (let j = 0; j < 8; j++) box(materials.black, post, .42 + j * .32, -4.472, .19, .098, .04, -.35)
      }
      lamp(x === 29 ? 'red' : 'amber', c + .8, 3.58, -4.56, 2.25)
    } else {
      box(materials.black, c, 3.12, -5.24, 8.97, 1.54, .15)
      for (let j = 0; j < 7; j++) {
        const pane = c - 3.81 + j * 1.27
        box(materials.steel, pane, 3.16, -5.138, 1.12, 1.18, .09)
        box(j % 3 === 1 ? materials.cyanDim : materials.black, pane, 3.1, -5.07, 1.02, .88, .044)
        box(materials.black, pane, 3.18, -5.033, 1.09, .047, .033)
        box(materials.trim, pane + .52, 3.17, -5.013, .055, 1.28, .049)
      }
      lamp('cyan', c + 2.86, 2.02, -5.02, 1.22)
    }

    const lampX = x + .72
    box(materials.pipe, lampX, 3.74, -4.18, .09, 7.35, .09)
    box(materials.black, lampX, .28, -4.18, .29, .56, .28)
    box(materials.pipe, lampX, 7.37, -3.69, .095, .09, 1.08)
    lamp(x % 3 === 0 ? 'amber' : 'cyan', lampX, 7.24, -3.13, .5)

    for (let j = 0; j < 6; j++) {
      const xx = x + .46 + j * 1.61
      box(materials.black, xx, 0, 3.58, 1.52, .03, .066)
      box(materials.pale, xx, .02, 3.73, 1.24, .024, .044)
      box(j % 3 ? materials.cyanDim : materials.amberDim, xx, .024, -3.37, 1.09, .028, .045)
    }
  }

  for (const [x, title, label, tone] of [
    [-3.55, 'DOCK 07', 'NIGHT FREIGHT  /  BAY A', '#74f7ef'],
    [16.5, 'TRANSIT', 'RESTRICTED  /  BAY B', '#c2a9ff'],
    [36.3, 'TERMINAL', 'CONTROL ROOM  /  BAY C', '#ff986a']
  ]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.17, 1.64), new THREE.MeshBasicMaterial({
      map: signTexture(title, label, tone), toneMapped: false
    }))
    sign.position.set(x, 5.83, -4.76)
    scene.add(sign)
    box(materials.black, x, 5.83, -4.86, 5.35, 1.77, .17)
    box(materials.pipe, x - 2, 5.33, -5.12, .11, 1.63, .13)
    box(materials.pipe, x + 2, 5.33, -5.12, .11, 1.63, .13)
    glowAt(new THREE.Color(tone), x, 5.75, -4.72, 6.2, 3.1, .25)
  }

  for (const [x, z, mat] of [[-12, -9.4, materials.rust], [4, -10.9, materials.purple], [12, -9.4, materials.container], [24, -9.4, materials.rust], [44, -10.2, materials.container], [54, -9.5, materials.purple]]) {
    box(mat, x, 3.68, z, 7, 7.35, 2.82)
    box(materials.black, x, 7.38, z, 7.15, .09, 2.83)
    box(materials.trim, x, 5.13, z + 1.46, 7.04, .11, .12)
    for (let rib = -3.31; rib < 3.5; rib += .33) box(materials.steel, x + rib, 6.13, z + 1.44, .071, 2.4, .083)
  }

  for (const x of [-18.8, -5.3, 6.8, 15.6, 26.6, 35, 46.7, 54.4]) {
    const z = -3.86
    box(materials.black, x, .12, z, 1.65, .24, .84)
    box(materials.steel, x, .57, z, 1.48, .8, .71)
    box(materials.pillar, x, 1.01, z, 1.58, .09, .8)
    for (const side of [-1, 1]) box(materials.pale, x + side * .57, .57, z + .365, .068, .76, .041)
    for (let j = 0; j < 4; j++) box(j % 2 ? materials.black : materials.yellow, x - .34 + j * .205, .64, z + .39, .19, .093, .034, -.34)
  }
  for (const x of [-21, -10.4, 9.02, 29.02, 49.02, 59]) {
    for (const z of [-3.23, 3.88]) {
      box(materials.black, x, .13, z, .57, .26, .56)
      box(materials.yellow, x, .67, z, .17, 1.14, .18)
      box(materials.black, x, .98, z, .182, .19, .185)
      box(materials.amber, x, 1.27, z, .19, .09, .19)
      glowAt(0xffa057, x, 1.28, z + .13, .48, .48, .47)
    }
  }
  for (let x = -25; x < 65; x += 1.88) {
    box(materials.paint, x, .012, 4.36, .96, .014, .064)
    box(materials.black, x, .012, -1.87, 1.67, .015, .031)
  }
  for (const x of [-12, 8.9, 28.9, 48.9]) {
    for (let i = 0; i < 13; i++) box(i % 2 ? materials.black : materials.yellow, x, .02, -3.15 + i * .55, .62, .019, .27)
  }

  const transform = new THREE.Object3D()
  function buildBatch(geometry, material, entries) {
    const mesh = new THREE.InstancedMesh(geometry, material, entries.length)
    entries.forEach(([x, y, z, w, h, d, r], i) => {
      transform.position.set(x, y, z)
      transform.scale.set(w, h, d)
      transform.rotation.set(0, 0, r)
      transform.updateMatrix()
      mesh.setMatrixAt(i, transform.matrix)
    })
    scene.add(mesh)
  }
  const cube = new THREE.BoxGeometry(1, 1, 1)
  for (const [mat, entries] of batches) buildBatch(cube, mat, entries)
  for (const { material, transforms } of reflections.values()) buildBatch(reflectedGeometry, material, transforms)

  const gates = SECTOR_ENDS.map((edge, i) => {
    if (i === 2) return null
    const group = new THREE.Group()
    const stripe = new THREE.MeshBasicMaterial({ color: 0xff706e, transparent: true, opacity: .52, toneMapped: false })
    for (let z = -3.1; z < 3.4; z += .45) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(.07, .036, .29), stripe)
      beam.position.set(edge, .054, z)
      group.add(beam)
    }
    group.userData.stripe = stripe
    scene.add(group)
    return group
  })

  return { gates, glow, wetFloor }
}

export function makeRain(scene) {
  const count = 570
  const random = randomGenerator(205)
  const points = new Float32Array(count * 6)
  const drops = Array.from({ length: count }, () => [random() * 43 - 21.5, random() * 13, random() * 24 - 12, .13 + random() * .44])
  const geometry = new THREE.BufferGeometry()
  const attribute = new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', attribute)
  const mesh = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
    color: 0xb4dafa, transparent: true, opacity: .37, depthWrite: false, toneMapped: false
  }))
  mesh.frustumCulled = false
  scene.add(mesh)
  const splashes = new THREE.InstancedMesh(new THREE.RingGeometry(.89, 1, 14), new THREE.MeshBasicMaterial({
    color: 0x8ebee3, transparent: true, opacity: .25, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false
  }), 46)
  splashes.frustumCulled = false
  splashes.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  scene.add(splashes)
  const dropTransform = new THREE.Object3D()
  dropTransform.rotation.x = -Math.PI / 2
  const splashTimes = new Float32Array(splashes.count).fill(1)
  const splashPositions = Array.from({length: splashes.count}, () => [0, 0])
  let splashIndex = 0
  return (dt, cameraX, enabled) => {
    mesh.visible = splashes.visible = enabled
    if (!enabled) return
    for (let i = 0; i < count; i++) {
      const drop = drops[i]
      drop[1] -= 15 * dt
      drop[0] += 3.1 * dt
      if (drop[1] < .04) {
        if (drop[2] > -4 && drop[2] < 7 && Math.abs(drop[0]) < 12 && i % 6 === 0) {
          splashTimes[splashIndex] = 0
          splashPositions[splashIndex][0] = drop[0] + cameraX
          splashPositions[splashIndex][1] = drop[2]
          splashIndex = (splashIndex + 1) % splashes.count
        }
        drop[1] = 11 + random() * 2
        drop[0] = random() * 43 - 21.5
      }
      const [x, y, z, len] = drop
      const k = i * 6
      points[k] = x + cameraX
      points[k + 1] = y
      points[k + 2] = z
      points[k + 3] = x + cameraX - len * .29
      points[k + 4] = y + len
      points[k + 5] = z
    }
    attribute.needsUpdate = true
    splashTimes.forEach((age, i) => {
      splashTimes[i] += dt
      const [x, z] = splashPositions[i]
      dropTransform.position.set(x, .034, z)
      dropTransform.scale.setScalar(age < .34 ? .04 + age * .63 : 0)
      dropTransform.updateMatrix()
      splashes.setMatrixAt(i, dropTransform.matrix)
    })
    splashes.instanceMatrix.needsUpdate = true
  }
}
