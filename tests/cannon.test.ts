import { fire, heightAt, landingDistance, makeRng, makeTargets, obstacleFor } from '../src/core/cannon'

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

test.each([[15, 200], [75, 200], [30, 346], [60, 346], [45, 400]])('%i° lands at %i m', (a, d) =>
  expect(Math.round(landingDistance(a))).toBe(d))
test('the wall blocks the low shot and lets the high one through', () => {
  expect(fire(30, 346, { kind: 'wall' })).toMatchObject({ hit: false, blocked: true })
  expect(fire(60, 346, { kind: 'wall' })).toMatchObject({ hit: true, blocked: false })
})
test('the arch does the opposite', () => {
  expect(fire(60, 346, { kind: 'arch' }).blocked).toBe(true)
  expect(fire(30, 346, { kind: 'arch' }).hit).toBe(true)
})
test('a blocked shot stops at the obstacle, halfway to the target', () => {
  expect(fire(30, 346, { kind: 'wall' })).toMatchObject({ landed: 173, missBy: -173 })
})
test('a shot that drops before the wall is short, not blocked', () => {
  expect(fire(5, 346, { kind: 'wall' })).toMatchObject({ landed: 69, blocked: false, hit: false })
  expect(fire(90, 346, { kind: 'wall' })).toMatchObject({ landed: 0, blocked: false, hit: false })
})
test('level 2 always blocks the way they won before', () => {
  expect(obstacleFor(30).kind).toBe('wall')
  expect(obstacleFor(60).kind).toBe('arch')
})
test('every target can be hit both ways', () => {
  for (let d = 200; d <= 346; d++) for (const kind of ['wall', 'arch'] as const) {
    const wins = range(0, 90).filter(a => fire(a, d, { kind }).hit)
    expect(wins.length).toBeGreaterThanOrEqual(3)
    expect(wins.every(a => (kind === 'wall' ? a > 45 : a < 45))).toBe(true)
  }
})
test('a miss says how far, and long is positive', () => {
  expect(fire(15, 346)).toEqual({ angle: 15, landed: 200, hit: false, blocked: false, missBy: -146 })
  expect(fire(45, 346).missBy).toBe(54)
})
test('a shot counts as a hit up to exactly 20 m away', () => {
  expect(fire(15, 220).hit).toBe(true)
  expect(fire(15, 221).hit).toBe(false)
})
test('the angle is rounded to whole degrees', () => {
  expect(fire(29.6, 346).angle).toBe(30)
})
test('the path starts and ends on the water and peaks in the middle', () => {
  expect(heightAt(45, 0)).toBe(0)
  expect(heightAt(45, 200)).toBeCloseTo(100)
  expect(heightAt(45, 400)).toBeCloseTo(0)
})
test('targets come from three separate distance bands', () => {
  for (const seed of range(1, 200)) {
    const [a, b, c] = makeTargets(makeRng(seed))
    expect(a).toBeGreaterThanOrEqual(200); expect(a).toBeLessThanOrEqual(240)
    expect(b).toBeGreaterThanOrEqual(255); expect(b).toBeLessThanOrEqual(300)
    expect(c).toBeGreaterThanOrEqual(315); expect(c).toBeLessThanOrEqual(346)
    expect([a, b, c].every(Number.isInteger)).toBe(true)
  }
})
test('the same seed gives the same targets, a new seed gives new ones', () => {
  expect(makeTargets(makeRng(7))).toEqual(makeTargets(makeRng(7)))
  expect(makeTargets(makeRng(7))).not.toEqual(makeTargets(makeRng(8)))
})
