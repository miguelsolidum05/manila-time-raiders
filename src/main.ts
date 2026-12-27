import './style.css'
import { makeRng } from './core/rng'
import { createStore, nextLevel } from './core/session'
import type { SessionRecord, Store } from './core/scores'
import { runFortCannon } from './missions/fortCannon'
import { runSneak } from './missions/sneak'
import { requestMotionAccess, waitForSensor } from './phone/motion'
import { sound } from './phone/services'
import { checkingScreen, crewScreen, mapScreen, playtestScreen, safetyScreen, showHelp, storyScreen } from './ui/screens'
import { pickView, withCannonFallback, withFallback } from './views/pickView'
import { createSimpleCannonView, createSimpleSneakView } from './views/simple2d'
import type { CannonView, SneakView } from './views/types'

function phoneStorage(): Storage | null {
  try { return window.localStorage } catch { return null }
}

export function startApp(root: HTMLElement): void {
  const store = createStore(phoneStorage())
  if (location.hash === '#playtest') playtestScreen(root, store.load(), () => store.clear())
  else void play(root, store)
}

interface Views { street: Promise<(root: HTMLElement) => SneakView>; seaWall: Promise<(root: HTMLElement) => CannonView> }

/** The 3D scenes download while the crew reads the first screens. Without them, the simple views play the same game. */
const loadViews = (): Views => ({
  street: pickView(async () => {
    const { createStreetView } = await import('./views/street3d')
    return withFallback(createStreetView, createSimpleSneakView)
  }, () => createSimpleSneakView),
  seaWall: pickView(async () => {
    const { createSeaWallView } = await import('./views/seaWall3d')
    return withCannonFallback(createSeaWallView, createSimpleCannonView)
  }, () => createSimpleCannonView),
})

async function play(root: HTMLElement, store: Store) {
  const views = loadViews()
  const players = await crewScreen(root)
  const access = await safetyScreen(root, () => {
    sound.unlock()
    return requestMotionAccess()
  })
  if (access !== 'granted') return showHelp(access)
  checkingScreen(root)
  if (!(await waitForSensor())) return showHelp('unsupported')

  let seed = Date.now()
  let shotsBefore = 0 // so the cannon turn reaches every player across games
  for (let first = true; ; first = false) {
    shotsBefore += await playSession(root, store, players, makeRng(seed++), first, shotsBefore, views)
    await mapScreen(root, store.load())
    sound.unlock()
  }
}

/** Plays both missions, saves the result and returns how many cannon shots were fired. */
async function playSession(
  root: HTMLElement, store: Store, players: number, rng: () => number, withStory: boolean, shotsBefore: number, views: Views,
) {
  const history = store.load()
  const level = nextLevel(history)
  const previous: SessionRecord | undefined = history[history.length - 1]
  root.dataset.level = String(level)

  if (withStory) await storyScreen(root, 'sneak')
  const sneak = await runSneak(root, { players, level, rng, makeView: await views.street })
  if (withStory) await storyScreen(root, 'cannon')
  const cannon = await runFortCannon(root, { players, level, rng, previous: previous?.cannon, shotsBefore, makeView: await views.seaWall })

  store.add({ level, players, sneak, cannon, at: new Date().toISOString() })
  return cannon.targets.reduce((sum, t) => sum + t.shots, 0)
}

const app = document.querySelector<HTMLElement>('#app')
if (app) {
  startApp(app)
  window.addEventListener('hashchange', () => location.reload())
}
