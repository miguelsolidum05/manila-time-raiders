import { copy } from '../copy'
import type { SessionRecord } from '../core/scores'
import { mapPieces, shotsPerTarget } from '../core/session'
import { sound } from '../phone/services'

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = className
  return node
}

/** Replaces whatever is on screen with a way out. Never leave a player on a dead screen. */
export function showHelp(kind: 'denied' | 'unsupported'): void {
  const root = document.querySelector<HTMLElement>('#app') ?? document.body
  const { title, steps } = copy.help[kind]
  const screen = el('section', '', 'screen help')
  screen.append(el('h1', title), ...steps.map(s => el('p', s)))
  const retry = el('button', copy.help.retry)
  retry.addEventListener('click', () => location.reload())
  screen.append(retry)
  root.replaceChildren(screen)
}

const STORY_MS = 15_000

function show(root: HTMLElement, ...content: HTMLElement[]) {
  const screen = el('section', '', 'screen')
  screen.append(...content)
  root.replaceChildren(screen)
}

export function crewScreen(root: HTMLElement): Promise<number> {
  return new Promise(resolve => {
    const row = el('div', '', 'crew')
    for (let n = 2; n <= 6; n++) {
      const b = el('button', String(n))
      b.addEventListener('click', () => resolve(n))
      row.append(b)
    }
    show(root, el('h1', copy.title, 'title'), el('p', copy.crew, 'big'), row)
  })
}

/** onStart runs inside the tap, which is the only moment iPhone will ask for motion access or play sound. */
export function safetyScreen<T>(root: HTMLElement, onStart: () => Promise<T>): Promise<T> {
  return new Promise(resolve => {
    const start = el('button', copy.safety.start)
    start.disabled = true
    const boxes: HTMLInputElement[] = []
    const rows = copy.safety.checks.map(line => {
      const label = el('label', '', 'check')
      const box = el('input')
      box.type = 'checkbox'
      box.addEventListener('change', () => (start.disabled = !boxes.every(b => b.checked)))
      boxes.push(box)
      label.append(box, el('span', line))
      return label
    })
    start.addEventListener('click', () => resolve(onStart()))
    show(root, el('h1', copy.safety.title), ...rows, el('p', copy.safety.volume), start)
  })
}

export function checkingScreen(root: HTMLElement) {
  show(root, el('p', copy.checking, 'big'))
}

export function storyScreen(root: HTMLElement, mission: 'sneak' | 'cannon'): Promise<void> {
  return new Promise(resolve => {
    const story = copy.story[mission]
    const skip = el('button', copy.story.skip)
    const done = () => { clearTimeout(timer); resolve() }
    const timer = setTimeout(done, STORY_MS)
    skip.addEventListener('click', done)
    show(root, el('h1', story.title), el('p', story.text, 'story'), skip)
  })
}

// One simple drawing for each piece of the city: lamp, house, gate, cannon, boat, watch post.
const PIECES = [
  'M20 6h8v4h-8zM17 12h14l4 20H13zM12 34h24v6H12z',
  'M4 20 24 6l20 14v3H4zM9 25h30v7H9zM12 34h24v8h-9v-6h-6v6h-9z',
  'M6 8h6v4h6V8h12v4h6V8h6v34H32V30a8 8 0 0 0-16 0v12H6z',
  'M6 24 36 12l4 9-30 13zM10 36a5 5 0 1 0 10 0 5 5 0 1 0-10 0M24 32a5 5 0 1 0 10 0 5 5 0 1 0-10 0',
  'M23 6h2v24h-2zM27 8c10 6 12 13 12 20H27zM4 32h40l-7 9H11z',
  'M24 4 38 16H10zM14 18h20v8H14zM11 28h26v14H11z',
]

function drawing(path: string) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 48 48')
  svg.setAttribute('aria-hidden', 'true')
  const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  shape.setAttribute('d', path)
  svg.append(shape)
  return svg
}

export function mapScreen(root: HTMLElement, history: SessionRecord[]): Promise<void> {
  return new Promise(resolve => {
    const map = el('div', '', 'map')
    const restored = mapPieces(history), before = mapPieces(history.slice(0, -1))
    PIECES.forEach((path, i) => {
      const piece = el('div', '', `pane piece${i < restored ? ' restored' : ''}${i >= before && i < restored ? ' new' : ''}`)
      if (i < restored) piece.append(drawing(path))
      map.append(piece)
    })
    if (restored > before) sound.piece()
    // Levels start with different oil, so only games at the same level are compared.
    const game = history[history.length - 1]
    const sameLevel = history.filter(r => r.level === game.level)
    const oil = (r: SessionRecord) => Math.max(...r.sneak.rounds.map(x => x.oilLeft))
    const bestOil = Math.max(...sameLevel.map(oil))
    const bestShots = Math.min(...sameLevel.map(shotsPerTarget))
    const again = el('button', copy.map.again)
    again.addEventListener('click', () => resolve())
    show(root, el('h1', restored > before ? copy.map.title : copy.map.full), map, el('p', copy.map.thisGame(oil(game), shotsPerTarget(game).toFixed(1)), 'big'),
      el('p', copy.map.best(game.level, bestOil, bestShots.toFixed(1))), again)
  })
}

export function playtestScreen(root: HTMLElement, history: SessionRecord[], onClear: () => void) {
  const table = el('table')
  const head = el('thead'), body = el('tbody')
  const row = (cells: string[], tag: 'td' | 'th') => {
    const tr = el('tr')
    tr.append(...cells.map(c => el(tag, c)))
    return tr
  }
  head.append(row([...copy.playtest.columns], 'th'))
  body.append(...history.map(r => row([
    new Date(r.at).toLocaleString(),
    String(r.level),
    String(r.players),
    r.sneak.rounds.map(x => x.jolts).join(' / '),
    r.sneak.rounds.map(x => x.oilLeft).join(' / '),
    shotsPerTarget(r).toFixed(1),
  ], 'td')))
  table.append(head, body)
  const clear = el('button', copy.playtest.clear)
  clear.addEventListener('click', () => { onClear(); body.replaceChildren() })
  show(root, el('h1', copy.playtest.title), table, clear)
}
