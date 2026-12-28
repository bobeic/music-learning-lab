import { STRINGS } from './course.ts'

const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']

/**
 * Finds the pitch of a sound with the McLeod pitch method (normalised square difference).
 * It compares the signal with a delayed copy of itself; the first strong match is one period.
 *
 * Tuned on real acoustic guitar recordings, not just test tones:
 * - Filters first: a high-pass at 70 Hz removes mains hum and rumble, a low-pass at 1 kHz
 *   removes hiss and the high overtones that confuse the match.
 * - Only takes the top of each "hill" of the match curve (key maxima), then the first hill
 *   that is at least 90% as good as the best one.
 * - No loudness gate to speak of: a fading string is still worth reading. Noise is rejected
 *   by how clean the match is (clarity) instead.
 * Returns -1 for silence or noise. Searches 70–700 Hz, which covers a guitar in standard tuning.
 */
export function detectPitch(input: Float32Array, sampleRate: number): number {
  const n = Math.min(4096, input.length)
  const off = input.length - n
  const x = new Float32Array(n)
  let mean = 0
  for (let i = 0; i < n; i++) mean += input[off + i]
  mean /= n
  let rms = 0
  for (let i = 0; i < n; i++) {
    const v = input[off + i] - mean
    x[i] = v
    rms += v * v
  }
  if (Math.sqrt(rms / n) < 0.0003) return -1
  biquad(x, sampleRate, 'highpass', 70)
  biquad(x, sampleRate, 'highpass', 70)
  biquad(x, sampleRate, 'lowpass', 1000)

  const minT = Math.floor(sampleRate / 700)
  const maxT = Math.min(Math.ceil(sampleRate / 70), Math.floor(n / 2))
  const d = new Float32Array(maxT + 2)
  for (let t = 0; t <= maxT + 1; t++) {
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

  // Key maxima: the highest point of each positive hill, after the curve first dips below zero.
  const peaks: number[] = []
  let max = 0
  let t = 1
  while (t <= maxT && d[t] > 0) t++
  let top = -1
  for (; t <= maxT; t++) {
    if (d[t] > 0) {
      if (top < 0 || d[t] > d[top]) top = t
    } else if (top >= 0) {
      peaks.push(top)
      max = Math.max(max, d[top])
      top = -1
    }
  }
  if (max < 0.6) return -1 // not clear enough: noise, or two strings at once
  const T = peaks.find((p) => p >= minT && d[p] >= 0.9 * max)
  if (T === undefined) return -1
  // Parabolic interpolation between samples for sub-sample accuracy.
  const a = d[T - 1]
  const b = d[T]
  const c = d[T + 1]
  const den = a - 2 * b + c
  const shift = den ? (a - c) / (2 * den) : 0
  return sampleRate / (T + shift)
}

/** A standard 2nd-order filter (RBJ cookbook), applied in place. */
function biquad(x: Float32Array, sampleRate: number, type: 'lowpass' | 'highpass', freq: number): void {
  const w = (2 * Math.PI * freq) / sampleRate
  const cw = Math.cos(w)
  const alpha = Math.sin(w) / Math.SQRT2
  const [b0, b1, b2] = type === 'lowpass' ? [(1 - cw) / 2, 1 - cw, (1 - cw) / 2] : [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2]
  const a0 = 1 + alpha
  const a1 = -2 * cw
  const a2 = 1 - alpha
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < x.length; i++) {
    const v = x[i]
    const y = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
    x2 = x1
    x1 = v
    y2 = y1
    y1 = y
    x[i] = y
  }
}

/**
 * As a plucked string fades, its lowest note fades faster than its overtone an octave up,
 * so any pitch detector sometimes reads a low string an octave high. None of the open
 * strings is an octave above another, so if half (or double) the reading is much closer to
 * the string we're tuning (or to any string), use that instead.
 */
export function foldOctave(f: number, targets: number[]): number {
  const dist = (g: number) => Math.min(...targets.map((t) => Math.abs(cents(g, t))))
  const here = dist(f)
  if (here <= 100) return f
  for (const g of [f / 2, f * 2]) if (dist(g) <= 100 && dist(g) < here) return g
  return f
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
