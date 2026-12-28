import type { ExerciseId, Voice } from './singing.ts'
import { cents, median } from './pitch.ts'

// "Sing it back": the app plays a short pattern, you sing it, and each note is judged on its own.

export interface Exercise {
  name: string
  what: string
  /** Semitones above the starting note, and how many beats each note lasts. */
  notes: [semitone: number, beats: number][]
  /** How far the starting note moves up between rounds. */
  step: number
  rounds: number
}

export const EXERCISES: Record<ExerciseId, Exercise> = {
  one: { name: 'One note', what: 'Hear a note, sing it back.', notes: [[0, 2]], step: 2, rounds: 5 },
  step: { name: 'Step up and back', what: 'Two neighbouring notes: home, up, home.', notes: [[0, 1], [2, 1], [0, 2]], step: 1, rounds: 5 },
  three: { name: 'Three notes', what: 'Three notes up and back down.', notes: [[0, 1], [2, 1], [4, 1], [2, 1], [0, 2]], step: 1, rounds: 5 },
  long: { name: 'Long note', what: 'Hold one note steady for four beats.', notes: [[0, 4]], step: 2, rounds: 5 },
  jump: { name: 'Big jump', what: 'Jump up in two leaps and come back. The top note can be light and soft.', notes: [[0, 1], [7, 1], [12, 1], [7, 1], [0, 2]], step: 1, rounds: 4 },
  five: { name: 'Five notes', what: 'Five notes up and back down.', notes: [[0, 1], [2, 1], [4, 1], [5, 1], [7, 1], [5, 1], [4, 1], [2, 1], [0, 2]], step: 1, rounds: 4 },
  tune: { name: 'A real tune', what: 'The first line of Ode to Joy.', notes: [[4, 1], [4, 1], [5, 1], [7, 1], [7, 1], [5, 1], [4, 1], [2, 1]], step: 1, rounds: 4 },
  chord: { name: 'Notes of a chord', what: 'The three notes of a major chord, up and back.', notes: [[0, 1], [4, 1], [7, 1], [4, 1], [0, 2]], step: 1, rounds: 5 },
}

/** Seconds per beat. */
export const BEAT = 0.8
/** People start a little after they see the cue, and the microphone adds some more delay. */
export const LATE = 0.18
/** In tune for a singer: closer to the right note than to the next one. */
export const HIT_CENTS = 50

/** Default starting notes (MIDI): C3 for lower voices, A3 for higher ones. */
export const START: Record<Voice, number> = { low: 48, high: 57 }
export const START_RANGE: Record<Voice, [number, number]> = { low: [40, 57], high: [50, 61] }

export const midiFreq = (m: number): number => 440 * 2 ** ((m - 69) / 12)

/** Cents away from the target, ignoring octaves: singing it an octave lower is still right. */
export function centsOff(freq: number, midi: number): number {
  const c = cents(freq, midiFreq(midi))
  return c - 1200 * Math.round(c / 1200)
}

export interface Slot {
  midi: number
  start: number
  end: number
}

/** The notes of one round with their times in seconds from the start of the round. */
export function slots(ex: Exercise, startMidi: number, round: number): Slot[] {
  let t = 0
  return ex.notes.map(([semi, beats]) => {
    const start = t
    t += beats * BEAT
    return { midi: startMidi + round * ex.step + semi, start, end: t }
  })
}

export interface Reading {
  t: number
  freq: number
}

export type Verdict = 'good' | 'flat' | 'sharp' | 'missed'
export interface NoteResult {
  verdict: Verdict
  cents: number
}

/**
 * Judge each note from the middle and end of its slot. The start is skipped because everyone
 * slides into a note a little, and the previous one may still be ringing.
 */
export function judge(round: Slot[], readings: Reading[]): NoteResult[] {
  return round.map((s) => {
    const from = s.start + LATE + (s.end - s.start) * 0.3
    const mine = readings.filter((r) => r.t >= from && r.t < s.end + LATE).map((r) => centsOff(r.freq, s.midi))
    if (mine.length < 3) return { verdict: 'missed', cents: 0 }
    const c = median(mine)
    return { verdict: Math.abs(c) <= HIT_CENTS ? 'good' : c < 0 ? 'flat' : 'sharp', cents: Math.round(c) }
  })
}

/** One plain sentence on what to try next, from all the notes of a run. */
export function singAdvice(all: NoteResult[]): string {
  const heard = all.filter((r) => r.verdict !== 'missed')
  if (!heard.length) return "I couldn't hear you. Move closer to the microphone and sing an open \"ah\"."
  if (heard.length < all.length * 0.6) return 'Some notes were too quiet or too short to hear. Hold each note until the next one starts.'
  const good = all.filter((r) => r.verdict === 'good').length
  if (good >= all.length * 0.8) return 'Lovely. Try starting one note higher, or move on to a longer pattern.'
  const flat = all.filter((r) => r.verdict === 'flat').length
  const sharp = all.filter((r) => r.verdict === 'sharp').length
  if (flat > sharp * 2) return 'You are mostly landing a bit low. Listen to the whole pattern before you sing, and think of the note as slightly higher.'
  if (sharp > flat * 2) return 'You are mostly landing a bit high. Sing more quietly and relax: pushing makes notes go up.'
  return 'Slow it down in your head: hum the pattern quietly to yourself before you sing it.'
}

export interface SingScore {
  ex: ExerciseId
  good: number
  total: number
  date: string
  at: string
}
export const percent = (s: SingScore): number => Math.round((100 * s.good) / s.total)
export const singHistory = (all: SingScore[], ex: ExerciseId): SingScore[] => all.filter((s) => s.ex === ex).sort((a, b) => a.at.localeCompare(b.at))
