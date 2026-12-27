import { copy } from '../copy'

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
