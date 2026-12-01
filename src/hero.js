import * as THREE from 'three'

const outfits = {
  player: { width: 1, size: 1 },
  raider: { width: 1.06, size: 1.01, jacket: 0x873e49, skin: 0xc6997e, hair: 0x403734 },
  striker: { width: .95, size: .97, jacket: 0x5d578b, skin: 0xe0af93, hair: 0x473637 },
  bruiser: { width: 1.19, size: 1.09, jacket: 0x916146, skin: 0xb68c72, hair: 0x50443d },
  boss: { width: 1.18, size: 1.23, jacket: 0x383244, skin: 0xcfac99, hair: 0x888589 }
}
export const idleDuration = 2.8
export const runDuration = .6

export function heroClipName(move, face, swing) {
  const side = face > 0 ? 'right' : 'left'
  return move === 'jab' || move === 'hook' ? `${move}_${side}_${swing}` : `${move}_${side}`
}

const wrap = (value, length) => THREE.MathUtils.euclideanModulo(value, length)

export async function loadFighters() {
  const [{ GLTFLoader }, { MeshoptDecoder }, { clone }, { default: heroUrl }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
    import('three/addons/utils/SkeletonUtils.js'),
    import('./assets/hero.glb?url')
  ])
  const asset = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(heroUrl)
  const first = buildFighter('player', clone(asset.scene), asset.animations)
  return type => type === 'player' ? first : buildFighter(type, clone(asset.scene))
}

function buildFighter(type, root, animations) {
  const outfit = outfits[type]
  const tied = type === 'player' || type === 'striker'
  const coat = type === 'boss' || type === 'bruiser'
  const materials = new Map()
  root.traverse(object => {
    if (!object.isSkinnedMesh) return
    const { name } = object.material
    if (name === (tied ? 'HairShort' : 'HairTied') || (coat ? name === 'FittedShirt' || name === 'ArmSkin' : name === 'Jacket') ||
        (name === 'Sash' && type !== 'player')) {
      object.visible = false
      return
    }
    if (!materials.has(name)) {
      const material = object.material.clone()
      if (outfit.jacket && (name === 'Jacket' || name === 'FittedShirt')) material.color.setHex(outfit.jacket)
      if (outfit.skin && (name === 'Skin' || name === 'ArmSkin')) material.color.setHex(outfit.skin)
      if (outfit.hair && name.startsWith('Hair')) material.color.setHex(outfit.hair)
      materials.set(name, material)
    }
    object.material = materials.get(name)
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
  const hitMaterials = [coat ? 'Jacket' : 'FittedShirt', 'Skin', 'Trousers'].map(name => materials.get(name))
  if (hitMaterials.some(material => !material)) throw new Error('Missing fighter materials')
  const rig = { root, hips, chest, head, arms, legs, loose, size: outfit.size, width: outfit.width, hitMaterials }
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
