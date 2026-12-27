import { requestMotionAccess, watchMotion, type MotionSample } from './phone/motion'

const START_TAP_MS = 1000
const STOP_TAP_MS = 500

interface Recording { label: string; samples: MotionSample[] }

/** Tapping Start and Stop shakes the phone, so the first second and last half second are dropped. */
export function trimTaps(samples: MotionSample[]): MotionSample[] {
  if (samples.length === 0) return []
  const from = samples[0].t + START_TAP_MS
  const to = samples[samples.length - 1].t - STOP_TAP_MS
  return samples.filter(s => s.t >= from && s.t <= to)
}

function setUp(page: HTMLElement) {
  const get = <T extends HTMLElement>(id: string) => page.querySelector<T>(`#${id}`)!
  const kind = get<HTMLSelectElement>('kind')
  const start = get<HTMLButtonElement>('start')
  const stop = get<HTMLButtonElement>('stop')
  const save = get<HTMLButtonElement>('save')
  const status = get('status'), live = get('live'), counts = get('counts')

  const recordings: Recording[] = []
  let current: MotionSample[] = []
  let stopWatching: (() => void) | undefined

  const showCounts = () => {
    counts.textContent = [...kind.options]
      .map(o => `${o.value}: ${recordings.filter(r => r.label === o.value).length}`)
      .join('\n')
  }
  showCounts()

  start.addEventListener('click', async () => {
    start.disabled = true
    const access = await requestMotionAccess()
    if (access !== 'granted') {
      start.disabled = false
      status.textContent = access === 'denied'
        ? 'Motion access is off. Close this tab, open the link in Safari or Chrome, and tap Allow.'
        : 'This page needs a phone with motion sensors.'
      return
    }
    current = []
    kind.disabled = save.disabled = true
    stop.disabled = false
    status.textContent = 'Wait one second, then walk.'
    stopWatching = watchMotion(s => {
      current.push(s)
      live.textContent = `x ${s.ax.toFixed(2)}\ny ${s.ay.toFixed(2)}\nz ${s.az.toFixed(2)}`
    }, () => {})
  })

  stop.addEventListener('click', () => {
    stopWatching?.()
    const samples = trimTaps(current)
    start.disabled = kind.disabled = false
    stop.disabled = true
    save.disabled = recordings.length === 0
    if (samples.length === 0) {
      status.textContent = 'Nothing recorded. Record for at least 3 seconds on a phone with motion sensors.'
      return
    }
    recordings.push({ label: kind.value, samples })
    save.disabled = false
    const last = samples[samples.length - 1]
    const seconds = (last.t - samples[0].t) / 1000
    status.textContent = `Saved ${seconds.toFixed(1)} seconds, ${samples.length} readings.`
    showCounts()
  })

  save.addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(recordings)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'walks.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  })
}

const page = document.querySelector<HTMLElement>('#recorder')
if (page) setUp(page)
