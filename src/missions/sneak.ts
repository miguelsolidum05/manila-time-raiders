import { copy } from '../copy'
import { createJoltMeter, createLampRound, type SneakLevel } from '../core/lamp'
import type { SneakResult } from '../core/scores'
import { calibrate, watchMotion } from '../phone/motion'
import { keepAwake, onInterrupt, sound } from '../phone/services'
import { holdButton } from '../ui/holdButton'
import { el } from '../ui/screens'
import { createSimpleSneakView } from '../views/simple2d'
import type { SneakView } from '../views/types'

const words = copy.sneak
type Plan = SneakResult['rounds'][number]['plan']
type Round = SneakResult['rounds'][number]

interface Options {
  players: number
  level: SneakLevel
  rng: () => number
  makeView?: (root: HTMLElement) => SneakView
}

export async function runSneak(root: HTMLElement, o: Options): Promise<SneakResult> {
  const release = await keepAwake()
  const rounds: Round[] = [await playRound(root, o, 'none')]
  if (o.level === 1) {
    const plan = await pickPlan(root, rounds[0])
    rounds.push(await playRound(root, o, plan))
  }
  await showResult(root, rounds)
  release()
  return { rounds }
}

/** A still 3-second hold. Also used to resume after an interruption. */
function holdStill(root: HTMLElement, message: string): Promise<unknown> {
  const screen = el('section', '', 'screen over')
  const bar = el('progress')
  bar.max = 1
  bar.value = 0
  screen.append(el('h1', message), bar)
  root.append(screen)
  return calibrate(p => (bar.value = p)).then(() => screen.remove())
}

function playRound(root: HTMLElement, o: Options, plan: Plan): Promise<Round> {
  return new Promise(resolve => {
    const round = createLampRound(o)
    const meter = createJoltMeter()

    // Text and buttons are ordinary page elements above the view, so every view shares them.
    const stage = el('div', '', 'stage')
    const view = (o.makeView ?? createSimpleSneakView)(stage)
    const who = el('h1')
    const oil = el('p', '', 'big')
    const seconds = el('p', '', 'big')
    const stats = el('div', '', 'stats')
    stats.append(oil, seconds)
    const call = el('div', '', 'call')
    const hint = el('p')
    const handOver = holdButton(words.handOver, () => {
      if (!round.handOver()) return
      view.effect('handover')
      say('')
      refresh()
    })
    const hud = el('div', '', 'hud')
    const bottom = el('div', '', 'bottom')
    bottom.append(hint, handOver)
    hud.append(who, stats, call, bottom)
    stage.append(hud)
    root.replaceChildren(stage)

    let guard = round.state().guard
    let carried = -1
    let carryStart = 0
    let elapsed = 0
    let level = 0
    let noteMs = 0 // how long a short message such as "Go!" stays
    let note = ''
    let calibrating = false
    let frame = 0
    let last: number | undefined

    const say = (message: string, ms = 1500) => { note = message; noteMs = message ? ms : 0 }

    function refresh() {
      const s = round.state()
      if (s.carried !== carried) {
        carried = s.carried
        carryStart = elapsed
        const player = (carried % o.players) + 1
        const next = ((carried + 1) % o.players) + 1
        who.textContent = words.walkTo(player, next)
        hint.textContent = words.handOverHint(next)
      }
      const shown = Math.ceil(s.oil)
      oil.textContent = words.oil(shown)
      oil.dataset.oil = String(shown)
      seconds.textContent = words.seconds(Math.ceil(s.msLeft / 1000))
      seconds.dataset.seconds = String(Math.ceil(s.msLeft / 1000))
      // The button visibly waits: too soon after the last handover, or during a guard call.
      handOver.disabled = s.guard !== 'quiet' || elapsed - carryStart < 3000

      if (s.guard !== guard) {
        if (s.guard === 'warning') {
          sound.horn()
          sound.say(words.stop, 'fil')
          navigator.vibrate?.(200)
        } else if (s.guard === 'quiet' && guard === 'freeze') {
          say(words.go)
          sound.say(words.go, 'en')
        }
        guard = s.guard
      }
      stage.dataset.guard = s.guard
      call.textContent = s.guard === 'quiet' ? note : words.stop
      hud.dataset.caught = note === words.caught ? 'yes' : ''
      if (s.guard === 'freeze') call.append(el('small', note === words.caught ? words.caught : words.dontMove))
    }

    const stopMotion = watchMotion(sample => {
      if (calibrating) return
      const reading = meter.push(sample)
      level = reading.level
      const before = round.state()
      round.motion(reading)
      const after = round.state()
      if (after.caught > before.caught) react('caught', words.caught)
      else if (after.jolts > before.jolts) react('jolt', words.spilled)
    }, () => {})

    function react(kind: 'jolt' | 'caught', message: string) {
      view.effect(kind)
      sound.splash()
      navigator.vibrate?.(150)
      say(message)
    }

    async function pauseAndResume(message: string) {
      calibrating = true
      round.pause()
      await holdStill(root, message)
      meter.reset()
      level = 0
      last = undefined
      calibrating = false
      round.resume()
    }

    const stopInterrupt = onInterrupt(() => {
      if (!calibrating) void pauseAndResume(words.paused)
    })

    function loop(now: number) {
      // A long stall is time the players did not get to play.
      const dt = last === undefined ? 0 : Math.min(250, now - last)
      last = now
      if (!calibrating) {
        round.tick(dt)
        elapsed += dt
        noteMs = Math.max(0, noteMs - dt)
        if (noteMs === 0) note = ''
      }
      refresh()
      const s = round.state()
      view.draw({ oil01: s.oil / 100, joltLevel: level, guard: s.guard, status: s.status }, dt)
      if (s.status === 'won' || s.status === 'lost') return finish()
      frame = requestAnimationFrame(loop)
    }

    function finish() {
      const s = round.state()
      cancelAnimationFrame(frame)
      stopMotion()
      stopInterrupt()
      view.effect(s.status as 'won' | 'lost')
      if (s.status === 'won') sound.win()
      view.dispose()
      resolve({ plan, oilLeft: Math.ceil(s.oil), jolts: s.jolts, won: s.status === 'won' })
    }

    refresh()
    void pauseAndResume(words.holdStill(1)).then(() => (frame = requestAnimationFrame(loop)))
  })
}

function choose<T>(root: HTMLElement, content: HTMLElement[], options: [string, T][]): Promise<T> {
  return new Promise(resolve => {
    const screen = el('section', '', 'screen')
    screen.append(...content)
    for (const [label, value] of options) {
      const b = el('button', label)
      b.addEventListener('click', () => resolve(value))
      screen.append(b)
    }
    root.replaceChildren(screen)
  })
}

function pickPlan(root: HTMLElement, first: Round): Promise<Plan> {
  const content = [el('h1', words.roundOver), el('p', `${words.result}: ${first.oilLeft}`, 'big')]
  if (!first.won) content.unshift(el('p', words.lost, 'big'))
  return choose<Plan>(root, content, (['fast-smooth', 'stop-start'] as const).map(p => [words.plans[p], p]))
}

function showResult(root: HTMLElement, rounds: Round[]): Promise<void> {
  const won = rounds[rounds.length - 1].won
  const columns = el('div', '', 'stats')
  for (const r of rounds) {
    const column = el('div')
    column.append(el('p', r.plan === 'none' ? (rounds.length > 1 ? words.firstTry : words.result) : words.plans[r.plan]), el('p', String(r.oilLeft), 'huge'))
    columns.append(column)
  }
  const content = [el('h1', won ? words.won : words.lost), columns]
  if (won) content.push(el('p', words.idea, 'big'))
  return choose<void>(root, content, [[words.next, undefined]])
}
