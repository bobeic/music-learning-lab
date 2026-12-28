import { chordFreqs } from '../lib/course.ts'
import { pluckSamples } from '../lib/synth.ts'

// Browsers only allow sound after a tap, so the AudioContext is made on first use.
let ctx: AudioContext | null = null
const cache = new Map<string, { buffer: AudioBuffer; rate: number }>()

export function audio(): AudioContext {
  if (!ctx) ctx = new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

export function pluck(freq: number, when?: number, volume = 0.45, seconds = 2.6): void {
  const a = audio()
  const t = when ?? a.currentTime + 0.02
  const key = `${freq.toFixed(2)}:${seconds}`
  let entry = cache.get(key)
  if (!entry) {
    const { data, rate } = pluckSamples(freq, a.sampleRate, seconds)
    const buffer = a.createBuffer(1, data.length, a.sampleRate)
    buffer.getChannelData(0).set(data)
    entry = { buffer, rate }
    cache.set(key, entry)
  }
  const src = a.createBufferSource()
  const gain = a.createGain()
  src.buffer = entry.buffer
  src.playbackRate.value = entry.rate
  gain.gain.setValueAtTime(volume, t)
  gain.gain.setTargetAtTime(0, t + seconds - 0.4, 0.12)
  src.connect(gain).connect(a.destination)
  src.start(t)
  src.stop(t + seconds)
}

/** Strum a chord from the thickest string down, 35 ms apart, like a real down-strum. */
export function strum(name: string): void {
  const t = audio().currentTime + 0.02
  chordFreqs(name).forEach((f, i) => pluck(f, t + i * 0.035, 0.32))
}

/** A short click. Returns the oscillator so a scheduled click can be cancelled. */
export function blip(when: number, high: boolean, seconds = 0.05): OscillatorNode {
  const a = audio()
  const o = a.createOscillator()
  const g = a.createGain()
  o.frequency.value = high ? 1760 : 1100
  g.gain.setValueAtTime(0.0001, when)
  g.gain.exponentialRampToValueAtTime(0.4, when + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, when + seconds)
  o.connect(g).connect(a.destination)
  o.start(when)
  o.stop(when + seconds + 0.02)
  return o
}

/** A soft, steady note to sing back. Returns the oscillator so it can be cancelled. */
export function hum(freq: number, when: number, seconds: number): OscillatorNode {
  const a = audio()
  const o = a.createOscillator()
  const g = a.createGain()
  o.type = 'triangle' // a few soft overtones: easier to hear on a phone speaker than a pure tone
  o.frequency.value = freq
  g.gain.setValueAtTime(0, when)
  g.gain.linearRampToValueAtTime(0.4, when + 0.04)
  g.gain.setValueAtTime(0.4, when + seconds - 0.1)
  g.gain.linearRampToValueAtTime(0, when + seconds - 0.02)
  o.connect(g).connect(a.destination)
  o.start(when)
  o.stop(when + seconds)
  return o
}
