import type { Line } from './sing-song.ts'
import { pluckSamples } from './synth.ts'
import { midiFreq } from './singback.ts'
import { type BuiltIn, builtInChords, builtInLines, countIn } from './songs.ts'

// Makes the backing and the guide tune of a built-in song as plain sound samples, so built-in
// songs and your own songs are both just "a music track and a voice track" to the rest of the app.

export function renderBacking(s: BuiltIn, home: number, rate: number): Float32Array {
  const lines = builtInLines(s, home)
  const out = new Float32Array(Math.ceil((lines[lines.length - 1].end + 1.5) * rate))
  const barLen = (s.bar * 60) / s.bpm
  for (const { at, notes } of builtInChords(s, home))
    notes.forEach((m, k) => {
      const { data, rate: speed } = pluckSamples(midiFreq(m), rate, barLen + 0.6)
      const from = Math.round((at + k * 0.03) * rate)
      const n = Math.min(Math.floor(data.length / speed) - 1, out.length - from)
      for (let i = 0; i < n; i++) {
        const p = i * speed
        const j = Math.floor(p)
        const fade = Math.min(1, (n - i) / (0.2 * rate))
        out[from + i] += (data[j] + (data[j + 1] - data[j]) * (p - j)) * 0.3 * fade
      }
    })
  for (let i = 0; i < countIn(s); i++) tone(out, rate, i ? 1100 : 1760, (i * 60) / s.bpm, 0.05, 0.3)
  return out
}

/** The tune, as a soft steady hum. */
export function renderGuide(lines: Line[], rate: number): Float32Array {
  const out = new Float32Array(Math.ceil((lines[lines.length - 1].end + 1.5) * rate))
  for (const n of lines.flatMap((l) => l.notes)) tone(out, rate, midiFreq(n.midi), n.start, n.end - n.start - 0.03, 0.3, true)
  return out
}

function tone(out: Float32Array, rate: number, freq: number, at: number, seconds: number, volume: number, soft = false): void {
  const from = Math.round(at * rate)
  const n = Math.round(seconds * rate)
  const edge = Math.min(n / 2, (soft ? 0.03 : 0.005) * rate)
  for (let i = 0; i < n && from + i < out.length; i++) {
    const w = (2 * Math.PI * freq * i) / rate
    const v = soft ? Math.sin(w) - Math.sin(3 * w) / 9 + Math.sin(5 * w) / 25 : Math.sin(w)
    out[from + i] += v * volume * Math.min(1, i / edge, (n - i) / edge)
  }
}
