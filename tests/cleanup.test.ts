import { startCannon } from './helpers/cannon'
import { setHidden } from './helpers/phone'
import { button, pass, root, startSneak, text } from './helpers/sneak'

// A mission must leave nothing running: no sensor listeners, no frames, no 3D view, no screen lock.
const live = new Map<string, number>()
const release = vi.fn(async () => {}), request = vi.fn(async () => ({ release }))
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
  setHidden(false)
  live.clear(); release.mockClear(); request.mockClear()
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } })
  const { addEventListener: add, removeEventListener: remove } = window
  vi.spyOn(window, 'addEventListener').mockImplementation(function (type: string, ...rest: any[]) { live.set(type, (live.get(type) ?? 0) + 1); (add as any).call(window, type, ...rest) })
  vi.spyOn(window, 'removeEventListener').mockImplementation(function (type: string, ...rest: any[]) { live.set(type, (live.get(type) ?? 0) - 1); (remove as any).call(window, type, ...rest) })
})
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); delete (navigator as any).wakeLock })
const leftovers = () => [...live].filter(([, n]) => n !== 0)

test('the lamp mission cleans up after itself', async () => {
  const dispose = vi.fn()
  const g = await startSneak({ players: 2, level: 2 }, () => ({ draw() {}, effect() {}, dispose }))
  expect(live.get('devicemotion')).toBe(1)
  await g.handOver(); await g.handOver(); await pass(1500)
  button('Continue')!.click(); await pass(100)
  expect(leftovers()).toEqual([])
  expect(dispose).toHaveBeenCalledOnce()
  expect(request).toHaveBeenCalledOnce(); expect(release).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})
test('the cannon mission cleans up after itself', async () => {
  const g = await startCannon()
  await g.hitAll()
  button('Continue')!.click(); await pass(100)
  expect(leftovers()).toEqual([])
  expect(g.dispose).toHaveBeenCalledOnce()
  expect(request).toHaveBeenCalledOnce(); expect(release).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})
test('the last hit stays on screen before the results', async () => {
  const g = await startCannon()
  for (let i = 0; i < 2; i++) { await g.hitCurrent(); await g.reload() }
  await g.hitCurrent(); await pass(2300)
  expect(text()).toContain('Hit!')
  expect(text()).not.toContain('All barrels hit!')
  await pass(1200)
  expect(text()).toContain('All barrels hit!')
})
test('leaving the app while the last shot is in the air still shows the hit, and leaves nothing running', async () => {
  const g = await startCannon()
  for (let i = 0; i < 2; i++) { await g.hitCurrent(); await g.reload() }
  await g.hitCurrent(); await pass(500); await g.interrupt()
  await pass(2500)
  expect(root().querySelector('.over')).not.toBeNull() // landed, but the crew is still holding still
  expect(text()).not.toContain('Hit!')
  await pass(1000)
  expect(root().querySelector('.over')).toBeNull()
  expect(text()).toContain('Hit!')
  await pass(1500)
  expect(text()).toContain('All barrels hit!')
  await pass(4000)
  expect(leftovers()).toEqual([])
})
test('leaving the app while the last hit is on screen waits for the crew before the results', async () => {
  const g = await startCannon()
  for (let i = 0; i < 2; i++) { await g.hitCurrent(); await g.reload() }
  await g.hitCurrent(); await pass(2300); await g.interrupt()
  await pass(2000)
  expect(text()).not.toContain('All barrels hit!')
  await pass(1500)
  expect(text()).toContain('All barrels hit!')
  expect(leftovers()).toEqual([])
})
test('nobody can fire during the stay-still hold', async () => {
  const g = await startCannon()
  await pass(3200)
  await g.interrupt()
  expect(g.fireButton()!.disabled).toBe(false)
  g.fireButton()!.dispatchEvent(new Event('pointerdown'))
  await g.advance(0)
  expect(g.shots).toHaveLength(0)
})
test('after a shot, an interruption names the next player to aim', async () => {
  const g = await startCannon()
  await g.fire(5); await pass(2500); await g.interrupt()
  expect(text()).toContain('Player 2, hold the phone flat')
})
