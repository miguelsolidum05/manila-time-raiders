import type { CannonResult, SneakResult } from '../src/core/scores'
import { startApp } from '../src/main'
import { sound } from '../src/phone/services'
import { stubPermissions } from './helpers/permissions'
import { sendMotion, sendTilt } from './helpers/phone'
import { sessions } from './helpers/sessions'

const calls = vi.hoisted(() => ({ sneak: [] as any[], cannon: [] as any[] }))
vi.mock('../src/missions/sneak', () => ({
  runSneak: vi.fn(async (_root: HTMLElement, o: unknown): Promise<SneakResult> => {
    calls.sneak.push(o)
    return { rounds: [{ plan: 'none', oilLeft: 70, jolts: 2, won: true }] }
  }),
}))
vi.mock('../src/missions/fortCannon', () => ({
  runFortCannon: vi.fn(async (_root: HTMLElement, o: unknown): Promise<CannonResult> => {
    calls.cannon.push(o)
    return { targets: [{ distance: 220, shots: 2, hitAngle: 17 }, { distance: 280, shots: 1, hitAngle: 22 }, { distance: 330, shots: 3, hitAngle: 28 }] }
  }),
}))

vi.mock('../src/views/street3d', () => ({ createStreetView: () => ({ name: 'street', draw() {}, effect() {}, dispose() {} }) }))
vi.mock('../src/views/seaWall3d', () => ({ createSeaWallView: () => ({ setTarget() {}, draw() {}, playShot: async () => {}, dispose() {} }) }))

const root = () => document.querySelector<HTMLElement>('#app')!
const text = () => root().textContent ?? ''
const button = (label: string) => [...root().querySelectorAll('button')].find(b => b.textContent === label)!
const flush = () => vi.advanceTimersByTimeAsync(0)
const boxes = () => [...root().querySelectorAll<HTMLInputElement>('input[type=checkbox]')]
const tick = (n: number) => boxes().filter(b => !b.checked).slice(0, n).forEach(b => b.click())
const currentSetup = () => ({ players: calls.sneak.at(-1).players, level: calls.sneak.at(-1).level })

async function toSafety(players = 2) { button(String(players)).click(); await flush() }
async function tapStart(players = 2) {
  await toSafety(players); tick(4)
  button('Start').click(); await flush()
}
async function finishSession(o: { players: number }) {
  await tapStart(o.players)
  sendMotion(0); sendTilt(0); await flush()
  button('Skip').click(); await flush()
  button('Skip').click(); await flush()
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] })
  stubPermissions(null)
  localStorage.clear()
  location.hash = ''
  calls.sneak.length = calls.cannon.length = 0
  document.body.innerHTML = '<main id="app"></main>'
  startApp(root())
  await vi.dynamicImportSettled()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); document.body.innerHTML = '' })

test('the crew is 2 to 6 players, with no names asked', () => {
  expect([...root().querySelectorAll('button')].map(b => b.textContent)).toEqual(['2', '3', '4', '5', '6'])
  expect(root().querySelector('input[type=text]')).toBeNull()
})
test('the game cannot start until all four safety boxes are ticked', async () => {
  await toSafety()
  expect(boxes()).toHaveLength(4)
  for (const line of ['The floor is clear.', 'We are indoors, away from stairs.', 'We will walk, not run.', 'Both hands on the phone.', 'Turn silent mode off and the volume up.'])
    expect(text()).toContain(line)
  tick(3); expect(button('Start').disabled).toBe(true)
  tick(1); expect(button('Start').disabled).toBe(false)
})
test('refused motion access leads to help', async () => {
  stubPermissions({ motion: 'denied', orientation: 'denied' })
  await tapStart()
  expect(text()).toContain('Open in Safari or Chrome')
  expect(calls.sneak).toHaveLength(0)
})
test('a phone that sends no readings within 2 seconds gets help', async () => {
  await tapStart()
  await vi.advanceTimersByTimeAsync(2000)
  expect(text()).toContain('This game needs a phone with motion sensors')
})
test('the story moves on by itself after 15 seconds, and each mission has one', async () => {
  await tapStart(); sendMotion(0); sendTilt(0); await flush()
  expect(text()).toContain('Intramuros')
  await vi.advanceTimersByTimeAsync(14_999)
  expect(calls.sneak).toHaveLength(0)
  await vi.advanceTimersByTimeAsync(1)
  expect(calls.sneak).toHaveLength(1)
  expect(text()).toContain('barrels')
  expect(calls.cannon).toHaveLength(0)
})
test('a finished session restores a map piece, shows the best score and is saved', async () => {
  await finishSession({ players: 3 })
  expect(root().querySelectorAll('.map .piece.restored')).toHaveLength(1)
  expect(root().querySelectorAll('.map .piece')).toHaveLength(6)
  expect(text()).toContain('70 oil')
  expect(text()).toContain('2.0 shots')
  const saved = JSON.parse(localStorage.getItem('mtr.v1')!)
  expect(saved).toHaveLength(1)
  expect(saved[0]).toMatchObject({ level: 1, players: 3 })
})
test('go again moves up a level, keeps the crew and uses new random numbers', async () => {
  await finishSession({ players: 4 })
  button('Go again').click(); await flush()
  expect(currentSetup()).toMatchObject({ players: 4, level: 2 })
  expect(calls.cannon.at(-1).previous.targets[0]).toMatchObject({ distance: 220, hitAngle: 17 })
  expect(calls.sneak[1].rng()).not.toBe(calls.sneak[0].rng())
})
test('the playtest page lists sessions and can clear them', () => {
  localStorage.setItem('mtr.v1', JSON.stringify(sessions(2)))
  location.hash = '#playtest'
  startApp(root())
  expect(root().querySelectorAll('tbody tr')).toHaveLength(2)
  expect(text()).toContain('2.0')
  button('Clear all').click()
  expect(root().querySelectorAll('tbody tr')).toHaveLength(0)
  expect(localStorage.getItem('mtr.v1')).toBeNull()
})
test('the map shows this game beside the best at the same level', async () => {
  const better = sessions(1)[0]
  better.level = 1
  better.sneak.rounds[0].oilLeft = 90
  localStorage.setItem('mtr.v1', JSON.stringify([better, { ...better, level: 3, sneak: { rounds: [{ ...better.sneak.rounds[0], oilLeft: 100 }] } }]))
  document.body.innerHTML = '<main id="app"></main>' // reopen, so the saved games are read
  startApp(root())
  await finishSession({ players: 2 }) // two games saved, so this one is level 3
  expect(text()).toContain('This game: 70 oil')
  expect(text()).toContain('Best at level 3: 100 oil')
})
test('go again carries the cannon turn on', async () => {
  await finishSession({ players: 4 })
  button('Go again').click(); await flush()
  expect(calls.cannon.map(c => c.shotsBefore)).toEqual([0, 6])
})
test('both stories say to stand apart and use few shots', async () => {
  await tapStart(); sendMotion(0); sendTilt(0); await flush()
  expect(text()).toContain("Walk, don't run.")
  expect(text()).toContain("Don't spill the oil!")
  button('Skip').click(); await flush()
  expect(text()).toContain('as few shots as you can')
})
test('both missions are played in 3D', async () => {
  await finishSession({ players: 2 })
  const simple = document.createElement('div')
  calls.sneak[0].makeView(simple)
  calls.cannon[0].makeView(simple)
  expect(simple.querySelector('canvas')).toBeNull() // the simple view would have added one
})
test('Start turns the sound on inside the tap', async () => {
  const unlock = vi.spyOn(sound, 'unlock')
  await tapStart()
  expect(unlock).toHaveBeenCalledOnce()
})
