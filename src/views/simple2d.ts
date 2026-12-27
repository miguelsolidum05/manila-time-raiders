import type { SneakView } from './types'

function makeCanvas(root: HTMLElement) {
  const canvas = document.createElement('canvas')
  canvas.className = 'view'
  root.append(canvas)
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
