import { describe, expect, it } from 'vitest'
import { CHORDS, MODULES, PATTERNS, STRINGS, chordFreqs, knownChords, pairName } from '../src/lib/course.ts'
import { advice, cents, detectPitch, foldOctave, median, nearestString, noteOf } from '../src/lib/pitch.ts'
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
    for (const m of MODULES) {
      for (const c of [...m.newChords, ...m.changes.flat(), ...m.songs.flatMap((s) => s.parts.flatMap((p) => p[1].split(' ')))])
        expect(CHORDS[c], c).toBeDefined()
      const p = PATTERNS[m.pattern]
      expect(p.counts).toHaveLength(p.slots.length)
    }
  })
  it('only practises changes between chords already learned', () => {
    for (const m of MODULES) for (const c of m.changes.flat()) expect(knownChords(m.n), `module ${m.n}: ${c}`).toContain(c)
  })
  it('has every Grade 1 lesson once, with a video id', () => {
    const ids = MODULES.flatMap((m) => m.lessons.map((l) => l.id))
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[\w-]{11}$/)
    expect(MODULES).toHaveLength(7)
  })
  it('fingers only where a fret is pressed', () => {
    for (const [name, c] of Object.entries(CHORDS)) c.frets.forEach((f, i) => expect(f > 0, `${name} string ${i}`).toBe(c.fingers[i] > 0))
  })
  it('builds up the chord list week by week', () => {
    expect(knownChords(1)).toEqual(['D', 'A'])
    expect(knownChords(7)).toEqual(['D', 'A', 'E', 'Em', 'Am', 'Dm', 'C', 'G'])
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
  it('reads a fading string with mains hum and hiss, like a phone mic', () => {
    let seed = 1
    const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1
    for (const s of STRINGS) {
      // Weak fundamental, strong overtones, quiet, plus 50 Hz hum and noise.
      const x = tone(s.freq, [0.004, 0.012, 0.006, 0.003]).map((v, i) => v + 0.004 * Math.sin((2 * Math.PI * 50 * i) / SR) + 0.0015 * rand())
      const f = foldOctave(detectPitch(x, SR), STRINGS.map((t) => t.freq))
      expect(Math.abs(cents(f, s.freq)), s.name).toBeLessThan(3)
    }
  })
  it('folds an octave-high reading back to the string', () => {
    const all = STRINGS.map((t) => t.freq)
    expect(foldOctave(164.8, all)).toBeCloseTo(82.4, 1) // low E read an octave up
    expect(foldOctave(220, all)).toBe(110)
    expect(foldOctave(112, all)).toBe(112) // already near a string: leave it
    expect(foldOctave(164.8, [164.8])).toBe(164.8)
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
  const s = (change: string, score: number, module: number, at: string): Score => ({ change, score, module, at, date: at.slice(0, 10) })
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
    expect(notionSummary(all)).toBe('- Module 1: A → D 12, 15 · D → E 9\n- Module 2: G → D 7')
    // Scores saved under the old 4-week course still show up, first.
    const old: Score = { change: 'A → D', score: 5, week: 1, date: '2026-12-20', at: '2026-12-20T10:00:00Z' }
    expect(notionSummary([...all, old]).split('\n')[0]).toBe('- Old course week 1: A → D 5')
  })
  it('uses the local date', () => {
    expect(localDate(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
  })
})
