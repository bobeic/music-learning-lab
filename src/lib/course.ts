// The 4-week beginner chord course, copied from Toby's Notion page
// "Guitar: 4-week beginner chord course" (Hobbies > Music). Edit here if the course changes.

export const COURSE_URL = 'https://app.notion.com/p/436cfe2d6cd6813ca79dec304759ac3c'

/** Frets from the thickest string (low E) to the thinnest (high e). -1 = don't play. */
export interface Chord {
  frets: number[]
  /** Finger per string: 1 index, 2 middle, 3 ring, 0 none. */
  fingers: number[]
}

export const CHORDS: Record<string, Chord> = {
  A: { frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0] },
  D: { frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] },
  E: { frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] },
  G: { frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
  Em: { frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0] },
  C: { frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0] },
  Am: { frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0] },
  Fmaj7: { frets: [-1, -1, 3, 2, 1, 0], fingers: [0, 0, 3, 2, 1, 0] },
  Bm7: { frets: [-1, 2, 0, 2, 0, 2], fingers: [0, 1, 0, 2, 0, 3] },
}

/** Standard tuning, thickest to thinnest. */
export const STRINGS = [
  { name: 'E', octave: 2, freq: 82.41 },
  { name: 'A', octave: 2, freq: 110 },
  { name: 'D', octave: 3, freq: 146.83 },
  { name: 'G', octave: 3, freq: 196 },
  { name: 'B', octave: 3, freq: 246.94 },
  { name: 'E', octave: 4, freq: 329.63 },
]

/** 8 slots per bar, one per eighth note: D down, U up, - miss the strings. */
export const PATTERNS = {
  four: { name: '4 slow down-strums per bar', slots: 'D-D-D-D-' },
  eight: { name: '8 down-strums per bar', slots: 'DDDDDDDD' },
  ddu: { name: 'D – D U – U D U', slots: 'D-DU-UDU' },
} as const
export type PatternId = keyof typeof PATTERNS

export interface Song {
  title: string
  artist: string
  capo: number
  parts: [label: string, chords: string][]
  tip?: string
}

export interface Week {
  n: number
  title: string
  sub: string
  chords: string[]
  pattern: PatternId
  bpm: number
  changes: [string, string][]
  songs: Song[]
}

export const WEEKS: Week[] = [
  {
    n: 1, title: 'A, D and E', sub: 'No capo yet', chords: ['A', 'D', 'E'], pattern: 'four', bpm: 60,
    changes: [['A', 'D'], ['D', 'E'], ['E', 'A']],
    songs: [{ title: 'Chasing Cars', artist: 'Snow Patrol', capo: 0, parts: [['Whole song', 'A E D']], tip: 'All down-strums. The beat is slow and steady.' }],
  },
  {
    n: 2, title: 'G and Em', sub: 'Capo time', chords: ['G', 'Em'], pattern: 'eight', bpm: 70,
    changes: [['G', 'D'], ['D', 'Em'], ['Em', 'G'], ['A', 'D']],
    songs: [
      { title: 'Hair Toss, Arms Crossed', artist: 'Mark Ambor', capo: 4, parts: [['Loop', 'D A Em G']] },
      { title: 'Longer', artist: 'Jamie Miller', capo: 3, parts: [['Loop', 'D A Em G']] },
    ],
  },
  {
    n: 3, title: 'C and Am, plus a real strum', sub: 'D – D U – U D U fits most pop songs', chords: ['C', 'Am'], pattern: 'ddu', bpm: 70,
    changes: [['G', 'C'], ['C', 'D'], ['Am', 'C'], ['Em', 'C']],
    songs: [{ title: 'How to Save a Life', artist: 'The Fray', capo: 3, parts: [['Verse', 'G D Em D'], ['Chorus', 'C D Em G']], tip: 'Chord sheets write D/F#, but a plain D is fine.' }],
  },
  {
    n: 4, title: 'The cheat chords', sub: 'Easy Fmaj7 and Bm7 instead of barre chords', chords: ['Fmaj7', 'Bm7'], pattern: 'ddu', bpm: 80,
    changes: [['C', 'Fmaj7'], ['Am', 'Fmaj7'], ['G', 'Bm7'], ['Bm7', 'D']],
    songs: [
      { title: "Don't Give Up On Me", artist: 'Andy Grammer', capo: 3, parts: [['Loop', 'C G Am Fmaj7']] },
      { title: "I Ain't Worried", artist: 'OneRepublic', capo: 3, parts: [['Loop', 'G Em Bm7 D']], tip: 'Try the D – D U – U D U pattern a little faster.' },
    ],
  },
]

/** Every chord learned up to and including week n. */
export const knownChords = (n: number): string[] => WEEKS.slice(0, n).flatMap((w) => w.chords)

export const pairName = (p: [string, string]): string => `${p[0]} → ${p[1]}`

/** Frequencies of the strings that ring in a chord, thickest first. */
export function chordFreqs(name: string): number[] {
  const c = CHORDS[name]
  if (!c) return []
  return c.frets.flatMap((f, i) => (f < 0 ? [] : [STRINGS[i].freq * 2 ** (f / 12)]))
}
