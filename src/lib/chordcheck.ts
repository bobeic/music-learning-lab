import { CHORDS } from './course.ts'
import { median } from './pitch.ts'
import { SONG_RATE } from './sing-song.ts'

// Chord check: which chord does a strum sound like, and does each string ring the right note?

export const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const OPEN = [40, 45, 50, 55, 59, 64]

/** MIDI note each string should play, null for strings you skip. */
export const chordNotes = (name: string, capo = 0): (number | null)[] => CHORDS[name].frets.map((f, i) => (f < 0 ? null : OPEN[i] + f + capo))

/** In-place FFT, for lengths that are a power of two. */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(ang * k)
      const s = Math.sin(ang * k)
      for (let i = k; i < n; i += len) {
        const j = i + len / 2
        const xr = re[j] * c - im[j] * s
        const xi = re[j] * s + im[j] * c
        re[j] = re[i] - xr
        im[j] = im[i] - xi
        re[i] += xr
        im[i] += xi
      }
    }
  }
}

const N = 16384
/** Lowest and highest note bins: E2 up to about 2 kHz, so the first overtones count too. */
const LO = 38
const HI = 95

/**
 * How strongly each semitone sounds in a stretch of 16 kHz audio, loudest = 1.
 * Only real peaks of the spectrum count, so the hiss and thump of a strum mostly drop out.
 */
export function semitones(x: Float32Array): Float32Array {
  const re = new Float32Array(N)
  const im = new Float32Array(N)
  const n = Math.min(x.length, N)
  for (let i = 0; i < n; i++) re[i] = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n))
  fft(re, im)
  const mag = new Float32Array(N / 2)
  for (let i = 0; i < N / 2; i++) mag[i] = Math.hypot(re[i], im[i])
  const out = new Float32Array(HI + 1)
  let max = 0
  for (let i = 2; i < N / 2 - 1; i++) {
    if (mag[i] < mag[i - 1] || mag[i] <= mag[i + 1]) continue
    const m = 69 + 12 * Math.log2((i * SONG_RATE) / N / 440)
    const k = Math.round(m)
    if (k < LO || k > HI) continue
    out[k] = Math.max(out[k], mag[i])
    max = Math.max(max, mag[i])
  }
  if (max) for (let k = 0; k <= HI; k++) out[k] /= max
  return out
}

/** Strength of the 12 note names. The square root keeps one loud string from hiding the others. */
export function chroma(s: Float32Array): number[] {
  const c = Array<number>(12).fill(0)
  for (let k = LO; k <= HI; k++) c[k % 12] += Math.sqrt(s[k]) * (k > 76 ? 0.5 : 1)
  const len = Math.hypot(...c) || 1
  return c.map((v) => v / len)
}

/** What the 12 names should look like for these notes, overtones included. */
function template(notes: number[]): number[] {
  const c = Array<number>(12).fill(0)
  // Overtone h of a string sounds these many semitones above it.
  const over = [0, 12, 19, 24, 28, 31]
  for (const n of notes) over.forEach((o, h) => (c[(n + o) % 12] += 0.6 ** h))
  const len = Math.hypot(...c)
  return c.map((v) => v / len)
}

/** Every chord name with its match, best first. */
export function rankChords(c: number[], names: string[], capo = 0): { name: string; match: number }[] {
  return names
    .map((name) => {
      const t = template(chordNotes(name, capo).filter((n) => n != null))
      return { name, match: t.reduce((s, v, i) => s + v * c[i], 0) }
    })
    .sort((a, b) => b.match - a.match)
}

export interface Slip {
  /** 0 = thickest string. */
  string: number
  kind: 'open' | 'high' | 'low'
  /** How much better this explains the sound than the chord played right. */
  gain: number
}

/** One finger wrong: the string left open, or pressed one fret too high or too low. Best guess first. */
export function slips(c: number[], name: string, capo = 0): Slip[] {
  const right = chordNotes(name, capo)
  const score = (notes: (number | null)[]) => template(notes.filter((n) => n != null)).reduce((s, v, i) => s + v * c[i], 0)
  const base = score(right)
  const out: Slip[] = []
  CHORDS[name].frets.forEach((f, i) => {
    if (f <= 0) return
    const tries: [Slip['kind'], number][] = [['open', -f], ['high', 1]]
    if (f > 1) tries.push(['low', -1])
    for (const [kind, by] of tries) {
      const notes = [...right]
      notes[i] = right[i]! + by
      out.push({ string: i, kind, gain: score(notes) - base })
    }
  })
  return out.sort((a, b) => b.gain - a.gain)
}

const STRING_NAMES = ['low E', 'A', 'D', 'G', 'B', 'high E']
export const stringName = (i: number): string => `${STRING_NAMES[i]} string`
const FINGERS = ['', 'index', 'middle', 'ring', 'little']
const finger = (chord: string, i: number) => FINGERS[CHORDS[chord].fingers[i]] || 'finger'

/** A single wrong finger is only worth mentioning when it explains the sound this much better. */
export const SLIP_GAIN = 0.06

export interface StrumResult {
  ok: boolean
  /** The chord it sounds most like. */
  heard: string
  /** Right chord with one finger out of place. */
  slip?: boolean
  text: string
}

/** Judge one strum, from about 0.4 s of 16 kHz sound that starts just after the pick hits. */
export function judgeStrum(x: Float32Array, target: string, capo = 0): StrumResult {
  const c = chroma(semitones(x))
  const ranked = rankChords(c, Object.keys(CHORDS), capo)
  const me = ranked.find((r) => r.name === target)!
  const slip = slips(c, target, capo)[0]
  if (ranked[0].match < 0.7) return { ok: false, heard: '', text: "I couldn't make out a chord. Let all the strings ring, close to the microphone." }
  // One wrong finger can turn a chord into another one, so say that first if it fits as well.
  if (slip && slip.gain > SLIP_GAIN && me.match + slip.gain >= ranked[0].match - 0.01) {
    const f = CHORDS[target].frets[slip.string]
    const what =
      slip.kind === 'open' ? `is ringing open: press your ${finger(target, slip.string)} finger down on fret ${f}` : `sounds one fret too ${slip.kind}: your ${finger(target, slip.string)} finger goes on fret ${f}`
    return { ok: false, slip: true, heard: ranked[0].name, text: `Close. It sounds like the ${stringName(slip.string)} ${what}. Check it string by string to be sure.` }
  }
  if (ranked[0].name !== target && ranked[0].match > me.match + 0.015) return { ok: false, heard: ranked[0].name, text: `That sounded more like ${ranked[0].name} than ${target}.` }
  return { ok: true, heard: target, text: `That's ${target}.` }
}

export interface StringResult {
  ok: boolean
  text: string
}

/** Judge one string plucked alone. `freqs` are pitch readings from while it rang. */
export function judgeString(freqs: number[], chord: string, string: number, capo = 0): StringResult {
  const want = chordNotes(chord, capo)[string]
  if (want == null) return { ok: true, text: 'Not played in this chord.' }
  const f = CHORDS[chord].frets[string]
  const fix = f > 0 ? `Press your ${finger(chord, string)} finger closer to the fret wire, and check no other finger touches the string.` : 'It should ring open: check no finger is leaning on it.'
  if (freqs.length < 4) return { ok: false, text: `Dull or buzzing. ${fix}` }
  const midi = 69 + 12 * Math.log2(median(freqs) / 440)
  // Fading low strings can read an octave high; no wrong fret is a whole octave away.
  const off = midi - want - 12 * Math.round((midi - want) / 12)
  if (Math.abs(off) <= 0.45) return Math.abs(off) > 0.25 ? { ok: true, text: `Right note, but a bit ${off < 0 ? 'low' : 'high'}. Check your tuning${f > 0 && off > 0 ? ', or press a little less hard' : ''}.` } : { ok: true, text: 'Rings clearly.' }
  if (f > 0 && Math.abs(midi - (want - f)) <= 0.45) return { ok: false, text: `Ringing open. Your ${finger(chord, string)} finger should press fret ${f}.` }
  const other = OPEN.findIndex((_, i) => i !== string && chordNotes(chord, capo)[i] != null && Math.abs(midi - chordNotes(chord, capo)[i]!) <= 0.45)
  if (other >= 0) return { ok: false, text: `That sounded like the ${stringName(other)}. Try the ${stringName(string)} again.` }
  const frets = Math.round(off)
  if (f > 0 && Math.abs(frets) <= 2) return { ok: false, text: `${Math.abs(frets)} fret${Math.abs(frets) > 1 ? 's' : ''} too ${frets > 0 ? 'high' : 'low'}. It should be fret ${f}.` }
  return { ok: false, text: `I heard ${NAMES[((Math.round(midi) % 12) + 12) % 12]} instead of ${NAMES[want % 12]}. ${f > 0 ? `It should be fret ${f}.` : 'It should ring open. Check your tuning too.'}` }
}

/* ---------- finding strums in a recording ---------- */

const STEP = SONG_RATE / 100

/**
 * Times (seconds) where a strum or pluck starts in 16 kHz audio: the sound jumps to well above
 * what it was just before. Strings of one strum land within about 50 ms and count as one.
 */
export function onsets(x: Float32Array, minGap = 0.18): number[] {
  const n = Math.floor(x.length / STEP)
  const level = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let s = 0
    // Differences instead of raw samples: a pick attack is bright, a ringing string is not.
    for (let j = i * STEP + 1; j < (i + 1) * STEP; j++) s += (x[j] - x[j - 1]) ** 2
    level[i] = Math.sqrt(s / STEP)
  }
  const sorted = Float32Array.from(level).sort()
  const quiet = sorted[Math.floor(n * 0.1)] ?? 0
  const loud = sorted[Math.floor(n * 0.98)] ?? 0
  const floor = Math.max(0.0008, quiet * 3, loud * 0.12)
  const out: number[] = []
  for (let i = 1; i < n; i++) {
    if (level[i] < floor) continue
    let before = 0
    for (let j = Math.max(0, i - 6); j < i - 1; j++) before = Math.max(before, level[j])
    if (level[i] > before * 1.8 && (!out.length || i / 100 - out[out.length - 1] >= minGap)) out.push(i / 100)
  }
  return out
}

/** The part of a strum to judge: after the pick noise, before the next strum. */
export function strumSound(x: Float32Array, at: number, next = Infinity): Float32Array {
  const from = at + 0.07
  return x.subarray(Math.round(from * SONG_RATE), Math.round(Math.min(from + 0.4, next - 0.02) * SONG_RATE))
}

export interface ChangeResult {
  chord: string
  verdict: 'good' | 'slow' | 'wrong' | 'missed'
  /** Seconds after the beat when the right chord first sounded. */
  after: number | null
  heard: string
}

/** Judge timed chord changes. `bars` say when each chord should start, in seconds. */
export function judgeChanges(x: Float32Array, bars: { chord: string; at: number }[], bar: number, beat: number, capo = 0): ChangeResult[] {
  const hits = onsets(x)
  return bars.map(({ chord, at }) => {
    const mine = hits.map((t, i) => ({ t, next: hits[i + 1] })).filter((h) => h.t >= at - beat * 0.35 && h.t < at + bar - beat * 0.35)
    if (!mine.length) return { chord, verdict: 'missed', after: null, heard: '' }
    let heard = ''
    for (const h of mine) {
      const s = strumSound(x, h.t, h.next)
      if (s.length < 0.15 * SONG_RATE) continue
      const r = judgeStrum(s, chord, capo)
      if (r.ok) {
        const after = Math.round((h.t - at) * 100) / 100
        return { chord, verdict: after <= beat * 0.5 ? 'good' : 'slow', after, heard: chord }
      }
      heard ||= r.heard
    }
    return { chord, verdict: 'wrong', after: null, heard: heard === chord ? '' : heard }
  })
}

export function changeAdvice(rs: ChangeResult[]): string {
  const by = (v: ChangeResult['verdict']) => rs.filter((r) => r.verdict === v)
  if (by('missed').length > rs.length * 0.6) return "I couldn't hear much. Put the phone closer to the guitar, and strum at least once at the start of every bar."
  const good = by('good').length
  if (good === rs.length) return 'Every change right and on time. Try it 5 bpm faster.'
  // Which chord goes wrong most?
  const names = [...new Set(rs.map((r) => r.chord))]
  const worst = (test: (r: ChangeResult) => boolean) => names.map((n) => ({ n, share: rs.filter((r) => r.chord === n && test(r)).length / rs.filter((r) => r.chord === n).length })).sort((a, b) => b.share - a.share)[0].n
  if (by('slow').length >= Math.max(by('wrong').length, 1)) return `The changes to ${worst((r) => r.verdict === 'slow')} are arriving late. Slow down by 10 bpm, and move to the next chord on the last beat, even if the old one stops ringing.`
  return `${worst((r) => r.verdict !== 'good')} is the one that goes wrong most. Do a few slow strums of it above, then check it string by string.`
}
