/** The moments that move the screen. What each one looks like is in style.css. */
export type Moment = 'spill' | 'freeze' | 'shot' | 'hit' | 'lost'

const GAP_MS = 500 // the same moment restarts at most twice a second, so nothing can flash faster than 3 times
const last = new WeakMap<HTMLElement, { moment: Moment; at: number }>()

/** True when the phone is set to reduce motion. */
export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Plays a moment on the stage. Call it in the same step as its sound, so eyes and ears agree. */
export function feel(stage: HTMLElement, moment: Moment): void {
  const before = last.get(stage), at = performance.now()
  if (before?.moment === moment && at - before.at < GAP_MS) return
  last.set(stage, { moment, at })
  stage.removeAttribute('data-feel')
  void stage.offsetWidth // lets the same animation start again
  stage.setAttribute('data-feel', moment)
}
