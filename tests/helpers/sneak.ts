import type { SneakView } from '../../src/views/types'
import type { SneakLevel } from '../../src/core/lamp'
import type { SneakResult } from '../../src/core/scores'
import { runSneak } from '../../src/missions/sneak'
import { sendMotion, setHidden } from './phone'

export const root = () => document.querySelector<HTMLElement>('#app')!
export const text = () => root().textContent ?? ''
export const button = (label: string) =>
  [...root().querySelectorAll('button')].find(b => b.textContent?.startsWith(label))

/** Lets time pass with the phone sending 10 readings a second. */
export async function pass(ms: number, accel = 0.05) {
  for (let t = 0; t < ms; t += 100) {
    await vi.advanceTimersByTimeAsync(100) // also runs the promises waiting in between
    sendMotion(accel)
    await vi.advanceTimersByTimeAsync(0)
  }
}

export async function press(b: HTMLButtonElement, ms: number) {
  b.dispatchEvent(new Event('pointerdown'))
  await pass(ms)
  b.dispatchEvent(new Event('pointerup'))
}

export async function startSneak(o: { players: number; level: SneakLevel }, makeView?: (root: HTMLElement) => SneakView) {
  document.body.innerHTML = '<main id="app"></main>'
  let result: SneakResult | undefined
  void runSneak(root(), { ...o, makeView, rng: () => 0.99 }).then(r => (result = r))
  const game = {
    finishCalibration: () => pass(3200),
    jolt: async () => { await pass(100, 10); await pass(1500) },
    hidePage: () => setHidden(true),
    showPage: () => setHidden(false),
    oilShown: () => Number(root().querySelector('[data-oil]')?.getAttribute('data-oil')),
    secondsShown: () => Number(root().querySelector('[data-seconds]')?.getAttribute('data-seconds')),
    state: () => ({ oil: game.oilShown(), seconds: game.secondsShown() }),
    async handOver() {
      await pass(3100)
      await press(button('I have the lamp')!, 700)
    },
    result: () => result,
  }
  await game.finishCalibration()
  return game
}

type Game = Awaited<ReturnType<typeof startSneak>>

/** Plays one round to the end: everyone carries the lamp, or nobody moves until time is up. */
async function playRound(game: Game, players: number, end: 'won' | 'lost', jolt = false) {
  if (jolt) await game.jolt()
  if (end === 'won') for (let i = 0; i < players; i++) await game.handOver()
  else await pass(players * 20_000 + 500)
  await pass(1500) // the ending is shown for a moment
}

export async function playSneak(o: { players: number; level: SneakLevel; plan?: 'fast-smooth' | 'stop-start'; end?: 'won' | 'lost'; jolt?: boolean }) {
  const end = o.end ?? 'won'
  const game = await startSneak(o)
  await playRound(game, o.players, end, o.jolt)
  if (o.level === 1) {
    button(o.plan === 'stop-start' ? 'Slow with stops and starts' : 'Fast but smooth')!.click()
    await game.finishCalibration()
    await playRound(game, o.players, end)
  }
  const finalText = text()
  button('Continue')!.click()
  await pass(100)
  return Object.assign(game.result()!, { finalText })
}

export const textAfter = async (end: 'won' | 'lost', jolt = false) => (await playSneak({ players: 2, level: 1, end, jolt })).finalText
