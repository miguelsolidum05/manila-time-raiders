import { vi } from 'vitest'

type Answer = 'granted' | 'denied'

/** Adds requestPermission to both event types (as on iPhone), or removes it (as on Android). */
export function stubPermissions(answers: { motion: Answer; orientation: Answer } | null) {
  const make = (answer?: Answer) => {
    class FakeEvent extends Event {}
    if (answer) Object.assign(FakeEvent, { requestPermission: vi.fn(async () => answer) })
    return FakeEvent as unknown as { requestPermission?: ReturnType<typeof vi.fn> }
  }
  const motion = make(answers?.motion)
  const orientation = make(answers?.orientation)
  vi.stubGlobal('DeviceMotionEvent', motion)
  vi.stubGlobal('DeviceOrientationEvent', orientation)
  return { motion, orientation }
}
