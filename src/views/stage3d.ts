import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { makeRng } from '../core/rng'

export { createSpeedGuard, pickView } from './pickView'

export interface Stage {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  moon: THREE.DirectionalLight
  /** Throws once the graphics context is lost, so the caller can switch to the simple view. */
  render(dtMs: number): void
  stats(): { drawCalls: number; triangles: number }
  dispose(): void
}

export const NIGHT = 0x0b1430

/** The shared look of both scenes: cool moonlight from above, bloom, and a warm and blue grade. */
export function createStage(root: HTMLElement): Stage {
  const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' })
  const canvas = renderer.domElement
  canvas.className = 'view'
  root.prepend(canvas)
  root.dataset.view = '3d' // the page styles the words differently over a scene
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.info.autoReset = false // the effects draw too, and they count

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(NIGHT)
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 80)

  const moon = new THREE.DirectionalLight(0x8fb0ff, 1.7)
  moon.position.set(-3, 9, 2)
  scene.add(moon, new THREE.HemisphereLight(0x5f7fd0, 0x1a1420, 0.55))

  const sky = nightSky()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const environment = pmrem.fromScene(sky, 0.04)
  pmrem.dispose()
  disposeAll(sky)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.5

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer, target)
  composer.addPass(new RenderPass(scene, camera))
  // The pass works at half the screen size.
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.38, 0.55, 0.95))
  composer.addPass(new OutputPass())
  composer.addPass(new ShaderPass(GRADE))

  let lost = false
  const onLost = () => (lost = true)
  canvas.addEventListener('webglcontextlost', onLost)

  let width = 0, height = 0
  const fit = () => {
    const w = root.clientWidth || window.innerWidth
    const h = root.clientHeight || window.innerHeight
    if (w === width && h === height) return
    width = w; height = h
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
    composer.setSize(w, h)
  }
  fit()

  return {
    scene,
    camera,
    moon,
    render(dtMs) {
      if (lost) throw new Error('The graphics context was lost')
      fit()
      renderer.info.reset()
      composer.render(dtMs / 1000)
    },
    stats: () => ({ drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    dispose() {
      canvas.removeEventListener('webglcontextlost', onLost)
      disposeAll(scene)
      environment.dispose()
      for (const pass of composer.passes) pass.dispose()
      composer.dispose()
      renderer.dispose()
      renderer.forceContextLoss() // phones allow only a few at once
      canvas.remove()
      delete root.dataset.view
    },
  }
}

function disposeAll(scene: THREE.Scene) {
  scene.traverse(o => {
    const mesh = o as THREE.Mesh
    mesh.geometry?.dispose()
    for (const m of [mesh.material ?? []].flat()) {
      for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose()
      m.dispose()
    }
    if (o instanceof THREE.InstancedMesh) o.dispose()
    if (o instanceof THREE.Light) o.dispose()
  })
}

/** What brass, glass and damp stone reflect: a dark sky, a soft moon panel and a warm glow low down. */
function nightSky(): THREE.Scene {
  const s = new THREE.Scene()
  s.background = new THREE.Color(0x0a1024)
  const panel = (color: number, power: number, w: number, h: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
    m.position.set(x, y, z)
    m.lookAt(0, 0, 0)
    s.add(m)
  }
  panel(0x9dbbff, 7, 5, 4, -4, 7, -3)
  panel(0x5a7bd0, 2, 8, 2, 6, 3, -5)
  panel(0xff9a3c, 3, 6, 1.5, 0, 0.5, 8)
  return s
}

/** Blue into the shadows, warmth into the lights, and darker corners. */
const GRADE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c += vec3(-0.03, 0.002, 0.05) * (1.0 - smoothstep(0.0, 0.45, l));
      c *= mix(vec3(1.0), vec3(1.06, 1.0, 0.92), smoothstep(0.35, 0.9, l));
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.9);
      c *= 1.0 - 0.75 * smoothstep(0.18, 0.62, dot(d, d) * 1.6);
      gl_FragColor = vec4(c, 1.0);
    }`,
}

// ---- Materials, drawn in code once and shared by both scenes ----

const SIZE = 256

/** Smooth noise that repeats at the edges. Returns 0 to 1. */
function noise(seed: number) {
  const rng = makeRng(seed)
  const N = 64
  const grid = Array.from({ length: N * N }, rng)
  const at = (x: number, y: number, period: number) => grid[((y % period + period) % period) * N + ((x % period + period) % period)]
  const layer = (u: number, v: number, period: number) => {
    const x = u * period, y = v * period
    const x0 = Math.floor(x), y0 = Math.floor(y)
    const fx = x - x0, fy = y - y0
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
    const top = at(x0, y0, period) * (1 - sx) + at(x0 + 1, y0, period) * sx
    const low = at(x0, y0 + 1, period) * (1 - sx) + at(x0 + 1, y0 + 1, period) * sx
    return top * (1 - sy) + low * sy
  }
  return (u: number, v: number, period = 4, layers = 4) => {
    let sum = 0, weight = 0
    for (let i = 0, p = period, w = 1; i < layers && p <= N; i++, p *= 2, w /= 2) { sum += w * layer(u, v, p); weight += w }
    return sum / weight
  }
}

type Pixel = (u: number, v: number) => number | [number, number, number]
const painted = new Map<string, HTMLCanvasElement>()

/** Paints a picture pixel by pixel, once, then reuses it for every round. */
export function paint(name: string, pixel: Pixel, color = false, w = SIZE, h = SIZE): THREE.Texture {
  let canvas = painted.get(name)
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const g = canvas.getContext('2d')!
    const image = g.createImageData(w, h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = pixel(x / w, 1 - y / h)
      const [r, gr, b] = typeof p === 'number' ? [p, p, p] : p
      image.data.set([r * 255, gr * 255, b * 255, 255], (y * w + x) * 4)
    }
    g.putImageData(image, 0, 0)
    painted.set(name, canvas)
  }
  const t = new THREE.CanvasTexture(canvas)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  if (color) t.colorSpace = THREE.SRGBColorSpace
  return t
}

const stoneNoise = noise(11), woodNoise = noise(23), tileNoise = noise(37), dampNoise = noise(51)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

export const materials = {
  /** Volcanic stone: pitted, and damp in patches so it catches the lamplight. */
  stone: () => new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: paint('stone', (u, v) => {
      const n = 0.55 + 0.45 * stoneNoise(u, v, 4, 5)
      return [n * 0.98, n * 0.95, n * 0.9]
    }, true),
    bumpMap: paint('stone-bump', (u, v) => {
      const pit = stoneNoise(u + 0.37, v, 32, 2)
      return 0.75 * stoneNoise(u, v, 8, 4) + (pit < 0.32 ? 0 : 0.25)
    }),
    bumpScale: 2.2,
    roughness: 1,
    roughnessMap: paint('stone-damp', (u, v) => mix(0.3, 0.95, THREE.MathUtils.smoothstep(dampNoise(u, v, 3, 4), 0.36, 0.62))),
  }),
  /** Old dark hardwood with a long grain. Tint it with vertex colors for painted boards. */
  wood: () => new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: paint('wood', (u, v) => {
      const grain = 0.5 + 0.5 * Math.sin((u * 14 + woodNoise(u, v * 0.25, 4, 3) * 3) * Math.PI * 2)
      const n = 0.6 + 0.25 * grain + 0.15 * woodNoise(u, v, 16, 2)
      return [n, n * 0.96, n * 0.9]
    }, true),
    bumpMap: paint('wood-bump', (u, v) => {
      const board = Math.abs(((u * 6) % 1) - 0.5) > 0.46 ? 0 : 0.6
      return board + 0.4 * woodNoise(u * 4, v * 0.5, 8, 3)
    }),
    bumpScale: 1.5,
    roughness: 0.72,
  }),
  /** Fired clay, uneven from tile to tile. */
  tile: () => new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: paint('tile', (u, v) => {
      const n = 0.6 + 0.4 * tileNoise(u, v, 4, 5)
      return [n, n * 0.93, n * 0.88]
    }, true),
    bumpMap: paint('tile-bump', (u, v) => tileNoise(u, v, 16, 3)),
    bumpScale: 1.2,
    roughness: 0.62,
  }),
  /** Panes of capiz shell in a wooden grid, glowing from inside. */
  capiz: () => {
    const glow = paint('capiz', (u, v) => {
      const x = (u * 4) % 1, y = (v * 5) % 1
      const edge = Math.min(x, 1 - x, y, 1 - y)
      if (edge < 0.07) return [0.03, 0.015, 0.01]
      const pane = 0.75 + 0.25 * tileNoise(Math.floor(u * 4) / 4 + 0.1, Math.floor(v * 5) / 5 + 0.1, 16, 1)
      const shell = pane * (0.72 + 0.28 * stoneNoise(u, v, 16, 3)) * (0.75 + 0.25 * Math.min(1, edge * 5))
      return [shell, shell * 0.68, shell * 0.32]
    }, true, 128, 160)
    return new THREE.MeshStandardMaterial({
      color: 0x6b6455, roughness: 0.35, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 1.6,
    })
  },
}
