import { createJoltMeter, createLampRound, type SneakLevel } from '../src/core/lamp'
import { makeRng } from '../src/core/rng'
import type { MotionSample } from '../src/phone/motion'
import recorded from './fixtures/walks.json'

type Axes = (t: number) => number[]
function feed(fn: Axes, seconds: number, hz: number) {
  const meter = createJoltMeter()
  let jolts = 0
  for (let i = 0; i < seconds * hz; i++) {
    const [ax, ay, az] = fn(i / hz)
    if (meter.push({ t: (i * 1000) / hz, ax, ay, az }).jolt) jolts++
  }
  return jolts
}
const bounce = (t: number) => 3 * Math.sin(4 * Math.PI * t)
const smooth: Axes = t => [0.6 * Math.sin(2 * Math.PI * t), 0.8 * Math.sin(4 * Math.PI * t), bounce(t)]
const stopStart: Axes = t => {
  const p = t % 2
  return [0, p < 0.5 ? 2.4 : p >= 1 && p < 1.5 ? -2.4 : 0, bounce(t)]
}

const round = (o: { players: number; level: SneakLevel }) => createLampRound({ ...o, rng: () => 0 })
function roundInGuard(phase: 'warning') {
  const r = round({ players: 2, level: 2 })
  while (r.state().guard !== phase) r.tick(100)
  return r
}

const walks = (...labels: string[]) =>
  (recorded as { label: string; samples: MotionSample[] }[]).filter(w => labels.includes(w.label)).map(w => w.samples)
const joltsIn = (samples: MotionSample[]) => {
  const meter = createJoltMeter()
  return samples.filter(s => meter.push(s).jolt).length
}
const share = <T>(list: T[], test: (x: T) => boolean) => list.filter(test).length / list.length

test.each([30, 60, 100])('same result at %i readings a second', hz => {
  expect(feed(smooth, 10, hz)).toBe(0)
  expect(feed(stopStart, 10, hz)).toBe(10)
})
test('a reset meter forgets the last movement', () => {
  const meter = createJoltMeter()
  for (let t = 0; t <= 2000; t += 16) meter.push({ t, ax: 3, ay: 0, az: 0 })
  meter.reset()
  expect(meter.push({ t: 9000, ax: 0, ay: 0, az: 0 })).toEqual({ level: 0, jolt: false, moving: 0 })
})
test('a long gap in readings does not invent a jolt', () => {
  const meter = createJoltMeter()
  meter.push({ t: 0, ax: 0, ay: 0, az: 0 })
  expect(meter.push({ t: 60_000, ax: 2, ay: 0, az: 0 }).jolt).toBe(false)
})
test('one bump never ends a round', () => {
  const r = round({ players: 2, level: 3 })
  r.motion({ level: 9, jolt: true, moving: 9 })
  expect(r.state()).toMatchObject({ oil: 45, startOil: 60, status: 'playing', jolts: 1 })
})
test('stopping for the guard is free, moving in the freeze costs 15 once', () => {
  const r = roundInGuard('warning')
  r.motion({ level: 3, jolt: true, moving: 3 })
  expect(r.state().oil).toBe(100)
  r.tick(1000)
  r.motion({ level: 0.2, jolt: false, moving: 0.3 }) // standing still, hands not perfectly steady
  expect(r.state().oil).toBe(100)
  r.motion({ level: 0.4, jolt: false, moving: 1.5 }); r.motion({ level: 0.4, jolt: false, moving: 1.5 })
  expect(r.state()).toMatchObject({ guard: 'freeze', oil: 85, caught: 1 })
})
test('the guard warns for 1 second, freezes for 2, then comes back after 5 to 9 seconds', () => {
  const r = round({ players: 4, level: 2 })
  r.tick(4999); expect(r.state().guard).toBe('quiet')
  r.tick(1); expect(r.state().guard).toBe('warning')
  r.tick(1000); expect(r.state().guard).toBe('freeze')
  r.tick(2000); expect(r.state().guard).toBe('quiet')
  r.tick(5000); expect(r.state().guard).toBe('warning')
})
test('level 1 has no guards', () => {
  const r = round({ players: 6, level: 1 })
  for (let i = 0; i < 100; i++) { r.tick(500); expect(r.state().guard).toBe('quiet') }
})
test('a handover is refused in the first 3 seconds', () => {
  const r = round({ players: 2, level: 1 })
  r.tick(2999); expect(r.handOver()).toBe(false)
  r.tick(1); expect(r.handOver()).toBe(true); expect(r.state().carried).toBe(1)
})
test('jolts are ignored for 2 seconds after a handover', () => {
  const r = round({ players: 3, level: 1 })
  r.tick(3000); r.handOver()
  r.tick(1999); r.motion({ level: 3, jolt: true, moving: 3 }); expect(r.state().oil).toBe(100)
  r.tick(1); r.motion({ level: 3, jolt: true, moving: 3 }); expect(r.state().oil).toBe(85)
})
test('no guard calls for 3 seconds after a handover', () => {
  const r = round({ players: 3, level: 2 })
  r.tick(4000); r.handOver()
  r.tick(2999); expect(r.state().guard).toBe('quiet')
  r.tick(1); expect(r.state().guard).toBe('warning')
})
test('the crew wins when everyone has carried the lamp', () => {
  const r = round({ players: 2, level: 1 })
  r.tick(3000); r.handOver(); r.tick(3000); r.handOver()
  expect(r.state().status).toBe('won')
})
test('time runs out', () => {
  const r = round({ players: 2, level: 1 })
  r.tick(40000)
  expect(r.state()).toMatchObject({ status: 'lost', msLeft: 0 })
})
test('level 3 gives 14 seconds a player', () => {
  expect(round({ players: 3, level: 3 }).state().msLeft).toBe(42000)
})
test('the lamp goes out when the oil is gone, and stays out', () => {
  const r = round({ players: 2, level: 3 })
  for (let i = 0; i < 6; i++) r.motion({ level: 3, jolt: true, moving: 3 })
  r.tick(5000)
  expect(r.handOver()).toBe(false)
  expect(r.state()).toMatchObject({ status: 'lost', oil: 0, jolts: 4 })
})
test('pausing keeps oil and time', () => {
  const r = round({ players: 2, level: 1 })
  r.tick(1000); r.pause(); r.tick(60000); r.motion({ level: 3, jolt: true, moving: 3 })
  expect(r.state()).toMatchObject({ status: 'paused', msLeft: 39000, oil: 100 })
  r.resume()
  expect(r.state().status).toBe('playing')
})
test('the guard timing comes from the random numbers given', () => {
  const r = createLampRound({ players: 4, level: 2, rng: makeRng(3) })
  let ms = 0
  while (r.state().guard === 'quiet') { r.tick(10); ms += 10 }
  expect(ms).toBeGreaterThanOrEqual(5000)
  expect(ms).toBeLessThanOrEqual(9000)
})
test('real walks from Gate A', () => {
  const smoothWalks = walks('smooth walk', 'fast smooth walk'), jerky = walks('stop-start walk')
  expect(smoothWalks.length).toBeGreaterThanOrEqual(10)
  expect(share(smoothWalks, w => joltsIn(w) > 0)).toBeLessThanOrEqual(0.1)
  expect(share(jerky, w => joltsIn(w) > 0)).toBeGreaterThanOrEqual(0.8)
})
test('the handover button cannot be used to cancel a guard call', () => {
  const r = round({ players: 3, level: 2 })
  r.tick(5000); expect(r.state().guard).toBe('warning')
  expect(r.handOver()).toBe(false)
  r.tick(1000); expect(r.handOver()).toBe(false)
  expect(r.state()).toMatchObject({ guard: 'freeze', carried: 0 })
  r.tick(2000); expect(r.handOver()).toBe(true)
})
/** Share of 2-second freezes, one starting every half second, in which this walk would be caught. */
function caughtInFreeze(recordings: MotionSample[][]) {
  let caught = 0, windows = 0
  for (const samples of recordings) {
    const meter = createJoltMeter()
    const readings = samples.map(s => ({ t: s.t, ...meter.push(s) }))
    for (let from = samples[0].t + 1000; from + 2000 <= samples[samples.length - 1].t; from += 500) {
      const r = round({ players: 2, level: 2 })
      r.tick(6000) // into the freeze
      readings.filter(x => x.t >= from && x.t < from + 2000).forEach(x => r.motion(x))
      caught += r.state().caught
      windows++
    }
  }
  return caught / windows
}
test('walking through a freeze is caught, standing still is not (Gate A walks)', () => {
  expect(caughtInFreeze(walks('smooth walk'))).toBeGreaterThanOrEqual(0.9)
  expect(caughtInFreeze(walks('fast smooth walk', 'stop-start walk'))).toBeGreaterThanOrEqual(0.9)
  expect(caughtInFreeze(walks('standing'))).toBeLessThanOrEqual(0.1)
})
