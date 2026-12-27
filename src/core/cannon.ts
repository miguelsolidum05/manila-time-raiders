export { makeRng } from './rng'

// All distances in meters. Fixed firing speed, flat ground, no air drag.
export const MAX_RANGE = 400
export const HIT_TOLERANCE = 20
export const OBSTACLE_HEIGHT = 100

/** Stands halfway to the target. A wall stops low shots, an arch stops high ones. */
export type Obstacle = { kind: 'wall' | 'arch' }

/** missBy above 0 is long, below 0 is short. */
export interface Shot { angle: number; landed: number; hit: boolean; blocked: boolean; missBy: number }

const radians = (deg: number) => (deg * Math.PI) / 180

export function landingDistance(angleDeg: number): number {
  return MAX_RANGE * Math.sin(2 * radians(angleDeg))
}

/** Height of the shot when it is x meters out. */
export function heightAt(angleDeg: number, x: number): number {
  const a = radians(angleDeg)
  return x * Math.tan(a) - (x * x) / (2 * MAX_RANGE * Math.cos(a) ** 2)
}

function isBlocked(angle: number, landing: number, obstacleAt: number, obstacle?: Obstacle): boolean {
  if (!obstacle || landing < obstacleAt) return false // a shot that falls early never reaches it
  const height = heightAt(angle, obstacleAt)
  return obstacle.kind === 'wall' ? height <= OBSTACLE_HEIGHT : height >= OBSTACLE_HEIGHT
}

/** Fires at a whole-degree angle, so the number the crew sees is the number that counts. */
export function fire(angleDeg: number, target: number, obstacle?: Obstacle): Shot {
  const angle = Math.round(angleDeg)
  const landing = Math.round(landingDistance(angle))
  const obstacleAt = target / 2
  const blocked = isBlocked(angle, landing, obstacleAt, obstacle)
  const landed = blocked ? obstacleAt : landing
  const missBy = landed - target
  return { angle, landed, blocked, missBy, hit: !blocked && Math.abs(missBy) <= HIT_TOLERANCE }
}

/** One near, one middle and one far target, in whole meters. */
export function makeTargets(rng: () => number): [number, number, number] {
  const between = (low: number, high: number) => low + Math.floor(rng() * (high - low + 1))
  return [between(200, 240), between(255, 300), between(315, 346)]
}

/** Blocks the kind of shot that worked last time, so the crew must find the other one. */
export function obstacleFor(previousHitAngle: number): Obstacle {
  return { kind: previousHitAngle < 45 ? 'wall' : 'arch' }
}
