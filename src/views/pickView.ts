// Chooses between the 3D and the simple view. Kept apart from stage3d.ts so that Three.js loads only when it is needed.
import type { Shot } from '../core/cannon'
import type { CannonView, SneakView } from './types'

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
interface Drawable { draw(s: never, dtMs: number): void; dispose(): void }

/**
 * A 3D view that turns into the simple one, mid-round if it must: when it cannot be built,
 * when it breaks (a lost graphics context), or when it runs too slowly.
 * It then stays simple for later rounds. The round itself lives elsewhere, so nothing is lost.
 * onSwap tells the new view what the old one already knew.
 */
function swappable<V extends Drawable>(make3d: Make<V>, make2d: Make<V>) {
  let simpleOnly = false
  return (root: HTMLElement, onSwap: (simple: V) => void = () => {}) => {
    let view: V
    let simple = simpleOnly
    const useSimple = () => {
      simple = simpleOnly = true
      view = make2d(root)
    }
    if (simple) view = make2d(root)
    else try { view = make3d(root) } catch (e) {
      console.info('Using the simple view:', e)
      useSimple()
    }
    const swap = (why: unknown) => {
      console.info('Changed to the simple view:', why) // so a tester can see the reason
      try { view.dispose() } catch { /* it is already broken */ }
      useSimple()
      onSwap(view)
    }
    const guard = createSpeedGuard(() => swap('3D was too slow'))
    return {
      current: () => view,
      draw(s: Parameters<V['draw']>[0], dtMs: number) {
        if (!simple) guard.frame(dtMs)
        try { view.draw(s, dtMs) } catch (e) {
          if (simple) throw e
          swap(e)
          view.draw(s, dtMs)
        }
      },
    }
  }
}

export function withFallback(make3d: Make<SneakView>, make2d: Make<SneakView>): Make<SneakView> {
  const make = swappable(make3d, make2d)
  return root => {
    const { current, draw } = make(root)
    return { draw, effect: kind => current().effect(kind), dispose: () => current().dispose() }
  }
}

export function withCannonFallback(make3d: Make<CannonView>, make2d: Make<CannonView>): Make<CannonView> {
  const make = swappable(make3d, make2d)
  return root => {
    let target: Parameters<CannonView['setTarget']> | undefined
    let flying: { shot: Shot; done: () => void } | undefined
    const { current, draw } = make(root, simple => {
      if (target) simple.setTarget(...target)
      if (flying) void simple.playShot(flying.shot).then(flying.done)
    })
    return {
      draw,
      setTarget(distance, obstacle) {
        target = [distance, obstacle]
        current().setTarget(distance, obstacle)
      },
      playShot: shot => new Promise(resolve => {
        const done = () => { flying = undefined; resolve() }
        flying = { shot, done }
        void current().playShot(shot).then(done)
      }),
      dispose: () => current().dispose(),
    }
  }
}
