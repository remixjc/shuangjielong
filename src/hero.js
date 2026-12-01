import * as THREE from 'three'

const outfits = {
  player: { wardrobe: 'hero', width: 1, size: 1, hit: ['Hero Midnight twill', 'Skin', 'Trousers'] },
  raider: { wardrobe: 'raider', width: 1.06, size: 1.01, hit: ['Ember Scout Twill', 'Ember Scout Skin', 'Ember Scout Leather'] },
  striker: { wardrobe: 'striker', width: .95, size: .97, hit: ['Jade Duelist Twill', 'Jade Duelist Skin', 'Jade Duelist Plate'] },
  bruiser: { wardrobe: 'bruiser', width: 1.19, size: 1.09, hit: ['Foundry Sentinel Plate', 'Foundry Sentinel Skin', 'Foundry Sentinel Leather'] },
  boss: { wardrobe: 'boss', width: 1.18, size: 1.23, hit: ['Dusk Regent Plate', 'Dusk Regent Skin', 'Dusk Regent Twill'] }
}
export const idleDuration = 2.8
export const runDuration = .6

export function heroClipName(move, face, swing) {
  const side = face > 0 ? 'right' : 'left'
  return move === 'jab' || move === 'hook' ? `${move}_${side}_${swing}` : `${move}_${side}`
}

const wrap = (value, length) => THREE.MathUtils.euclideanModulo(value, length)

export async function loadFighters(onProgress) {
  const [{ GLTFLoader }, { MeshoptDecoder }, { clone }, { default: heroUrl }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
    import('three/addons/utils/SkeletonUtils.js'),
    import('./assets/hero.glb?url')
  ])
  const asset = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(heroUrl, onProgress)
  const first = buildFighter('player', clone(asset.scene), asset.animations)
  return type => type === 'player' ? first : buildFighter(type, clone(asset.scene))
}

function buildFighter(type, root, animations) {
  const outfit = outfits[type]
  const hitMaterials = new Map()
  const otherWardrobes = []
  root.traverse(object => {
    const { wardrobe } = object.userData
    if (wardrobe && wardrobe !== outfit.wardrobe) otherWardrobes.push(object)
  })
  for (const object of otherWardrobes) object.removeFromParent()
  root.traverse(object => {
    if (!object.isSkinnedMesh) return
    const { name } = object.material
    if (outfit.hit.includes(name)) {
      if (!hitMaterials.has(name)) hitMaterials.set(name, object.material.clone())
      object.material = hitMaterials.get(name)
    }
    // The animated extremities move outside the bind-pose bounds.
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
  if (hitMaterials.size !== outfit.hit.length) throw new Error(`Missing fighter materials: ${type}`)
  const rig = { root, hips, chest, head, arms, legs, loose, size: outfit.size, width: outfit.width, hitMaterials: [...hitMaterials.values()] }
  if (!animations) return rig
  const mixer = new THREE.AnimationMixer(root)
  const actions = new Map(animations.map(clip => {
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
  return { ...rig, applyClips }
}
