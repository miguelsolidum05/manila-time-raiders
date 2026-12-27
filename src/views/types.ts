import type { Obstacle, Shot } from '../core/cannon'
import type { LampState } from '../core/lamp'

/** What any view of the lamp must be able to show. A view never decides a rule. */
export interface SneakView {
  draw(s: { oil01: number; joltLevel: number; guard: LampState['guard']; status: LampState['status'] }, dtMs: number): void
  effect(kind: 'jolt' | 'caught' | 'handover' | 'won' | 'lost'): void
  dispose(): void
}

export interface CannonView {
  setTarget(distance: number, obstacle?: Obstacle): void
  draw(s: { angle: number; showAngle: boolean }, dtMs: number): void
  playShot(shot: Shot): Promise<void> // about 2 seconds
  dispose(): void
}
