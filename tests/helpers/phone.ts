import { calibrate } from '../../src/phone/motion'

type Segment = { ms: number; accel: number }
export const still = (ms: number): Segment => ({ ms, accel: 0.1 })
export const shake = (ms: number): Segment => ({ ms, accel: 2 })

export const sendMotion = (ax: number | null = 0) =>
  window.dispatchEvent(Object.assign(new Event('devicemotion'), { acceleration: { x: ax, y: ax && 0, z: ax && 0 } }))
export const sendTilt = (beta: number) =>
  window.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta }))

/** Plays the segments at 10 readings a second and returns when the calibration finished, in ms. */
export async function calibrationTime(segments: Segment[]) {
  const start = performance.now()
  let finishedAt: number | undefined
  void calibrate(() => {}).then(() => (finishedAt = performance.now() - start))
  for (const s of segments) for (let t = 0; t < s.ms; t += 100) {
    vi.advanceTimersByTime(100)
    sendMotion(s.accel)
    await Promise.resolve()
    if (finishedAt !== undefined) return finishedAt
  }
  return finishedAt
}

export async function calibrateAt(beta: number) {
  const done = calibrate(() => {})
  for (let t = 0; t < 3100; t += 100) {
    vi.advanceTimersByTime(100)
    sendTilt(beta)
    sendMotion(0)
  }
  return done
}

export function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' })
  document.dispatchEvent(new Event('visibilitychange'))
}
