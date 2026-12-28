import { sendTilt, setHidden } from './helpers/phone'
import { previousHits, startCannon } from './helpers/cannon'
import { runFortCannon } from '../src/missions/fortCannon'
import { button, pass, root, text } from './helpers/sneak'

const forced = vi.hoisted(() => ({ targets: undefined as [number, number, number] | undefined }))
vi.mock('../src/core/cannon', async importOriginal => {
  const real = await importOriginal<typeof import('../src/core/cannon')>()
  return { ...real, makeTargets: (rng: () => number) => forced.targets ?? real.makeTargets(rng) }
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
  setHidden(false)
  forced.targets = undefined
})
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); document.body.innerHTML = '' })

test('it shows the distance and waits 3 seconds for the crew to call an angle', async () => {
  forced.targets = [220, 280, 330]
  const g = await startCannon()
  expect(g.text()).toContain('220 m')
  expect(g.text()).toContain('Call your angle!')
  expect(g.fireButton()!.disabled).toBe(true)
  await pass(3100)
  expect(g.fireButton()!.disabled).toBe(false)
})
test('it fires at the angle held before the tap', async () => {
  const g = await startCannon()
  await g.fire(33)
  expect(g.shots[0].angle).toBe(33)
})
test('the jolt of the tap itself does not change the shot', async () => {
  const g = await startCannon()
  await pass(3100); await g.tilt(33)
  await g.advance(100); sendTilt(80) // the phone jumps just as the thumb lands
  g.fireButton()!.dispatchEvent(new Event('pointerdown')); await g.advance(0)
  expect(g.shots[0].angle).toBe(33)
})
test('coming back with the phone tilted does not shift the aim', async () => {
  const g = await startCannon()
  await g.interrupt()
  await g.tilt(10, 3200)
  await g.tilt(10)
  expect(g.angleShown()).toBe('10°')
})
test('the gunner changes after every shot', async () => {
  const g = await startCannon({ players: 3 })
  const gunners: number[] = []
  for (let i = 0; i < 4; i++) {
    gunners.push(Number(g.text().match(/Player (\d): aim/)![1]))
    await g.fire(5)
    await g.reload()
  }
  expect(gunners).toEqual([1, 2, 3, 1])
})
test('reload cannot be skipped', async () => {
  const g = await startCannon()
  await g.fire(20); await g.advance(3999)
  expect(g.reloadEnabled()).toBe(false)
  await g.advance(1)
  expect(g.reloadEnabled()).toBe(true)
})
test('level 2 blocks the angle they used before', async () => {
  const g = await startCannon({ level: 2, previous: previousHits([[346, 30], [260, 70], [220, 17]]) })
  expect(g.obstacles()).toEqual(['wall'])
  await g.hitAll()
  expect(g.obstacles()).toEqual(['wall', 'arch', 'wall'])
  expect(g.targets.map(t => t.distance)).toEqual([346, 260, 220])
})
test('level 2 without a first session uses walls', async () => {
  const g = await startCannon({ level: 2 })
  await g.hitAll()
  expect(g.obstacles()).toEqual(['wall', 'wall', 'wall'])
})
test('level 3 hides the angle', async () => {
  const g = await startCannon({ level: 3 })
  await pass(3100); await g.tilt(33)
  expect(g.text()).not.toMatch(/33|°/)
})
test('a miss says which way', async () => {
  forced.targets = [346, 280, 330]
  const g = await startCannon()
  await g.fire(15); await pass(2100)
  expect(g.text()).toContain('146 m short')
})
test('a blocked shot says what it hit', async () => {
  const g = await startCannon({ level: 2, previous: previousHits([[346, 30], [260, 30], [220, 30]]) })
  await g.fire(30); await pass(2100)
  expect(g.text()).toContain('Blocked by the wall')
})
test('a hint comes after 6 misses', async () => {
  forced.targets = [346, 280, 330]
  const g = await startCannon()
  await g.miss(5)
  expect(g.text()).not.toContain('Try closer')
  await g.miss(1)
  expect(g.text()).toContain('Too short? Try closer to 45°. Too long? Move away from it.')
})
test('the level 3 hint keeps the number hidden', async () => {
  const g = await startCannon({ level: 3 })
  await g.miss(6)
  expect(g.text()).toContain('Try closer to halfway up.')
  expect(g.text()).not.toContain('°')
})
test('the arch hint says go lower', async () => {
  const g = await startCannon({ level: 2, previous: previousHits([[260, 70], [280, 70], [320, 70]]) })
  await g.miss(6)
  expect(g.text()).toContain('Try a lower shot.')
})
test('an interruption holds still again and keeps the shots taken', async () => {
  forced.targets = [220, 280, 330]
  const g = await startCannon()
  await g.fire(5); await g.reload()
  await g.interrupt()
  expect(g.text()).toContain('still')
  await pass(3200)
  expect(g.text()).toContain('Player 2: aim')
  await g.hitCurrent()
  await g.reload()
  await g.hitCurrent(); await g.reload(); await g.hitCurrent(); await pass(3500)
  button('Continue')!.click(); await pass(100)
  expect(g.result()!.targets.map(t => t.shots)).toEqual([2, 1, 1])
})
test('the idea appears after all three targets are hit', async () => {
  const g = await startCannon()
  expect(g.text()).not.toContain('same place')
  await g.hitAll()
  expect(g.text()).toContain('A low shot and a high shot can land in the same place.')
  expect(g.text()).toContain('Real cannonballs lose distance to the air, and steep shots were a job for mortars.')
  button('Continue')!.click(); await pass(100)
  expect(g.result()!.targets).toHaveLength(3)
  expect(g.result()!.targets.every(t => t.shots === 1 && t.hitAngle > 0)).toBe(true)
})
test('the walk is not asked for until the shot has landed', async () => {
  const g = await startCannon()
  await g.fire(20)
  expect(g.text()).not.toContain('Reload!')
  await pass(2100)
  expect(g.text()).toContain('Reload!')
  expect(g.text()).toContain('4 big steps')
})
test('the angle fired stays up after the shot, and into the next try', async () => {
  forced.targets = [346, 280, 330]
  const g = await startCannon()
  await g.fire(15); await pass(2100); await g.tilt(40, 500)
  expect(g.angleShown()).toBe('15°')
  await g.reload()
  expect(g.text()).toContain('Last: 15°, 146 m short')
  await g.tilt(40, 500)
  expect(g.angleShown()).not.toBe('15°')
})
test('level 3 remembers how the last shot went without the number', async () => {
  const g = await startCannon({ level: 3 })
  await g.miss(1)
  expect(g.text()).toContain('Last shot:')
  expect(g.text()).not.toContain('°')
})
test('the turn carries on from the last game, so everyone gets to fire', async () => {
  const g = await startCannon({ players: 3, shotsBefore: 4 })
  expect(g.text()).toContain('Player 2: aim')
})
test('the result says what the numbers are', async () => {
  forced.targets = [220, 280, 330]
  const g = await startCannon()
  await g.hitAll()
  expect(g.text()).toContain('220 m: 1 shot')
})
test('the opening hold names the player who aims first', async () => {
  document.body.innerHTML = '<main id="app"></main>'
  void runFortCannon(root(), { players: 3, level: 1, rng: () => 0.5, shotsBefore: 5 })
  await vi.advanceTimersByTimeAsync(100)
  expect(text()).toContain('Player 3, hold the phone flat')
})
