import type { Reading, Slot } from './singback.ts'
import { centsOff } from './singback.ts'
import { detectPitch, median } from './pitch.ts'

// "Sing a song": compare a whole recording of you with the tune, note by note and line by line.
// The tune is a list of notes with times. For the built-in songs we wrote it down; for your own
// songs it is read from a recording of just the singer's voice.

export interface Line {
  notes: Slot[]
  start: number
  end: number
  /** The words, one string per note, when we have them. */
  words?: string[]
}

/** Seconds between pitch readings of a recording. */
export const HOP = 0.02

/** Fit the sound to 16 kHz: the pitch detector is about ten times faster there and just as exact. */
export const SONG_RATE = 16000
export function resample(x: Float32Array, from: number, to = SONG_RATE): Float32Array {
  if (from === to) return x
  const step = from / to
  const out = new Float32Array(Math.floor(x.length / step))
  // Average each stretch of input: a simple low-pass, enough because the detector filters again.
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * step)
    const b = Math.max(a + 1, Math.floor((i + 1) * step))
    let s = 0
    for (let j = a; j < b; j++) s += x[j]
    out[i] = s / (b - a)
  }
  return out
}

/** Samples looked at for one reading: 64 ms, a compromise between low notes and quick ones. */
const WIN = 1024

/**
 * Pitch readings of a 16 kHz recording, timed at the middle of what was listened to.
 * Anything much quieter than the loud parts is skipped: breaths, and leftovers of the band in a
 * voice-only track. `onProgress` lets the page redraw during a long song.
 */
export async function readPitches(x: Float32Array, onProgress?: (part: number) => Promise<void> | void): Promise<Reading[]> {
  const hop = Math.round(HOP * SONG_RATE)
  const frames = Math.max(0, Math.floor((x.length - WIN) / hop) + 1)
  const level = new Float32Array(frames)
  for (let i = 0; i < frames; i++) {
    let s = 0
    for (let j = i * hop; j < i * hop + WIN; j++) s += x[j] * x[j]
    level[i] = Math.sqrt(s / WIN)
  }
  const loud = Float32Array.from(level).sort()[Math.floor(frames * 0.95)] ?? 0
  const gate = Math.max(0.001, loud * 0.06)
  const out: Reading[] = []
  for (let i = 0; i < frames; i++) {
    if (onProgress && i % 250 === 0) await onProgress(i / frames)
    if (level[i] < gate) continue
    const freq = detectPitch(x.subarray(i * hop, i * hop + WIN), SONG_RATE)
    if (freq > 0) out.push({ t: (i * hop + WIN / 2) / SONG_RATE, freq })
  }
  return out
}

const midiOf = (f: number) => 69 + 12 * Math.log2(f / 440)

/**
 * Turn a singer's pitch readings into notes. A note is a stretch that stays close to one pitch;
 * vibrato and small slides stay inside it. Very short bits are slides between notes, not notes.
 */
export function toNotes(readings: Reading[], minLen = 0.12): Slot[] {
  // A median of five readings removes single wrong octaves.
  const pts = readings.map((r, i) => {
    const near = readings.slice(Math.max(0, i - 2), i + 3).filter((q) => Math.abs(q.t - r.t) < 0.06)
    return { t: r.t, m: midiOf(median(near.map((q) => q.freq))) }
  })
  const notes: Slot[] = []
  let cur: { t: number; m: number }[] = []
  let away: { t: number; m: number }[] = []
  const flush = () => {
    if (cur.length) {
      const start = cur[0].t - HOP / 2
      const end = cur[cur.length - 1].t + HOP / 2
      if (end - start >= minLen) notes.push({ midi: median(cur.map((p) => p.m)), start, end })
    }
    cur = []
  }
  for (const p of pts) {
    const last = away[away.length - 1] ?? cur[cur.length - 1]
    if (last && p.t - last.t > 0.09) {
      flush()
      away = []
    }
    if (!cur.length) {
      cur = [p]
      continue
    }
    const centre = median(cur.slice(-25).map((q) => q.m))
    if (Math.abs(p.m - centre) <= 0.7) {
      // Back on the note: a short trip away was vibrato or a wobble.
      cur.push(...away, p)
      away = []
    } else {
      away.push(p)
      // Away for 80 ms: that is a new note.
      if (p.t - away[0].t >= 0.08) {
        const next = away
        away = []
        flush()
        cur = next.filter((q) => Math.abs(q.m - p.m) <= 0.7)
      }
    }
  }
  flush()
  return snap(dropStrays(notes))
}

/** Hiss and leftover instruments show up as notes far away from everything the singer does. */
function dropStrays(notes: Slot[]): Slot[] {
  if (!notes.length) return notes
  const mid = median(notes.map((n) => n.midi))
  return notes.filter((n) => Math.abs(n.midi - mid) <= 17)
}

/**
 * Move notes to the exact semitone. Songs aren't always tuned to standard pitch, so first find
 * how far this one sits from it, by averaging the leftovers as angles on a circle.
 */
function snap(notes: Slot[]): Slot[] {
  let x = 0
  let y = 0
  let w = 0
  for (const n of notes) {
    const len = n.end - n.start
    x += len * Math.cos(2 * Math.PI * n.midi)
    y += len * Math.sin(2 * Math.PI * n.midi)
    w += len
  }
  // No common tuning (someone singing without music): leave the notes as they were sung.
  if (!w || Math.hypot(x, y) / w < 0.4) return notes
  const tuning = Math.atan2(y, x) / (2 * Math.PI)
  return notes.map((n) => ({ ...n, midi: Math.round(n.midi - tuning) + tuning }))
}

/** Group notes into sung lines: a breath-sized gap starts a new line, and lines stay a singable length. */
export function toLines(notes: Slot[], gap = 0.45, maxLen = 9): Line[] {
  const groups: Slot[][] = []
  for (const n of notes) {
    const g = groups[groups.length - 1]
    if (g && n.start - g[g.length - 1].end < gap) g.push(n)
    else groups.push([n])
  }
  const split = (g: Slot[]): Slot[][] => {
    if (g[g.length - 1].end - g[0].start <= maxLen || g.length < 4) return [g]
    // Too long to practise in one go: cut at the widest gap away from the edges.
    let at = Math.floor(g.length / 2)
    let best = -1
    for (let i = 2; i < g.length - 1; i++) {
      const middle = 1 - Math.abs(i / g.length - 0.5)
      const score = (g[i].start - g[i - 1].end + 0.02) * middle
      if (score > best) [best, at] = [score, i]
    }
    return [...split(g.slice(0, at)), ...split(g.slice(at))]
  }
  return groups
    .filter((g) => g.reduce((s, n) => s + n.end - n.start, 0) >= 0.3)
    .flatMap(split)
    .map((g) => ({ notes: g, start: g[0].start, end: g[g.length - 1].end }))
}

export type NoteVerdict = 'good' | 'flat' | 'sharp' | 'missed'
export interface SungNote {
  verdict: NoteVerdict
  /** How far off, in cents (100 = one semitone). Minus is low. */
  cents: number
  /** Long notes only: how far the pitch moved from the first half to the last part. */
  sag: number | null
}
export interface LineResult {
  notes: SungNote[]
  /** Share of the line's singing time that was in tune, 0 to 1. */
  score: number
  heard: number
  /** Seconds later (+) or earlier (-) than the rest of your singing. */
  late: number
}
export interface SongResult {
  lines: LineResult[]
  score: number
  heard: number
  /** The delay taken off everything: headphones, microphone, and how late you usually come in. */
  offset: number
  /** Semitones to your own key, when you sang the tune right but higher or lower. Else 0. */
  key: number
}

/** In tune: within this many cents. Half a semitone is the edge of the next note. */
export const IN_TUNE = 50

type Track = (Reading | undefined)[]
const at = (r: Track, t: number) => r[Math.round(t / HOP)]
const track = (readings: Reading[]): Track => {
  const out: Track = []
  for (const r of readings) out[Math.round(r.t / HOP)] = r
  return out
}

/** How well the singing fits these notes if it is `lag` seconds late. */
function fit(voice: Track, notes: Slot[], lag: number, key: number): number {
  let s = 0
  let n = 0
  for (const note of notes)
    for (let t = note.start; t < note.end; t += HOP) {
      n++
      const r = at(voice, t + lag)
      if (r) s += 0.3 + Math.max(0, 1 - Math.abs(centsOff(r.freq, note.midi + key)) / 150)
    }
  return n ? s / n : 0
}

/** The delay with the best fit. A flat top gives its middle, and `prefer` wins near-ties. */
function bestLag(voice: Track, notes: Slot[], from: number, to: number, key: number, prefer = 0, slack = 0.01): { lag: number; fit: number } {
  const tries: { lag: number; fit: number }[] = []
  for (let l = from; l <= to + 1e-9; l += HOP) tries.push({ lag: l, fit: fit(voice, notes, l, key) })
  const top = Math.max(...tries.map((x) => x.fit))
  const near = tries.filter((x) => x.fit >= top - slack)
  if (near.some((x) => Math.abs(x.lag - prefer) < HOP / 2)) return { lag: prefer, fit: top }
  return { lag: near[near.length >> 1].lag, fit: top }
}

function judgeNote(voice: Track, n: Slot, lag: number, key: number): SungNote {
  const len = n.end - n.start
  // Skip the slide into the note and the run out of it.
  const from = n.start + Math.min(0.12, len * 0.25)
  const to = n.end - Math.min(0.06, len * 0.15)
  const mine: { t: number; c: number }[] = []
  for (let t = from; t < to; t += HOP) {
    const r = at(voice, t + lag)
    if (r) mine.push({ t, c: centsOff(r.freq, n.midi + key) })
  }
  if (mine.length < Math.max(2, ((to - from) / HOP) * 0.35)) return { verdict: 'missed', cents: 0, sag: null }
  const c = median(mine.map((x) => x.c))
  let sag: number | null = null
  if (len >= 0.8) {
    const mid = n.start + len / 2
    const first = mine.filter((x) => x.t < mid).map((x) => x.c)
    const last = mine.filter((x) => x.t > n.start + len * 0.7).map((x) => x.c)
    if (first.length > 5 && last.length > 5) sag = Math.round(median(last) - median(first))
  }
  return { verdict: Math.abs(c) <= IN_TUNE ? 'good' : c < 0 ? 'flat' : 'sharp', cents: Math.round(c), sag }
}

const weigh = (n: Slot) => Math.min(1, n.end - n.start)

/**
 * Judge a recording against the lines that were sung. Times are seconds from the start of the song.
 * When you practise one line again, pass the delay and key `known` from the whole take: one line
 * alone can't tell "late" from "slow headphones".
 */
export function judgeSong(lines: Line[], readings: Reading[], known?: { offset: number; key: number }): SongResult {
  if (!readings.length || !lines.length) return { lines: lines.map((l) => ({ notes: l.notes.map(() => ({ verdict: 'missed' as const, cents: 0, sag: null })), score: 0, heard: 0, late: 0 })), score: 0, heard: 0, offset: 0, key: 0 }
  const voice = track(readings)
  const notes = lines.flatMap((l) => l.notes)
  const keyFit = (key: number) => ({ key, ...bestLag(voice, notes, -0.1, 0.7, key) })
  let best = known ? { key: known.key, lag: known.offset, fit: 1 } : keyFit(0)
  // Singing it all in another key is not the same mistake as singing wrong notes, so look for that,
  // but only believe it if it explains far more of the singing.
  for (let k = -6; k <= 5; k++) {
    if (!k || known) continue
    const f = keyFit(k)
    if (f.fit > best.fit + (best.key === 0 ? 0.3 : 0)) best = f
  }
  const { key } = best
  // Lines can be early or late on their own, so each gets its own delay. "Normal" is the middle one:
  // a single long line that was late can't make all the others look early.
  const typical = median(lines.map((l) => bestLag(voice, l.notes, best.lag - 0.4, best.lag + 0.4, key, best.lag, 0.06).lag))
  const lag = lines.length > 2 && !known ? typical : best.lag
  const results = lines.map((l): LineResult => {
    // Only move a line if that clearly fits better, then judge its pitch at the moved time, so
    // being late isn't also marked as out of tune.
    const own = bestLag(voice, l.notes, lag - 0.4, lag + 0.4, key, lag, 0.06)
    const res = l.notes.map((n) => judgeNote(voice, n, own.lag, key))
    const total = l.notes.reduce((s, n) => s + weigh(n), 0)
    const sum = (f: (n: SungNote) => boolean) => l.notes.reduce((s, n, i) => s + (f(res[i]) ? weigh(n) : 0), 0) / total
    return { notes: res, score: sum((r) => r.verdict === 'good'), heard: sum((r) => r.verdict !== 'missed'), late: Math.round((own.lag - lag) * 100) / 100 }
  })
  const total = lines.reduce((s, l) => s + l.notes.reduce((a, n) => a + weigh(n), 0), 0)
  const avg = (f: (r: LineResult) => number) => (total ? lines.reduce((s, l, i) => s + f(results[i]) * l.notes.reduce((a, n) => a + weigh(n), 0), 0) / total : 0)
  return { lines: results, score: avg((r) => r.score), heard: avg((r) => r.heard), offset: lag, key }
}

/** Late or early enough to mention. */
export const LATE_BY = 0.14

const howFar = (c: number) => {
  const s = Math.abs(c) / 100
  return s < 0.8 ? 'a bit' : s < 1.5 ? 'about one semitone' : `about ${Math.round(s)} semitones`
}

/** The full word that syllable `i` belongs to: "gent-" and "ly" are both "gently". */
function wholeWord(words: string[], i: number): string {
  let a = i
  let b = i
  while (a > 0 && words[a - 1].endsWith('-')) a--
  while (words[b].endsWith('-') && b < words.length - 1) b++
  return words.slice(a, b + 1).join('').replace(/[^\p{L}']/gu, '')
}

/** What happened in one line, in plain words. */
export function lineAdvice(line: Line, r: LineResult): string {
  if (r.heard < 0.35) return "I couldn't hear much of this line."
  const off = r.notes.map((n, i) => ({ ...n, i, len: line.notes[i].end - line.notes[i].start })).filter((n) => n.verdict === 'flat' || n.verdict === 'sharp')
  const out: string[] = []
  const top = Math.max(...line.notes.map((n) => n.midi))
  if (!off.length) out.push(r.score > 0.85 ? 'In tune.' : 'What I heard was in tune, but some notes were missing or cut short.')
  else {
    const flat = off.filter((n) => n.verdict === 'flat')
    const sharp = off.filter((n) => n.verdict === 'sharp')
    const main = flat.length >= sharp.length ? flat : sharp
    const dir = main === flat ? 'low' : 'high'
    const amount = median(main.map((n) => n.cents))
    if (off.length >= 3 && main.length >= r.notes.length * 0.6) out.push(`Most of the line was ${howFar(amount)} too ${dir}.`)
    else {
      const worst = [...off].sort((a, b) => Math.abs(b.cents) * b.len - Math.abs(a.cents) * a.len)[0]
      const word = line.words && wholeWord(line.words, worst.i)
      const which = word ? `“${word}”` : line.notes[worst.i].midi >= top - 0.5 ? 'The highest note' : `Note ${worst.i + 1} of ${r.notes.length}`
      out.push(`${which} was ${howFar(worst.cents)} too ${worst.verdict === 'flat' ? 'low' : 'high'}${off.length > 1 ? `, and ${off.length - 1} more ${off.length === 2 ? 'was' : 'were'} off` : ''}.`)
    }
  }
  if (r.late >= LATE_BY) out.push('You came in late.')
  if (r.late <= -LATE_BY) out.push('You came in early.')
  return out.join(' ')
}

/** The one or two things most worth working on, from the whole take. */
export function songAdvice(lines: Line[], r: SongResult): string[] {
  if (r.heard < 0.25) return ["I couldn't hear enough singing. Hold the phone closer, and play the music through headphones."]
  const out: string[] = []
  if (r.key) out.push(`You sang it ${Math.abs(r.key)} semitone${Math.abs(r.key) > 1 ? 's' : ''} ${r.key < 0 ? 'lower' : 'higher'} than the music, so I judged the tune in your key. Listen for your first note before you start.`)
  const all = lines.flatMap((l, i) => l.notes.map((n, j) => ({ midi: n.midi, ...r.lines[i].notes[j] }))).filter((n) => n.verdict !== 'missed')
  const share = (xs: typeof all, v: NoteVerdict) => (xs.length ? xs.filter((x) => x.verdict === v).length / xs.length : 0)
  const sorted = all.map((n) => n.midi).sort((a, b) => a - b)
  const hiFrom = sorted[Math.floor(sorted.length * 0.75)]
  const high = all.filter((n) => n.midi >= hiFrom)
  const rest = all.filter((n) => n.midi < hiFrom)
  const bad = (xs: typeof all) => share(xs, 'flat') + share(xs, 'sharp')
  if (high.length >= 4 && rest.length >= 4 && bad(high) > bad(rest) + 0.2)
    out.push(share(high, 'flat') >= share(high, 'sharp') ? 'The high notes are your weak spot: they come out low. Take a breath before them and sing them lighter, not louder.' : 'The high notes are your weak spot: they come out too high, which usually means pushing. Sing them more quietly.')
  else if (share(all, 'flat') > 0.2 && share(all, 'flat') > share(all, 'sharp') * 2) out.push('You tend to land a bit low. Hum the line first, and think of each note as slightly higher.')
  else if (share(all, 'sharp') > 0.2 && share(all, 'sharp') > share(all, 'flat') * 2) out.push('You tend to land a bit high. Relax and sing more quietly: pushing makes notes go up.')
  else if (bad(all) > 0.35) out.push('Notes are off in both directions, so the tune itself isn’t settled yet. Listen to one line, hum it, then sing it.')
  const sags = all.flatMap((n) => (n.sag == null ? [] : [n.sag]))
  if (sags.length >= 3 && median(sags) <= -25) out.push('Your long notes sink towards the end. That is usually running out of air: breathe in before the line, and let the air out slowly.')
  const late = r.lines.filter((l) => l.late >= LATE_BY).length
  const early = r.lines.filter((l) => l.late <= -LATE_BY).length
  if (late + early >= Math.max(2, lines.length * 0.25)) out.push(`Your timing moves around: ${late} line${late === 1 ? '' : 's'} late, ${early} early. Tap your foot while you sing.`)
  if (r.heard < 0.7) out.push('Quite a few notes were missing or too quiet to hear. Hold each one for its full length.')
  if (!out.length) {
    const weak = r.lines.flatMap((l, i) => (l.score < 0.6 ? [i + 1] : []))
    if (r.score > 0.85) out.push('Really solid. Try a harder song, or sing this one without the guide tune.')
    else if (weak.length && weak.length <= Math.max(3, lines.length / 3)) out.push(`Most of it is good. Line${weak.length > 1 ? 's' : ''} ${weak.join(', ').replace(/, (\d+)$/, ' and $1')} pull${weak.length > 1 ? '' : 's'} the score down, so practise just ${weak.length > 1 ? 'those' : 'that one'}.`)
    else out.push('No single big problem. Practise the lines with the lowest scores, one at a time.')
  }
  return out.slice(0, 3)
}

