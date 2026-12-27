import css from '../src/style.css?raw'
import type { SessionRecord } from '../src/core/scores'
import { sound } from '../src/phone/services'
import { feel } from '../src/ui/feel'
import { mapScreen } from '../src/ui/screens'
import { previousHits, startCannon } from './helpers/cannon'
import { pass, root, startSneak } from './helpers/sneak'

const stage = () => root().querySelector<HTMLElement>('.stage')!
beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] }) })
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers() })

// Each moment moves and sounds in the same step, well inside the 100 ms limit.
test('a spill moves and sounds at once', async () => {
  const splash = vi.spyOn(sound, 'splash')
  const g = await startSneak({ players: 2, level: 1 })
  await g.jolt()
  expect(splash).toHaveBeenCalled()
  expect(stage().dataset.feel).toBe('spill')
})
test('the freeze lands with a sound and a movement', async () => {
  const freeze = vi.spyOn(sound, 'freeze')
  await startSneak({ players: 2, level: 2 }) // level 1 has no guard in its first round
  for (let i = 0; i < 700 && stage().dataset.guard !== 'freeze'; i++) await pass(50)
  expect(freeze).toHaveBeenCalledOnce()
  expect(stage().dataset.feel).toBe('freeze')
})
test('a lamp that goes out is heard, so a crew looking up knows to stop', async () => {
  const lost = vi.spyOn(sound, 'lost')
  const g = await startSneak({ players: 2, level: 2 })
  for (let i = 0; i < 7; i++) await g.jolt()
  expect(lost).toHaveBeenCalledOnce()
})
test('the cannon booms and kicks on the tap, and a hit answers when it lands', async () => {
  const cannon = vi.spyOn(sound, 'cannon'), hit = vi.spyOn(sound, 'hit')
  const g = await startCannon()
  await g.hitCurrent()
  expect(cannon).toHaveBeenCalledOnce()
  expect(stage().dataset.feel).toBe('shot')
  expect(hit).not.toHaveBeenCalled()
  await g.advance(2000)
  expect(hit).toHaveBeenCalledOnce()
  expect(stage().dataset.feel).toBe('hit')
})

const game = (level: 1 | 2 | 3 = 1): SessionRecord =>
  ({ level, players: 2, at: '', sneak: { rounds: [{ plan: 'none', oilLeft: 80, jolts: 1, won: true }] }, cannon: previousHits([[220, 17], [280, 22], [330, 28]]) } as SessionRecord)
test('the piece just won lights up with a sound, and only that one', () => {
  const piece = vi.spyOn(sound, 'piece')
  document.body.innerHTML = '<main id="app"></main>'
  void mapScreen(root(), [game(), game()])
  const all = [...root().querySelectorAll('.piece')]
  expect(all.map(p => p.classList.contains('restored'))).toEqual([true, true, false, false, false, false])
  expect(all.map(p => p.classList.contains('new'))).toEqual([false, true, false, false, false, false])
  expect(piece).toHaveBeenCalledOnce()
})
test('the end of a freeze can be heard without a voice', async () => {
  const go = vi.spyOn(sound, 'go')
  await startSneak({ players: 2, level: 2 })
  for (let i = 0; i < 700 && !root().textContent!.includes('Go!'); i++) await pass(50)
  expect(go).toHaveBeenCalledOnce()
})
test('a full map does not pretend to win another piece', () => {
  const piece = vi.spyOn(sound, 'piece')
  document.body.innerHTML = '<main id="app"></main>'
  void mapScreen(root(), Array.from({ length: 7 }, () => game()))
  expect(root().querySelector('.piece.new')).toBeNull()
  expect(piece).not.toHaveBeenCalled()
  expect(root().textContent).toContain('Manila is restored!')
})

test('nothing flashes more than 3 times a second', () => {
  const s = document.createElement('div')
  const starts: number[] = []
  new MutationObserver(() => {}).observe(s, { attributes: true })
  const set = vi.spyOn(s, 'setAttribute')
  for (let t = 0; t < 1000; t += 50) {
    const before = set.mock.calls.length
    feel(s, 'hit')
    if (set.mock.calls.length > before) starts.push(t)
    vi.advanceTimersByTime(50)
  }
  expect(starts.length).toBeGreaterThan(1)
  expect(starts.length).toBeLessThanOrEqual(3)
})
test('shaking stops when the phone asks for less motion', () => {
  const calm = css.slice(css.indexOf('prefers-reduced-motion'))
  expect(calm).toMatch(/\.view[^}]*animation: none/)
})

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
test('the menus use at most 6 colors, and every text pair is easy to read', () => {
  const colors = Object.fromEntries([...css.slice(css.indexOf(':root'), css.indexOf('}')).matchAll(/--(\w+): (#\w{6})/g)].map(m => [m[1], m[2]]))
  expect(Object.keys(colors).length).toBeLessThanOrEqual(6)
  const menus = css.slice(0, css.indexOf('/* In play'))
  expect(menus.replace(/:root {[^}]*}/, '')).not.toMatch(/#[0-9a-f]{3,8}\b/i)
  for (const [text, back] of [['paper', 'night'], ['night', 'lamp'], ['night', 'capiz'], ['capiz', 'night'], ['paper', 'stop']])
    expect(contrast(colors[text], colors[back]), `${text} on ${back}`).toBeGreaterThanOrEqual(4.5)
  expect(contrast(colors.wood, colors.night)).toBeGreaterThanOrEqual(3) // frames, not text
})
