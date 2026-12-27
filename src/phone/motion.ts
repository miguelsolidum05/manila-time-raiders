/** One reading. t in milliseconds, ax/ay/az in m/s² with gravity removed. */
export interface MotionSample { t: number; ax: number; ay: number; az: number }

export type AccessResult = 'granted' | 'denied' | 'unsupported'

/** Turns a browser event into a sample. Devices without a sensor send empty values. */
export function toSample(e: Pick<DeviceMotionEvent, 'acceleration'>, t: number): MotionSample | null {
  const a = e.acceleration
  if (!a || a.x === null || a.y === null || a.z === null) return null
  return { t, ax: a.x, ay: a.y, az: a.z }
}

/** How far the top of the phone points up, 0 to 90 degrees. Tilting past vertical counts back down. */
export function elevationFromBeta(betaDeg: number): number {
  const deg = (Math.asin(Math.sin((betaDeg * Math.PI) / 180)) * 180) / Math.PI
  return Math.min(90, Math.max(0, deg))
}

type WithPermission = { requestPermission?: () => Promise<'granted' | 'denied' | 'default'> }

/**
 * Call directly inside a tap handler. iPhone only shows its prompt during a tap,
 * so both requests start before anything is awaited.
 */
export async function requestMotionAccess(): Promise<AccessResult> {
  if (typeof DeviceMotionEvent === 'undefined') return 'unsupported'
  const events = [
    DeviceMotionEvent as unknown as WithPermission,
    typeof DeviceOrientationEvent === 'undefined' ? {} : (DeviceOrientationEvent as unknown as WithPermission),
  ]
  try {
    const answers = await Promise.all(events.map(e => e.requestPermission?.() ?? 'granted'))
    return answers.every(a => a === 'granted') ? 'granted' : 'denied'
  } catch {
    return 'denied'
  }
}

/** Streams readings until the returned function is called. Times use the performance.now() clock. */
export function watchMotion(
  onSample: (s: MotionSample) => void,
  onElevation: (t: number, deg: number) => void,
): () => void {
  const motion = (e: DeviceMotionEvent) => {
    const s = toSample(e, performance.now())
    if (s) onSample(s)
  }
  const orientation = (e: DeviceOrientationEvent) => {
    if (e.beta !== null) onElevation(performance.now(), elevationFromBeta(e.beta))
  }
  window.addEventListener('devicemotion', motion)
  window.addEventListener('deviceorientation', orientation)
  return () => {
    window.removeEventListener('devicemotion', motion)
    window.removeEventListener('deviceorientation', orientation)
  }
}
