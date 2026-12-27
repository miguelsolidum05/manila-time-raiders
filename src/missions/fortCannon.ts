import { copy } from '../copy'
import { fire, makeTargets, obstacleFor, type Obstacle, type Shot } from '../core/cannon'
import type { CannonResult } from '../core/scores'
import { createAngleBuffer, watchMotion } from '../phone/motion'
import { keepAwake, onInterrupt, sound } from '../phone/services'
import { holdButton } from '../ui/holdButton'
import { holdStill } from '../ui/holdStill'
import { el } from '../ui/screens'
import { createSimpleCannonView } from '../views/simple2d'
import type { CannonView } from '../views/types'

const words = copy.cannon
const CALL_MS = 3000
const RELOAD_MS = 4000
const TAP_SHAKE_MS = 150 // the tap itself jolts the phone, so fire with the angle from just before it
const MISSES_BEFORE_HINT = 6

interface Options {
  players: number
  level: 1 | 2 | 3
  rng: () => number
  previous?: CannonResult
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

  const stage = el('div', '', 'stage')
  const view = (o.makeView ?? createSimpleCannonView)(stage)
  const who = el('h1')
  const distance = el('p', '', 'huge')
  const angleText = el('p', '', 'huge')
  const message = el('p', '', 'big')
  const hint = el('p', '', 'big')
  const hud = el('div', '', 'hud')
  const middle = el('div', '', 'call')
  const bottom = el('div', '', 'bottom')
  hud.append(who, distance, angleText, middle, bottom)
  middle.append(message, hint)
  stage.append(hud)
  root.replaceChildren(stage)

  let buffer = createAngleBuffer(0)
  let calibrating = false
  let stopMotion = () => {}

  async function calibrateGrip() {
    calibrating = true
    stopMotion()
    const { offsetDeg } = await holdStill(root, words.holdStill)
    buffer = createAngleBuffer(offsetDeg)
    stopMotion = watchMotion(() => {}, (t, deg) => buffer.push(t, deg))
    calibrating = false
  }

  let last: number | undefined
  let frame = requestAnimationFrame(function loop(now) {
    const dt = last === undefined ? 0 : Math.min(250, now - last)
    last = now
    const angle = buffer.current()
    angleText.textContent = showAngle ? words.angle(Math.round(angle)) : ''
    view.draw({ angle, showAngle }, dt)
    frame = requestAnimationFrame(loop)
  })

  await calibrateGrip()
  const stopInterrupt = onInterrupt(() => { if (!calibrating) void calibrateGrip() })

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

  /** The walk to the next player and back. It keeps everyone moving and gives each shot a cost. */
  function reload(from: number, to: number, landed: Promise<void>, report: () => void): Promise<void> {
    return new Promise(resolve => {
      const button = holdButton(words.atCannon, () => resolve())
      button.disabled = true
      setTimeout(() => (button.disabled = false), RELOAD_MS)
      bottom.replaceChildren(el('p', words.reload(from, to), 'big'), el('p', words.bringBack(to)), button)
      message.textContent = ''
      void landed.then(report)
    })
  }

  const result: CannonResult = { targets: [] }
  const targets = chooseTargets(o)
  let shots = 0 // across all targets: the gunner changes after every shot
  for (const [index, target] of targets.entries()) {
    view.setTarget(target.distance, target.obstacle)
    let attempts = 0
    let shot: Shot
    do {
      const gunner = (shots % o.players) + 1
      who.textContent = words.aim(gunner)
      distance.textContent = words.distance(target.distance)
      shot = await aim(target)
      shots++
      attempts++
      sound.horn()
      navigator.vibrate?.(200)

      const report = () => {
        const s = shot
        message.textContent = s.hit ? words.hit
          : s.blocked ? words.blocked[target.obstacle!.kind]
          : s.missBy > 0 ? words.long(s.missBy) : words.short(-s.missBy)
        if (s.hit) sound.win()
        else sound.splash()
      }
      if (!shot.hit && attempts >= MISSES_BEFORE_HINT) {
        hint.textContent = target.obstacle ? words.hints[target.obstacle.kind]
          : showAngle ? words.hints.level1 : words.hints.level3
      }

      const landed = view.playShot(shot)
      const lastShot = shot.hit && index === targets.length - 1
      if (lastShot) {
        bottom.replaceChildren()
        await landed
        report()
      } else {
        await reload(gunner, (shots % o.players) + 1, landed, report)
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
    const list = el('p', result.targets.map(t => `${words.distance(t.distance)}: ${t.shots}`).join('   '))
    const next = el('button', words.next)
    next.addEventListener('click', () => resolve())
    screen.append(el('h1', words.won), list, el('p', words.idea, 'big'), el('p', words.note), next)
    root.replaceChildren(screen)
  })
}
