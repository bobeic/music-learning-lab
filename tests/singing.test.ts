import { describe, expect, it } from 'vitest'
import { detectPitch } from '../src/lib/pitch.ts'
import { COOLDOWN, SING_MODULES, WARMUPS } from '../src/lib/singing.ts'
import { BEAT, EXERCISES, LATE, type NoteResult, type Reading, START, START_RANGE, centsOff, judge, midiFreq, percent, singAdvice, singHistory, slots } from '../src/lib/singback.ts'

describe('singing course', () => {
  it('has 7 modules, each lesson once, with real-looking video ids', () => {
    expect(SING_MODULES.map((m) => m.n)).toEqual([1, 2, 3, 4, 5, 6, 7])
    const ids = SING_MODULES.flatMap((m) => m.lessons.map((l) => l.id))
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of [...ids, ...Object.values(WARMUPS).flat().map((l) => l.id), COOLDOWN.low.id, COOLDOWN.high.id]) expect(id).toMatch(/^[\w-]{11}$/)
  })
  it("repeats one of the module's own videos every day", () => {
    for (const m of SING_MODULES) expect(m.lessons.map((l) => l.id), `module ${m.n}`).toContain(m.daily)
  })
  it('keeps every exercise inside what the pitch detector can hear', () => {
    for (const [name, e] of Object.entries(EXERCISES))
      for (const v of ['low', 'high'] as const) {
        const notes = START_RANGE[v].flatMap((s) => Array.from({ length: e.rounds }, (_, r) => slots(e, s, r)).flat().map((x) => midiFreq(x.midi)))
        expect(Math.min(...notes), `${name} ${v}`).toBeGreaterThan(75)
        expect(Math.max(...notes), `${name} ${v}`).toBeLessThan(690)
      }
  })
})

/** Readings as the app takes them, for someone singing each note `off` cents out. */
function sing(ex: keyof typeof EXERCISES, off: number, octave = 0): { round: ReturnType<typeof slots>; readings: Reading[] } {
  const round = slots(EXERCISES[ex], START.low, 0)
  const readings: Reading[] = []
  for (const s of round) for (let t = s.start; t < s.end; t += 0.045) readings.push({ t: t + LATE, freq: midiFreq(s.midi + octave * 12 + off / 100) })
  return { round, readings }
}
const verdicts = (r: NoteResult[]) => r.map((x) => x.verdict)

describe('sing it back', () => {
  it('lays the notes out one after another', () => {
    const s = slots(EXERCISES.three, 48, 2)
    expect(s.map((x) => x.midi)).toEqual([50, 52, 54, 52, 50])
    expect(s[4].end).toBeCloseTo(6 * BEAT)
  })
  it('accepts notes in tune, in any octave', () => {
    for (const oct of [-1, 0, 1]) {
      const { round, readings } = sing('five', 20, oct)
      expect(new Set(verdicts(judge(round, readings)))).toEqual(new Set(['good']))
    }
  })
  it('tells flat from sharp from silent', () => {
    const flat = sing('three', -80)
    expect(judge(flat.round, flat.readings)[0]).toEqual({ verdict: 'flat', cents: -80 })
    const sharp = sing('three', 80)
    expect(verdicts(judge(sharp.round, sharp.readings))).toContain('sharp')
    expect(verdicts(judge(flat.round, []))).toEqual(Array(5).fill('missed'))
  })
  it('forgives sliding into a note', () => {
    const { round, readings } = sing('one', 0)
    const slid = readings.map((r) => (r.t < LATE + 0.4 ? { ...r, freq: r.freq * 0.85 } : r))
    expect(verdicts(judge(round, slid))).toEqual(['good'])
  })
  it('measures cents to the nearest octave of the target', () => {
    expect(centsOff(220, 57)).toBeCloseTo(0)
    expect(centsOff(440, 57)).toBeCloseTo(0)
    expect(centsOff(220 * 2 ** (-30 / 1200), 69)).toBeCloseTo(-30)
  })
  it('hears a sung vowel with vibrato and breath noise', () => {
    const SR = 48000
    let seed = 3
    const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1
    // "ah" for a low and a high voice: overtones shaped by formants near 700 and 1200 Hz.
    for (const midi of [45, 52, 60, 67, 72]) {
      const f0 = midiFreq(midi)
      const x = new Float32Array(SR)
      let ph = 0
      for (let i = 0; i < SR; i++) {
        ph += (2 * Math.PI * f0 * 2 ** ((40 * Math.sin((2 * Math.PI * 5.5 * i) / SR)) / 1200)) / SR
        let v = 0
        for (let h = 1; h * f0 < 4000; h++) v += ((0.3 + Math.exp(-(((h * f0 - 700) / 200) ** 2)) + 0.6 * Math.exp(-(((h * f0 - 1200) / 250) ** 2))) / h) * Math.sin(h * ph)
        x[i] = 0.05 * v + 0.004 * rand()
      }
      const readings: Reading[] = []
      for (let e = 4096; e < SR; e += 2160) {
        const f = detectPitch(x.subarray(e - 4096, e), SR)
        if (f > 0) readings.push({ t: LATE + e / SR, freq: f })
      }
      expect(judge([{ midi, start: 0, end: 1 }], readings)[0], `midi ${midi}`).toMatchObject({ verdict: 'good' })
    }
  })
  it('gives advice that fits the mistakes', () => {
    const n = (verdict: NoteResult['verdict'], k: number): NoteResult[] => Array(k).fill({ verdict, cents: 0 })
    expect(singAdvice(n('missed', 5))).toContain("couldn't hear")
    expect(singAdvice(n('good', 9))).toContain('Lovely')
    expect(singAdvice([...n('flat', 6), ...n('good', 3)])).toContain('a bit low')
    expect(singAdvice([...n('sharp', 6), ...n('good', 3)])).toContain('a bit high')
  })
  it('keeps history per exercise, oldest first', () => {
    const s = (ex: 'one' | 'five', good: number, at: string) => ({ ex, good, total: 5, at, date: at.slice(0, 10) })
    const h = singHistory([s('one', 5, '2026-12-30T10:00:00Z'), s('one', 2, '2026-12-29T10:00:00Z'), s('five', 1, '2026-12-29T11:00:00Z')], 'one')
    expect(h.map(percent)).toEqual([40, 100])
  })
})
