import { describe, expect, it } from 'vitest'
import { CHORDS, PATTERNS, STRINGS, WEEKS, chordFreqs, knownChords, pairName } from '../src/lib/course.ts'
import { advice, cents, detectPitch, median, nearestString, noteOf } from '../src/lib/pitch.ts'
import { type Score, bestAndLast, historyFor, localDate, notionSummary, pairsWithScores } from '../src/lib/scores.ts'
import { pluckSamples } from '../src/lib/synth.ts'

const SR = 48000

/** A guitar-ish tone: a fundamental plus harmonics. */
function tone(f: number, amps = [0.3, 0.25, 0.2, 0.1], n = 4096): Float32Array {
  const x = new Float32Array(n)
  for (let i = 0; i < n; i++) amps.forEach((a, h) => (x[i] += a * Math.sin((2 * Math.PI * f * (h + 1) * i) / SR)))
  return x
}

describe('course data', () => {
  it('every chord the course uses has a diagram', () => {
    for (const w of WEEKS) {
      for (const c of [...w.chords, ...w.changes.flat(), ...w.songs.flatMap((s) => s.parts.flatMap((p) => p[1].split(' ')))])
        expect(CHORDS[c], c).toBeDefined()
      expect(PATTERNS[w.pattern].slots).toHaveLength(8)
    }
  })
  it('fingers only where a fret is pressed', () => {
    for (const [name, c] of Object.entries(CHORDS)) c.frets.forEach((f, i) => expect(f > 0, `${name} string ${i}`).toBe(c.fingers[i] > 0))
  })
  it('builds up the chord list week by week', () => {
    expect(knownChords(1)).toEqual(['A', 'D', 'E'])
    expect(knownChords(4)).toHaveLength(9)
    expect(pairName(['A', 'D'])).toBe('A → D')
  })
  it('works out the notes of a chord', () => {
    // Em: E2 B2 E3 G3 B3 E4
    expect(chordFreqs('Em').map((f) => noteOf(f).name)).toEqual(['E', 'B', 'E', 'G', 'B', 'E'])
    expect(chordFreqs('D')).toHaveLength(4)
  })
})

describe('pitch detection', () => {
  it('finds each open string within a cent', () => {
    for (const s of STRINGS) expect(Math.abs(cents(detectPitch(tone(s.freq), SR), s.freq))).toBeLessThan(1)
  })
  it('does not jump an octave when the fundamental is weak (low strings)', () => {
    const f = detectPitch(tone(82.41, [0.08, 0.4, 0.2]), SR)
    expect(Math.abs(cents(f, 82.41))).toBeLessThan(1)
  })
  it('hears a slightly flat string as flat', () => {
    const f = detectPitch(tone(110 * 2 ** (-12 / 1200)), SR)
    expect(cents(f, 110)).toBeCloseTo(-12, 0)
  })
  it('ignores silence', () => {
    expect(detectPitch(new Float32Array(4096), SR)).toBe(-1)
  })
  it('picks the nearest string and names notes', () => {
    expect(nearestString(108)).toBe(1)
    expect(nearestString(330)).toBe(5)
    expect(noteOf(440)).toEqual({ name: 'A', octave: 4 })
    expect(median([1, 100, 3, 2, 4])).toBe(3)
  })
  it('gives tuning advice', () => {
    expect(advice(2, 'A')).toContain('in tune')
    expect(advice(-20, 'A')).toContain('tighten')
    expect(advice(20, 'A')).toContain('loosen')
  })
})

describe('plucked-string synth', () => {
  it('plays the reference notes in tune', () => {
    for (const s of STRINGS) {
      const { data, rate } = pluckSamples(s.freq, SR, 1)
      // Resample the way playbackRate does, then measure.
      const x = new Float32Array(4096)
      for (let i = 0; i < x.length; i++) {
        const pos = 8000 + i * rate
        const k = Math.floor(pos)
        x[i] = data[k] * (1 - (pos - k)) + data[k + 1] * (pos - k)
      }
      expect(Math.abs(cents(detectPitch(x, SR), s.freq)), s.name).toBeLessThan(2)
    }
  })
})

describe('scores', () => {
  const s = (change: string, score: number, week: number, at: string): Score => ({ change, score, week, at, date: at.slice(0, 10) })
  const all = [s('A → D', 12, 1, '2026-12-21T10:00:00Z'), s('D → E', 9, 1, '2026-12-21T10:05:00Z'), s('A → D', 15, 1, '2026-12-22T10:00:00Z'), s('G → D', 7, 2, '2026-12-29T10:00:00Z')]
  it('tracks best and last per pair', () => {
    expect(historyFor(all, 'A → D').map((x) => x.score)).toEqual([12, 15])
    expect(bestAndLast(all, 'A → D')).toEqual({ best: 15, last: 15 })
    expect(bestAndLast(all, 'E → A')).toBeNull()
  })
  it('lists this week first, only pairs with scores', () => {
    expect(pairsWithScores(all, ['G → D', 'D → Em'])).toEqual(['G → D', 'A → D', 'D → E'])
  })
  it('writes a summary for the Notion progress log', () => {
    expect(notionSummary(all)).toBe('- Week 1: A → D 12, 15 · D → E 9\n- Week 2: G → D 7')
  })
  it('uses the local date', () => {
    expect(localDate(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
  })
})
