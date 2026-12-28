import { heightAt, landingDistance, type Obstacle, type Shot } from '../core/cannon'
import type { CannonView, SneakView } from './types'

function makeCanvas(root: HTMLElement) {
  const canvas = document.createElement('canvas')
  canvas.className = 'view'
  root.prepend(canvas) // under the words, even when it replaces another view mid-round
  const g = canvas.getContext('2d')
  /** Matches the drawing buffer to the screen and returns the size in page pixels. */
  const fit = () => {
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const w = canvas.clientWidth || window.innerWidth
    const h = canvas.clientHeight || window.innerHeight
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
    }
    g?.setTransform(ratio, 0, 0, ratio, 0, 0)
    return { w, h }
  }
  return { canvas, g, fit }
}

/** The whole screen is the lamp: the oil drops, the flame flickers, a jolt splashes. */
export function createSimpleSneakView(root: HTMLElement): SneakView {
  const { canvas, g, fit } = makeCanvas(root)
  let time = 0
  let splash = 0 // 1 right after a spill, fading to 0
  return {
    draw(s, dtMs) {
      time += dtMs / 1000
      splash = Math.max(0, splash - dtMs / 600)
      if (!g) return
      const { w, h } = fit()
      const shake = Math.min(1, s.joltLevel)
      g.fillStyle = '#10182b'
      g.fillRect(0, 0, w, h)

      // oil
      const top = h - h * 0.85 * s.oil01
      const wave = 4 + 26 * shake + 40 * splash
      g.beginPath()
      g.moveTo(0, h)
      for (let x = 0; x <= w; x += 8) g.lineTo(x, top + Math.sin(x / 40 + time * 5) * wave)
      g.lineTo(w, h)
      g.fillStyle = '#8a5a12'
      g.fill()

      // splashed drops
      g.fillStyle = `rgba(255, 181, 71, ${splash})`
      for (let i = 0; i < 14; i++) {
        const x = ((i * 73) % 100) / 100 * w
        g.beginPath()
        g.arc(x, top - 120 * (1 - splash) - (i % 5) * 18, 8, 0, Math.PI * 2)
        g.fill()
      }

      // flame, out when the oil is gone
      if (s.oil01 <= 0) return
      const flicker = Math.sin(time * 17) * (2 + 14 * shake)
      const cx = w / 2, cy = h * 0.42, size = Math.min(w, h) * 0.14
      const glow = g.createRadialGradient(cx, cy, 0, cx, cy, size * 3)
      glow.addColorStop(0, 'rgba(255, 181, 71, 0.55)')
      glow.addColorStop(1, 'rgba(255, 181, 71, 0)')
      g.fillStyle = glow
      g.fillRect(cx - size * 3, cy - size * 3, size * 6, size * 6)
      g.beginPath()
      g.moveTo(cx + flicker, cy - size * 1.6)
      g.bezierCurveTo(cx + size, cy - size * 0.2, cx + size * 0.7, cy + size * 0.7, cx, cy + size * 0.7)
      g.bezierCurveTo(cx - size * 0.7, cy + size * 0.7, cx - size, cy - size * 0.2, cx + flicker, cy - size * 1.6)
      g.fillStyle = '#ffd27a'
      g.fill()
    },
    effect(kind) {
      if (kind === 'jolt' || kind === 'caught') splash = 1
    },
    dispose: () => canvas.remove(),
  }
}

const SHOT_MS = 2000
const VIEW_WIDTH_M = 430 // the farthest shot lands at 400
const KEPT_SHOTS = 8
const VIEW_HEIGHT_M = 240 // the arch is the tallest thing
const HIT_M = 20 // drawn as wide as the hit zone, so a hit never looks like a miss

/** A side view: sea wall on the left, floating barrel at the target, past shot paths kept faded. */
export function createSimpleCannonView(root: HTMLElement): CannonView {
  const { canvas, g, fit } = makeCanvas(root)
  let target = 0
  let obstacle: Obstacle | undefined
  let labels = true
  const past: Shot[] = []
  let flying: { shot: Shot; ms: number; done: () => void } | undefined

  return {
    setTarget(distance, o) { target = distance; obstacle = o },
    draw(s, dtMs) {
      labels = s.showAngle
      if (flying) {
        flying.ms += dtMs
        if (flying.ms >= SHOT_MS) {
          past.push(flying.shot)
          if (past.length > KEPT_SHOTS) past.shift()
          flying.done()
          flying = undefined
        }
      }
      if (!g) return
      const { w, h } = fit()
      // Fit both the farthest shot and the highest one into whatever room the scene has.
      const scale = Math.min((w - 24) / VIEW_WIDTH_M, (h * 0.8) / VIEW_HEIGHT_M)
      const left = (w - VIEW_WIDTH_M * scale) / 2
      const sea = h * 0.85
      const X = (m: number) => left + m * scale
      const Y = (m: number) => sea - m * scale
      g.fillStyle = '#10182b'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#1d3357'
      g.fillRect(0, sea, w, h - sea)

      const placed: { x: number; y: number }[] = []
      const path = (shot: Shot, portion: number, alpha: number) => {
        const end = (shot.blocked ? shot.landed : landingDistance(shot.angle)) * portion
        g.beginPath()
        for (let i = 0; i <= 40; i++) {
          const x = (end * i) / 40
          const y = Math.max(0, heightAt(shot.angle, x))
          if (i === 0) g.moveTo(X(x), Y(y))
          else g.lineTo(X(x), Y(y))
        }
        g.strokeStyle = `rgba(255, 246, 230, ${alpha})`
        g.lineWidth = 3
        g.stroke()
        if (labels && portion === 1) {
          // On the path, clear of the cannon, the wall and any newer label. Failing that, in a short list above the cannon.
          const spots = (shot.blocked ? [0.55, 0.7, 0.4] : [0.5, 0.35, 0.65, 0.25, 0.78]).map(along => {
            const m = end * along
            return { x: X(m), y: Y(Math.max(0, heightAt(shot.angle, m))) - 6 }
          }).filter(p => (p.x > X(0) + 40 || p.y < sea - 40) && !(obstacle && Math.abs(p.x + 15 - X(target / 2)) < 34))
          spots.push(...[0, 1, 2, 3].map(row => ({ x: X(0), y: sea - 48 - row * 18 })))
          const spot = spots.find(p => !placed.some(q => Math.abs(q.x - p.x) < 36 && Math.abs(q.y - p.y) < 18))
          if (spot) {
            placed.push(spot)
            g.fillStyle = `rgba(255, 246, 230, ${alpha + 0.2})`
            g.font = '700 16px system-ui'
            g.fillText(`${shot.angle}°`, spot.x, spot.y)
          }
        }
      }
      for (let i = past.length - 1; i >= 0; i--) path(past[i], 1, 0.15 + (0.35 * (i + 1)) / past.length) // newest first, so its label wins

      // floating barrel with its lantern
      if (target) {
        g.fillStyle = '#7a4a1e'
        g.fillRect(X(target - HIT_M), sea - 8, 2 * HIT_M * scale, 16)
        g.fillStyle = '#ffd27a'
        g.beginPath()
        g.arc(X(target), sea - 18, 7, 0, Math.PI * 2)
        g.fill()
      }
      if (obstacle) {
        const x = X(target / 2)
        g.fillStyle = '#8c8577'
        if (obstacle.kind === 'wall') g.fillRect(x - 5, Y(100), 10, 100 * scale)
        else g.fillRect(x - 14, Y(240), 28, 140 * scale) // the arch: open below 100 m
      }

      // cannon
      g.save()
      g.translate(X(0), sea - 4)
      g.rotate((-s.angle * Math.PI) / 180)
      g.fillStyle = '#c9c2b2'
      g.fillRect(0, -7, 34, 14)
      g.restore()

      if (flying) {
        const portion = flying.ms / SHOT_MS
        path(flying.shot, portion, 0.9)
        const x = (flying.shot.blocked ? flying.shot.landed : landingDistance(flying.shot.angle)) * portion
        g.fillStyle = '#ffd27a'
        g.beginPath()
        g.arc(X(x), Y(Math.max(0, heightAt(flying.shot.angle, x))), 6, 0, Math.PI * 2)
        g.fill()
      }
    },
    playShot: shot => new Promise(done => (flying = { shot, ms: 0, done })),
    dispose: () => canvas.remove(),
  }
}
