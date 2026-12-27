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

function tone(type: OscillatorType, from: number, to: number, startIn: number, seconds: number, volume = 0.3) {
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

export const sound = {
  /** Call inside a tap: phones stay silent until then. */
  unlock() {
    if (typeof AudioContext === 'undefined') return
    audio ??= new AudioContext()
    void audio.resume()
  },
  horn() {
    void audio?.resume()
    tone('sawtooth', 220, 210, 0, 0.6, 0.4)
    tone('sawtooth', 277, 265, 0, 0.6, 0.3)
  },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, i * 0.12, 0.3))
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
      const voice = speechSynthesis.getVoices().find(v => /^(fil|tl)\b/i.test(v.lang))
      if (!voice) return
      u.voice = voice
      u.lang = voice.lang
    } else {
      u.lang = 'en-US'
    }
    speechSynthesis.speak(u)
  },
}
