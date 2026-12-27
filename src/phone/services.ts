/** Keeps the screen on during a round. Call the returned function to let it sleep again. */
export async function keepAwake(): Promise<() => void> {
  let lock: WakeLockSentinel | undefined
  let ended = false
  const request = async () => {
    try {
      lock = await navigator.wakeLock?.request('screen')
      if (ended) void lock?.release()
    } catch { /* refused, for example on low battery */ }
  }
  const onVisible = () => { if (document.visibilityState === 'visible') void request() }
  document.addEventListener('visibilitychange', onVisible)
  await request()
  return () => {
    ended = true
    document.removeEventListener('visibilitychange', onVisible)
    void lock?.release()
  }
}

/** Calls cb once each time the game loses the player: screen off, app switch or a phone call. */
export function onInterrupt(cb: () => void): () => void {
  let away = false
  const leave = () => { if (!away) { away = true; cb() } }
  const back = () => { away = false }
  const visibility = () => (document.visibilityState === 'hidden' ? leave() : back())
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', leave)
  window.addEventListener('blur', leave)
  window.addEventListener('focus', back)
  return () => {
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('pagehide', leave)
    window.removeEventListener('blur', leave)
    window.removeEventListener('focus', back)
  }
}

// ---- Sound, made in code so there are no files to load ----

let audio: AudioContext | undefined

/** A phone call can stop the sound. Sounds missed meanwhile are dropped, or they would all play at once later. */
const running = () => (audio?.state === 'running' ? audio : undefined)
const wake = () => { if (audio && !running()) void audio.resume() }

function tone(type: OscillatorType, from: number, to: number, startIn: number, seconds: number, volume = 0.3) {
  const audio = running()
  if (!audio) return
  const t = audio.currentTime + startIn
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds)
  gain.gain.setValueAtTime(volume, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + seconds)
  osc.connect(gain).connect(audio.destination)
  osc.start(t)
  osc.stop(t + seconds)
}

/** A burst of hiss through a filter that closes from one pitch to another. */
function noise(from: number, to: number, startIn: number, seconds: number, volume: number) {
  const audio = running()
  if (!audio) return
  const t = audio.currentTime + startIn
  const samples = audio.createBuffer(1, Math.ceil(audio.sampleRate * seconds), audio.sampleRate)
  const data = samples.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const source = audio.createBufferSource(), filter = audio.createBiquadFilter(), gain = audio.createGain()
  source.buffer = samples
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(from, t)
  filter.frequency.exponentialRampToValueAtTime(to, t + seconds)
  gain.gain.setValueAtTime(volume, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + seconds)
  source.connect(filter).connect(gain).connect(audio.destination)
  source.start(t)
}

export const sound = {
  /** Call inside a tap: phones stay silent until then. */
  unlock() {
    if (typeof AudioContext === 'undefined') return
    if (!audio) {
      audio = new AudioContext()
      for (const tap of ['pointerup', 'click']) window.addEventListener(tap, wake) // iPhone may let only a tap bring sound back
      window.addEventListener('focus', wake)
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake() })
    }
    void audio.resume()
  },
  horn() {
    wake()
    tone('sawtooth', 220, 210, 0, 0.6, 0.4)
    tone('sawtooth', 277, 265, 0, 0.6, 0.3)
  },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, i * 0.12, 0.3))
  },
  /** Safe to move again. Not every phone can say "Go!" aloud. */
  go() {
    tone('triangle', 659, 659, 0, 0.12)
    tone('triangle', 988, 988, 0.12, 0.25)
  },
  /** A heavy thud: the guard's light is on you. */
  freeze() {
    tone('sine', 150, 48, 0, 0.35, 0.6)
    noise(700, 200, 0, 0.09, 0.3)
  },
  cannon() {
    noise(1800, 70, 0, 1.1, 0.5) // the two together stay below full volume, so the boom never crackles
    tone('sine', 120, 32, 0, 0.7, 0.4)
  },
  /** Wood breaks, then a bright bell. */
  hit() {
    noise(2600, 300, 0, 0.18, 0.5)
    tone('triangle', 210, 95, 0, 0.2, 0.5)
    ;[784, 1175, 1568].forEach((f, i) => tone('triangle', f, f, 0.06 + i * 0.09, 0.45, 0.25))
  },
  lost() {
    tone('triangle', 392, 370, 0, 0.35)
    tone('triangle', 294, 180, 0.28, 0.7)
  },
  /** A pane of shell sliding into place. */
  piece() {
    noise(3000, 900, 0, 0.12, 0.2)
    ;[659, 988, 1319].forEach((f, i) => tone('sine', f, f, 0.05 + i * 0.11, 0.7, 0.25))
  },
  splash() {
    tone('sine', 600, 90, 0, 0.35)
    tone('triangle', 300, 60, 0.05, 0.3, 0.2)
  },
  /** Filipino is spoken only by a Filipino voice; an English voice would mangle it. */
  say(text: string, lang: 'en' | 'fil') {
    if (typeof speechSynthesis === 'undefined') return
    const u = new SpeechSynthesisUtterance(text)
    if (lang === 'fil') {
      const voice = speechSynthesis.getVoices().find(v => /^(fil|tl)(?![a-z])/i.test(v.lang))
      if (!voice) return
      u.voice = voice
      u.lang = voice.lang.replace('_', '-') // some Android phones write fil_PH
    } else {
      u.lang = 'en-US'
    }
    speechSynthesis.speak(u)
  },
}
