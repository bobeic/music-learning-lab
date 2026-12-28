import type { Lesson } from './course.ts'

// The singing course. No free singing course has one teacher, a fixed order and full beginner
// coverage the way JustinGuitar does for guitar, so the order here is ours. Its backbone is
// 30 Day Singer's six-part "How To Sing" series (one part per module, 1 to 6), with a few videos
// from other teachers where they explain or drill the topic better. Module 7 is Justin's own
// lessons on singing with a guitar. The app plays and links the videos; it copies nothing.

export type Voice = 'low' | 'high'

export interface SingLesson extends Lesson {
  by: Teacher
  mins: number
}

export type Teacher = '30 Day Singer' | 'Ramsey Voice Studio' | 'Singeo' | "Dr Dan's Voice Essentials" | 'New York Vocal Coaching' | 'JustinGuitar' | 'Jacobs Vocal Academy'

export type ExerciseId = 'one' | 'step' | 'long' | 'three' | 'jump' | 'five' | 'tune' | 'chord'

export interface SingSong {
  title: string
  artist: string
  tip: string
}

export interface SingModule {
  n: number
  title: string
  focus: string
  lessons: SingLesson[]
  /** The sing-along video to repeat every day in this module. */
  daily: string
  exercise: ExerciseId
  songTask: string
  songs: SingSong[]
  /** Ready for the next module when... */
  ready: string
}

const L = (id: string, title: string, by: Teacher, mins: number): SingLesson => ({ id, title, by, mins })

export const SING_MODULES: SingModule[] = [
  {
    n: 1, title: 'Find your voice, match a note', exercise: 'one', daily: 'jog-nfLldRI',
    focus: 'Your first two lessons, what your comfortable range is, and the most basic skill in singing: hearing a note and singing it back.',
    lessons: [
      L('0Sxs_-MXKFo', 'Day 1: your first lesson', '30 Day Singer', 8),
      L('jog-nfLldRI', 'Your first singing lesson (sing along)', 'Ramsey Voice Studio', 11),
      L('-PExRMSit_I', 'How to sing, part 1: matching a note', '30 Day Singer', 6),
      L('GnGIJ1md444', 'Find your singing range', "Dr Dan's Voice Essentials", 11),
    ],
    songTask: 'Sing something you know by heart, like Happy Birthday, starting on a low, easy note. Record it on your phone and keep the recording: you will compare it later.',
    songs: [],
    ready: 'You can sing back single notes and get most of them in tune.',
  },
  {
    n: 2, title: 'Sing in tune', exercise: 'three', daily: 'sW0kDEtH53I',
    focus: 'Go from single notes to short runs of notes. Speaking on a note first makes singing it much easier.',
    lessons: [
      L('QCacgX2b4Cs', 'How to sing, part 2: speaking on a note', '30 Day Singer', 7),
      L('sW0kDEtH53I', 'Fix your pitch in 10 minutes (sing along)', 'Singeo', 10),
      L('LF6Zl-Uu-Ls', 'Ear training for singers (sing along)', 'Singeo', 9),
      L('N-p34_2nPB4', 'Stop singing flat', '30 Day Singer', 3),
    ],
    songTask: 'Pick one slow song and hum the tune along with the recording. Then hum it without the recording, one line at a time.',
    songs: [
      { title: 'Chasing Cars', artist: 'Snow Patrol', tip: 'Slow, and you already strum it in guitar module 2.' },
      { title: 'Real Tired - Acoustic', artist: 'Laila Mach', tip: 'Quiet and stripped back, so the tune is easy to hear.' },
    ],
    ready: 'You can sing three notes up and back down without sliding off.',
  },
  {
    n: 3, title: 'Breath and an easy sound', exercise: 'long', daily: '0cMSTt3oY7E',
    focus: 'Low, relaxed breaths, and steady air while you sing. Lip trills and singing through a straw take the pressure off your throat.',
    lessons: [
      L('Ubk05SojvbQ', 'How to sing, part 3: breath and sound together', '30 Day Singer', 7),
      L('mDQoMyPmg9s', 'The 4 ways people breathe', 'New York Vocal Coaching', 5),
      L('0wzbyyl1d-I', 'Trouble with lip trills?', '30 Day Singer', 3),
      L('0cMSTt3oY7E', 'Easy straw warm-up (sing along)', '30 Day Singer', 8),
    ],
    songTask: 'Mark where you will breathe in your song, then sing each line on one breath. Lip-trill the line first if it feels hard.',
    songs: [
      { title: 'Longer', artist: 'Jamie Miller', tip: 'A ballad with long lines: good for planning breaths.' },
      { title: 'Not Supposed To Know Each Other (Sad Version)', artist: 'Taylor Edwards', tip: 'Slow and acoustic.' },
    ],
    ready: 'You can hold a note steady for four beats without it sagging at the end.',
  },
  {
    n: 4, title: 'Chest voice and head voice', exercise: 'jump', daily: '2oXBcrc9Bvk',
    focus: 'Your voice has a lower, speaking-like part (chest voice) and a lighter, higher part (head voice, or falsetto). Find both, then move between them. A crack in the middle is normal.',
    lessons: [
      L('sc8UWXwEGuQ', 'Use your chest voice', '30 Day Singer', 8),
      L('0VXJKymas0Q', 'Easy head voice exercises (sing along)', '30 Day Singer', 8),
      L('MkqQ2SyHhgE', 'How to sing, part 4: falsetto', '30 Day Singer', 6),
      L('2oXBcrc9Bvk', 'From chest voice up to head voice (sing along)', '30 Day Singer', 8),
    ],
    songTask: 'Find the highest line in your song. Try it loud and speaking-like, then light and soft, and choose the one that feels easier.',
    songs: [
      { title: 'Forever and Ever and Always', artist: 'Ryan Mack', tip: 'Gentle and acoustic.' },
      { title: 'jar of hearts', artist: 'Christina Perri', tip: 'Quiet verse, bigger chorus: listen for where the voice changes.' },
    ],
    ready: 'You can sing low in one voice, high in the other, and tell which is which.',
  },
  {
    n: 5, title: 'Higher and lower, without straining', exercise: 'five', daily: '1q2ogjcP1l8',
    focus: 'Stretch a little in both directions and start blending the two voices (mixed voice). If your throat squeezes, go quieter or lower.',
    lessons: [
      L('37gYT7-ObxQ', 'How to sing, part 5: higher and lower', '30 Day Singer', 11),
      L('1q2ogjcP1l8', 'Mixed voice for beginners (sing along)', '30 Day Singer', 7),
      L('fZ-B0SHJwmo', 'Vowels, a singer\'s best friend', 'Ramsey Voice Studio', 9),
      L('euX4KS85pjw', 'Sing without straining: 10 exercises', 'Ramsey Voice Studio', 24),
    ],
    songTask: 'Sing your song in a few different keys (use the capo, or just start higher or lower) and keep the one where nothing strains.',
    songs: [
      { title: 'How to Save a Life', artist: 'The Fray', tip: 'The chorus sits higher than the verse. Lower the key if it strains.' },
      { title: 'made for you', artist: 'Jessica Baio', tip: 'Mid-tempo pop. Start softly.' },
    ],
    ready: 'You can sing five notes up and down without your throat tightening.',
  },
  {
    n: 6, title: 'Sing a whole song', exercise: 'tune', daily: 'pJwQd1nAeTw',
    focus: 'Put it together: learn a song step by step, shape the lines, and make it sound like you.',
    lessons: [
      L('6SY1CZS6S0Y', 'How to sing any song in 3 steps', 'Ramsey Voice Studio', 13),
      L('UWwopW5YuX0', 'Phrasing: shaping a line', "Dr Dan's Voice Essentials", 6),
      L('pJwQd1nAeTw', 'Practice with 3 easy songs (sing along)', '30 Day Singer', 10),
      L('Y-JHCxY65b8', 'How to sing, part 6: style', '30 Day Singer', 4),
    ],
    songTask: 'Sing one song from start to finish and record it. Listen back once, pick one line to fix, and record again. Compare it with your module 1 recording.',
    songs: [
      { title: 'Hair Toss, Arms Crossed', artist: 'Mark Ambor', tip: 'The same four chords all the way through, and it is in guitar module 6.' },
      { title: 'On Purpose (For My Future Daughter)', artist: 'Bellah Mae', tip: 'Acoustic and wordy: good for phrasing.' },
    ],
    ready: 'You have a recording of one whole song you are happy to play to someone.',
  },
  {
    n: 7, title: 'Sing while you play guitar', exercise: 'chord', daily: 'twvc8RvgaNg',
    focus: 'Justin\'s lessons on joining the two. Start this once a song\'s chord changes feel automatic (around guitar module 4), even if you skip ahead to it.',
    lessons: [
      L('Y3c0wbdBjZI', 'Learning to sing for guitarists: first steps', 'JustinGuitar', 8),
      L('RLYJW6B53wc', '10 steps to singing and playing', 'JustinGuitar', 24),
      L('twvc8RvgaNg', 'Singing in tune while you play', 'JustinGuitar', 17),
      L('Ky8uOOfI2tY', 'Use a capo to fit a song to your voice', 'JustinGuitar', 7),
      L('k4w3tvNrvuA', 'How not to suck at singing', 'JustinGuitar', 45),
    ],
    songTask: 'Strum one down-strum per chord and speak the words in time. Then sing them. Only then bring the full strum back.',
    songs: [
      { title: 'Chasing Cars', artist: 'Snow Patrol', tip: 'A, E, D all the way through, no capo.' },
      { title: 'Hair Toss, Arms Crossed', artist: 'Mark Ambor', tip: 'Capo 4: D, A, Em, G on a loop.' },
    ],
    ready: 'You can play and sing one song without stopping.',
  },
]

/** Follow-along videos for before and after singing. Dr Dan has one for each voice. */
export const WARMUPS: Record<Voice, SingLesson[]> = {
  low: [L('zHwCIIDmXrg', '10-minute warm-up', "Dr Dan's Voice Essentials", 10), L('YCLyAmXtpfY', 'Short on time: 5-minute warm-up', 'Jacobs Vocal Academy', 6)],
  high: [L('h5d-9KNnOgY', '10-minute warm-up', "Dr Dan's Voice Essentials", 10), L('YCLyAmXtpfY', 'Short on time: 5-minute warm-up', 'Jacobs Vocal Academy', 6)],
}
export const COOLDOWN: Record<Voice, SingLesson> = {
  low: L('8LKO13c28hU', '5-minute cool-down', "Dr Dan's Voice Essentials", 5),
  high: L('9yZynryrAAI', '5-minute cool-down', "Dr Dan's Voice Essentials", 5),
}

export const SING_RESOURCES: { title: string; url: string; what: string }[] = [
  { title: '30 Day Singer beginner playlist', url: 'https://www.youtube.com/playlist?list=PLlRdG7WOSZCWzLOLe7o2GoEeOUBKBMB6f', what: 'Many more short beginner lessons. Their website is paid, but the YouTube videos are free.' },
  { title: "Dr Dan's beginner playlist", url: 'https://www.youtube.com/playlist?list=PLZFx6cLexy5HI4SS_aq4JblLxx-oB1zF_', what: '20 videos, including the warm-ups used here.' },
  { title: 'Voice Lessons To The World', url: 'https://www.youtube.com/playlist?list=PLpcARcDSTR0IZSkfUX_N4kq7YT9qOtaFu', what: "New York Vocal Coaching's beginner picks. Good when you want to know why something works." },
  { title: 'Looking after your voice (NHS)', url: 'https://elht.nhs.uk/services/speech-and-language-therapy/speech-and-language-therapy-20', what: 'Ten short tips from an NHS voice team.' },
]
