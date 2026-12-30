import { type Line } from './sing-song.ts'
import type { Voice } from './singing.ts'

// Songs built into the app. All are traditional and out of copyright (this repo is public), with
// the tune written down as notes, so the app knows exactly what you should be singing.
// Commercial songs never go here: they are added in the app and stay on the device.

export interface BuiltIn {
  id: string
  title: string
  by: string
  about: string
  bpm: number
  /** Beats per bar, and beats before the first full bar. */
  bar: number
  pickup: number
  /** One chord per bar, as semitones of the root above the home note. All are major. */
  chords: number[]
  /** Each line: "word:semitones above home:beats". A word ending in "-" joins the next one. */
  lines: string[]
}

export const SONGS: BuiltIn[] = [
  {
    id: 'row', title: 'Row, Row, Row Your Boat', by: 'Traditional', about: 'Short, with one big jump up at “merrily”. A good first one.',
    bpm: 168, bar: 6, pickup: 0, chords: [0, 0, 0, 0, 0, 0, 7, 0],
    lines: [
      'Row,:0:3 row,:0:3 row:0:2 your:2:1 boat:4:3',
      'gent-:4:2 ly:2:1 down:4:2 the:5:1 stream.:7:6',
      'Mer-:12:1 ri-:12:1 ly,:12:1 mer-:7:1 ri-:7:1 ly,:7:1 mer-:4:1 ri-:4:1 ly,:4:1 mer-:0:1 ri-:0:1 ly,:0:1',
      'life:7:2 is:5:1 but:4:2 a:2:1 dream.:0:6',
    ],
  },
  {
    id: 'twinkle', title: 'Twinkle, Twinkle, Little Star', by: 'Traditional', about: 'Slow, even notes. Good for checking each one lands.',
    bpm: 92, bar: 2, pickup: 0, chords: [0, 0, 5, 0, 5, 0, 7, 0, 0, 5, 0, 7, 0, 5, 0, 7, 0, 0, 5, 0, 5, 0, 7, 0],
    lines: [
      'Twin-:0:1 kle,:0:1 twin-:7:1 kle,:7:1 lit-:9:1 tle:9:1 star,:7:2',
      'how:5:1 I:5:1 won-:4:1 der:4:1 what:2:1 you:2:1 are.:0:2',
      'Up:7:1 a-:7:1 bove:5:1 the:5:1 world:4:1 so:4:1 high,:2:2',
      'like:7:1 a:7:1 dia-:5:1 mond:5:1 in:4:1 the:4:1 sky.:2:2',
      'Twin-:0:1 kle,:0:1 twin-:7:1 kle,:7:1 lit-:9:1 tle:9:1 star,:7:2',
      'how:5:1 I:5:1 won-:4:1 der:4:1 what:2:1 you:2:1 are.:0:2',
    ],
  },
  {
    id: 'grace', title: 'Amazing Grace', by: 'Traditional', about: 'Long held notes: good for breath and for keeping a note steady.',
    bpm: 84, bar: 3, pickup: 1, chords: [0, 0, 5, 0, 0, 0, 7, 7, 0, 0, 5, 0, 0, 7, 0, 0],
    lines: [
      'A-:-5:1 maz-:0:2 ing:4:1 grace,:4:2 how:2:1 sweet:0:2 the:-3:1 sound,:-5:2',
      'that:-5:1 saved:0:2 a:4:1 wretch:4:2 like:2:1 me.:7:5',
      'I:4:1 once:7:2 was:4:1 lost,:4:2 but:2:1 now:0:2 am:-3:1 found,:-5:2',
      'was:-5:1 blind,:0:2 but:4:1 now:4:2 I:2:1 see.:0:5',
    ],
  },
  {
    id: 'auld', title: 'Auld Lang Syne', by: 'Traditional, words by Robert Burns', about: 'The New Year one. Quicker notes and a wide range.',
    bpm: 88, bar: 4, pickup: 1, chords: [0, 7, 0, 5, 0, 7, 5, 0],
    lines: [
      'Should:-5:1 auld:0:1.5 ac-:0:0.5 quain-:0:1 tance:4:1 be:2:1.5 for-:0:0.5 got,:2:1',
      'and:4:1 ne-:0:1.5 ver:0:0.5 brought:4:1 to:7:1 mind?:9:3',
      'Should:9:1 auld:7:1.5 ac-:4:0.5 quain-:4:1 tance:0:1 be:2:1.5 for-:0:0.5 got,:2:1',
      'and:4:1 days:0:1.5 of:-3:0.5 auld:-3:1 lang:-5:1 syne?:0:3',
    ],
  },
]

/** Home note (MIDI) for each voice before you move it: puts every song in an easy range. */
export const HOME: Record<Voice, number> = { low: 50, high: 60 }
export const SHIFT = 5

const beat = (s: BuiltIn) => 60 / s.bpm
/** One bar of clicks before the singing starts (two for very short bars). */
export const countIn = (s: BuiltIn): number => (s.bar < 3 ? 4 : s.bar === 6 ? 6 : s.bar)

/** The lines with real times, starting after the count-in. */
export function builtInLines(s: BuiltIn, home: number): Line[] {
  let t = countIn(s) * beat(s)
  return s.lines.map((l) => {
    const words: string[] = []
    const notes = l.split(' ').map((w) => {
      const [word, semi, beats] = w.split(':')
      words.push(word)
      const start = t
      t += Number(beats) * beat(s)
      return { midi: home + Number(semi), start, end: t }
    })
    return { notes, words, start: notes[0].start, end: notes[notes.length - 1].end }
  })
}

/** When each chord of the backing starts and which notes it has. */
export function builtInChords(s: BuiltIn, home: number): { at: number; notes: number[] }[] {
  const t0 = (countIn(s) + s.pickup) * beat(s)
  return s.chords.map((c, i) => {
    let root = home + c
    while (root > home + 4) root -= 12
    return { at: t0 + i * s.bar * beat(s), notes: [root, root + 4, root + 7, root + 12] }
  })
}
