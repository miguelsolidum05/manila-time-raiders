/** Fires only after being held, so a thumb resting on the screen while walking does nothing. */
export function holdButton(label: string, onHeld: () => void, holdMs = 600): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'hold'
  button.textContent = label
  button.style.setProperty('--hold-ms', `${holdMs}ms`)
  let timer: ReturnType<typeof setTimeout> | undefined
  const cancel = () => {
    clearTimeout(timer)
    button.classList.remove('holding')
  }
  button.addEventListener('pointerdown', () => {
    if (button.disabled) return
    cancel()
    button.classList.add('holding')
    timer = setTimeout(() => {
      cancel()
      if (!button.disabled) onHeld()
    }, holdMs)
  })
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, cancel)
  button.addEventListener('contextmenu', e => e.preventDefault())
  return button
}
