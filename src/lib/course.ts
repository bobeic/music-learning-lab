// The practice path follows JustinGuitar's free Beginner Course, Grade 1 (7 modules).
// Module order and lesson videos come from Justin's own Grade 1 playlist on YouTube:
// https://www.youtube.com/playlist?list=PLlwfspJqZ126JHOY5rTkKCSAp2Ua907-v
// The app links to and plays his videos; the summaries, practice plan and song picks are ours.

export const GRADE1_PLAYLIST = 'https://www.youtube.com/playlist?list=PLlwfspJqZ126JHOY5rTkKCSAp2Ua907-v'
export const JUSTIN_COURSE = 'https://www.justinguitar.com/begin'

/** Frets from the thickest string (low E) to the thinnest (high e). -1 = don't play. */
export interface Chord {
  frets: number[]
  /** Finger per string: 1 index, 2 middle, 3 ring, 0 none. */
  fingers: number[]
}

export const CHORDS: Record<string, Chord> = {
  D: { frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] },
  A: { frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0] },
  E: { frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] },
  Em: { frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0] },
  Am: { frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0] },
  Dm: { frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1] },
  C: { frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0] },
  G: { frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
  // Easy versions of F and Bm, for songs. Not part of Grade 1.
  Fmaj7: { frets: [-1, -1, 3, 2, 1, 0], fingers: [0, 0, 3, 2, 1, 0] },
  Bm7: { frets: [-1, 2, 0, 2, 0, 2], fingers: [0, 1, 0, 2, 0, 3] },
}
export const EXTRA_CHORDS = ['Fmaj7', 'Bm7']

/** Standard tuning, thickest to thinnest. */
export const STRINGS = [
  { name: 'E', octave: 2, freq: 82.41 },
  { name: 'A', octave: 2, freq: 110 },
  { name: 'D', octave: 3, freq: 146.83 },
  { name: 'G', octave: 3, freq: 196 },
  { name: 'B', octave: 3, freq: 246.94 },
  { name: 'E', octave: 4, freq: 329.63 },
]

/**
 * A strumming pattern as a row of slots: D down, U up, - keep the hand moving but miss the strings.
 * `perClick` slots share one metronome click; `accents` are the slots with a louder click.
 */
export interface Pattern {
  name: string
  slots: string
  counts: string[]
  perClick: number
  accents: number[]
}
const EIGHTHS = ['1', '&', '2', '&', '3', '&', '4', '&']
export const PATTERNS = {
  downs: { name: '4 down-strums, one on each beat', slots: 'D-D-D-D-', counts: EIGHTHS, perClick: 2, accents: [0] },
  eighths: { name: '8 down-strums, on the beats and the "ands"', slots: 'DDDDDDDD', counts: EIGHTHS, perClick: 2, accents: [0] },
  downUp: { name: 'D – D U, twice a bar', slots: 'D-DUD-DU', counts: EIGHTHS, perClick: 2, accents: [0] },
  classic: { name: 'D – D U – U D U', slots: 'D-DU-UDU', counts: EIGHTHS, perClick: 2, accents: [0] },
  sixEight: { name: '6/8: D D U D D U', slots: 'DDUDDU', counts: ['1', '2', '3', '4', '5', '6'], perClick: 1, accents: [0, 3] },
} satisfies Record<string, Pattern>
export type PatternId = keyof typeof PATTERNS

export interface Song {
  title: string
  artist: string
  capo: number
  parts: [label: string, chords: string][]
  tip?: string
}

export interface Lesson {
  /** YouTube video id */
  id: string
  title: string
  /** This lesson is a song lesson: shown with the songs. */
  songs?: boolean
}

export interface Module {
  n: number
  title: string
  /** What the module is about, in our words. */
  focus: string
  newChords: string[]
  pattern: PatternId
  bpm: number
  changes: [string, string][]
  lessons: Lesson[]
  /** Toby's own songs that fit by this point. */
  songs: Song[]
}

const L = (id: string, title: string, songs = false): Lesson => ({ id, title, ...(songs ? { songs } : {}) })

export const MODULES: Module[] = [
  {
    n: 1, title: 'Your first chords: D and A', newChords: ['D', 'A'], pattern: 'downs', bpm: 60,
    focus: 'Set up properly (tuning, posture, pick), learn to read a chord box, then D and A. Start the one-minute changes habit and strum down on the beat.',
    changes: [['D', 'A']],
    lessons: [
      L('_QCt3UBTS1Y', 'Grade 1 introduction'), L('X2EmpWr9vUc', 'Tuning your guitar'), L('MlV6WhM9YhE', 'How to hold the guitar'),
      L('VB0vWNqNMbA', 'Avoiding finger pain'), L('LlN2yrFQKzY', 'Reading chord boxes'), L('-04Et5qIoa4', 'Holding a pick'),
      L('j-ljksb6oIY', 'Strumming without a pick'), L('QkrIZBLZEXw', 'The D chord'), L('1X2rW5ATdLQ', 'The A chord'),
      L('Se__aa_k-ms', 'The secret to fast chord changes'), L('mAgc7hr44WM', 'One-minute changes'), L('n45PDizCRLw', 'Your first strumming pattern'),
      L('72MEHvT9JV4', 'Strumming only the right strings'), L('V0Q0buwLvVA', 'More tips for sore fingers'), L('E5do76H_mi0', 'Easy 2-chord songs', true),
      L('uBZsLmmOz9I', 'Module 1 practice routine'), L('IE5HWnrP9Wk', 'Tracking your practice'), L('-SAo7bvQzmA', 'Ready to move on?'),
    ],
    songs: [],
  },
  {
    n: 2, title: 'E chord and steady rhythm', newChords: ['E'], pattern: 'eighths', bpm: 65,
    focus: 'Add E, use anchor fingers to change faster, tap your foot and keep the strum on the beat. Your first single-note riff.',
    changes: [['A', 'E'], ['D', 'E'], ['A', 'D']],
    lessons: [
      L('zfBkJggF9aU', 'Welcome to module 2'), L('9NSoRXC9PJI', 'The E chord'), L('McSfLPmXcLw', 'A, D and E with anchor fingers'),
      L('RPBtKqD6ddQ', 'Foot tapping'), L('c5pipuvb-EM', 'Pick angle and strumming'), L('JRhwvxl46-8', 'Strumming on the beat'),
      L('7VzPzBsm4sU', 'Strumming and changes together'), L('mGv1uwm9ygo', 'Picking notes: a first riff'), L('p5Ln39q8cj4', 'Easy 3-chord songs with A, D, E', true),
      L('gI8iH5Mg7LQ', 'Module 2 practice routine'),
    ],
    songs: [{ title: 'Chasing Cars', artist: 'Snow Patrol', capo: 0, parts: [['Whole song', 'A E D']], tip: 'Slow and steady: perfect for strumming on the beat.' }],
  },
  {
    n: 3, title: 'Minor chords, up-strums and the capo', newChords: ['Em', 'Am'], pattern: 'downUp', bpm: 65,
    focus: 'Your first minor chords (Em, Am), counting the beat out loud, adding up-strums, and what a capo does.',
    changes: [['Em', 'Am'], ['E', 'Am'], ['D', 'Em'], ['A', 'Am']],
    lessons: [
      L('SN6F6ScINuA', 'Welcome to module 3'), L('pbIqk8tTdbw', 'What minor chords are'), L('lqcd3jVysXY', 'The Em chord'),
      L('1Y2veGF9s44', 'The Am chord'), L('C-mt8td1teU', 'Your fretting hand'), L('U1TMGzcbbLE', 'Counting the beats'),
      L('JrIxNphnhrM', 'Up-strums'), L('IXL1bG_ao3c', 'Easy patterns with up-strums'), L('A4mEBSFn-7w', 'All about the capo'),
      L('XxICTF-NIZ8', 'Easy songs with Em and Am', true), L('qckkf38Xk2Y', 'Module 3 practice routine'),
    ],
    songs: [],
  },
  {
    n: 4, title: 'Dm, the metronome and THE strumming pattern', newChords: ['Dm'], pattern: 'classic', bpm: 70,
    focus: 'Stretch your fingers, add Dm, practise with a metronome, and learn the strumming pattern that fits most pop songs. Also how to read TAB.',
    changes: [['Dm', 'Am'], ['Dm', 'A'], ['Em', 'Dm'], ['D', 'Dm']],
    lessons: [
      L('sZd3s_ukR00', 'Welcome to module 4'), L('qYx8r0EtGsE', 'Finger stretches'), L('8mFF8NYVdtI', 'The Dm chord'),
      L('sNa44EmrsDc', 'Using a metronome'), L('6LmQCdt_ZhQ', 'The most common strumming pattern'), L('9xsG7n4Jalo', 'Reading TAB'),
      L('CWL_O9kR_b0', 'Easy songs with Am, Dm and Em', true), L('wZ15h9ryY5E', 'Module 4 practice routine'),
    ],
    songs: [],
  },
  {
    n: 5, title: 'C chord and better strumming', newChords: ['C'], pattern: 'classic', bpm: 75,
    focus: 'Add C, a drill that makes any strumming pattern easier, and a first bit of theory: sharps and flats.',
    changes: [['C', 'Am'], ['C', 'D'], ['C', 'Em'], ['C', 'E']],
    lessons: [
      L('JihqR0p73EY', 'Welcome to module 5'), L('f18EV2dr008', 'The C chord'), L('CjM5fyXoV8w', 'An exercise for any strumming pattern'),
      L('0EbliWAtnw0', 'Levelling up a pattern'), L('Ah-brqdByAY', 'Sharps and flats'), L('0GTuvZmVDUY', 'A songbook for beginners'),
      L('k3PM4Qc0N-s', 'Easy songs with open chords', true), L('7rQGeJwWfe0', 'Module 5 practice routine'),
    ],
    songs: [],
  },
  {
    n: 6, title: 'G chord, 6/8 time and picking', newChords: ['G'], pattern: 'sixEight', bpm: 120,
    focus: 'Add G, alternate picking, what time signatures are, a 6/8 strum, the names of the open strings, and how to stop pausing between chords.',
    changes: [['G', 'C'], ['G', 'D'], ['G', 'Em'], ['G', 'Am']],
    lessons: [
      L('mr34sSxajEo', 'Welcome to module 6'), L('q8SHmo1-dac', 'Alternate picking'), L('i0G69vCTv4s', 'The G chord'),
      L('FDPWwviOYno', 'Time signatures'), L('bKOmcPTHYpA', 'The 6/8 strumming pattern'), L('CF08-EwA-nY', 'Open string names'),
      L('d9YRzCF5A9M', 'Stop stopping between changes'), L('MLlWCygtVEc', 'Songs with the G chord', true), L('yBxyxZx9oiQ', 'Module 6 practice routine'),
    ],
    songs: [
      { title: 'Hair Toss, Arms Crossed', artist: 'Mark Ambor', capo: 4, parts: [['Loop', 'D A Em G']] },
      { title: 'Longer', artist: 'Jamie Miller', capo: 3, parts: [['Loop', 'D A Em G']] },
      { title: 'How to Save a Life', artist: 'The Fray', capo: 3, parts: [['Verse', 'G D Em D'], ['Chorus', 'C D Em G']], tip: 'Chord sheets write D/F#, but a plain D is fine.' },
    ],
  },
  {
    n: 7, title: 'Put it all together', newChords: [], pattern: 'classic', bpm: 80,
    focus: 'Consolidate all 8 chords: air changes, letting strings ring, strumming dynamics, memorising songs, first ear training, and the Grade 1 checklist.',
    changes: [['C', 'G'], ['Am', 'Dm'], ['G', 'D'], ['E', 'Am'], ['C', 'Am']],
    lessons: [
      L('uUN8W6UK6IY', 'Welcome to module 7'), L('lRJ_d3PqPIQ', 'The 8 open chords you know'), L('SNYMRZqopi8', 'Practising common changes'),
      L('9CsY2PRzt94', 'Faster chord changes'), L('p-Rj4svEyrA', 'Letting strings ring between changes'), L('36cR8twdq7Q', 'Fixing bad-sounding strumming'),
      L('mP4knhljqj0', 'Strumming dynamics'), L('Rkke83Gvndk', 'Memorising a song'), L('bqUdZdhHGVI', 'Starting ear training'),
      L('mB54nIZ-CVs', 'Why theory matters'), L('BI3S9xSK8Iw', 'How to pass Grade 1'), L('n-NeP6CTHTc', 'Grade 1 practice routine'),
      L('kLYT2B8gyzQ', 'Play along with songs', true),
    ],
    songs: [
      { title: "Don't Give Up On Me", artist: 'Andy Grammer', capo: 3, parts: [['Loop', 'C G Am Fmaj7']], tip: 'Stretch goal: Fmaj7 is an easy F (see Chords, Extra).' },
      { title: "I Ain't Worried", artist: 'OneRepublic', capo: 3, parts: [['Loop', 'G Em Bm7 D']], tip: 'Stretch goal: Bm7 is an easy Bm (see Chords, Extra).' },
    ],
  },
]

/** Every chord learned up to and including module n. */
export const knownChords = (n: number): string[] => MODULES.slice(0, n).flatMap((m) => m.newChords)

export const pairName = (p: [string, string]): string => `${p[0]} → ${p[1]}`

export const watchUrl = (id: string): string => `https://www.youtube.com/watch?v=${id}&list=PLlwfspJqZ126JHOY5rTkKCSAp2Ua907-v`
export const embedUrl = (id: string): string => `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`

/** Frequencies of the strings that ring in a chord, thickest first. */
export function chordFreqs(name: string): number[] {
  const c = CHORDS[name]
  if (!c) return []
  return c.frets.flatMap((f, i) => (f < 0 ? [] : [STRINGS[i].freq * 2 ** (f / 12)]))
}

/** Free JustinGuitar resources worth using alongside the app. */
export const RESOURCES: { title: string; url: string; what: string }[] = [
  { title: 'Beginner Course on JustinGuitar', url: JUSTIN_COURSE, what: 'The same lessons with written notes. A free account tracks your progress there too.' },
  { title: 'Grade 1 playlist on YouTube', url: GRADE1_PLAYLIST, what: 'Every Grade 1 video in order.' },
  { title: 'JustinGuitar community', url: 'https://community.justinguitar.com/', what: 'Ask questions and post progress videos. Friendly to beginners.' },
  { title: 'Song lessons', url: 'https://www.justinguitar.com/songs', what: 'Hundreds of songs by grade, so you can find ones that use your chords.' },
]
