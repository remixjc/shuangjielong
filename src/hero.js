import * as THREE from 'three'

const ramp = new THREE.DataTexture(new Uint8Array([34, 91, 156, 235]), 4, 1, THREE.RedFormat)
ramp.minFilter = ramp.magFilter = THREE.NearestFilter
ramp.needsUpdate = true

const accentMaterials = new Set(['Brow', 'EyeWhite', 'Iris', 'LipShade', 'Outline'])

function heroMaterial(name, color) {
  if (accentMaterials.has(name)) return new THREE.MeshBasicMaterial({ name, color })
  if (name === 'Brass') return new THREE.MeshStandardMaterial({ name, color, metalness: .28, roughness: .45 })
  return new THREE.MeshToonMaterial({ name, color, gradientMap: ramp })
}

export const idleDuration = 2.8
export const runDuration = .6

export function heroClipName(move, face, swing) {
  const side = face > 0 ? 'right' : 'left'
  return move === 'jab' || move === 'hook' ? `${move}_${side}_${swing}` : `${move}_${side}`
}

const wrap = (value, length) => THREE.MathUtils.euclideanModulo(value, length)

export async function loadHero() {
  const [{ GLTFLoader }, { MeshoptDecoder }, { default: heroUrl }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
    import('./assets/hero.glb?url')
  ])
  const asset = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(heroUrl)
  const root = asset.scene
  const materials = new Map()
  root.traverse(object => {
    if (!object.isSkinnedMesh) return
    const { name } = object.material
    if (!materials.has(name)) materials.set(name, heroMaterial(name, object.material.color))
    object.material = materials.get(name)
    // Animation moves the extremities outside their bind-pose bounds.
    object.frustumCulled = false
  })

  function bone(name) {
    const object = root.getObjectByName(name)
    if (!object?.isBone) throw new Error(`Invalid hero rig: missing ${name}`)
    return object
  }
  const hips = bone('Pelvis')
  const chest = bone('Spine')
  const head = bone('Head')
  const arms = ['L', 'R'].map(side => ({ arm: bone(`UpperArm_${side}`), elbow: bone(`Forearm_${side}`) }))
  const legs = ['L', 'R'].map(side => ({
    hip: bone(`Thigh_${side}`), knee: bone(`Shin_${side}`), foot: bone(`Foot_${side}`)
  }))
  const loose = ['HairTie', 'Sash', 'Skirt_L', 'Skirt_R'].map(bone)
  const mixer = new THREE.AnimationMixer(root)
  const actions = new Map(asset.animations.map(clip => {
    const action = mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1)
    action.clampWhenFinished = true
    action.setEffectiveWeight(0).play()
    action.paused = true
    return [clip.name, action]
  }))
  const active = new Set()

  function sample(name, time, weight) {
    const action = actions.get(name)
    action.time = Math.min(time, action.getClip().duration)
    action.setEffectiveWeight(weight)
    active.add(action)
  }

  function applyClips(actor, clock, running, portrait) {
    for (const action of active) action.setEffectiveWeight(0)
    active.clear()
    if (actor.attack) {
      sample(heroClipName(actor.attack.config.move, actor.face, actor.swing), actor.attack.elapsed, 1)
    } else {
      const move = portrait ? 'intro' : 'idle'
      sample(heroClipName(move, actor.face), wrap(clock + actor.phase * .13, idleDuration), 1 - running)
      if (running > 0) sample(heroClipName('run', actor.face), wrap(actor.stride, Math.PI * 2) * runDuration / (Math.PI * 2), running)
    }
    mixer.update(0)
  }

  for (const face of [-1, 1]) {
    for (const move of ['idle', 'intro', 'run', 'kick', 'slam']) {
      if (!actions.has(heroClipName(move, face))) throw new Error(`Missing hero animation: ${move}`)
    }
    for (const move of ['jab', 'hook']) {
      for (const arm of [0, 1]) {
        if (!actions.has(heroClipName(move, face, arm))) throw new Error(`Missing hero animation: ${move}`)
      }
    }
  }
  const hitMaterials = ['Jacket', 'Sash', 'Jade', 'Skin', 'Trousers'].map(name => materials.get(name))
  if (hitMaterials.some(material => !material)) throw new Error('Missing hero materials')
  return { root, hips, chest, head, arms, legs, loose, size: 1, hitMaterials, applyClips }
}
