import type { MotionSample } from '../phone/motion'

// ---- Jolt meter ----

export interface JoltTuning { tauMs: number; threshold: number; rearm: number; gapMs: number; verticalWeight: number }

// Set from the Gate A walks in tests/fixtures/walks.json: wrongly marks 1 of 17 smooth walks, catches 8 of 9 stop-start.
export const DEFAULT_TUNING: JoltTuning = { tauMs: 450, threshold: 0.85, rearm: 0.5, gapMs: 400, verticalWeight: 0.1 }

const MAX_STEP_MS = 100 // a gap (screen off, app switch) must not turn one reading into a jolt
const MOVING_SMOOTHING_MS = 300

/**
 * Smooths each axis over time, then measures how hard the lamp is being pushed.
 * Up and down counts for little, so ordinary footsteps do not spill oil.
 *
 * level and jolt answer "was that sudden?". moving answers "is the player moving at all?",
 * footsteps included, which is what a guard's freeze needs.
 */
export function createJoltMeter(t: JoltTuning = DEFAULT_TUNING) {
  let x = 0, y = 0, z = 0
  let moving = 0
  let lastT: number | undefined
  let lastJolt = -Infinity
  let armed = true
  return {
    push(s: MotionSample): { level: number; jolt: boolean; moving: number } {
      const dt = lastT === undefined ? 0 : Math.min(MAX_STEP_MS, Math.max(0, s.t - lastT))
      lastT = s.t
      const k = 1 - Math.exp(-dt / t.tauMs)
      x += k * (s.ax - x)
      y += k * (s.ay - y)
      z += k * (s.az - z)
      moving += (1 - Math.exp(-dt / MOVING_SMOOTHING_MS)) * (Math.hypot(s.ax, s.ay, s.az) - moving)
      const level = Math.hypot(x, y, t.verticalWeight * z)
      if (level < t.rearm) armed = true
      const jolt = armed && level >= t.threshold && s.t - lastJolt >= t.gapMs
      if (jolt) { armed = false; lastJolt = s.t }
      return { level, jolt, moving }
    },
    reset() {
      x = y = z = 0
      moving = 0
      lastT = undefined
      lastJolt = -Infinity
      armed = true
    },
  }
}

// ---- Round rules ----

export type SneakLevel = 1 | 2 | 3

export interface LampState {
  oil: number; startOil: number; msLeft: number; carried: number; players: number
  guard: 'quiet' | 'warning' | 'freeze'; status: 'playing' | 'paused' | 'won' | 'lost'; jolts: number; caught: number
}

const LEVELS = {
  1: { oil: 100, msPerPlayer: 20_000, guards: false },
  2: { oil: 100, msPerPlayer: 20_000, guards: true },
  3: { oil: 60, msPerPlayer: 14_000, guards: true },
} as const

const SPILL = 15
const FREEZE_MOVING = 1.2 // m/s², from the Gate A walks: walking is above it, standing below
const WARNING_MS = 1000
const FREEZE_MS = 2000
const CALL_MIN_MS = 5000
const CALL_SPREAD_MS = 4000
const HANDOVER_MIN_CARRY_MS = 3000
const AFTER_HANDOVER_JOLT_FREE_MS = 2000
const AFTER_HANDOVER_GUARD_FREE_MS = 3000

export function createLampRound(o: { players: number; level: SneakLevel; rng: () => number }) {
  const rules = LEVELS[o.level]
  const nextCall = () => CALL_MIN_MS + o.rng() * CALL_SPREAD_MS

  const s: LampState = {
    oil: rules.oil, startOil: rules.oil, msLeft: o.players * rules.msPerPlayer,
    carried: 0, players: o.players, guard: 'quiet', status: 'playing', jolts: 0, caught: 0,
  }
  let carryMs = 0
  let joltFreeMs = 0
  let guardMs = rules.guards ? nextCall() : Infinity // time until the guard changes
  let caughtThisFreeze = false

  const spill = () => {
    s.oil = Math.max(0, s.oil - SPILL)
    if (s.oil === 0) s.status = 'lost'
  }

  const changeGuard = () => {
    if (s.guard === 'quiet') { s.guard = 'warning'; guardMs = WARNING_MS }
    else if (s.guard === 'warning') { s.guard = 'freeze'; guardMs = FREEZE_MS; caughtThisFreeze = false }
    else { s.guard = 'quiet'; guardMs = nextCall() }
  }

  return {
    state: (): LampState => ({ ...s }),

    tick(ms: number) {
      let left = ms
      while (left > 0 && s.status === 'playing') {
        const step = Math.min(left, guardMs, s.msLeft)
        left -= step
        carryMs += step
        joltFreeMs = Math.max(0, joltFreeMs - step)
        guardMs -= step
        s.msLeft -= step
        if (s.msLeft <= 0) s.status = 'lost'
        else if (guardMs <= 0) changeGuard()
      }
    },

    motion(r: { level: number; jolt: boolean; moving: number }) {
      if (s.status !== 'playing' || joltFreeMs > 0) return
      if (s.guard === 'warning') return // stopping suddenly for the guard is free
      if (s.guard === 'freeze') {
        if (!caughtThisFreeze && r.moving >= FREEZE_MOVING) {
          caughtThisFreeze = true
          s.caught++
          spill()
        }
      } else if (r.jolt) {
        s.jolts++
        spill()
      }
    },

    handOver(): boolean {
      // Refused during a guard call, or the button would be a way out of freezing.
      if (s.status !== 'playing' || s.guard !== 'quiet' || carryMs < HANDOVER_MIN_CARRY_MS) return false
      s.carried++
      carryMs = 0
      joltFreeMs = AFTER_HANDOVER_JOLT_FREE_MS
      if (rules.guards) {
        guardMs = Math.max(guardMs, AFTER_HANDOVER_GUARD_FREE_MS)
      }
      if (s.carried === s.players) s.status = 'won'
      return true
    },

    pause() { if (s.status === 'playing') s.status = 'paused' },
    resume() { if (s.status === 'paused') s.status = 'playing' },
  }
}
