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

const SENSOR_TIMEOUT_MS = 2000
const HOLD_MS = 3000
const MOVING = 0.8 // m/s²
const MAX_GAP_MS = 500 // longer means the phone was away: screen off, a call
const MAX_GRIP_OFFSET_DEG = 10
const ANGLE_SMOOTHING_MS = 200
const ANGLE_HISTORY_MS = 2000

/** True once both motion and tilt arrive: the lamp needs one and the cannon the other. False on a laptop, some cheap phones, or blocked sensors. */
export function waitForSensor(timeoutMs = SENSOR_TIMEOUT_MS): Promise<boolean> {
  return new Promise(resolve => {
    const done = (found: boolean) => { clearTimeout(timer); stop(); resolve(found) }
    let motion = false, tilt = false
    const check = () => { if (motion && tilt) done(true) }
    const stop = watchMotion(() => { motion = true; check() }, () => { tilt = true; check() })
    const timer = setTimeout(() => done(false), timeoutMs)
  })
}

/** Waits for 3 still seconds and takes the angle held during them as the player's zero. */
export function calibrate(onProgress: (p: number) => void): Promise<{ offsetDeg: number }> {
  return new Promise(resolve => {
    let holdStart = performance.now()
    let lastT = holdStart
    let sum = 0, count = 0
    const stop = watchMotion(
      s => {
        if (s.t - lastT > MAX_GAP_MS || Math.hypot(s.ax, s.ay, s.az) > MOVING) { holdStart = s.t; sum = count = 0 }
        lastT = s.t
        const progress = Math.min(1, (s.t - holdStart) / HOLD_MS)
        onProgress(progress)
        if (progress === 1) {
          stop()
          resolve({ offsetDeg: Math.min(MAX_GRIP_OFFSET_DEG, count === 0 ? 0 : sum / count) })
        }
      },
      (_, deg) => { sum += deg; count++ },
    )
  })
}

/** Smooths the tilt and remembers the last 2 seconds, so a shot can use the angle from before the tap. */
export function createAngleBuffer(offsetDeg: number) {
  const history: { t: number; deg: number }[] = []
  return {
    push(t: number, deg: number) {
      const target = Math.min(90, Math.max(0, deg - offsetDeg))
      const last = history.at(-1)
      const k = last ? 1 - Math.exp(-(t - last.t) / ANGLE_SMOOTHING_MS) : 1
      history.push({ t, deg: last ? last.deg + k * (target - last.deg) : target })
      while (history[0].t < t - ANGLE_HISTORY_MS && history.length > 1) history.shift()
    },
    current: () => history.at(-1)?.deg ?? 0,
    at: (t: number) => ([...history].reverse().find(h => h.t <= t) ?? history[0])?.deg ?? 0,
  }
}
