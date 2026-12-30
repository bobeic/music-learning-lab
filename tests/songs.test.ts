import { describe, expect, it } from 'vitest'
import { HOP, type Line, SONG_RATE, judgeSong, lineAdvice, readPitches, resample, songAdvice, toLines, toNotes } from '../src/lib/sing-song.ts'
import { type Reading, midiFreq } from '../src/lib/singback.ts'
import { renderGuide } from '../src/lib/render.ts'
import { HOME, SHIFT, SONGS, builtInChords, builtInLines, countIn } from '../src/lib/songs.ts'

const row = () => builtInLines(SONGS[0], HOME.low)

/** Someone singing these lines: `off` in semitones and `late` in seconds, per line. */
function sing(lines: Line[], off: (line: number, note: number) => number = () => 0, late: (line: number) => number = () => 0): Reading[] {
  return lines.flatMap((l, i) =>
    l.notes.flatMap((n, k) => {
      const out: Reading[] = []
      for (let t = n.start + 0.02; t < n.end - 0.03; t += HOP) out.push({ t: t + 0.2 + late(i), freq: midiFreq(n.midi + off(i, k) + 0.2 * Math.sin(t * 35)) })
      return out
    }),
  )
}

describe('built-in songs', () => {
  it('have as many beats of tune as of chords', () => {
    for (const s of SONGS) {
      const beats = s.lines.join(' ').split(' ').reduce((a, w) => a + Number(w.split(':')[2]), 0)
      const bars = s.chords.length * s.bar + s.pickup
      expect(beats, s.title).toBeLessThanOrEqual(bars)
      expect(beats, s.title).toBeGreaterThan(bars - s.bar)
    }
  })
  it('stay in a singable range in every key', () => {
    for (const s of SONGS)
      for (const h of Object.values(HOME))
        for (const k of [-SHIFT, SHIFT]) {
          const m = builtInLines(s, h + k).flatMap((l) => l.notes.map((n) => n.midi))
          expect(Math.min(...m)).toBeGreaterThanOrEqual(40)
          expect(Math.max(...m)).toBeLessThanOrEqual(77)
        }
  })
  it('start after the count-in, with the chords on the bar', () => {
    const s = SONGS.find((x) => x.id === 'grace')!
    const b = 60 / s.bpm
    expect(builtInLines(s, 50)[0].start).toBeCloseTo(countIn(s) * b)
    expect(builtInChords(s, 50)[0].at).toBeCloseTo(builtInLines(s, 50)[0].notes[1].start)
  })
})

describe('judging a song', () => {
  it('gives full marks for singing it right, in any octave, and measures the delay', () => {
    for (const oct of [-12, 0, 12]) {
      const r = judgeSong(row(), sing(row(), () => oct))
      expect(r.score).toBeGreaterThan(0.97)
      expect(r.offset).toBeCloseTo(0.2, 1)
      expect(r.key).toBe(0)
    }
  })
  it('finds the line that was off, and says which way', () => {
    const r = judgeSong(row(), sing(row(), (l) => (l === 1 ? -0.9 : 0)))
    expect(r.lines.map((l) => l.score > 0.9)).toEqual([true, false, true, true])
    expect(lineAdvice(row()[1], r.lines[1])).toContain('one semitone too low')
  })
  it('names the whole word, not a syllable', () => {
    const r = judgeSong(row(), sing(row(), (l, n) => (l === 1 && n === 0 ? 1 : 0)))
    expect(lineAdvice(row()[1], r.lines[1])).toMatch(/“gently” was .* too high/)
  })
  it('notices a late line without calling it out of tune', () => {
    const r = judgeSong(row(), sing(row(), undefined, (l) => (l === 3 ? 0.25 : 0)))
    expect(r.lines[3].late).toBeCloseTo(0.25, 1)
    expect(r.lines[3].score).toBeGreaterThan(0.9)
    expect(r.lines.slice(0, 3).every((l) => Math.abs(l.late) < 0.1)).toBe(true)
    expect(lineAdvice(row()[3], r.lines[3])).toContain('came in late')
  })
  it('tells singing in another key from singing wrong notes', () => {
    const r = judgeSong(row(), sing(row(), () => -3))
    expect(r.key).toBe(-3)
    expect(r.score).toBeGreaterThan(0.95)
    expect(songAdvice(row(), r)[0]).toContain('3 semitones lower')
  })
  it('keeps the delay from the whole take when one line is practised', () => {
    const l = row().slice(3)
    const r = judgeSong(l, sing(row(), undefined, () => 0.25).filter((x) => x.t > l[0].start), { offset: 0.2, key: 0 })
    expect(r.lines[0].late).toBeCloseTo(0.25, 1)
  })
  it('copes with silence', () => {
    const r = judgeSong(row(), [])
    expect(r.score).toBe(0)
    expect(songAdvice(row(), r)[0]).toContain("couldn't hear")
  })
  it('spots high notes going flat', () => {
    const lines = builtInLines(SONGS[1], 50)
    const r = judgeSong(lines, sing(lines, (l, n) => (lines[l].notes[n].midi >= 57 ? -0.8 : 0)))
    expect(songAdvice(lines, r).join()).toContain('high notes')
  })
})

describe('learning a tune from a recording', () => {
  it('reads back the notes it was given', async () => {
    const lines = row()
    const x = resample(renderGuide(lines, 48000), 48000)
    const notes = toNotes(await readPitches(x))
    // Repeated notes with no gap can join up, so compare the tune with repeats removed.
    const tune = (ms: number[]) => ms.map(Math.round).filter((m, i, a) => m !== a[i - 1])
    expect(tune(notes.map((n) => n.midi))).toEqual(tune(lines.flatMap((l) => l.notes.map((n) => n.midi))))
    expect(notes[0].start).toBeCloseTo(lines[0].start, 1)
  })
  it('keeps vibrato as one note and splits lines at breaths', () => {
    const readings: Reading[] = []
    for (let t = 0; t < 1; t += HOP) readings.push({ t, freq: midiFreq(60 + 0.6 * Math.sin(2 * Math.PI * 5.5 * t)) })
    for (let t = 1; t < 2; t += HOP) readings.push({ t, freq: midiFreq(64) })
    for (let t = 3; t < 4; t += HOP) readings.push({ t, freq: midiFreq(62) })
    const lines = toLines(toNotes(readings))
    expect(lines.map((l) => l.notes.map((n) => Math.round(n.midi)))).toEqual([[60, 64], [62]])
  })
  it('works in 16 kHz', () => expect(resample(new Float32Array(48000), 48000).length).toBe(SONG_RATE))
})
