import { writeFileSync } from 'node:fs'
import { Scene, Matrix4, Vector3, Quaternion } from 'three'
import { buildFighterModel } from '../src/fighter-model.js'
import { makeFighter } from '../src/fighter.js'
import { heroClipName, idleDuration, runDuration } from '../src/hero.js'
import { heavy, lightChain } from '../src/moves.js'

const output = process.argv[2]
if (!output) throw new Error('Usage: node scripts/hero-source.mjs /path/to/hero.json')

const rig = buildFighterModel('player')
rig.root.updateMatrixWorld(true)
const bones = []
const meshes = []
const materialNames = new Set()
rig.root.traverse(object => {
  if (object.isGroup && object !== rig.root && object.name) bones.push(object)
  if (!object.isMesh) return
  let bone = object.parent
  while (!bone.name) bone = bone.parent
  const { geometry, material } = object
  materialNames.add(material)
  meshes.push({
    bone: bone.name, material: material.name, positions: [...geometry.attributes.position.array],
    normals: [...geometry.attributes.normal.array], triangles: [...geometry.index.array],
    matrix: object.matrixWorld.toArray()
  })
})

function parentOf(bone) {
  let parent = bone.parent
  while (!parent.name) parent = parent.parent
  return parent === rig.root ? undefined : parent
}
const restBones = bones.map(bone => ({
  name: bone.name, parent: parentOf(bone)?.name,
  position: bone.getWorldPosition(new Vector3()).toArray()
}))

const fighter = makeFighter(new Scene(), null, 'player', rig)
const actor = { x: 0, z: 0, vx: 0, vz: 0, phase: 0, stride: 0, dodge: 0, stun: 0, swing: 0, flash: 0 }
const fps = 120
const clips = []
const localMatrix = new Matrix4()
const rotation = new Quaternion()
const position = new Vector3()
const scale = new Vector3()

function samplePose() {
  rig.root.updateMatrixWorld(true)
  return bones.map(bone => {
    const parent = parentOf(bone) ?? rig.root
    localMatrix.copy(parent.matrixWorld).invert().multiply(bone.matrixWorld)
    localMatrix.decompose(position, rotation, scale)
    return { position: position.toArray(), rotation: rotation.toArray() }
  })
}

function capture(name, duration, frame, loop = false) {
  const count = Math.round(duration * fps)
  const poses = []
  for (let i = 0; i <= count; i++) {
    frame(i / count, i / fps)
    poses.push(samplePose())
  }
  if (loop) {
    const blendFrames = Math.min(count, 12)
    for (let j = count - blendFrames + 1; j <= count; j++) {
      const weight = (j - count + blendFrames) / blendFrames
      poses[j].forEach((pose, i) => {
        pose.position = position.fromArray(pose.position).lerp(new Vector3(...poses[0][i].position), weight).toArray()
        pose.rotation = rotation.fromArray(pose.rotation).slerp(new Quaternion(...poses[0][i].rotation), weight).toArray()
      })
    }
  }
  clips.push({ name, poses })
}

for (const face of [-1, 1]) {
  Object.assign(actor, { face, vx: 0, stride: 0, attack: null })
  for (const mode of ['idle', 'intro']) {
    capture(heroClipName(mode, face), idleDuration, (_, time) => {
      fighter.pose(actor, time, .25, mode === 'intro' ? 0 : undefined)
    }, true)
  }
  actor.vx = face * 6
  capture(heroClipName('run', face), runDuration, (phase, time) => {
    actor.stride = phase * Math.PI * 2
    fighter.pose(actor, time, .25)
  }, true)
  Object.assign(actor, { vx: 0, stride: 0 })
  for (const config of [...lightChain, heavy]) {
    for (const swing of config.move === 'jab' || config.move === 'hook' ? [0, 1] : [config.move === 'kick' ? 1 - Number(face > 0) : 0]) {
      actor.swing = swing
      actor.attack = { config, elapsed: 0 }
      capture(heroClipName(config.move, face, swing), config.duration, (phase, time) => {
        actor.attack.elapsed = phase * config.duration
        fighter.pose(actor, time, .25)
      })
    }
  }
}

const materials = [...materialNames].map(({ name, color }) => ({ name, color: color.toArray() }))
writeFileSync(output, JSON.stringify({ fps, bones: restBones, meshes, materials, clips }))
