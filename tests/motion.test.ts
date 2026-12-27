import { elevationFromBeta, requestMotionAccess, toSample, watchMotion } from '../src/phone/motion'
import { trimTaps } from '../src/recorder'
import { stubPermissions } from './helpers/permissions'

afterEach(() => vi.unstubAllGlobals())

test('empty readings are rejected', () => {
  expect(toSample({ acceleration: { x: null, y: null, z: null } }, 5)).toBeNull()
  expect(toSample({ acceleration: null }, 5)).toBeNull()
})
test('a full reading becomes a sample', () => {
  expect(toSample({ acceleration: { x: 1, y: 0, z: -2 } }, 5)).toEqual({ t: 5, ax: 1, ay: 0, az: -2 })
})
test('elevation stays correct past vertical', () => {
  expect(elevationFromBeta(30)).toBeCloseTo(30)
  expect(elevationFromBeta(100)).toBeCloseTo(80)
  expect(elevationFromBeta(-10)).toBe(0)
})
test('access is denied if either permission is refused', async () => {
  stubPermissions({ motion: 'granted', orientation: 'denied' })
  expect(await requestMotionAccess()).toBe('denied')
  stubPermissions({ motion: 'denied', orientation: 'granted' })
  expect(await requestMotionAccess()).toBe('denied')
})
test('both permissions are asked for within the same tap', () => {
  const { motion, orientation } = stubPermissions({ motion: 'granted', orientation: 'granted' })
  void requestMotionAccess() // not awaited: iPhone forgets the tap after the first await
  expect(motion.requestPermission).toHaveBeenCalledOnce()
  expect(orientation.requestPermission).toHaveBeenCalledOnce()
})
test('a permission prompt that throws counts as denied', async () => {
  const { motion } = stubPermissions({ motion: 'granted', orientation: 'granted' })
  motion.requestPermission!.mockRejectedValue(new Error('NotAllowedError'))
  expect(await requestMotionAccess()).toBe('denied')
})
test('phones without a permission prompt count as granted', async () => {
  stubPermissions(null)
  expect(await requestMotionAccess()).toBe('granted')
})
test('a device with no motion events is unsupported', async () => {
  vi.stubGlobal('DeviceMotionEvent', undefined)
  expect(await requestMotionAccess()).toBe('unsupported')
})
test('watching passes on readings until it is stopped', () => {
  const onSample = vi.fn(), onElevation = vi.fn()
  const send = () => {
    window.dispatchEvent(Object.assign(new Event('devicemotion'), { acceleration: { x: 1, y: 2, z: 3 } }))
    window.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: 40 }))
    window.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: null }))
  }
  const stop = watchMotion(onSample, onElevation)
  send()
  expect(onSample).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ ax: 1, ay: 2, az: 3 }))
  expect(onElevation).toHaveBeenCalledOnce()
  expect(onElevation.mock.calls[0][1]).toBeCloseTo(40)
  stop(); send()
  expect(onSample).toHaveBeenCalledOnce()
  expect(onElevation).toHaveBeenCalledOnce()
})
test('the taps on Start and Stop are left out of a recording', () => {
  const samples = [0, 999, 1000, 4000, 4500, 4501, 5000].map(t => ({ t, ax: 0, ay: 0, az: 0 }))
  expect(trimTaps(samples).map(s => s.t)).toEqual([1000, 4000, 4500])
  expect(trimTaps([])).toEqual([])
})
