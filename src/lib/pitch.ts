import { STRINGS } from './course.ts'

const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']

/**
 * Finds the pitch of a sound with the McLeod pitch method (normalised square difference).
 * It compares the signal with a delayed copy of itself; the first strong match is one period.
 * Picking the *first* peak above 90% of the best one avoids octave mistakes, which matter on
 * guitar because the low strings are often quieter than their own second harmonic.
 * Returns -1 for silence or noise. Searches 60–700 Hz, which covers a guitar in standard tuning.
 */
export function detectPitch(x: Float32Array, sampleRate: number, window = 2048): number {
  let rms = 0
  for (const v of x) rms += v * v
  rms = Math.sqrt(rms / x.length)
  if (rms < 0.008) return -1

  const n = Math.min(window, x.length)
  const minT = Math.floor(sampleRate / 700)
  const maxT = Math.min(Math.ceil(sampleRate / 60), n - 2)
  const d = new Float32Array(maxT + 2)
  for (let t = minT - 1; t <= maxT + 1; t++) {
    let acf = 0
    let m = 0
    for (let i = 0; i < n - t; i++) {
      const a = x[i]
      const b = x[i + t]
      acf += a * b
      m += a * a + b * b
    }
    d[t] = m ? (2 * acf) / m : 0
  }

  const peaks: number[] = []
  let max = 0
  for (let t = minT; t <= maxT; t++) {
    if (d[t] > 0 && d[t] > d[t - 1] && d[t] >= d[t + 1]) {
      peaks.push(t)
      if (d[t] > max) max = d[t]
    }
  }
  if (max < 0.75) return -1
  const T = peaks.find((t) => d[t] >= 0.9 * max)!
  // Parabolic interpolation between samples for sub-sample accuracy.
  const a = d[T - 1]
  const b = d[T]
  const c = d[T + 1]
  const den = a - 2 * b + c
  const shift = den ? (a - c) / (2 * den) : 0
  return sampleRate / (T + shift)
}

/** Cents between two frequencies: 100 cents = one semitone (one fret). */
export const cents = (f: number, target: number): number => 1200 * Math.log2(f / target)

/** The nearest note name and octave, e.g. { name: 'A', octave: 2 }. */
export function noteOf(f: number): { name: string; octave: number } {
  const midi = Math.round(69 + 12 * Math.log2(f / 440))
  return { name: NOTES[((midi % 12) + 12) % 12], octave: Math.floor(midi / 12) - 1 }
}

/** Index of the open string closest to f, in cents. */
export function nearestString(f: number): number {
  let best = 0
  let bestDiff = Infinity
  STRINGS.forEach((s, i) => {
    const diff = Math.abs(cents(f, s.freq))
    if (diff < bestDiff) {
      bestDiff = diff
      best = i
    }
  })
  return best
}

/** The middle value of the last few readings, which hides one-off glitches. */
export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  return s[s.length >> 1]
}

/** In tune means within 5 cents: most people can't hear less than that. */
export const IN_TUNE_CENTS = 5

export function advice(c: number, stringName: string): string {
  if (Math.abs(c) <= IN_TUNE_CENTS) return `${stringName} string in tune ✓`
  if (Math.abs(c) > 300) return `Way off. Turn the ${stringName} peg ${c < 0 ? 'up (tighten)' : 'down (loosen)'} a lot.`
  return c < 0 ? `${Math.round(-c)} cents flat: tighten (tune up)` : `${Math.round(c)} cents sharp: loosen (tune down)`
}
