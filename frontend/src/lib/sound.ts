// Short sounds for right and wrong answers, made by the browser itself, so there are no files to load.

const KEY = 'sounds'
let audio: AudioContext | null = null
let on = true
try {
  on = localStorage.getItem(KEY) !== 'off'
} catch {
  // Some private windows don't allow storage. Then the choice lasts until the page closes.
}

export const soundsOn = () => on

export function setSounds(next: boolean) {
  on = next
  try {
    localStorage.setItem(KEY, next ? 'on' : 'off')
  } catch {
    // See above.
  }
}

/** One soft note. Times are in seconds from now. */
function note(context: AudioContext, pitch: number, start: number, length: number, shape: OscillatorType, loudness: number) {
  const from = context.currentTime + start
  const tone = context.createOscillator()
  const volume = context.createGain()
  tone.type = shape
  tone.frequency.value = pitch
  // Fading in and out avoids clicks.
  volume.gain.setValueAtTime(0.0001, from)
  volume.gain.exponentialRampToValueAtTime(loudness, from + 0.015)
  volume.gain.exponentialRampToValueAtTime(0.0001, from + length)
  tone.connect(volume).connect(context.destination)
  tone.start(from)
  tone.stop(from + length)
}

/** Call it straight from a tap or key press: browsers block sound that nobody asked for. */
export function playAnswer(right: boolean) {
  if (!on) return
  try {
    audio ??= new AudioContext()
    // Phones stop it when the app goes to the background.
    if (audio.state !== 'running') void audio.resume().catch(() => {})
    if (right) {
      note(audio, 659, 0, 0.14, 'sine', 0.16)
      note(audio, 988, 0.08, 0.22, 'sine', 0.16)
    } else {
      // Low and soft: a mistake is part of learning.
      note(audio, 233, 0, 0.16, 'triangle', 0.16)
      note(audio, 185, 0.1, 0.24, 'triangle', 0.16)
    }
  } catch {
    // Without sound the game works just as well.
  }
}
