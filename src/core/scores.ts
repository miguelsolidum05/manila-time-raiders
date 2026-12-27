export interface CannonResult { targets: { distance: number; shots: number; hitAngle: number }[] }
export interface SneakResult { rounds: { plan: 'none' | 'fast-smooth' | 'stop-start'; oilLeft: number; jolts: number; won: boolean }[] }
export interface SessionRecord { level: 1 | 2 | 3; players: number; sneak: SneakResult; cannon: CannonResult; at: string }
export interface Store { load(): SessionRecord[]; add(r: SessionRecord): void; clear(): void }

const KEY = 'mtr.v1'

/** Scores stay on the phone. If storage is blocked or damaged, they last until the page closes. */
export function createStore(storage: Storage | null): Store {
  const read = (): SessionRecord[] => {
    try {
      const saved: unknown = JSON.parse(storage?.getItem(KEY) ?? '[]')
      return Array.isArray(saved) ? saved : []
    } catch {
      return []
    }
  }
  let records = read()
  return {
    load: () => [...records],
    add(r) {
      records = [...records, r]
      try { storage?.setItem(KEY, JSON.stringify(records)) } catch { /* kept in memory */ }
    },
    clear() {
      records = []
      try { storage?.removeItem(KEY) } catch { /* nothing to remove */ }
    },
  }
}
