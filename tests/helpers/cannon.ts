import { fire, type Obstacle, type Shot } from '../../src/core/cannon'
import type { CannonResult } from '../../src/core/scores'
import { runFortCannon } from '../../src/missions/fortCannon'
import type { CannonView } from '../../src/views/types'
import { sendTilt, setHidden } from './phone'
import { button, pass, press, root, text } from './sneak'

export const previousHits = (hits: [number, number][]): CannonResult =>
  ({ targets: hits.map(([distance, hitAngle]) => ({ distance, shots: 1, hitAngle })) })

export async function startCannon(o: { players?: number; level?: 1 | 2 | 3; previous?: CannonResult; shotsBefore?: number } = {}) {
  document.body.innerHTML = '<main id="app"></main>'
  const targets: { distance: number; obstacle?: Obstacle }[] = []
  const shots: Shot[] = []
  const view: CannonView = {
    setTarget: (distance, obstacle) => targets.push({ distance, obstacle }),
    draw: () => {},
    playShot: shot => { shots.push(shot); return new Promise(done => setTimeout(done, 2000)) },
    dispose: vi.fn(),
  }
  let result: CannonResult | undefined
  void runFortCannon(root(), { players: 2, level: 1, ...o, rng: () => 0.5, makeView: () => view }).then(r => (result = r))
  await pass(3200) // the still hold

  const game = {
    targets, shots, text, dispose: view.dispose,
    result: () => result,
    angleShown: () => root().querySelector('[data-angle]')!.textContent,
    obstacles: () => targets.map(t => t.obstacle?.kind),
    async tilt(deg: number, ms = 1500) {
      for (let t = 0; t < ms; t += 100) { sendTilt(deg); await pass(100) }
    },
    fireButton: () => button('Fire!'),
    /** Waits for the call to end, holds the angle, then taps. Time stops at the tap. */
    async fire(deg: number) {
      await pass(3100)
      await game.tilt(deg)
      button('Fire!')!.dispatchEvent(new Event('pointerdown'))
      await vi.advanceTimersByTimeAsync(0)
    },
    async advance(ms: number) { await vi.advanceTimersByTimeAsync(ms) },
    reloadEnabled: () => !button('At the cannon')!.disabled,
    async reload() {
      await pass(4100)
      await press(button('At the cannon')!, 700)
    },
    async miss(n: number) {
      for (let i = 0; i < n; i++) { await game.fire(5); await game.reload() }
    },
    /** Hits whatever target is up, using an angle that the real rules say will work. */
    async hitCurrent() {
      const { distance, obstacle } = targets[targets.length - 1]
      const angle = Array.from({ length: 91 }, (_, a) => a).filter(a => fire(a, distance, obstacle).hit)
      await game.fire(angle[Math.floor(angle.length / 2)])
    },
    async hitAll() {
      for (let i = 0; i < 3; i++) {
        await game.hitCurrent()
        if (i < 2) await game.reload()
      }
      await pass(3500) // the flight, then a moment to enjoy it
    },
    async interrupt() {
      setHidden(true); setHidden(false)
      await vi.advanceTimersByTimeAsync(0)
    },
  }
  return game
}
