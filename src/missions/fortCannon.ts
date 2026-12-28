import { copy } from '../copy'
import { fire, makeTargets, obstacleFor, type Obstacle, type Shot } from '../core/cannon'
import type { CannonResult } from '../core/scores'
import { createAngleBuffer, watchMotion } from '../phone/motion'
import { keepAwake, onInterrupt, sound } from '../phone/services'
import { holdButton } from '../ui/holdButton'
import { holdStill } from '../ui/holdStill'
import { feel } from '../ui/feel'
import { el } from '../ui/screens'
import { createSimpleCannonView } from '../views/simple2d'
import type { CannonView } from '../views/types'

const words = copy.cannon
const CALL_MS = 3000
const RELOAD_MS = 4000
const TAP_SHAKE_MS = 150 // the tap itself jolts the phone, so fire with the angle from just before it
const MISSES_BEFORE_HINT = 6
const ENDING_MS = 1200 // the last hit stays on screen, like the end of a lamp round

interface Options {
  players: number
  level: 1 | 2 | 3
  rng: () => number
  previous?: CannonResult
  shotsBefore?: number // shots already taken by this crew, so the turn carries on
  makeView?: (root: HTMLElement) => CannonView
}

interface Target { distance: number; obstacle?: Obstacle }

/** Level 2 reuses the last session's distances and blocks the way that worked then. */
function chooseTargets(o: Options): Target[] {
  if (o.level !== 2) return makeTargets(o.rng).map(distance => ({ distance }))
  if (o.previous) return o.previous.targets.map(t => ({ distance: t.distance, obstacle: obstacleFor(t.hitAngle) }))
  return makeTargets(o.rng).map(distance => ({ distance, obstacle: { kind: 'wall' as const } }))
}

export async function runFortCannon(root: HTMLElement, o: Options): Promise<CannonResult> {
  const release = await keepAwake()
  const showAngle = o.level !== 3

  // A column, not layers: the scene gets the space the words and buttons leave, so neither covers the other.
  const stage = el('div', '', 'stage cannon')
  const scene = el('div', '', 'scene')
  const who = el('h1')
  const distance = el('p', '', 'huge')
  const angleText = el('p', '', 'huge')
  const message = el('p', '', 'big')
  const hint = el('p', '', 'small')
  const lastShot = el('p', '', 'small')
  angleText.dataset.angle = ''
  const numbers = el('div', '', 'numbers')
  numbers.append(distance, angleText)
  const hud = el('div', '', 'hud')
  const middle = el('div', '', 'call')
  const bottom = el('div', '', 'bottom')
  hud.append(who, numbers, scene, middle, bottom)
  middle.append(lastShot, message, hint)
  stage.append(hud)
  root.replaceChildren(stage)
  const view = (o.makeView ?? createSimpleCannonView)(scene) // built in place, so it knows its size

  let buffer = createAngleBuffer(0)
  let calibrating = false
  let zero: number | undefined
  let hold = Promise.resolve() // the current "stay still"
  let shots = o.shotsBefore ?? 0 // across all targets: the gunner changes after every shot
  const nextGunner = () => (shots % o.players) + 1
  let stopMotion = () => {}
  let firedAngle: number | undefined // shown from the tap until the next try begins

  async function calibrateGrip() {
    calibrating = true
    stopMotion()
    const held = await holdStill(root, words.holdStill(nextGunner()))
    zero ??= held.offsetDeg // set once: after an interruption the phone may still be tilted to aim
    buffer = createAngleBuffer(zero)
    stopMotion = watchMotion(() => {}, (t, deg) => buffer.push(t, deg))
    calibrating = false
  }

  let last: number | undefined
  let frame = requestAnimationFrame(function loop(now) {
    const dt = last === undefined ? 0 : Math.min(250, now - last)
    last = now
    const angle = buffer.current()
    angleText.textContent = showAngle ? words.angle(firedAngle ?? Math.round(angle)) : ''
    view.draw({ angle, showAngle }, dt)
    frame = requestAnimationFrame(loop)
  })

  await calibrateGrip()
  const stopInterrupt = onInterrupt(() => { if (!calibrating) hold = calibrateGrip() })

  /** Waits for the tap, then returns the shot. */
  function aim(target: Target): Promise<Shot> {
    return new Promise(resolve => {
      const button = el('button', words.fire, 'fire')
      button.disabled = true
      bottom.replaceChildren(button)
      message.textContent = words.call
      const timer = setTimeout(() => {
        button.disabled = false
        message.textContent = words.tilt
      }, CALL_MS)
      button.addEventListener('pointerdown', () => {
        if (button.disabled || calibrating) return
        clearTimeout(timer)
        button.disabled = true
        resolve(fire(buffer.at(performance.now() - TAP_SHAKE_MS), target.distance, target.obstacle))
      })
    })
  }

  /**
   * The walk to the next player and back. It keeps everyone moving and gives each shot a cost.
   * Nobody is asked to walk until the shot has landed, so the crew sees where it went.
   */
  async function reload(from: number, to: number, landed: Promise<void>, report: () => void): Promise<void> {
    const firedAt = performance.now()
    bottom.replaceChildren()
    lastShot.textContent = message.textContent = ''
    await landed
    report()
    return new Promise(resolve => {
      const button = holdButton(words.atCannon, () => resolve())
      button.disabled = true
      setTimeout(() => (button.disabled = false), Math.max(0, RELOAD_MS - (performance.now() - firedAt)))
      bottom.replaceChildren(el('p', words.reload(from, to), 'big'), el('p', words.bringBack(to)), button)
    })
  }

  const result: CannonResult = { targets: [] }
  const targets = chooseTargets(o)
  for (const [index, target] of targets.entries()) {
    view.setTarget(target.distance, target.obstacle)
    let attempts = 0
    let shot: Shot
    let previousShot = ''
    do {
      firedAngle = undefined
      lastShot.textContent = previousShot
      const gunner = nextGunner()
      who.textContent = words.aim(gunner)
      distance.textContent = words.distance(target.distance)
      shot = await aim(target)
      firedAngle = shot.angle
      shots++
      attempts++
      sound.cannon()
      feel(stage, 'shot')
      navigator.vibrate?.(200)

      const report = () => {
        const s = shot
        const outcome = s.hit ? words.hit
          : s.blocked ? words.blocked[target.obstacle!.kind]
          : s.missBy > 0 ? words.long(s.missBy) : words.short(-s.missBy)
        message.textContent = outcome
        previousShot = showAngle ? words.last(s.angle, outcome) : words.lastHidden(outcome)
        if (s.hit) {
          sound.hit()
          navigator.vibrate?.([60, 40, 120])
          feel(stage, 'hit')
        } else sound.splash()
      }
      if (!shot.hit && attempts >= MISSES_BEFORE_HINT) {
        hint.textContent = target.obstacle ? words.hints[target.obstacle.kind]
          : showAngle ? words.hints.level1 : words.hints.level3
      }

      const landed = view.playShot(shot)
      const finalShot = shot.hit && index === targets.length - 1
      if (finalShot) {
        bottom.replaceChildren()
        await landed
        await hold // if the crew left the app, show the hit once they are back
        report()
        await new Promise(resolve => setTimeout(resolve, ENDING_MS))
        await hold
      } else {
        await reload(gunner, nextGunner(), landed, report)
      }
    } while (!shot.hit)
    hint.textContent = ''
    result.targets.push({ distance: target.distance, shots: attempts, hitAngle: shot.angle })
  }

  stopInterrupt()
  stopMotion()
  cancelAnimationFrame(frame)
  view.dispose()
  release()
  await showResult(root, result)
  return result
}

function showResult(root: HTMLElement, result: CannonResult): Promise<void> {
  return new Promise(resolve => {
    const screen = el('section', '', 'screen')
    const list = el('div', '', 'scores')
    list.append(...result.targets.map(t => el('p', words.shots(t.distance, t.shots))))
    const next = el('button', words.next)
    next.addEventListener('click', () => resolve())
    screen.append(el('h1', words.won), list, el('p', words.idea, 'big'), el('p', words.note), next)
    root.replaceChildren(screen)
  })
}
