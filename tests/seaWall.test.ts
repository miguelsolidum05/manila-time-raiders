import { fire, heightAt } from '../src/core/cannon'
import { withCannonFallback } from '../src/views/pickView'
import { shotPoints } from '../src/views/seaWall3d'
import type { CannonView } from '../src/views/types'

test('the 3D shot follows the real math', () => {
  const p = shotPoints(fire(30, 346), 11)
  expect(p[0]).toEqual({ x: 0, y: 0 }); expect(p[10].y).toBeCloseTo(0, 0)
  expect(p[5].y).toBeCloseTo(heightAt(30, p[5].x), 5)
})
test('a blocked shot stops at the obstacle', () => {
  expect(shotPoints(fire(30, 346, { kind: 'wall' }), 11)[10].x).toBeCloseTo(173)
})

const fakeView = (extra: Partial<CannonView> = {}): CannonView =>
  ({ setTarget: vi.fn(), draw: vi.fn(), playShot: vi.fn(async () => {}), dispose: vi.fn(), ...extra })
const drawn = { angle: 10, showAngle: true }

test('switching mid-shot keeps the target and still finishes the shot', async () => {
  const sea = fakeView({ draw: () => { throw new Error('context lost') }, playShot: () => new Promise(() => {}) })
  const simple = fakeView()
  const view = withCannonFallback(() => sea, () => simple)(document.body)
  view.setTarget(300, { kind: 'arch' })
  const shot = fire(30, 300)
  const landed = view.playShot(shot)
  view.draw(drawn, 16)
  await landed // it would hang here if the shot were lost
  expect(simple.setTarget).toHaveBeenCalledWith(300, { kind: 'arch' })
  expect(simple.playShot).toHaveBeenCalledWith(shot)
  expect(simple.draw).toHaveBeenCalledOnce()
  expect(sea.dispose).toHaveBeenCalledOnce()
})
test('a shot that already landed is not played again after a switch', async () => {
  let broken = false
  const sea = fakeView({ draw: () => { if (broken) throw new Error('context lost') } }), simple = fakeView()
  const view = withCannonFallback(() => sea, () => simple)(document.body)
  view.setTarget(300)
  await view.playShot(fire(30, 300))
  broken = true
  view.draw(drawn, 16)
  expect(simple.playShot).not.toHaveBeenCalled()
})
test('a phone without 3D plays the cannon in the simple view', () => {
  const simple = fakeView()
  withCannonFallback(() => { throw new Error('no WebGL') }, () => simple)(document.body).setTarget(250)
  expect(simple.setTarget).toHaveBeenCalledWith(250, undefined)
})
