import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { heightAt, landingDistance, OBSTACLE_HEIGHT, type Obstacle, type Shot } from '../core/cannon'
import { makeRng } from '../core/rng'
import { calm } from '../ui/feel'
import type { CannonView } from './types'
import { createStage, materials, paint, type Stage } from './stage3d'

const M = 1 / 20                // one unit in the scene is 20 meters
const SEA = -20 * M             // the water lies a little below the line where shots land, so the fort shows its wall
const LEFT_M = -56, RIGHT_M = 420, TOP_M = 236
const GUN = 1.7                 // the gun and the barrel are drawn larger than life, so they read on a phone
const FOV = 40
const SHOT_MS = 2000
const KEPT_SHOTS = 6
const TRAIL = 26                // dots in one shot's path

/** The path of a shot in meters, from the cannon to where it ends. The view only draws what the rules say. */
export function shotPoints(shot: Shot, count: number): { x: number; y: number }[] {
  const end = shot.blocked ? shot.landed : landingDistance(shot.angle)
  return Array.from({ length: count }, (_, i) => {
    const x = (end * i) / (count - 1)
    return { x, y: Math.max(0, heightAt(shot.angle, x)) }
  })
}

/** A side view from the old fort's sea wall, over dark moving water. */
export function createSeaWallView(root: HTMLElement): CannonView & { stage: Stage } {
  // The night fills the whole screen; root only marks the space the words leave free.
  const full = root.closest<HTMLElement>('.stage') ?? root
  const stage = createStage(full)
  try { return buildSeaWall(stage, full, root) } catch (e) { stage.dispose(); throw e }
}

function buildSeaWall(stage: Stage, full: HTMLElement, band: HTMLElement): CannonView & { stage: Stage } {
  const { scene, camera } = stage
  const water = addWater(scene)
  addSky(scene)
  addFort(scene, stage.moon)
  const cannon = addCannon(scene)
  const target = addTarget(scene)
  const obstacles = addObstacles(scene)
  const trails = addTrails(scene)
  const ball = addBall(scene)
  const smoke = addPuffs(scene, 0x93a0c4, 9, 0.62)
  const dust = addPuffs(scene, 0xa79a86, 11, 0.55)
  const chips = addSpray(scene, { color: new THREE.Color(0.75, 0.66, 0.52), count: 26, up: 4.6, out: 2.4, width: 0.2, height: 0.26, life: 1.3 })
  const sparks = addSpray(scene, { color: new THREE.Color(2.6, 1.25, 0.35), count: 46, up: 7.4, out: 5, width: 0.16, height: 0.6, life: 1.3, add: true })
  const splash = addSplash(scene)

  let time = 0
  let kick = 0, flash = 0, hitGlow = 0
  let distance = 300
  let flying: { shot: Shot; ms: number; done: () => void } | undefined

  /** Fits the farthest and the highest shot into the free band. Shifting the lens keeps the picture square-on. */
  let framed = ''
  function frame() {
    const W = full.clientWidth || window.innerWidth, H = full.clientHeight || window.innerHeight
    let bw = band.clientWidth || W, bh = band.clientHeight || H
    let left = 0, top = 0
    if (band !== full) {
      const a = band.getBoundingClientRect(), b = full.getBoundingClientRect()
      left = a.left - b.left; top = a.top - b.top; bw = a.width || W; bh = a.height || H
    }
    const key = [W, H, left, top, bw, bh].map(Math.round).join()
    if (key === framed) return
    framed = key
    const scale = Math.min(bw / (RIGHT_M - LEFT_M), (bh * 0.88) / TOP_M) // pixels in a meter
    const depth = (H / scale) * M / (2 * Math.tan((FOV * Math.PI) / 360))
    const eye = 34 // the horizon stands this many meters above the landing line
    camera.fov = FOV
    camera.near = 0.5
    camera.far = depth + 260
    camera.position.set(((LEFT_M + RIGHT_M) / 2) * M, eye * M, depth)
    camera.rotation.set(0, 0, 0)
    const lineY = top + bh * 0.46 + (TOP_M * scale) / 2 // the action sits in the middle of the free space
    camera.setViewOffset(W, H, W / 2 - (left + bw / 2), H / 2 + eye * scale - lineY, W, H)
    camera.updateMatrixWorld()
    water.eye.copy(camera.position)
  }

  function land(shot: Shot) {
    const at = shot.landed * M
    if (shot.blocked) {
      const y = Math.max(0, heightAt(shot.angle, shot.landed)) * M
      dust.puff(at - 0.9, y, -1)
      chips.start(at - 0.9, y, 1.2, -1.6)
    } else splash.start(at, shot.hit)
    if (shot.hit) {
      target.hit()
      hitGlow = 1
      sparks.start(target.x(), SEA + 1.4, 1.2)
    }
    trails.keep(shot)
  }

  const draw: CannonView['draw'] = (s, dtMs) => {
    const dt = Math.min(0.1, dtMs / 1000)
    time += dt
    kick *= Math.exp(-dt * 5)
    flash *= Math.exp(-dt * 9)
    hitGlow *= Math.exp(-dt * 1.3)
    frame()
    if (flying) {
      flying.ms += dtMs
      const portion = Math.min(1, flying.ms / SHOT_MS)
      ball.at(flying.shot, portion)
      if (portion === 1) {
        const { shot, done } = flying
        flying = undefined
        ball.hide()
        land(shot)
        done()
      }
    }
    cannon(flying ? flying.shot.angle : s.angle, kick, flash)
    trails.labels(s.showAngle)
    target.step(dt, time)
    smoke.step(dt)
    dust.step(dt)
    chips.step(dt)
    sparks.step(dt)
    splash.step(dt)
    water.step(time, distance * M, target.brightness() + hitGlow * 2, flash, ball.x())
    stage.render(dtMs)
  }

  const view = {
    stage,
    draw,
    setTarget(d: number, obstacle?: Obstacle) {
      distance = d
      target.place(d * M)
      obstacles(d * M / 2, obstacle)
      trails.clear()
    },
    playShot: (shot: Shot) => new Promise<void>(done => {
      flying = { shot, ms: 0, done }
      kick = flash = calm() ? 0.3 : 1
      const a = (shot.angle * Math.PI) / 180
      smoke.puff(Math.cos(a) * 1.5 * GUN, Math.sin(a) * 1.5 * GUN)
    }),
    dispose: () => stage.dispose(),
  }
  view.setTarget(300)
  draw({ angle: 0, showAngle: true }, 0) // shaders are ready before the first aim
  return view
}

// ---- Building blocks ----

function mesh(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, cast = false) {
  const o = new THREE.Mesh(g, m)
  o.castShadow = cast
  o.receiveShadow = cast
  parent.add(o)
  return o
}

function tint(g: THREE.BufferGeometry, hex: number) {
  const flat = g.index ? g.toNonIndexed() : g
  const c = new THREE.Color(hex)
  const colors = new Float32Array(flat.attributes.position.count * 3)
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
  return flat.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}

const softDot = (name: string, power: number) =>
  paint(name, (u, v) => Math.max(0, 1 - 2 * Math.hypot(u - 0.5, v - 0.5)) ** power, false, 64, 64)

/** One block of old stone with worn edges, one unit in size. */
function block() {
  const r = 0.44, s = new THREE.Shape()
  s.moveTo(-r, -r); s.lineTo(r, -r); s.lineTo(r, r); s.lineTo(-r, r)
  return new THREE.ExtrudeGeometry(s, { depth: 0.88, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 1 }).translate(0, 0, -0.44)
}

type Place = [x: number, y: number, z: number, w: number, h: number, d: number]

function stones(parent: THREE.Object3D, places: Place[], seed: number, cast: boolean, light = 0) {
  const m = materials.stone()
  const o = new THREE.InstancedMesh(block(), m, places.length)
  const rng = makeRng(seed), c = new THREE.Color(), t = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
  places.forEach(([x, y, z, w, h, d], i) => {
    q.setFromEuler(e.set(0, (rng() - 0.5) * 0.04, (rng() - 0.5) * 0.025))
    o.setMatrixAt(i, t.compose(new THREE.Vector3(x, y, z + (rng() - 0.5) * 0.05), q, new THREE.Vector3(w, h, d)))
    o.setColorAt(i, c.setHSL(0.08 + rng() * 0.03, 0.1 + rng() * 0.08, 0.36 + light + rng() * 0.22))
  })
  o.castShadow = o.receiveShadow = cast
  o.frustumCulled = false
  parent.add(o)
  return o
}

/** Rows of blocks filling a rectangle, each row shifted like real masonry. */
function wall(x0: number, x1: number, y0: number, y1: number, z: number, d: number, size: number, seed: number, keep = (_x: number, _y: number) => true): Place[] {
  const rng = makeRng(seed), out: Place[] = []
  const rows = Math.max(1, Math.round((y1 - y0) / size)), h = (y1 - y0) / rows
  for (let r = 0; r < rows; r++) {
    let x = x0
    while (x < x1 - 0.01) {
      let w = size * (1.1 + rng() * 0.9) * (r % 2 && x === x0 ? 0.55 : 1)
      if (x1 - x - w < size * 0.4) w = x1 - x
      const cx = x + w / 2, cy = y0 + (r + 0.5) * h
      if (keep(cx, cy)) out.push([cx, cy, z, w, h, d])
      x += w
    }
  }
  return out
}

// ---- Sky and water ----

const MOON = new THREE.Vector2(-4.4, 12.5) // where it hangs in the picture, in scene units at the far backdrop's scale

function addSky(scene: THREE.Scene) {
  const sky = new THREE.ShaderMaterial({
    depthWrite: false, fog: false,
    uniforms: { moon: { value: MOON } },
    vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 p; uniform vec2 moon;
      float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5); }
      float noise(vec2 q) { vec2 i = floor(q), f = fract(q); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      float cloudy(vec2 q) { float s = 0.0, a = 0.52; mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) { s += a * noise(q); q = turn * q * 2.03 + 11.0; a *= 0.5; } return s; }
      void main() {
        vec2 q = p / 4.0; float up = clamp(q.y / 34.0, 0.0, 1.0);
        vec3 c = mix(vec3(0.034, 0.062, 0.16), vec3(0.004, 0.008, 0.03), pow(up, 0.55));
        c += vec3(0.16, 0.075, 0.03) * exp(-q.y * 0.8) * 0.5;                       // the last warmth on the horizon
        float d = distance(q, moon);
        float cloud = smoothstep(0.42, 0.8, cloudy(q * vec2(0.12, 0.34)));
        c += vec3(0.16, 0.24, 0.5) * exp(-d * 0.6) * 0.34;
        c += vec3(0.05, 0.07, 0.13) * cloud * (0.35 + exp(-d * 0.3));
        vec2 cell = floor(p * 1.1); float star = step(0.985, hash(cell));
        c += vec3(0.7, 0.8, 1.0) * star * smoothstep(0.32, 0.0, distance(fract(p * 1.1), vec2(0.5))) * hash(cell + 3.0) * (1.0 - cloud) * smoothstep(1.0, 8.0, q.y);
        float disc = smoothstep(0.56, 0.5, d);
        c = mix(c, vec3(0.95, 1.0, 1.12) * (0.42 + 0.2 * noise(q * 3.0 + 2.0)) * (1.0 - 0.55 * cloud), disc);
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
  // It stands four times farther than it is drawn, so it never slides against the horizon.
  const far = mesh(scene, new THREE.PlaneGeometry(1200, 500).translate(0, 240, 0), sky)
  far.position.set(9.3, 1.2, -240)
  far.renderOrder = -2
  far.frustumCulled = false

  // The far shore, painted soft to look out of focus, with a few lamps
  const shore = paint('shore', (u, v) => {
    const hill = 0.3 + 0.16 * Math.sin(u * 7) + 0.1 * Math.sin(u * 17 + 2) + 0.05 * Math.sin(u * 41)
    const tower = Math.abs(u - 0.62) < 0.012 ? 0.82 : Math.abs(u - 0.655) < 0.03 ? 0.58 : 0
    return THREE.MathUtils.smoothstep(Math.max(hill, tower) - v, -0.05, 0.05)
  }, false, 512, 64)
  shore.wrapT = THREE.ClampToEdgeWrapping
  const land = mesh(scene, new THREE.PlaneGeometry(170, 7), new THREE.MeshBasicMaterial({ color: 0x080f24, alphaMap: shore, transparent: true, depthWrite: false, fog: false }))
  land.position.set(20, 2.5, -200)
  land.renderOrder = -1
  const rng = makeRng(77), lights = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.6, 0.85, 0.3), alphaMap: softDot('soft', 1.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }), 22)
  const m = new THREE.Matrix4()
  for (let i = 0; i < 22; i++) {
    const s = 0.5 + rng() * 0.9
    lights.setMatrixAt(i, m.makeScale(s, s, 1).setPosition(-50 + rng() * 140, 1.3 + rng() * 1.1, -198))
  }
  lights.frustumCulled = false
  scene.add(lights)
}

function addWater(scene: THREE.Scene) {
  const eye = new THREE.Vector3()
  const u = {
    eye: { value: eye }, time: { value: 0 }, target: { value: 15 }, glow: { value: 1 }, flash: { value: 0 }, ball: { value: new THREE.Vector2(0, 0) },
    moonX: { value: 0 },
  }
  const sea = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec3 w; void main() { w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
    fragmentShader: `varying vec3 w; uniform vec3 eye; uniform float time, target, glow, flash, moonX; uniform vec2 ball;
      float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5); }
      float noise(vec2 q) { vec2 i = floor(q), f = fract(q); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      // Two layers of ripples sliding past each other
      vec2 ripple(vec2 q) {
        vec2 a = q * vec2(0.9, 0.42) + vec2(time * 0.35, time * 0.22), b = q * vec2(1.7, 0.8) - vec2(time * 0.28, -time * 0.3);
        return vec2(noise(a) - noise(a + vec2(0.6, 0.0)), noise(a) - noise(a + vec2(0.0, 0.6))) * 0.65
             + vec2(noise(b) - noise(b + vec2(0.6, 0.0)), noise(b) - noise(b + vec2(0.0, 0.6))) * 0.35;
      }
      // A light standing at x on the shot line: its reflection is a streak pulled down toward the viewer.
      float streak(float x, vec2 n, float width, float len) {
        float depth = eye.z - w.z, side = (w.x - eye.x) / depth * eye.z - (x - eye.x);
        float down = (eye.y - w.y) * (eye.z / depth) - (eye.y - w.y);
        float wide = width * (1.0 + down * 0.25);
        return exp(-pow((side + n.x * (0.6 + down * 0.5)) / wide, 2.0)) * exp(-down / len) * smoothstep(-0.05, 0.12, down) * (0.45 + 1.1 * smoothstep(-0.12, 0.3, n.y));
      }
      void main() {
        float depth = eye.z - w.z;
        vec2 n = ripple(w.xz) * smoothstep(320.0, 40.0, depth);
        float away = smoothstep(0.0, 260.0, depth);
        vec3 c = mix(vec3(0.006, 0.018, 0.05), vec3(0.03, 0.05, 0.12), away);
        c += vec3(0.05, 0.085, 0.19) * max(0.0, n.y * 1.6 + 0.12);
        // moonlight on the ripples
        float ms = (w.x - eye.x) / depth - moonX;
        c += vec3(0.5, 0.62, 0.95) * exp(-pow((ms + n.x * 0.05) / 0.045, 2.0)) * smoothstep(0.1, 0.42, n.y + 0.12 * away) * 0.8;
        c += vec3(1.5, 0.66, 0.17) * streak(target, n, 0.42, 3.4) * glow;
        c += vec3(1.1, 0.5, 0.14) * streak(-1.75, n, 0.3, 2.2) * 0.6;
        c += vec3(2.4, 1.3, 0.5) * streak(1.4, n, 1.3, 3.5) * flash;
        c += vec3(1.0, 0.5, 0.15) * streak(ball.x, n, 0.25, 2.0) * ball.y;
        c *= smoothstep(3.0, 26.0, depth) * 0.85 + 0.15; // calm and dark under the words
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
  const plane = mesh(scene, new THREE.PlaneGeometry(1200, 1).rotateX(-Math.PI / 2), sea)
  plane.scale.z = 440
  plane.position.set(9, SEA, -20)
  plane.frustumCulled = false
  return {
    eye,
    step(time: number, targetX: number, glow: number, flash: number, ball: { x: number; on: number }) {
      u.time.value = time; u.target.value = targetX; u.glow.value = glow; u.flash.value = flash; u.ball.value.set(ball.x, ball.on)
      // the moon's streak lies straight below the moon
      u.moonX.value = (9.3 + MOON.x * 4 - eye.x) / (eye.z + 240)
    },
  }
}

// ---- The fort ----

function addFort(scene: THREE.Scene, moon: THREE.DirectionalLight) {
  const top = 0.1 - 0.53 * GUN
  const places: Place[] = [
    ...wall(-5.4, 1.3, SEA - 1.2, -0.22, 1.85, 0.6, 0.42, 3),          // the sea wall, in front of the gun
    ...wall(-5.4, -2.0, -0.22, 0.22, 1.85, 0.6, 0.44, 5),              // and its higher part
    ...wall(-5.4, 1.3, SEA - 1.2, top, 0, 3.0, 0.42, 7),
    ...wall(-3.1, -1.5, top, top + 3.4, -1.2, 1.0, 0.42, 6),           // the watch post
  ]
  stones(scene, places, 12, true, 0.16)

  // the watch post's tiled cap, and a capiz window like the ones in the street
  const cap = materials.tile()
  cap.color.set(0x8a4a30)
  mesh(scene, new THREE.ConeGeometry(1.25, 0.85, 8).rotateY(Math.PI / 8).translate(-2.3, top + 3.8, -1.2), cap, true)
  const wx = -2.3, wy = top + 2.35, wz = -0.64
  mesh(scene, new THREE.PlaneGeometry(0.72, 0.96).translate(wx, wy, wz), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 0.85, 0.25) }))
  const bar = (x: number, y: number, w: number, h: number) => tint(new THREE.BoxGeometry(w, h, 0.08).translate(wx + x, wy + y, wz + 0.03), 0x3a2212)
  mesh(scene, mergeGeometries([bar(-0.4, 0, 0.1, 1.14), bar(0.4, 0, 0.1, 1.14), bar(0, 0.52, 0.9, 0.1), bar(0, -0.52, 0.9, 0.1), bar(-0.12, 0, 0.035, 1), bar(0.12, 0, 0.035, 1), bar(0, 0.17, 0.75, 0.035), bar(0, -0.17, 0.75, 0.035)]), materials.wood())
  const lamp = new THREE.PointLight(0xffa04a, 12, 8, 1.6)
  lamp.position.set(-1.0, 1.3, 3.4)
  scene.add(lamp)

  moon.position.set(6, 9, 9)
  moon.target.position.set(-1, 0, 0)
  scene.add(moon.target)
  moon.intensity = 2.6
  moon.castShadow = true
  moon.shadow.mapSize.set(1024, 1024)
  Object.assign(moon.shadow.camera, { left: -5, right: 12, top: 13, bottom: -4, near: 1, far: 40 })
  moon.shadow.bias = -0.0015
  moon.shadow.normalBias = 0.03
}

function addCannon(scene: THREE.Scene) {
  const V = (list: [number, number][]) => list.map(([x, y]) => new THREE.Vector2(x, y))
  const gun = new THREE.Group()
  gun.position.set(0, 0, 0.75)
  gun.scale.setScalar(GUN)
  scene.add(gun)
  const bronze = new THREE.MeshStandardMaterial({ color: 0xa88a58, metalness: 0.85, roughness: 0.42, envMapIntensity: 2.2 })
  // drawn upright, muzzle on top, then laid along the shot
  const tube = new THREE.LatheGeometry(V([
    [0, -0.98], [0.07, -0.96], [0.09, -0.88], [0.05, -0.8], [0.2, -0.74], [0.3, -0.66], [0.31, -0.5], [0.28, -0.46], [0.28, -0.05], [0.31, -0.02], [0.31, 0.06],
    [0.25, 0.1], [0.215, 0.9], [0.245, 0.93], [0.245, 1.0], [0.21, 1.04], [0.23, 1.2], [0.285, 1.32], [0.285, 1.4], [0.17, 1.4], [0.15, 1.0], [0, 1.0],
  ]), 28).rotateZ(-Math.PI / 2)
  const pins = new THREE.CylinderGeometry(0.07, 0.07, 0.86, 12).rotateX(Math.PI / 2)
  mesh(gun, mergeGeometries([tube, pins]), bronze, true)

  const wood: THREE.BufferGeometry[] = []
  const cheek = new THREE.Shape()
  cheek.moveTo(-1.05, -0.42); cheek.lineTo(0.5, -0.42); cheek.lineTo(0.42, -0.02); cheek.lineTo(-0.2, 0.02); cheek.lineTo(-0.36, -0.12); cheek.lineTo(-0.7, -0.14); cheek.lineTo(-0.82, -0.26); cheek.lineTo(-1.05, -0.28); cheek.closePath()
  for (const z of [-0.38, 0.3]) wood.push(tint(new THREE.ExtrudeGeometry(cheek, { depth: 0.09, bevelEnabled: false }).translate(0, 0, z), 0x6a3f20))
  const iron: THREE.BufferGeometry[] = []
  for (const x of [-0.78, 0.26]) for (const z of [-0.5, 0.5]) {
    wood.push(tint(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 20).rotateX(Math.PI / 2).translate(x, -0.34, z), 0x4f2d16))
    iron.push(new THREE.TorusGeometry(0.19, 0.022, 6, 22).translate(x, -0.34, z + Math.sign(z) * 0.03))
  }
  const base = new THREE.Group()
  base.position.set(0, 0.1, 0.75)
  base.scale.setScalar(GUN)
  scene.add(base)
  mesh(base, mergeGeometries(wood), materials.wood(), true)
  mesh(base, mergeGeometries(iron), new THREE.MeshStandardMaterial({ color: 0x30343c, metalness: 0.8, roughness: 0.5 }))

  const burst = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.9, 1.1), alphaMap: softDot('burst', 1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  const fire = mesh(gun, new THREE.PlaneGeometry(2.3, 1.5).translate(1.75, 0, 0.1), burst)
  const light = new THREE.PointLight(0xffb060, 0, 10, 1.5)
  light.position.set(1.8, 0.2, 0.7)
  gun.add(light)

  return (angle: number, kick: number, flash: number) => {
    const a = (Math.max(-10, Math.min(90, angle)) * Math.PI) / 180
    gun.rotation.z = a
    gun.position.x = -Math.cos(a) * kick * 0.35
    base.position.x = -kick * 0.22
    fire.visible = flash > 0.03
    burst.opacity = flash
    light.intensity = flash * 40
  }
}

// ---- Target and obstacles ----

/** A floating training barrel on a raft, as wide as the space that counts as a hit. */
function addTarget(scene: THREE.Scene) {
  const group = new THREE.Group()
  scene.add(group)
  const parts: THREE.BufferGeometry[] = []
  const profile = [[0, -0.5], [0.34, -0.5], [0.42, -0.2], [0.44, 0], [0.42, 0.2], [0.34, 0.5], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x * 1.5, y * 1.5))
  parts.push(tint(new THREE.LatheGeometry(profile, 22).translate(0, 0.68, 0), 0xa8622c))
  for (const [y, r] of [[0.17, 0.605], [0.5, 0.66], [0.86, 0.66], [1.19, 0.605]]) parts.push(tint(new THREE.TorusGeometry(r, 0.028, 6, 26).rotateX(Math.PI / 2).translate(0, y, 0), 0x2b2724))
  for (let i = 0; i < 5; i++) parts.push(tint(new THREE.CylinderGeometry(0.1, 0.1, 2.0, 8).rotateZ(Math.PI / 2).translate(0, -0.12, (i - 2) * 0.22), 0x7a5a34))
  for (const x of [-0.75, 0.75]) parts.push(tint(new THREE.BoxGeometry(0.1, 0.06, 1.1).translate(x, 0, 0), 0x54381c))
  parts.push(tint(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 8).translate(0, 1.75, 0), 0x54381c))
  mesh(group, mergeGeometries(parts), materials.wood(), true)

  const glow = new THREE.MeshBasicMaterial({ color: 0xffffff })
  mesh(group, new THREE.SphereGeometry(0.24, 16, 12).scale(1, 1.25, 1).translate(0, 2.4, 0), glow)
  const halo = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.62, 0.17), alphaMap: softDot('halo', 2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  mesh(group, new THREE.PlaneGeometry(3.4, 3.4).translate(0, 2.4, 0.2), halo)
  const light = new THREE.PointLight(0xffa24a, 9, 7, 1.5)
  light.position.set(0, 1.9, 1.4)
  group.add(light)

  let rock = 0, joy = 0, power = 1
  return {
    place(x: number) { group.position.x = x; rock = joy = 0 },
    hit() { rock = 1; joy = 1 },
    brightness: () => power,
    x: () => group.position.x,
    step(dt: number, time: number) {
      rock *= Math.exp(-dt * 1.2)
      joy *= Math.exp(-dt * 0.9)
      group.position.y = SEA + 0.1 + Math.sin(time * 1.4) * 0.05 + Math.abs(Math.sin(time * 7)) * rock * 0.5
      group.rotation.z = Math.sin(time * 1.1) * 0.03 + Math.sin(time * 9) * rock * 0.4
      power = 0.92 + 0.08 * Math.sin(time * 5.3) + joy * 1.4
      glow.color.setRGB(3.2 * power, 1.75 * power, 0.6 * power)
      halo.opacity = Math.min(1, 0.55 * power)
      light.intensity = 9 * power
    },
  }
}

/** Old ruins in the water. The wall stops low shots; the gate is open below and stops high ones. */
function addObstacles(scene: THREE.Scene) {
  const line = OBSTACLE_HEIGHT * M
  const low = new THREE.Group(), gate = new THREE.Group()
  stones(low, [
    ...wall(-0.55, 0.55, 1.9, line - 0.4, 0, 1.6, 0.5, 21),
    ...wall(-0.8, 0.8, 0.3, 1.9, 0, 1.9, 0.53, 24),
    ...wall(-1.15, 1.15, SEA - 0.6, 0.3, 0, 2.3, 0.5, 22),
    [-0.33, line - 0.2, 0, 0.42, 0.4, 1.5], [0.08, line - 0.12, 0, 0.36, 0.56, 1.4], [0.42, line - 0.3, 0, 0.3, 0.22, 1.5], // a broken top, still 100 m high
  ], 23, true, 0.28)
  // The gate: two legs, a ring of arch stones, and a tall tower above. Low shots pass under it.
  const inside = 1.05, outside = 1.9, spring = line - inside
  gateArch(gate, inside, spring)
  // solid stone behind the ring, so no sky shows between the blocks
  const back = new THREE.Shape()
  back.moveTo(-outside, spring); back.lineTo(-inside - 0.1, spring); back.absarc(0, spring, inside + 0.1, Math.PI, 0, true); back.lineTo(outside, spring); back.lineTo(outside, 10.9); back.lineTo(-outside, 10.9); back.closePath()
  const dark = materials.stone()
  dark.color.multiplyScalar(0.45)
  mesh(gate, new THREE.ExtrudeGeometry(back, { depth: 0.9, bevelEnabled: false, curveSegments: 16 }).translate(0, 0, -0.45), dark)
  stones(gate, [
    ...wall(-outside, -inside, SEA - 0.6, spring, 0, 1.3, 0.46, 31),
    ...wall(inside, outside, SEA - 0.6, spring, 0, 1.3, 0.46, 32),
    ...wall(-outside, -inside - 0.2, spring, line + 0.42, 0, 1.2, 0.46, 34),
    ...wall(inside + 0.2, outside, spring, line + 0.42, 0, 1.2, 0.46, 35),
    ...wall(-outside, outside, line + 0.42, 10.9, 0, 1.2, 0.5, 36),
    ...[line + 0.6, 10.9].map((y): Place => [0, y, 0, outside * 2 + 0.35, 0.24, 1.5]),
    ...[-1.55, -0.52, 0.52, 1.55].map((x): Place => [x, 11.35, 0, 0.62, 0.7, 1.2]), // the broken top
  ], 33, true, 0.28)
  scene.add(low, gate)
  return (x: number, obstacle?: Obstacle) => {
    low.visible = obstacle?.kind === 'wall'
    gate.visible = obstacle?.kind === 'arch'
    low.position.x = gate.position.x = x
  }
}

/** Wedge stones set around the top of the opening. */
function gateArch(parent: THREE.Object3D, inside: number, spring: number) {
  const COUNT = 9, thick = 0.42
  const o = new THREE.InstancedMesh(block(), materials.stone(), COUNT)
  const t = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), c = new THREE.Color()
  for (let i = 0; i < COUNT; i++) {
    const a = ((i + 0.5) / COUNT) * Math.PI, r = inside + thick / 2
    o.setMatrixAt(i, t.compose(new THREE.Vector3(Math.cos(a) * r, spring + Math.sin(a) * r, 0.06), q.setFromAxisAngle(z, a), new THREE.Vector3(thick, (Math.PI * r) / COUNT, 1.36)))
    o.setColorAt(i, c.setHSL(0.09, 0.14, i % 2 ? 0.8 : 0.92))
  }
  o.castShadow = o.receiveShadow = true
  o.frustumCulled = false
  parent.add(o)
}

// ---- Shots ----

function addBall(scene: THREE.Scene) {
  const hot = mesh(scene, new THREE.SphereGeometry(0.27, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.35, 0.45) }))
  const tail = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.1, 0.5, 0.16), alphaMap: softDot('tail', 1.3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }), 14)
  tail.frustumCulled = false
  scene.add(tail)
  const m = new THREE.Matrix4()
  let x = 0
  const hide = () => { hot.visible = tail.visible = false }
  hide()
  return {
    hide,
    x: () => ({ x, on: hot.visible ? 1 : 0 }),
    at(shot: Shot, portion: number) {
      const end = shot.blocked ? shot.landed : landingDistance(shot.angle)
      const place = (p: number) => { const d = end * Math.max(0, p); return [d * M, Math.max(0, heightAt(shot.angle, d)) * M] as const }
      const [px, py] = place(portion)
      x = px
      hot.position.set(px, py, 0.3)
      hot.visible = tail.visible = true
      for (let i = 0; i < 14; i++) {
        const [tx, ty] = place(portion - (i + 1) * 0.012)
        const s = 0.62 * (1 - i / 14)
        tail.setMatrixAt(i, m.makeScale(s, s, 1).setPosition(tx, ty, 0.25))
      }
      tail.instanceMatrix.needsUpdate = true
    },
  }
}

/** Past shots stay as dotted lines, newest brightest, so the next guess can build on them. */
function addTrails(scene: THREE.Scene) {
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.1, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false }), KEPT_SHOTS * TRAIL)
  dots.count = 0
  dots.frustumCulled = false
  dots.setColorAt(0, new THREE.Color())
  scene.add(dots)
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false }))
  tag.visible = false
  tag.renderOrder = 5
  scene.add(tag)
  const canvas = document.createElement('canvas')
  canvas.width = 256; canvas.height = 128
  const picture = new THREE.CanvasTexture(canvas)
  picture.colorSpace = THREE.SRGBColorSpace
  tag.material.map = picture

  const past: Shot[] = []
  let tagged = false
  const m = new THREE.Matrix4(), c = new THREE.Color()
  function redraw() {
    past.forEach((shot, s) => {
      const age = past.length - 1 - s
      shotPoints(shot, TRAIL).forEach((p, i) => {
        const near = age === 0 ? 1.15 : 0.75
        dots.setMatrixAt(s * TRAIL + i, m.makeScale(near, near, 1).setPosition(p.x * M, p.y * M, 0.4 - age * 0.01))
        dots.setColorAt(s * TRAIL + i, c.setRGB(1, 0.93, 0.78).multiplyScalar(age === 0 ? 0.95 : Math.max(0.12, 0.36 - age * 0.06)))
      })
    })
    dots.count = past.length * TRAIL
    dots.instanceMatrix.needsUpdate = true
    dots.instanceColor!.needsUpdate = true
    const newest = past[past.length - 1]
    tagged = newest !== undefined
    if (!newest) return
    const g = canvas.getContext('2d')!
    g.clearRect(0, 0, 256, 128)
    g.font = '800 92px system-ui, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineWidth = 14
    g.strokeStyle = 'rgba(8, 14, 34, .9)'
    g.strokeText(`${newest.angle}°`, 134, 66)
    g.fillStyle = '#fff6e6'
    g.fillText(`${newest.angle}°`, 134, 66)
    picture.needsUpdate = true
    // above the highest point, or over the middle of a path that was cut short
    const points = shotPoints(newest, TRAIL)
    const top = newest.blocked ? points[Math.floor(TRAIL * 0.45)] : points.reduce((a, b) => (b.y > a.y ? b : a))
    tag.position.set(Math.max(2.6, top.x * M), top.y * M + (newest.blocked ? 1.5 : 1.15), 0.5)
  }
  return {
    keep(shot: Shot) { past.push(shot); if (past.length > KEPT_SHOTS) past.shift(); redraw() },
    clear() { past.length = 0; redraw() },
    labels(on: boolean) { tag.visible = on && tagged },
  }
}

/** Smoke or stone dust: a few soft puffs that grow, drift and fade. */
function addPuffs(scene: THREE.Scene, color: number, count: number, strength: number) {
  const m = new THREE.MeshBasicMaterial({ color, alphaMap: softDot('puff', 1.1), transparent: true, depthWrite: false })
  const o = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, count)
  o.frustumCulled = false
  o.visible = false
  o.renderOrder = 3
  scene.add(o)
  const rng = makeRng(count * 7)
  const list = Array.from({ length: count }, () => ({ x: 0, y: 0, vx: 0, vy: 0, s: 1 }))
  const t = new THREE.Matrix4()
  let age = 0
  return {
    puff(x: number, y: number, way = 1) {
      age = 0
      o.visible = true
      for (const p of list) Object.assign(p, { x: x + way * rng() * 0.6, y: y + (rng() - 0.5) * 0.6, vx: way * (0.2 + rng() * 1.5), vy: 0.1 + rng() * 0.5, s: 0.3 + rng() * 0.9 })
    },
    step(dt: number) {
      if (!o.visible) return
      age += dt
      list.forEach((p, i) => {
        const slow = 1 - Math.exp(-age * 1.4)
        const s = p.s * (0.7 + 2.3 * slow)
        o.setMatrixAt(i, t.makeScale(s, s, 1).setPosition(p.x + p.vx * slow, p.y + p.vy * age * 0.6, 0.9 + i * 0.01))
      })
      o.instanceMatrix.needsUpdate = true
      m.opacity = strength * Math.max(0, 1 - age / 2.6)
      o.visible = age < 2.6
    },
  }
}

interface Spray { color: THREE.Color; count: number; up: number; out: number; width: number; height: number; life: number; add?: boolean }

/** A fan of soft streaks thrown upward: water, sparks or stone chips. */
function addSpray(scene: THREE.Scene, o: Spray) {
  const m = new THREE.MeshBasicMaterial({ color: o.color, alphaMap: softDot('spray', 0.9), transparent: true, depthWrite: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending })
  const streaks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, o.count)
  streaks.frustumCulled = false
  streaks.visible = false
  streaks.renderOrder = 4
  scene.add(streaks)
  const rng = makeRng(o.count * 13), t = new THREE.Matrix4(), q = new THREE.Quaternion(), axis = new THREE.Vector3(0, 0, 1), p = new THREE.Vector3(), size = new THREE.Vector3()
  const list = Array.from({ length: o.count }, () => {
    const side = (rng() + rng() - 1) // most go straight up
    return { vx: side * o.out, vy: o.up * (0.35 + rng() * 0.65) * (1 - Math.abs(side) * 0.45), s: 0.55 + rng() * 0.75 }
  })
  let age = 0, x = 0, y = 0, z = 0, lean = 0
  return {
    /** drift pushes the whole fan sideways. */
    start(atX: number, atY: number, atZ: number, drift = 0) { age = 0; x = atX; y = atY; z = atZ; lean = drift; streaks.visible = true },
    step(dt: number) {
      if (!streaks.visible) return
      age += dt
      list.forEach((d, i) => {
        const vx = d.vx + lean, vy = d.vy - 9 * age
        const grow = Math.min(1, age * 9) * d.s
        q.setFromAxisAngle(axis, Math.atan2(vy, vx) - Math.PI / 2)
        streaks.setMatrixAt(i, t.compose(p.set(x + vx * age, y + d.vy * age - 4.5 * age * age, z), q, size.set(o.width * grow, o.height * grow * (0.6 + Math.min(1, Math.abs(vy) / o.up)), 1)))
      })
      streaks.instanceMatrix.needsUpdate = true
      m.opacity = 0.85 * Math.max(0, 1 - age / o.life) ** 0.7
      streaks.visible = age < o.life
    },
  }
}

/** Water thrown up where a shot lands, with a ring spreading on the surface. */
function addSplash(scene: THREE.Scene) {
  const spray = addSpray(scene, { color: new THREE.Color(0.62, 0.74, 1), count: 70, up: 7.6, out: 1.7, width: 0.24, height: 0.95, life: 1.5 })
  const foam = new THREE.MeshBasicMaterial({ color: 0x9db8ee, transparent: true, depthWrite: false })
  const ring = mesh(scene, new THREE.RingGeometry(0.86, 1, 36).rotateX(-Math.PI / 2), foam)
  ring.visible = false
  let age = 0
  return {
    start(x: number, behind: boolean) {
      age = 0
      ring.visible = true
      ring.position.set(x, SEA + 0.03, 0.3)
      spray.start(x, SEA, behind ? -1.2 : 1.1)
    },
    step(dt: number) {
      spray.step(dt)
      if (!ring.visible) return
      age += dt
      ring.scale.setScalar(0.4 + age * 1.9)
      foam.opacity = Math.max(0, 0.7 - age * 0.45)
      ring.visible = age < 1.6
    },
  }
}
