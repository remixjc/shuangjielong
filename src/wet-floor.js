import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'

const shader = {
  name: 'Wet asphalt',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    grain: { value: null },
    pixel: { value: new THREE.Vector2() },
    time: { value: 0 }
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 mirrorPosition;
    varying vec3 worldPosition;
    void main() {
      mirrorPosition = textureMatrix * vec4(position, 1.0);
      worldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D grain;
    uniform vec2 pixel;
    uniform float time;
    varying vec4 mirrorPosition;
    varying vec3 worldPosition;
    void main() {
      vec2 ground = worldPosition.xz;
      float grit = texture2D(grain, ground * vec2(0.157, 0.139)).r;
      float water = sin(ground.x * 1.36 + sin(ground.y * 1.54))
                  + 0.72 * cos(ground.y * 2.51 - ground.x * 0.26)
                  + 0.29 * sin(dot(ground, vec2(5.7, 4.2))) + (grit - 0.08) * 2.2;
      float puddle = smoothstep(-0.44, 0.71, water);
      float ripple = sin(ground.y * 28.0 + ground.x * 1.9 + time * 8.0)
                   + 0.46 * sin(ground.x * 14.0 - ground.y * 19.0 - time * 6.1);
      vec2 uv = mirrorPosition.xy / mirrorPosition.w;
      uv += vec2(ripple * 0.0026, (grit - 0.08) * 0.017);
      vec2 blur = pixel * mix(3.4, 0.65, puddle);
      vec3 reflected = texture2D(tDiffuse, uv).rgb * 0.42
                     + texture2D(tDiffuse, uv + blur).rgb * 0.15
                     + texture2D(tDiffuse, uv - blur).rgb * 0.15
                     + texture2D(tDiffuse, uv + vec2(-blur.x, blur.y)).rgb * 0.14
                     + texture2D(tDiffuse, uv + vec2(blur.x, -blur.y)).rgb * 0.14;
      float grazing = 1.0 - normalize(cameraPosition - worldPosition).y;
      float inFrame = smoothstep(0.0, 0.04, min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)));
      float strength = mix(0.14, 0.70, puddle) * (0.56 + 0.44 * grazing);
      reflected *= vec3(0.79, 0.89, 1.0);
      gl_FragColor = vec4(reflected, strength * inFrame);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
}

export function makeWetFloor(renderer, geometry, grain) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) return null
  const mirror = new Reflector(geometry, { multisample: 0, clipBias: .003, shader })
  mirror.name = 'Rain puddles'
  mirror.rotation.x = -Math.PI / 2
  mirror.position.set(19, -.017, -3)
  mirror.material.uniforms.grain.value = grain
  mirror.material.transparent = true
  mirror.material.depthWrite = false
  mirror.renderOrder = -2

  const target = mirror.getRenderTarget()
  // Draw the reflection before the main pass so nested rendering cannot disturb its viewport.
  const capture = mirror.onBeforeRender.bind(mirror)
  mirror.onBeforeRender = THREE.Object3D.prototype.onBeforeRender
  let skip = false
  let lastCapture = -Infinity
  return {
    object: mirror,
    resize(width, height) {
      const reflectionWidth = Math.min(width, width < 680 ? 384 : 640)
      const reflectionHeight = Math.min(height, Math.max(128, Math.round(reflectionWidth * height / width)))
      target.setSize(reflectionWidth, reflectionHeight)
      mirror.material.uniforms.pixel.value.set(1 / reflectionWidth, 1 / reflectionHeight)
      skip = width < 920
      mirror.forceUpdate = true
    },
    render(scene, camera, time) {
      mirror.material.uniforms.time.value = time
      const now = performance.now()
      if (skip && !mirror.forceUpdate && now - lastCapture < 29) return
      lastCapture = now
      camera.updateMatrixWorld()
      mirror.updateWorldMatrix(true, false)
      capture(renderer, scene, camera)
    },
    refresh() {
      mirror.forceUpdate = true
    }
  }
}
