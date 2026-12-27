import { runSneak } from '../src/missions/sneak'
import { holdButton } from '../src/ui/holdButton'
import { setHidden } from './helpers/phone'
import { button, pass, playSneak, press, root, startSneak, text, textAfter } from './helpers/sneak'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
  HTMLCanvasElement.prototype.getContext = () => null // jsdom cannot draw
  setHidden(false)
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); document.body.innerHTML = '' })

test('a resting thumb does nothing', () => {
  const cb = vi.fn(), b = holdButton('I have the lamp', cb)
  const down = () => b.dispatchEvent(new Event('pointerdown')), up = () => b.dispatchEvent(new Event('pointerup'))
  down(); vi.advanceTimersByTime(599); up(); vi.advanceTimersByTime(1000)
  expect(cb).not.toHaveBeenCalled()
  down(); vi.advanceTimersByTime(600); vi.advanceTimersByTime(2000); up()
  expect(cb).toHaveBeenCalledOnce()
})
test('a hold that the phone cancels, or a button that is waiting, does nothing', () => {
  const cb = vi.fn(), b = holdButton('I have the lamp', cb)
  b.dispatchEvent(new Event('pointerdown')); b.dispatchEvent(new Event('pointercancel')); vi.advanceTimersByTime(1000)
  b.dispatchEvent(new Event('pointerdown')); b.disabled = true; vi.advanceTimersByTime(1000)
  expect(cb).not.toHaveBeenCalled()
})
test('it says who carries and where to walk', async () => {
  const g = await startSneak({ players: 3, level: 1 })
  expect(text()).toContain('Player 1')
  expect(text()).toContain('Walk to Player 2')
  await g.handOver()
  expect(text()).toContain('Walk to Player 3')
  await g.handOver()
  expect(text()).toContain('Walk to Player 1')
})
test('the handover button visibly waits for the first 3 seconds', async () => {
  await startSneak({ players: 2, level: 1 })
  expect(button('I have the lamp')!.disabled).toBe(true)
  await pass(3100)
  expect(button('I have the lamp')!.disabled).toBe(false)
})
test('a guard call says Hinto!, holds the button, and lets them go again', async () => {
  await startSneak({ players: 2, level: 2 })
  await pass(9100) // rng 0.99: the guard calls after about 9 seconds
  expect(text()).toContain('Hinto!')
  expect(button('I have the lamp')!.disabled).toBe(true)
  await pass(3100)
  expect(text()).not.toContain('Hinto!')
  expect(text()).toContain('Go!')
})
test('walking through a freeze costs oil', async () => {
  const g = await startSneak({ players: 2, level: 2 })
  await pass(9100); await pass(2000, 2)
  expect(g.oilShown()).toBe(85)
})
test('a crew that was caught but still won is not told that nothing spilled', async () => {
  const g = await startSneak({ players: 2, level: 2 })
  await pass(9100); await pass(2000, 2) // caught
  await pass(1200)
  await g.handOver(); await g.handOver(); await pass(1500)
  expect(text()).toContain('The lamp is safe!')
  expect(text()).toContain('85')
  expect(text()).not.toContain('No jolts!')
  expect(text()).not.toContain('sudden')
})
test('an interruption recalibrates and keeps the oil and time', async () => {
  const g = await startSneak({ players: 2, level: 1 })
  await g.jolt()
  const seconds = g.secondsShown()
  g.hidePage(); vi.advanceTimersByTime(60_000); g.showPage()
  expect(text()).toContain('still')
  await g.finishCalibration()
  expect(g.oilShown()).toBe(85)
  expect(Math.abs(g.secondsShown() - seconds)).toBeLessThanOrEqual(1)
})
test('the jolt that brings the phone back after an interruption costs nothing', async () => {
  const g = await startSneak({ players: 2, level: 1 })
  g.hidePage(); g.showPage()
  await pass(100, 10)
  await g.finishCalibration()
  expect(g.oilShown()).toBe(100)
})
test('level 1 compares two rounds side by side', async () => {
  const r = await playSneak({ players: 2, level: 1, plan: 'stop-start' })
  expect(r.rounds.map(x => x.plan)).toEqual(['none', 'stop-start'])
  expect(r.rounds.every(x => x.won && x.oilLeft === 100)).toBe(true)
  expect(r.finalText).toContain('First try')
  expect(r.finalText).toContain('Slow with stops and starts')
})
test.each([2, 3] as const)('level %i has one round', async level => {
  const r = await playSneak({ players: 2, level })
  expect(r.rounds).toHaveLength(1)
})
test('the idea appears only after a win', async () => {
  const lost = await textAfter('lost')
  expect(lost).toContain("Time's up! Try again!") // nobody moved, so the oil never ran out
  expect(lost).not.toContain('went out')
  expect(lost).not.toContain('sudden changes')
  expect(await textAfter('won', true)).toContain("The lamp doesn't mind speed. It minds sudden changes in speed.")
})
test('a crew that never jolted the lamp is asked to try it, not told', async () => {
  const text = await textAfter('won')
  expect(text).not.toContain('sudden changes')
  expect(text).toContain('Next time, try one sudden stop.')
})
test('the idea is not given away before round two', async () => {
  const g = await startSneak({ players: 2, level: 1 })
  await g.handOver(); await g.handOver(); await pass(1500)
  expect(text()).not.toContain('sudden changes')
  expect(button('Fast but smooth')).toBeDefined()
})
test('the crew is told where to stand and to walk, not run', async () => {
  document.body.innerHTML = '<main id="app"></main>'
  void runSneak(root(), { players: 2, level: 1, rng: () => 0.5 })
  await pass(100)
  expect(text()).toContain('Player 2, stand 5 big steps away.')
  await pass(3200)
  expect(text()).toContain("Walk, don't run.")
})
test('a lost lamp says when the next try comes', async () => {
  expect(await textAfter('lost')).toContain('You can try again after Fort Cannon.')
})
test('a lamp with no oil left went out', async () => {
  const g = await startSneak({ players: 2, level: 2 })
  for (let i = 0; i < 7; i++) await g.jolt()
  await pass(1500)
  expect(text()).toContain('The lamp went out. Try again!')
})
test('the end of a round is seen before the next screen', async () => {
  const g = await startSneak({ players: 2, level: 2 })
  await g.handOver(); await pass(3100)
  await press(button('I have the lamp')!, 700)
  expect(text()).toContain('The lamp is safe!')
  expect(text()).not.toContain('Walk to')
  expect(button('Continue')).toBeUndefined()
  await pass(1500)
  expect(button('Continue')).toBeDefined()
})
test('a short message takes the place of the walking reminder, so it never covers the lamp', async () => {
  const g = await startSneak({ players: 2, level: 1 })
  const reminder = [...root().querySelectorAll('p')].find(p => p.textContent === "Walk, don't run.")!
  expect(reminder.hidden).toBe(false)
  await pass(100, 10); await pass(300)
  expect(text()).toContain('Oil spilled!')
  expect(reminder.hidden).toBe(true)
  await pass(2000)
  expect(reminder.hidden).toBe(false)
  expect(g.oilShown()).toBe(85)
})
