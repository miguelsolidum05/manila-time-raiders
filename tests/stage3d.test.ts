import { createSpeedGuard, pickView, withFallback } from '../src/views/pickView'
import { createSimpleSneakView } from '../src/views/simple2d'
import type { SneakView } from '../src/views/types'
import { pass, root, startSneak } from './helpers/sneak'
import { setHidden } from './helpers/phone'

const fakeView = (extra: Partial<SneakView> = {}): SneakView => ({ draw: vi.fn(), effect: vi.fn(), dispose: vi.fn(), ...extra })
const drawn = { oil01: 1, joltLevel: 0, guard: 'quiet', status: 'playing' } as const

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
  HTMLCanvasElement.prototype.getContext = () => null
  setHidden(false)
})
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = '' })

test('three slow seconds switch to the simple view, once', () => {
  const cb = vi.fn(), g = createSpeedGuard(cb)
  for (let i = 0; i < 90; i++) g.frame(30)
  expect(cb).not.toHaveBeenCalled()
  for (let i = 0; i < 200; i++) g.frame(30)
  expect(cb).toHaveBeenCalledOnce()
})
test('one slow moment does not', () => {
  const cb = vi.fn(), g = createSpeedGuard(cb)
  g.frame(400); for (let i = 0; i < 300; i++) g.frame(16)
  expect(cb).not.toHaveBeenCalled()
})
test('a phone that cannot start 3D gets the simple view', async () => {
  expect(await pickView(() => Promise.reject(new Error('no WebGL')), () => 'simple')).toBe('simple')
})
test('a download that never finishes gets the simple view', async () => {
  const picked = pickView(() => new Promise<string>(() => {}), () => 'simple')
  await vi.advanceTimersByTimeAsync(8000)
  expect(await picked).toBe('simple')
})
test('a view that cannot be built, or breaks later, is replaced, and stays replaced', () => {
  const simple = fakeView(), make = vi.fn(() => { throw new Error('no context') })
  const noWebgl = withFallback(make, () => simple)
  noWebgl(document.body).draw(drawn, 16)
  noWebgl(document.body)
  expect(simple.draw).toHaveBeenCalledOnce()
  expect(make).toHaveBeenCalledOnce() // it does not try again next round

  const lost = fakeView({ draw: () => { throw new Error('context lost') } }), simple2 = fakeView()
  const view = withFallback(() => lost, () => simple2)(document.body)
  view.draw(drawn, 16)
  expect(lost.dispose).toHaveBeenCalledOnce()
  expect(simple2.draw).toHaveBeenCalledOnce()
})
test('switching views mid-round keeps oil and time', async () => {
  let slow = false
  const street = fakeView({ draw: () => { if (slow) throw new Error('context lost') } })
  const simple = fakeView()
  const g = await startSneak({ players: 2, level: 1 }, withFallback(() => street, () => simple))
  await g.jolt()
  const before = g.state()
  slow = true
  await pass(100)
  expect(simple.draw).toHaveBeenCalled()
  expect(g.state().oil).toBe(before.oil)
  expect(before.oil).toBe(85)
  expect(Math.abs(g.state().seconds - before.seconds)).toBeLessThanOrEqual(1)
  expect(root().textContent).toContain('Walk to Player 2')
})
test('after a switch the words and buttons stay on top of the picture', async () => {
  let slow = false
  const street = fakeView({ draw: () => { if (slow) throw new Error('context lost') } })
  await startSneak({ players: 2, level: 1 }, withFallback(() => street, createSimpleSneakView))
  slow = true
  await pass(100)
  const stage = root().querySelector('.stage')!
  expect([...stage.children].map(c => c.className)).toEqual(['view', 'hud'])
})
