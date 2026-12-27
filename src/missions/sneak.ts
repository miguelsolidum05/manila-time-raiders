import { copy } from '../copy'
import { createJoltMeter, createLampRound, type SneakLevel } from '../core/lamp'
import type { SneakResult } from '../core/scores'
import { watchMotion } from '../phone/motion'
import { keepAwake, onInterrupt, sound } from '../phone/services'
import { holdButton } from '../ui/holdButton'
import { holdStill } from '../ui/holdStill'
import { feel } from '../ui/feel'
import { el } from '../ui/screens'
import { createSimpleSneakView } from '../views/simple2d'
import type { SneakView } from '../views/types'

const words = copy.sneak
const ENDING_MS = 1200 // long enough to see the lamp win or go out
type Plan = SneakResult['rounds'][number]['plan']
type Round = SneakResult['rounds'][number]
type Played = Round & { caught: number } // caught is only for the result screen, so it is not saved

interface Options {
  players: number
  level: SneakLevel
  rng: () => number
  makeView?: (root: HTMLElement) => SneakView
}

export async function runSneak(root: HTMLElement, o: Options): Promise<SneakResult> {
  const release = await keepAwake()
  const rounds: Played[] = [await playRound(root, o, 'none')]
  if (o.level === 1) {
    const plan = await pickPlan(root, rounds[0])
    rounds.push(await playRound(root, o, plan))
  }
  await showResult(root, rounds)
  release()
  return { rounds: rounds.map(({ caught: _, ...round }) => round) }
}

function playRound(root: HTMLElement, o: Options, plan: Plan): Promise<Played> {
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
    const walk = el('p', words.walk, 'big')
    bottom.append(walk, hint, handOver)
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
        } else if (s.guard === 'freeze') {
          sound.freeze()
          feel(stage, 'freeze')
        } else if (guard === 'freeze') {
          say(words.go)
          sound.go()
          sound.say(words.go, 'en')
        }
        guard = s.guard
      }
      stage.dataset.guard = s.guard
      call.textContent = s.guard === 'quiet' ? note : words.stop
      walk.hidden = note !== '' // the message takes its place, clear of the lamp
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
      feel(stage, 'spill')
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
      const result: Played = { caught: s.caught, plan, oilLeft: Math.ceil(s.oil), jolts: s.jolts, won: s.status === 'won' }
      view.effect(result.won ? 'won' : 'lost')
      stage.dataset.guard = 'quiet'
      if (result.won) sound.win()
      else {
        sound.lost()
        navigator.vibrate?.(400)
        feel(stage, 'lost')
      }
      who.textContent = ''
      call.textContent = endText(result)
      bottom.replaceChildren()

      let shown = 0
      const ending = (now: number) => {
        const dt = Math.min(250, now - (last ?? now))
        last = now
        shown += dt
        view.draw({ oil01: s.oil / 100, joltLevel: 0, guard: 'quiet', status: s.status }, dt)
        if (shown < ENDING_MS) return void requestAnimationFrame(ending)
        view.dispose()
        resolve(result)
      }
      requestAnimationFrame(ending)
    }

    refresh()
    void pauseAndResume(words.holdStill(1, 2)).then(() => (frame = requestAnimationFrame(loop)))
  })
}

const endText = (r: Round) => r.won ? words.won : r.oilLeft > 0 ? words.timeUp : words.lost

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
  if (!first.won) content.unshift(el('p', endText(first), 'big'))
  return choose<Plan>(root, content, (['fast-smooth', 'stop-start'] as const).map(p => [words.plans[p], p]))
}

function showResult(root: HTMLElement, rounds: Played[]): Promise<void> {
  const final = rounds[rounds.length - 1]
  const won = final.won
  const columns = el('div', '', 'stats')
  for (const r of rounds) {
    const column = el('div', '', 'jar')
    column.style.setProperty('--oil', `${r.oilLeft}%`) // two jars side by side show which plan kept more
    column.append(el('div', '', 'pane'), el('p', r.plan === 'none' ? (rounds.length > 1 ? words.firstTry : words.result) : words.plans[r.plan]), el('p', String(r.oilLeft), 'huge'))
    columns.append(column)
  }
  const content = [el('h1', endText(final)), columns]
  // The idea explains a spill, so it needs one to explain.
  const spilled = rounds.some(r => r.jolts > 0)
  // Being caught spills oil too, but not by a jolt, so then neither line would be true.
  if (!won) content.push(el('p', words.lostNext))
  else if (spilled) content.push(el('p', words.idea, 'big'))
  else if (!rounds.some(r => r.caught > 0)) content.push(el('p', words.noJolts, 'big'))
  return choose<void>(root, content, [[words.next, undefined]])
}
