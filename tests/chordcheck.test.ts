import { describe, expect, it } from 'vitest'
import { changeAdvice, chordNotes, judgeChanges, judgeString, judgeStrum, onsets } from '../src/lib/chordcheck.ts'
import { CHORDS } from '../src/lib/course.ts'
import { SONG_RATE } from '../src/lib/sing-song.ts'
import { midiFreq } from '../src/lib/singback.ts'
import { pluckSamples } from '../src/lib/synth.ts'

let seed = 5
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)

/** Add a strum to `out`, strings 15 ms apart. */
function strum(out: Float32Array, notes: (number | null)[], at: number, seconds: number): void {
  let k = 0
  for (const m of notes) {
    if (m == null) continue
    const { data, rate } = pluckSamples(midiFreq(m), SONG_RATE, seconds * 1.2, rand)
    const from = Math.round((at + k++ * 0.015) * SONG_RATE)
    for (let i = 0; i < seconds * SONG_RATE && from + i < out.length; i++) {
      const p = i * rate
      const j = Math.floor(p)
      out[from + i] += (data[j] + (data[j + 1] - data[j]) * (p - j)) * 0.2
    }
  }
}
const one = (notes: (number | null)[]) => {
  const x = new Float32Array(SONG_RATE)
  strum(x, notes, 0, 1)
  return x.subarray(0.08 * SONG_RATE, 0.48 * SONG_RATE)
}
const names = Object.keys(CHORDS)

describe('chord check', () => {
  it('accepts every chord in the app played right, with or without a capo', () => {
    for (const c of names) for (const capo of [0, 3]) expect(judgeStrum(one(chordNotes(c, capo)), c, capo).ok, `${c} capo ${capo}`).toBe(true)
  })
  it('never accepts a different chord', () => {
    for (const c of names) for (const d of names) if (c !== d) expect(judgeStrum(one(chordNotes(c)), d).ok, `${c} played for ${d}`).toBe(false)
  })
  it('spots a string left open', () => {
    const notes = chordNotes('D')
    notes[4] = 59
    const r = judgeStrum(one(notes), 'D')
    expect(r).toMatchObject({ ok: false, slip: true })
    expect(r.text).toContain('B string is ringing open')
  })
})

describe('string by string', () => {
  const f = (m: number) => Array(8).fill(midiFreq(m))
  it('passes the right note, and an octave misread', () => {
    expect(judgeString(f(62), 'D', 4).ok).toBe(true)
    expect(judgeString(f(52), 'E', 0).ok).toBe(true)
  })
  it('says what to fix', () => {
    expect(judgeString(f(59), 'D', 4).text).toContain('Ringing open')
    expect(judgeString(f(61), 'D', 4).text).toContain('1 fret too low')
    expect(judgeString(f(66), 'D', 4).text).toContain('high E string')
    expect(judgeString([], 'D', 4).text).toContain('Dull or buzzing')
    expect(judgeString(f(62.3), 'D', 4).text).toContain('tuning')
  })
})

describe('timed changes', () => {
  it('marks on time, late, wrong and missing bars', () => {
    const x = new Float32Array(18 * SONG_RATE).map(() => (rand() - 0.5) * 0.002)
    const bars = ['D', 'A', 'D', 'A'].map((chord, i) => ({ chord, at: 1 + i * 4 }))
    for (let q = 0; q < 4; q++) {
      strum(x, chordNotes('D'), 1 + q, 0.97)
      strum(x, chordNotes(q < 2 ? 'D' : 'A'), 5 + q, 0.97) // two beats late
      strum(x, chordNotes('Em'), 9 + q, 0.97)
    }
    expect(onsets(x)).toHaveLength(12)
    const r = judgeChanges(x, bars, 4, 1)
    expect(r.map((b) => b.verdict)).toEqual(['good', 'slow', 'wrong', 'missed'])
    expect(r[1].after).toBeCloseTo(2, 1)
    expect(r[2].heard).toBe('Em')
  })
  it('gives advice about the right chord', () => {
    const b = (chord: string, verdict: 'good' | 'slow' | 'wrong') => ({ chord, verdict, after: 0, heard: '' })
    expect(changeAdvice([b('D', 'good'), b('A', 'slow'), b('D', 'good'), b('A', 'slow')])).toContain('changes to A')
    expect(changeAdvice([b('D', 'good'), b('A', 'good')])).toContain('5 bpm faster')
  })
})
