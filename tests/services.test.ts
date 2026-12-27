import { calibrate, createAngleBuffer, waitForSensor } from '../src/phone/motion'
import { keepAwake, onInterrupt, sound } from '../src/phone/services'
import { showHelp } from '../src/ui/screens'
import { calibrateAt, calibrationTime, sendMotion, sendTilt, setHidden, shake, still } from './helpers/phone'

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] }); setHidden(false) })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); document.body.innerHTML = '' })

test('no readings within 2 seconds means no sensor', async () => {
  const p = waitForSensor(); vi.advanceTimersByTime(2000); expect(await p).toBe(false)
})
test('empty readings do not count as a sensor', async () => {
  const p = waitForSensor(); sendMotion(null); vi.advanceTimersByTime(2000); expect(await p).toBe(false)
})
test('real motion and tilt readings mean the phone can play', async () => {
  const p = waitForSensor(); sendMotion(0); sendTilt(0); expect(await p).toBe(true)
})
test('a phone that never reports tilt cannot aim the cannon, so it is turned away at the start', async () => {
  const p = waitForSensor(); sendMotion(0); vi.advanceTimersByTime(2000); expect(await p).toBe(false)
})
test('after a phone call, missed sounds are dropped and the next tap brings sound back', () => {
  const audio = { state: 'running', currentTime: 0, sampleRate: 8000, destination: {}, resume: vi.fn(async () => {}), createOscillator: vi.fn(), createBuffer: vi.fn() }
  vi.stubGlobal('AudioContext', function () { return audio })
  sound.unlock()
  expect(audio.resume).toHaveBeenCalled()
  audio.state = 'interrupted'
  sound.hit(); sound.cannon()
  expect(audio.createOscillator).not.toHaveBeenCalled()
  expect(audio.createBuffer).not.toHaveBeenCalled()
  audio.resume.mockClear()
  window.dispatchEvent(new Event('pointerup'))
  expect(audio.resume).toHaveBeenCalledOnce()
  // Coming back asks at once, so the 3-second hold gives sound time to return before the next horn.
  audio.resume.mockClear()
  setHidden(true); expect(audio.resume).not.toHaveBeenCalled()
  setHidden(false); expect(audio.resume).toHaveBeenCalledOnce()
  window.dispatchEvent(new Event('focus')); expect(audio.resume).toHaveBeenCalledTimes(2)
})
test('moving restarts the 3-second hold', async () => {
  expect(await calibrationTime([still(2000), shake(200), still(3000)])).toBe(5200)
})
test('a still phone calibrates in 3 seconds', async () => {
  expect(await calibrationTime([still(4000)])).toBe(3000)
})
test('a gap in readings, like a phone call, restarts the hold', async () => {
  let done = false
  void calibrate(() => {}).then(() => (done = true))
  vi.advanceTimersByTime(100); sendMotion(0)
  vi.advanceTimersByTime(10_000); sendMotion(0)
  await Promise.resolve(); expect(done).toBe(false)
  for (let t = 0; t < 3000; t += 100) { vi.advanceTimersByTime(100); sendMotion(0) }
  await Promise.resolve(); expect(done).toBe(true)
})
test('calibration reports its progress from 0 to 1', () => {
  const seen: number[] = []
  void calibrate(p => seen.push(p))
  for (let t = 0; t < 1500; t += 100) { vi.advanceTimersByTime(100); sendMotion(0) }
  expect(seen.at(-1)).toBeCloseTo(0.5)
})
test('the grip offset is the held angle, limited to 10 degrees', async () => {
  expect((await calibrateAt(6)).offsetDeg).toBeCloseTo(6)
  expect((await calibrateAt(25)).offsetDeg).toBe(10)
})
test('firing uses the angle just before the tap shook the phone', () => {
  const b = createAngleBuffer(0)
  for (let t = 0; t <= 1000; t += 16) b.push(t, 30)
  b.push(1016, 48)
  expect(b.at(1016 - 150)).toBeCloseTo(30)
  expect(b.current()).toBeGreaterThan(30)
  expect(b.current()).toBeLessThan(33)
})
test('the angle is measured from the grip and never leaves 0 to 90', () => {
  const b = createAngleBuffer(10)
  b.push(0, 40); expect(b.current()).toBeCloseTo(30)
  b.push(5000, 2); expect(b.current()).toBeCloseTo(0)
})
test('hiding the page interrupts the round once', () => {
  const cb = vi.fn()
  const stop = onInterrupt(cb)
  setHidden(true); window.dispatchEvent(new Event('pagehide')); window.dispatchEvent(new Event('blur'))
  expect(cb).toHaveBeenCalledOnce()
  setHidden(false); setHidden(true)
  expect(cb).toHaveBeenCalledTimes(2)
  stop(); setHidden(false); setHidden(true)
  expect(cb).toHaveBeenCalledTimes(2)
})
test('a call that only takes focus also interrupts', () => {
  const cb = vi.fn()
  const stop = onInterrupt(cb)
  window.dispatchEvent(new Event('blur'))
  expect(cb).toHaveBeenCalledOnce()
  stop()
})
test('the screen lock is asked for again when the page returns, and released at the end', async () => {
  const release = vi.fn(async () => {}), request = vi.fn(async () => ({ release }))
  vi.stubGlobal('navigator', { wakeLock: { request } })
  const stop = await keepAwake()
  setHidden(true); setHidden(false)
  await Promise.resolve()
  expect(request).toHaveBeenCalledTimes(2)
  stop(); setHidden(true); setHidden(false)
  expect(release).toHaveBeenCalled()
  expect(request).toHaveBeenCalledTimes(2)
})
test('phones without a screen lock or with it refused carry on', async () => {
  vi.stubGlobal('navigator', {})
  ;(await keepAwake())()
  vi.stubGlobal('navigator', { wakeLock: { request: async () => { throw new Error('low battery') } } })
  ;(await keepAwake())()
})
test('sound never crashes a browser without audio or speech', () => {
  expect(() => { sound.unlock(); sound.horn(); sound.win(); sound.splash(); sound.say('Hinto!', 'fil') }).not.toThrow()
})
test('Filipino is only spoken when the phone has a Filipino voice', () => {
  const speak = vi.fn()
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} lang = ''; voice: unknown })
  vi.stubGlobal('speechSynthesis', { speak, getVoices: () => [{ lang: 'en-US' }] })
  sound.say('Hinto!', 'fil'); expect(speak).not.toHaveBeenCalled()
  vi.stubGlobal('speechSynthesis', { speak, getVoices: () => [{ lang: 'fil-PH' }] })
  sound.say('Hinto!', 'fil'); expect(speak).toHaveBeenCalledOnce()
})
test('an Android phone that writes fil_PH still says Hinto!', () => {
  const speak = vi.fn()
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} lang = ''; voice: unknown })
  vi.stubGlobal('speechSynthesis', { speak, getVoices: () => [{ lang: 'filter' }, { lang: 'fil_PH' }] })
  sound.say('Hinto!', 'fil')
  expect(speak).toHaveBeenCalledWith(expect.objectContaining({ lang: 'fil-PH' }))
})
test('denied help names the way out', () => {
  showHelp('denied')
  expect(document.body.textContent).toContain('Open in Safari or Chrome')
  expect(document.querySelector('button')?.textContent).toBe('Try again')
})
test('unsupported help is plain', () => {
  showHelp('unsupported')
  expect(document.body.textContent).toContain('This game needs a phone with motion sensors')
})
