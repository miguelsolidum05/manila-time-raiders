import type { SessionRecord } from '../../src/core/scores'

export const sessionWithShots = (...shots: number[]): SessionRecord => ({
  level: 1, players: 2, at: '2026-12-27T00:00:00.000Z',
  sneak: { rounds: [{ plan: 'none', oilLeft: 70, jolts: 2, won: true }] },
  cannon: { targets: shots.map(n => ({ distance: 300, shots: n, hitAngle: 30 })) },
})
export const sessions = (n: number) => Array.from({ length: n }, () => sessionWithShots(2, 2, 2))
