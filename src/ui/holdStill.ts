import { calibrate } from '../phone/motion'
import { el } from './screens'

/** A still 3-second hold that sets the player's grip as zero. Also used after an interruption. */
export async function holdStill(root: HTMLElement, message: string): Promise<{ offsetDeg: number }> {
  const screen = el('section', '', 'screen over')
  const bar = el('progress')
  bar.max = 1
  bar.value = 0
  screen.append(el('h1', message), bar)
  root.append(screen)
  const grip = await calibrate(p => (bar.value = p))
  screen.remove()
  return grip
}
