import type { SessionRecord } from './scores'

export type { CannonResult, SneakResult, SessionRecord, Store } from './scores'
export { createStore } from './scores'

const MAP_PIECES = 6

/** A crew moves up only by keeping the lamp alight. Level 1 has two rounds, and the last one decides. */
export function nextLevel(history: SessionRecord[]): 1 | 2 | 3 {
  const wins = history.filter(r => r.sneak.rounds[r.sneak.rounds.length - 1]?.won).length
  return Math.min(wins + 1, 3) as 1 | 2 | 3
}

export function mapPieces(history: SessionRecord[]): number {
  return Math.min(history.length, MAP_PIECES)
}

export function shotsPerTarget(r: SessionRecord): number {
  const { targets } = r.cannon
  return targets.length === 0 ? 0 : targets.reduce((sum, t) => sum + t.shots, 0) / targets.length
}
