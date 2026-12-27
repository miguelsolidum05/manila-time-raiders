// Chooses between the 3D and the simple view. Kept apart from stage3d.ts so that Three.js loads only when it is needed.
import type { SneakView } from './types'

const SLOW_FRAME_MS = 24 // about 42 frames a second
const SLOW_FOR_MS = 3000
const LOAD_LIMIT_MS = 8000

/** Calls back once, when frames average over 24 ms for 3 seconds. */
export function createSpeedGuard(onTooSlow: () => void): { frame(dtMs: number): void } {
  let ms = 0, frames = 0, fired = false
  return {
    frame(dtMs) {
      if (fired || dtMs <= 0) return
      ms += dtMs
      frames++
      if (ms < SLOW_FOR_MS) return
      if (ms / frames > SLOW_FRAME_MS) { fired = true; onTooSlow() }
      ms = frames = 0
    },
  }
}

/** The 3D choice, or the simple one if 3D fails to load or takes too long. */
export function pickView<T>(make3d: () => Promise<T>, make2d: () => T): Promise<T> {
  return new Promise(resolve => {
    const simple = () => { clearTimeout(timer); resolve(make2d()) }
    const timer = setTimeout(simple, LOAD_LIMIT_MS)
    make3d().then(view => { clearTimeout(timer); resolve(view) }, simple)
  })
}

type Make<V> = (root: HTMLElement) => V

/**
 * A 3D view that turns into the simple one, mid-round if it must: when it cannot be built,
 * when it breaks (a lost graphics context), or when it runs too slowly.
 * It then stays simple for later rounds. The round itself lives elsewhere, so nothing is lost.
 */
export function withFallback(make3d: Make<SneakView>, make2d: Make<SneakView>): Make<SneakView> {
  let simpleOnly = false
  return root => {
    let view: SneakView
    const useSimple = () => {
      simpleOnly = true
      view = make2d(root)
    }
    if (simpleOnly) return make2d(root)
    try { view = make3d(root) } catch { useSimple() }
    const swap = () => {
      try { view.dispose() } catch { /* it is already broken */ }
      useSimple()
    }
    const guard = createSpeedGuard(swap)
    return {
      draw(s, dtMs) {
        if (!simpleOnly) guard.frame(dtMs)
        try { view.draw(s, dtMs) } catch (e) {
          if (simpleOnly) throw e
          swap()
          view.draw(s, dtMs)
        }
      },
      effect: kind => view.effect(kind),
      dispose: () => view.dispose(),
    }
  }
}
