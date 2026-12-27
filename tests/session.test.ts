import { createStore } from '../src/core/scores'
import { mapPieces, nextLevel, shotsPerTarget } from '../src/core/session'
import { sessions, sessionWithShots } from './helpers/sessions'

const storageHolding = (value: string | null) => {
  const map = new Map<string, string>(value === null ? [] : [['mtr.v1', value]])
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  } as Storage
}
const throwingStorage = () => {
  const fail = () => { throw new Error('blocked') }
  return { getItem: fail, setItem: fail, removeItem: fail } as unknown as Storage
}

test('levels go 1, 2, 3, then stay at 3', () => {
  expect([0, 1, 2, 5].map(n => nextLevel(sessions(n)))).toEqual([1, 2, 3, 3])
})
test('a lost lamp repeats the level', () => {
  const lost = sessions(1)[0]
  lost.sneak.rounds[0].won = false
  expect(nextLevel([lost])).toBe(1)
  expect(nextLevel([...sessions(1), lost])).toBe(2)
  // level 1 has two rounds: the last one decides
  const second = sessions(1)[0]
  second.sneak.rounds.unshift({ plan: 'none', oilLeft: 0, jolts: 7, won: false })
  expect(nextLevel([second])).toBe(2)
})
test('each session restores one of six map pieces', () => {
  expect([0, 1, 6, 9].map(n => mapPieces(sessions(n)))).toEqual([0, 1, 6, 6])
})
test('shots per target is an average', () => {
  expect(shotsPerTarget(sessionWithShots(4, 3, 2))).toBe(3)
  expect(shotsPerTarget(sessionWithShots())).toBe(0)
})
test('scores are kept under mtr.v1 and survive a reload', () => {
  const storage = storageHolding(null)
  createStore(storage).add(sessions(1)[0])
  expect(storage.getItem('mtr.v1')).toContain('oilLeft')
  expect(createStore(storage).load()).toHaveLength(1)
})
test('clear removes every score', () => {
  const storage = storageHolding(null)
  const s = createStore(storage)
  s.add(sessions(1)[0]); s.clear()
  expect(s.load()).toEqual([])
  expect(createStore(storage).load()).toEqual([])
})
test('blocked or damaged storage never crashes the game', () => {
  const s = createStore(throwingStorage()); s.add(sessions(1)[0]); expect(s.load()).toHaveLength(1)
  expect(() => s.clear()).not.toThrow()
  expect(createStore(storageHolding('not json')).load()).toEqual([])
  expect(createStore(storageHolding('{"a":1}')).load()).toEqual([])
  expect(createStore(null).load()).toEqual([])
})
