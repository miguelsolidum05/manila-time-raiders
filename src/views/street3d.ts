import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeRng } from '../core/rng'
import { calm } from '../ui/feel'
import type { SneakView } from './types'
import { createStage, materials, paint, NIGHT, type Stage } from './stage3d'

const JAR_BOTTOM = 0.2, JAR_HEIGHT = 1.0
const FLAME_Y = 1.62
const DROPS = 26
const SPARKS = 40
const UP = new THREE.Vector3(0, 1, 0)
const rngFor = (seed: number) => makeRng(seed)

type Place = [x: number, y: number, z: number]

/** A tiny lamplit street of old Manila, seen from above like a model box. The lamp is the biggest thing in it. */
export function createStreetView(root: HTMLElement): SneakView & { stage: Stage } {
  const stage = createStage(root)
  try { return buildStreet(stage) } catch (e) { stage.dispose(); throw e }
}

function buildStreet(stage: Stage): SneakView & { stage: Stage } {
  const { scene, camera } = stage
  camera.position.set(0, 6.5, 6.1)
  camera.lookAt(0, 0.62, -0.75)
  scene.fog = new THREE.Fog(NIGHT, 9, 19)

  const windows = addHouses(scene)
  addPaving(scene)
  addPlants(scene)
  const lamp = addLamp(scene)
  const guard = addGuard(scene)
  const mist = addMist(scene)
  const puddles = addPuddles(scene)
  const drops = addDrops(scene)
  const sparks = addSparks(scene)

  let time = 0
  let slosh = 0      // how far the oil swings
  let phase = 0
  let lean = 0       // the flame lags behind the hand
  let alarm = 0      // 0 quiet, 1 the street is dark and the lantern is out
  let flare = 0      // a short brightening: a handover or a win
  let win = 0        // every window lights up
  let shownOil = -1
  let spills = 0

  const draw: SneakView['draw'] = (s, dtMs) => {
    const dt = Math.min(0.1, dtMs / 1000)
    time += dt
    const ease = (rate: number) => 1 - Math.exp(-dt * rate)
    if (shownOil < 0) shownOil = s.oil01
    shownOil += (s.oil01 - shownOil) * ease(5)

    const push = Math.min(1.4, s.joltLevel)
    slosh = Math.max(slosh * Math.exp(-dt * 1.6), push * 0.8)
    phase += dt * (5 + push * 3)
    lean += (Math.sin(phase * 0.5) * push * 0.9 - lean) * ease(7)
    flare *= Math.exp(-dt * 1.8)
    alarm += ((s.guard === 'quiet' ? 0 : 1) - alarm) * ease(s.guard === 'quiet' ? 2.5 : 9)

    lamp.oil(shownOil, slosh, phase)
    // The flame shrinks as the oil goes, and fastest near the end, so the danger shows without reading the number.
    const strength = 0.22 + 0.78 * THREE.MathUtils.smoothstep(shownOil, -0.05, 0.7)
    lamp.flame(s.oil01 <= 0 ? 0 : strength * (1 + flare * 0.6), lean, time)
    windows.emissiveIntensity = THREE.MathUtils.lerp(1.15 + 0.08 * Math.sin(time * 1.3), 0.015, alarm) * (1 + win * 1.1)
    guard(alarm, time)
    mist(time)
    drops.step(dt)
    sparks.step(dt)
    win *= Math.exp(-dt * 0.5)
    stage.render(dtMs)
  }

  const view = {
    stage,
    draw,
    effect(kind: Parameters<SneakView['effect']>[0]) {
      if (kind === 'jolt' || kind === 'caught') {
        slosh = 1.5
        drops.splash()
        puddles(spills++)
      } else if (kind === 'handover') flare = 0.7
      else if (kind === 'won') { flare = calm() ? 0.5 : 1.6; win = calm() ? 0.4 : 1; sparks.rise() }
    },
    dispose: () => stage.dispose(),
  }
  // Draw once now, behind the "stay still" screen, so shaders are ready before the walk begins.
  draw({ oil01: 1, joltLevel: 0, guard: 'quiet', status: 'playing' }, 0)
  return view
}

// ---- Building blocks ----

const at = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0) => g.translate(x, y, z)

/** A box whose texture keeps the same scale whatever its size. */
function box(w: number, h: number, d: number, scale = 1.2) {
  const g = new THREE.BoxGeometry(w, h, d)
  const uv = g.attributes.uv
  const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
  for (let i = 0; i < uv.count; i++) {
    const [su, sv] = sizes[Math.floor(i / 4)]
    uv.setXY(i, (uv.getX(i) * su) / scale, (uv.getY(i) * sv) / scale)
  }
  return g
}

function tint(g: THREE.BufferGeometry, hex: number) {
  const c = new THREE.Color(hex)
  const n = g.attributes.position.count
  const colors = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3)
  return g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}

function mesh(scene: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, cast = true) {
  const o = new THREE.Mesh(g, m)
  o.castShadow = cast
  o.receiveShadow = true
  scene.add(o)
  return o
}

/** The ground is a little uneven, as old streets are. Fixed once built. */
const ground = (x: number, z: number) =>
  0.035 * Math.sin(x * 2.1 + z * 0.7) + 0.03 * Math.sin(z * 1.7 - x * 0.9) - 0.03 * Math.exp(-x * x * 3)

// ---- Houses: stone below, wood and capiz above, clay tiles on top ----

interface House { x: number; z: number; turn: number; w: number; d: number; tall: number; paint: number; panels: number }

// They curve around the lamp and close the far end of the street.
const HOUSES: House[] = [
  { x: -2.3, z: 1.35, turn: Math.PI / 2 - 0.1, w: 1.9, d: 1.5, tall: 0.95, paint: 0x5d4028, panels: 4 },
  { x: 2.32, z: 1.15, turn: -Math.PI / 2 + 0.12, w: 2.0, d: 1.5, tall: 1.0, paint: 0x3f5a50, panels: 4 },
  { x: -2.3, z: -0.85, turn: Math.PI / 2 + 0.04, w: 1.9, d: 1.5, tall: 1.12, paint: 0x47605f, panels: 4 },
  { x: 2.28, z: -1.05, turn: -Math.PI / 2 - 0.06, w: 1.85, d: 1.5, tall: 1.05, paint: 0x6d4a2c, panels: 4 },
  { x: -1.98, z: -3.0, turn: Math.PI / 2 - 0.42, w: 1.9, d: 1.5, tall: 1.05, paint: 0x6a4427, panels: 4 },
  { x: 2.02, z: -3.15, turn: -Math.PI / 2 + 0.5, w: 1.9, d: 1.5, tall: 1.18, paint: 0x4d5f49, panels: 4 },
  { x: -0.72, z: -5.0, turn: 0.2, w: 2.1, d: 1.5, tall: 1.2, paint: 0x3f5a50, panels: 5 },
  { x: 1.65, z: -5.35, turn: -0.3, w: 2.0, d: 1.5, tall: 1.05, paint: 0x5d4028, panels: 4 },
]

function addHouses(scene: THREE.Scene): THREE.MeshStandardMaterial {
  const stone: THREE.BufferGeometry[] = [], wood: THREE.BufferGeometry[] = [], capiz: THREE.BufferGeometry[] = []
  const tiles: THREE.Matrix4[] = []

  for (const h of HOUSES) {
    const m = new THREE.Matrix4().makeRotationY(h.turn).setPosition(h.x, 0, h.z)
    const S: THREE.BufferGeometry[] = [], W: THREE.BufferGeometry[] = [], C: THREE.BufferGeometry[] = []
    const dark = 0x2c1b10, trim = 0x7c5a38
    const up = 0.78, front = h.d / 2, over = 0.1

    // stone ground floor with a carriage door and a small barred window
    S.push(at(box(h.w, up, h.d, 0.9), 0, up / 2, 0))
    S.push(at(box(h.w + 0.06, 0.09, h.d + 0.06), 0, 0.045, 0))
    for (const side of [-1, 1]) S.push(at(box(0.13, up, 0.05), side * (h.w / 2 - 0.07), up / 2, front + 0.02))
    const door = h.x < 0 ? -0.3 : 0.28
    S.push(at(box(0.62, 0.68, 0.07), door, 0.34, front))
    W.push(tint(at(box(0.48, 0.6, 0.05, 0.5), door, 0.3, front + 0.03), dark))
    W.push(tint(at(box(0.03, 0.6, 0.02), door, 0.3, front + 0.06), trim))
    W.push(tint(at(box(0.3, 0.26, 0.04, 0.3), -door * 1.75, 0.46, front + 0.005), dark))

    // wooden upper floor, hanging over the street
    const y0 = up, y1 = up + h.tall, f2 = front + over
    W.push(tint(at(box(h.w + 0.12, h.tall, h.d + over, 0.8), 0, (y0 + y1) / 2, over / 2), h.paint))
    W.push(tint(at(box(h.w + 0.2, 0.07, h.d + over + 0.1), 0, y0 + 0.02, over / 2), trim))
    W.push(tint(at(box(h.w + 0.2, 0.06, h.d + over + 0.1), 0, y1 - 0.05, over / 2), trim))
    for (let i = 0; i < 6; i++) W.push(tint(at(box(0.06, 0.08, 0.2), (i / 5 - 0.5) * h.w * 0.94, y0 - 0.05, front + 0.05), dark))

    // capiz windows in sliding frames, with small rails below
    const bay = (h.w + 0.02) / h.panels, sill = y0 + 0.34, tall = h.tall - 0.48
    for (let i = 0; i < h.panels; i++) {
      const x = (i - (h.panels - 1) / 2) * bay
      const pane = at(new THREE.PlaneGeometry(bay - 0.09, tall), x, sill + tall / 2, f2 + 0.012)
      C.push(pane)
      W.push(tint(at(box(0.055, h.tall - 0.08, 0.06), x - bay / 2, (y0 + y1) / 2, f2 + 0.02), trim))
      for (let r = 0; r < 4; r++) W.push(tint(at(box(0.022, 0.2, 0.03), x + (r - 1.5) * (bay / 5), y0 + 0.18, f2 + 0.03), trim))
    }
    W.push(tint(at(box(0.055, h.tall - 0.08, 0.06), (h.panels / 2) * bay, (y0 + y1) / 2, f2 + 0.02), trim))
    W.push(tint(at(box(h.w + 0.12, 0.045, 0.09), 0, sill - 0.02, f2 + 0.03), trim))

    // a tiled roof: two slopes, with a ridge
    const run = h.d / 2 + 0.34, rise = 0.62, slope = Math.atan2(rise, run), length = Math.hypot(rise, run)
    const roofW = h.w + 0.44
    for (const side of [1, -1]) {
      const deck = box(roofW, 0.05, length)
      deck.rotateX(side * slope)
      W.push(tint(at(deck, 0, y1 + rise / 2 - 0.01, over / 2 + (side * run) / 2), dark))
      const cols = Math.round(roofW / 0.135), rows = 7
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
        const along = ((r + 0.5) / rows) * length
        const jitter = (Math.sin(c * 12.9 + r * 78.2 + h.x * 9) * 43758.5) % 1
        const t = new THREE.Matrix4().compose(
          new THREE.Vector3((c + 0.5 - cols / 2) * (roofW / cols), y1 + rise - Math.sin(slope) * along + 0.045 + jitter * 0.006, over / 2 + side * Math.cos(slope) * along),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(side * (slope - 0.07), jitter * 0.05, 0)),
          new THREE.Vector3(1, 1, (length / rows) * 1.18),
        )
        tiles.push(t.premultiply(m))
      }
    }
    for (let c = 0; c < 8; c++) {
      const t = new THREE.Matrix4().compose(
        new THREE.Vector3((c - 3.5) * (roofW / 8), y1 + rise + 0.05, over / 2),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)),
        new THREE.Vector3(1.35, 1.35, (roofW / 8) * 1.12),
      )
      tiles.push(t.premultiply(m))
    }
    // the end walls under the roof
    for (const side of [-1, 1]) {
      const gable = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, y1 + rise - 0.03, over / 2), new THREE.Vector3(0, y1 - 0.02, over / 2 - run + 0.05), new THREE.Vector3(0, y1 - 0.02, over / 2 + run - 0.05),
      ])
      gable.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 1, 0, 0, 1, 0], 2))
      gable.setIndex(side < 0 ? [0, 1, 2] : [0, 2, 1])
      gable.computeVertexNormals()
      W.push(tint(at(gable, side * (h.w / 2 + 0.05), 0, 0), h.paint))
    }

    for (const [from, to] of [[S, stone], [W, wood], [C, capiz]] as const) for (const g of from) to.push(g.applyMatrix4(m))
  }

  const wall = materials.stone()
  wall.color.set(0xb9aa94)
  mesh(scene, mergeGeometries(stone), wall)
  mesh(scene, mergeGeometries(wood), materials.wood())
  const glow = materials.capiz()
  mesh(scene, mergeGeometries(capiz), glow, false)

  // one curved clay tile, repeated
  const tile = new THREE.CylinderGeometry(0.068, 0.076, 1, 6, 1, true, -Math.PI / 2, Math.PI)
  tile.rotateX(-Math.PI / 2)
  const clay = materials.tile()
  clay.side = THREE.DoubleSide
  const roof = new THREE.InstancedMesh(tile, clay, tiles.length)
  const rng = rngFor(5), c = new THREE.Color()
  tiles.forEach((t, i) => {
    roof.setMatrixAt(i, t)
    roof.setColorAt(i, c.setHSL(0.035 + rng() * 0.025, 0.42 + rng() * 0.15, 0.2 + rng() * 0.13))
  })
  roof.receiveShadow = true
  scene.add(roof)
  return glow
}

// ---- Street ----

function addPaving(scene: THREE.Scene) {
  const earth = new THREE.PlaneGeometry(12, 16, 40, 50)
  earth.rotateX(-Math.PI / 2)
  earth.translate(0, 0, -2)
  const p = earth.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)) - 0.035)
  earth.computeVertexNormals()
  const soil = materials.stone()
  soil.color.set(0x2b2622)
  mesh(scene, earth, soil, false)

  // worn stones laid in rough rows
  const shape = new THREE.Shape()
  const r = 0.38
  shape.moveTo(-r, -r); shape.lineTo(r, -r); shape.lineTo(r, r); shape.lineTo(-r, r)
  const stone = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: true, bevelSize: 0.11, bevelThickness: 0.35, bevelSegments: 2 })
  stone.rotateX(-Math.PI / 2)
  const rng = rngFor(9)
  const places: THREE.Matrix4[] = []
  const q = new THREE.Quaternion(), e = new THREE.Euler()
  const depth = 0.3
  for (let row = 0; row < 34; row++) {
    const z = 3.7 - row * depth
    let x = -2.1 + rng() * 0.2
    while (x < 2.1) {
      const w = 0.26 + rng() * 0.2
      const cx = x + w / 2
      q.setFromEuler(e.set((rng() - 0.5) * 0.09, (rng() - 0.5) * 0.12, (rng() - 0.5) * 0.09))
      places.push(new THREE.Matrix4().compose(
        new THREE.Vector3(cx, ground(cx, z) - 0.04 + rng() * 0.012, z + (rng() - 0.5) * 0.03),
        q, new THREE.Vector3(w * 0.97, 0.05, depth * (0.92 + rng() * 0.06)),
      ))
      x += w
    }
  }
  const slabs = new THREE.InstancedMesh(stone, materials.stone(), places.length)
  const c = new THREE.Color()
  places.forEach((m, i) => {
    slabs.setMatrixAt(i, m)
    slabs.setColorAt(i, c.setHSL(0.07 + rng() * 0.03, 0.08 + rng() * 0.08, 0.34 + rng() * 0.24))
  })
  slabs.receiveShadow = true
  scene.add(slabs)
}

/** A few potted plants at the edges, with leaves cut out of a flat square. */
function addPlants(scene: THREE.Scene) {
  const pots: Place[] = [[-1.22, 0, 0.32], [1.22, 0, 0.05], [-1.02, 0, -2.0], [0.62, 0, -3.95], [1.3, 0, 2.2]]
  const clay = materials.tile()
  clay.color.set(0x8a4a2a)
  const pot = new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.13, 0.16], [0.15, 0.17], [0.15, 0.2], [0.12, 0.2], [0.11, 0.16], [0, 0.15]].map(([x, y]) => new THREE.Vector2(x, y)), 14)
  mesh(scene, mergeGeometries(pots.map(([x, , z]) => at(pot.clone(), x, ground(x, z), z))), clay)
  pot.dispose()

  const cut = paint('leaf', (u, v) => {
    const half = 0.42 * Math.sin(Math.PI * Math.min(1, v * 1.02)) ** 0.8
    return Math.abs(u - 0.5) < half ? 1 : 0
  }, false, 64, 64)
  const leafShape = new THREE.PlaneGeometry(0.1, 0.27, 1, 3)
  leafShape.translate(0, 0.135, 0)
  const lp = leafShape.attributes.position
  for (let i = 0; i < lp.count; i++) lp.setZ(i, lp.getY(i) ** 2 * 1.6)
  leafShape.computeVertexNormals()
  const green = new THREE.MeshStandardMaterial({ color: 0xffffff, alphaMap: cut, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.55 })
  const each = 24
  const leaves = new THREE.InstancedMesh(leafShape, green, pots.length * each)
  const rng = rngFor(17), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color()
  pots.forEach(([x, , z], p) => {
    for (let i = 0; i < each; i++) {
      q.setFromEuler(new THREE.Euler(0.15 + rng() * 1.0, i * 2.4, 0, 'YXZ'))
      const s = 0.8 + rng() * 0.8
      m.compose(new THREE.Vector3(x, ground(x, z) + 0.17, z), q, new THREE.Vector3(s, s, s))
      leaves.setMatrixAt(p * each + i, m)
      leaves.setColorAt(p * each + i, c.setHSL(0.27 + rng() * 0.08, 0.4, 0.17 + rng() * 0.14))
    }
  })
  leaves.castShadow = leaves.receiveShadow = true
  scene.add(leaves)
}

// ---- The lamp ----

function addLamp(scene: THREE.Scene) {
  // a soft dark patch, so the lamp stands on the stones
  const under = mesh(scene, new THREE.PlaneGeometry(2.7, 2.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    color: 0x05060c, alphaMap: softDot('contact', 0.9), transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
  }), false)
  under.position.y = 0.045

  const lamp = new THREE.Group()
  lamp.position.y = 0.02
  scene.add(lamp)
  const heat = { value: 1 } // how strongly the flame burns
  const V = (list: [number, number][]) => list.map(([x, y]) => new THREE.Vector2(x, y))

  const brass = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 1 })
  brass.roughnessMap = materials.stone().roughnessMap
  brass.roughness = 0.55
  const top = JAR_BOTTOM + JAR_HEIGHT
  const base = new THREE.LatheGeometry(V([[0, 0], [0.74, 0], [0.76, 0.05], [0.7, 0.1], [0.62, 0.13], [0.66, 0.18], [0.66, 0.22], [0, 0.22]]), 48)
  const collar = new THREE.LatheGeometry(V([[0.42, top - 0.03], [0.5, top], [0.47, top + 0.05], [0.33, top + 0.09], [0.3, top + 0.15], [0.34, top + 0.18], [0.3, top + 0.2], [0.05, top + 0.2], [0.04, top + 0.3], [0, top + 0.3]]), 40)
  // the collar sits right under the flame, so it is darker to keep it from burning out
  mesh(lamp, mergeGeometries([tint(base, 0xb98438), tint(collar, 0x4a3115)]), brass, false)

  // Three thin ribs and a ring. They are what throws the turning shadows over the street.
  const ribs: THREE.BufferGeometry[] = []
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i * Math.PI * 2) / 3 + Math.PI
    const point = (r: number, y: number) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
    ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([point(0.7, 0.08), point(0.77, 0.6), point(0.66, 1.2), point(0.46, 1.75), point(0.3, 2.28)]), 20, 0.018, 6))
  }
  ribs.push(new THREE.TorusGeometry(0.3, 0.024, 8, 32).rotateX(Math.PI / 2).translate(0, 2.29, 0))
  ribs.push(new THREE.TorusGeometry(0.2, 0.018, 8, 24, Math.PI).translate(0, 2.31, 0))
  mesh(lamp, tint(mergeGeometries(ribs), 0x8a6028), brass)

  // Glass is mostly its edges and one tall reflection, so that is all this draws.
  const glass = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 n; varying vec3 toEye;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; toEye = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 n; varying vec3 toEye;
      void main() {
        vec3 N = normalize(n); float facing = abs(dot(N, normalize(toEye)));
        float edge = pow(1.0 - facing, 2.5);
        float streak = smoothstep(0.06, 0.0, abs(N.x + 0.55)) * 0.55 + smoothstep(0.02, 0.0, abs(N.x - 0.68)) * 0.35;
        vec3 c = vec3(0.4, 0.55, 1.0) * edge * 0.5 + vec3(1.0, 0.92, 0.8) * streak * step(0.1, N.z);
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
  const jar = new THREE.LatheGeometry(V([[0.6, JAR_BOTTOM], [0.655, JAR_BOTTOM + 0.12], [0.665, 0.7], [0.63, top - 0.16], [0.5, top - 0.02], [0.45, top]]), 48)
  const chimney = new THREE.LatheGeometry(V([[0.29, top + 0.17], [0.36, top + 0.38], [0.33, top + 0.65], [0.22, top + 0.92], [0.21, top + 1.06], [0.23, top + 1.09]]), 40)
  const shell = mesh(lamp, mergeGeometries([jar, chimney]), glass, false)
  shell.renderOrder = 3

  // Oil: a column whose top swings
  const RINGS = 40
  const oilGeometry = new THREE.BufferGeometry()
  const count = RINGS * 3 + 1
  const oilPosition = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
  oilPosition.setUsage(THREE.DynamicDrawUsage)
  const index: number[] = []
  for (let i = 0; i < RINGS; i++) {
    const n = (i + 1) % RINGS
    index.push(i, RINGS + i, n, n, RINGS + i, RINGS + n)            // the side
    index.push(RINGS * 2 + i, RINGS * 3, RINGS * 2 + n)             // the surface
  }
  oilGeometry.setAttribute('position', oilPosition)
  oilGeometry.setIndex(index)
  // Lit from above by the flame: bright and golden near the surface, deep brown at the bottom.
  const honey = new THREE.ShaderMaterial({
    uniforms: { heat, level: { value: 1 } },
    vertexShader: `varying vec3 n; varying vec3 toEye; varying float y; varying float flat_;
      void main() { flat_ = normal.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; toEye = -mv.xyz; y = position.y; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float heat; uniform float level; varying vec3 n; varying vec3 toEye; varying float y; varying float flat_;
      void main() {
        float facing = abs(dot(normalize(n), normalize(toEye)));
        float down = clamp((level - y) / 0.95, 0.0, 1.0);
        vec3 c = mix(vec3(1.0, 0.3, 0.012), vec3(0.3, 0.06, 0.003), pow(down, 0.8));
        c *= 0.4 + 0.8 * facing * facing;
        // The surface is darker than the side, so a nearly empty lamp does not look full from above.
        c = mix(c, vec3(0.075, 0.018, 0.002), smoothstep(0.75, 0.95, flat_));
        gl_FragColor = vec4(c * (0.12 + 0.88 * heat), 1.0);
      }`,
  })
  const oil = mesh(lamp, oilGeometry, honey, false)
  oil.frustumCulled = false
  oil.receiveShadow = false
  // a bright line around the surface, so the level reads at a glance
  const lineGeometry = new THREE.TorusGeometry(1, 0.02, 6, RINGS)
  lineGeometry.rotateX(Math.PI / 2)
  const ring = new THREE.MeshBasicMaterial()
  const line = mesh(lamp, lineGeometry, ring, false)
  line.renderOrder = 1

  // Flame: a soft teardrop that bends more toward its tip
  const flameGeometry = new THREE.LatheGeometry(V([[0, 0], [0.07, 0.015], [0.125, 0.1], [0.135, 0.18], [0.11, 0.3], [0.06, 0.44], [0.022, 0.55], [0, 0.62]]), 20)
  const bend = { value: new THREE.Vector2() }
  const fire = new THREE.ShaderMaterial({
    uniforms: { bend, heat },
    transparent: true, depthWrite: false,
    vertexShader: `
      uniform vec2 bend; varying float up; varying float facing;
      void main() {
        up = position.y / 0.62;
        vec3 p = position; p.xz += bend * up * up;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        facing = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float heat; varying float up; varying float facing;
      void main() {
        vec3 core = vec3(4.2, 3.0, 1.35), edge = vec3(3.2, 0.95, 0.12), root = vec3(0.35, 0.5, 1.5);
        vec3 c = mix(edge, core, smoothstep(0.15, 0.85, facing) * (1.0 - up * 0.55));
        c = mix(root, c, smoothstep(0.0, 0.16, up));
        gl_FragColor = vec4(c * heat, smoothstep(0.0, 0.45, facing) * (1.0 - 0.35 * up));
      }`,
  })
  const flame = mesh(lamp, flameGeometry, fire, false)
  flame.position.y = top + 0.27
  flame.renderOrder = 2

  const light = new THREE.PointLight(0xff9d45, 1, 7.5, 1.7) // a pool of warm light, with the edges left to the night
  light.castShadow = true
  light.shadow.mapSize.set(512, 512)
  light.shadow.camera.near = 0.15
  light.shadow.camera.far = 9
  light.shadow.bias = -0.002
  light.shadow.normalBias = 0.03
  light.shadow.radius = 3
  lamp.add(light)

  const radiusAt = (y: number) => y > 0.84 ? THREE.MathUtils.lerp(0.625, 0.49, (y - 0.84) / 0.34) : 0.63
  return {
    oil(level: number, slosh: number, phase: number) {
      const y = JAR_BOTTOM + 0.03 + level * (JAR_HEIGHT - 0.16)
      const r = radiusAt(y)
      honey.uniforms.level.value = y
      const tiltX = Math.sin(phase) * slosh * 0.16, tiltZ = Math.cos(phase * 0.83) * slosh * 0.12
      oil.visible = line.visible = level > 0.01
      ring.color.setRGB(1.5, 0.95, 0.35).multiplyScalar(0.25 + 0.75 * Math.min(1, level * 1.4))
      for (let i = 0; i < RINGS; i++) {
        const a = (i / RINGS) * Math.PI * 2
        const cos = Math.cos(a), sin = Math.sin(a)
        const h = Math.min(JAR_BOTTOM + JAR_HEIGHT - 0.03, y + cos * tiltX + sin * tiltZ + Math.sin(a * 3 + phase * 2) * slosh * 0.02)
        const bottom = Math.min(r, 0.6)
        oilPosition.setXYZ(i, cos * bottom, JAR_BOTTOM + 0.015, sin * bottom)
        oilPosition.setXYZ(RINGS + i, cos * r, Math.max(JAR_BOTTOM + 0.02, h), sin * r)
        oilPosition.setXYZ(RINGS * 2 + i, cos * r, Math.max(JAR_BOTTOM + 0.02, h), sin * r)
      }
      oilPosition.setXYZ(RINGS * 3, 0, y, 0)
      oilPosition.needsUpdate = true
      oilGeometry.computeVertexNormals()
      line.position.y = y + 0.006
      line.scale.set(r, 1, r)
      line.rotation.set(tiltZ / r, 0, -tiltX / r)
    },
    flame(power: number, lean: number, time: number) {
      const flicker = 1 + 0.05 * Math.sin(time * 11) + 0.035 * Math.sin(time * 17.3)
      bend.value.set(lean * 0.26 + Math.sin(time * 3.1) * 0.012, Math.cos(time * 2.3) * 0.012 + lean * 0.08)
      heat.value = power
      flame.visible = power > 0
      const size = 0.4 + 0.6 * Math.min(1.35, power)
      flame.scale.set(size, flicker * size, size)
      light.intensity = power * 15 * flicker
      light.position.set(lean * 0.2 + Math.sin(time * 3.1) * 0.02, FLAME_Y + 0.05 * flicker, Math.cos(time * 2.3) * 0.02 + lean * 0.06)
    },
  }
}

// ---- The guard at the far end ----

function addGuard(scene: THREE.Scene) {
  const guard = new THREE.Group()
  guard.position.set(0.8, 0, -2.75)
  scene.add(guard)
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
  mesh(guard, mergeGeometries([
    tint(new THREE.CapsuleGeometry(0.13, 0.36, 4, 12).translate(0, 0.42, 0).toNonIndexed(), 0x2f3f66),
    tint(new THREE.TorusGeometry(0.128, 0.026, 6, 18).rotateX(Math.PI / 2).translate(0, 0.4, 0).toNonIndexed(), 0x9c2f22),
    tint(new THREE.CylinderGeometry(0.075, 0.1, 0.05, 12).translate(0, 0.71, 0).toNonIndexed(), 0xd8cdb4),
    tint(new THREE.CylinderGeometry(0.055, 0.06, 0.3, 8).translate(-0.07, 0.14, 0).toNonIndexed(), 0xb8ab92),
    tint(new THREE.CylinderGeometry(0.055, 0.06, 0.3, 8).translate(0.07, 0.14, 0).toNonIndexed(), 0xb8ab92),
    tint(new THREE.SphereGeometry(0.1, 14, 10).translate(0, 0.8, 0).toNonIndexed(), 0x9a6a45),
    // a salakot: a wide shallow dome with a small knob on top
    tint(new THREE.SphereGeometry(0.25, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.44, 1).translate(0, 0.85, 0).toNonIndexed(), 0xb08a4e),
    tint(new THREE.ConeGeometry(0.03, 0.09, 8).translate(0, 0.99, 0).toNonIndexed(), 0x7a5a2c),
    tint(new THREE.CapsuleGeometry(0.04, 0.24, 3, 8).rotateX(-1.1).rotateY(-0.35).translate(-0.17, 0.56, 0.12).toNonIndexed(), 0x2f3f66),
  ]), cloth)

  const lantern = new THREE.Group()
  lantern.position.set(-0.22, 0.52, 0.27)
  guard.add(lantern)
  const lit = new THREE.MeshBasicMaterial({ color: 0xffffff })
  mesh(lantern, new THREE.CylinderGeometry(0.05, 0.05, 0.12, 10), lit, false)
  mesh(lantern, mergeGeometries([
    tint(new THREE.CylinderGeometry(0.035, 0.07, 0.04, 10).translate(0, 0.08, 0), 0x1c130c),
    tint(new THREE.CylinderGeometry(0.07, 0.07, 0.025, 10).translate(0, -0.07, 0), 0x1c130c),
    ...[0, 1, 2, 3].map(i => tint(new THREE.BoxGeometry(0.012, 0.14, 0.012).translate(Math.cos(i * 1.57) * 0.056, 0, Math.sin(i * 1.57) * 0.056), 0x1c130c)),
  ]), cloth, false)

  const beam = new THREE.SpotLight(0xffd59a, 0, 12, 0.3, 0.6, 1.1)
  lantern.add(beam)
  scene.add(beam.target)

  // the beam seen in the night air
  const LENGTH = 5
  const cone = new THREE.ConeGeometry(1, LENGTH, 28, 1, true)
  cone.translate(0, -LENGTH / 2, 0)
  cone.rotateX(-Math.PI / 2)
  const air = new THREE.ShaderMaterial({
    uniforms: { power: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `varying float along; varying float facing;
      void main() { along = position.z / ${LENGTH.toFixed(1)}; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        facing = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float power; varying float along; varying float facing;
      void main() { float a = pow(1.0 - along, 1.6) * smoothstep(0.0, 0.7, facing) * power;
        gl_FragColor = vec4(vec3(1.0, 0.8, 0.5) * a, a); }`,
  })
  const shaft = mesh(scene, cone, air, false)
  shaft.renderOrder = 4
  const from = new THREE.Vector3(), to = new THREE.Vector3()

  return (alarm: number, time: number) => {
    const sweep = Math.sin(time * 2.1)
    guard.rotation.y = sweep * 0.45 * alarm
    guard.updateMatrixWorld()
    lantern.getWorldPosition(from)
    to.set(sweep * 1.5, 0.05, 0.6)
    beam.target.position.copy(to)
    beam.intensity = alarm * 26
    lit.color.setRGB(0.75 + 3 * alarm, 0.36 + 2.2 * alarm, 0.1 + 1.1 * alarm)
    shaft.position.copy(from)
    shaft.lookAt(to)
    shaft.visible = alarm > 0.02
    air.uniforms.power.value = alarm * 0.5
  }
}

// ---- Air, drops and puddles ----

function softDot(name: string, power: number) {
  return paint(name, (u, v) => Math.max(0, 1 - 2 * Math.hypot(u - 0.5, v - 0.5)) ** power, false, 64, 64)
}

function addMist(scene: THREE.Scene) {
  const layers = [[-0.8, 0.5, -3.7, 3.6], [0.9, 0.7, -4.4, 4.2], [0, 1.9, -6.6, 7]].map(([x, y, z, size], i) => {
    const m = new THREE.MeshBasicMaterial({ color: 0x6f86c8, alphaMap: softDot('mist', 1.5), transparent: true, opacity: i === 2 ? 0.35 : 0.12, depthWrite: false, fog: false })
    const o = mesh(scene, new THREE.PlaneGeometry(size, size * 0.4), m, false)
    o.position.set(x, y, z)
    o.rotation.x = -0.6
    return { o, x, i }
  })
  return (time: number) => { for (const { o, x, i } of layers) o.position.x = x + Math.sin(time * 0.17 + i * 2) * 0.5 }
}

/** Each spill leaves a wet, amber patch on the stones, so the street remembers. */
function addPuddles(scene: THREE.Scene) {
  const MAX = 6
  const wet = new THREE.MeshStandardMaterial({
    color: 0x4d3407, emissive: 0x1a1002, roughness: 0.16, metalness: 0.2, envMapIntensity: 5,
    alphaMap: paint('puddle', (u, v) => {
      const a = Math.atan2(v - 0.5, u - 0.5)
      const edge = 0.33 + 0.045 * Math.sin(a * 2 + 1) + 0.035 * Math.sin(a * 3) + 0.02 * Math.sin(a * 7 + 2)
      return THREE.MathUtils.smoothstep(edge - Math.hypot(u - 0.5, v - 0.5), 0, 0.05)
    }, false, 96, 96),
    transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  })
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const patches = new THREE.InstancedMesh(flat, wet, MAX)
  patches.count = 0
  patches.frustumCulled = false
  patches.receiveShadow = true
  scene.add(patches)
  const spots = [[0.55, 1.05, 0.8], [-0.75, 0.75, 0.65], [0.95, 0.25, 0.6], [-0.35, 1.3, 0.7], [-0.95, -0.3, 0.6], [0.3, 1.5, 0.55]]
  return (n: number) => {
    if (n >= MAX) return
    const [x, z, size] = spots[n]
    patches.setMatrixAt(n, new THREE.Matrix4().compose(
      new THREE.Vector3(x, ground(x, z) + 0.03, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), n * 1.7), new THREE.Vector3(size, 1, size * 0.8)))
    patches.count = n + 1
    patches.instanceMatrix.needsUpdate = true
  }
}

function addDrops(scene: THREE.Scene) {
  const gold = new THREE.MeshStandardMaterial({ color: 0xb8690c, emissive: 0x9a4a00, emissiveIntensity: 0.45, roughness: 0.12, envMapIntensity: 4 })
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), gold, DROPS)
  beads.frustumCulled = false
  beads.visible = false
  scene.add(beads)
  const rng = rngFor(29)
  const list = Array.from({ length: DROPS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0 }))
  const m = new THREE.Matrix4(), turn = new THREE.Quaternion(), way = new THREE.Vector3(), size = new THREE.Vector3()
  return {
    splash() {
      beads.visible = true
      for (const [i, d] of list.entries()) {
        const a = (i / DROPS) * Math.PI * 2 + rng() * 0.4
        d.p.set(Math.cos(a) * 0.5, 1.25, Math.sin(a) * 0.5)
        d.v.set(Math.cos(a) * (0.7 + rng() * 1.3), 1.6 + rng() * 2, Math.sin(a) * (0.7 + rng() * 1.3))
        d.size = 0.016 + rng() * 0.026
      }
    },
    step(dt: number) {
      if (!beads.visible) return
      let flying = false
      list.forEach((d, i) => {
        d.v.y -= 7 * dt
        d.p.addScaledVector(d.v, dt)
        const on = d.p.y > 0.03
        flying ||= on
        const s = on ? d.size : 0
        const speed = d.v.length()
        way.copy(d.v).divideScalar(speed || 1)
        beads.setMatrixAt(i, m.compose(d.p, turn.setFromUnitVectors(UP, way), size.set(s, s * (1 + Math.min(1.8, speed * 0.45)), s)))
      })
      beads.instanceMatrix.needsUpdate = true
      beads.visible = flying
    },
  }
}

/** Warm sparks that float up from the flame when the lamp is safe. */
function addSparks(scene: THREE.Scene) {
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, 0.6) })
  const specks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), glow, SPARKS)
  specks.frustumCulled = false
  specks.visible = false
  scene.add(specks)
  const rng = rngFor(41), m = new THREE.Matrix4(), p = new THREE.Vector3()
  const list = Array.from({ length: SPARKS }, () => ({ a: rng() * 6.28, reach: 0.3 + rng() * 1.3, speed: 1.1 + rng() * 1.5, wait: rng() * 0.45, size: 0.014 + rng() * 0.022 }))
  let age = Infinity
  return {
    rise() { age = 0; specks.visible = true },
    step(dt: number) {
      if (!specks.visible) return
      age += dt
      list.forEach((s, i) => {
        const t = Math.max(0, age - s.wait)
        const out = s.reach * (1 - Math.exp(-t * 2.2))
        const a = s.a + t * 0.8
        p.set(Math.cos(a) * out, 1.7 + t * s.speed, Math.sin(a) * out)
        const size = t === 0 ? 0 : s.size * Math.max(0, 1 - t / 1.9)
        specks.setMatrixAt(i, m.makeScale(size, size, size).setPosition(p))
      })
      specks.instanceMatrix.needsUpdate = true
      specks.visible = age < 2.5
    },
  }
}
