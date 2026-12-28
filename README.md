# Music Learning Lab

Toby's music practice app, for guitar and singing (switch at the top). Guitar follows
[JustinGuitar's free Beginner Course, Grade 1](https://www.justinguitar.com/begin) (7 modules).

- **Practice:** pick your Grade 1 module. Watch Justin's lesson videos in the app and tick them off,
  then do the daily practice: tune, chord shapes, one-minute chord changes (3-2-1 count-in timer,
  saved scores), and a strum guide that clicks and lights up the module's pattern, plus songs from
  your own Spotify likes that fit the chords you know.
- **Tuner:** listens through the microphone and finds the nearest string. Tap a string to hear
  its note and tune by ear.
- **Chords:** the 8 Grade 1 chords (and easy Fmaj7/Bm7 for songs) with finger numbers. Tap one to hear it.

Singing has two tabs:

- **Practice:** seven beginner modules of free video lessons, plus a daily routine: a warm-up for your
  voice, a sing-back exercise, the module's sing-along video, and a song.
- **Sing it back:** the app plays a few notes, you sing them, and it shows which were in tune.

Live app: https://bobeic.github.io/music-learning-lab/ (Safari → Share → Add to Home Screen).
Works offline once installed.

## Commands

```
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest
npm run typecheck
npm run build      # static site in dist/
```

## How it works

- `src/lib/course.ts`: Grade 1 modules (lesson video ids from Justin's Grade 1 YouTube playlist, our summaries, practice pairs, strum patterns, songs) and the chord shapes.
- `src/lib/pitch.ts`: pitch detection for the tuner (McLeod pitch method).
- `src/lib/synth.ts`: the plucked-string sound for chords and reference notes (Karplus-Strong).
- `src/lib/scores.ts`: one-minute change scores and the Notion summary.
- `src/lib/singing.ts`: the singing modules, videos and song picks.
- `src/lib/singback.ts`: the sing-back exercises and how each note is judged (within half a semitone, any octave).
- `src/ui/`: the screens. `src/main.ts` switches between them.

Scores are kept in the browser (localStorage). "Copy scores for Notion" copies a summary
to paste into the course page's progress log.

## About the lessons

Lesson videos are Justin Sandercoe's (JustinGuitar), embedded from YouTube (privacy-enhanced
mode, loaded only when you tap Watch). The app doesn't copy his text, tabs or videos; the
module summaries, practice plan and song picks are ours.

Singing has no free equivalent of JustinGuitar (one teacher, fixed order, full beginner coverage),
so the order is ours. Its backbone is 30 Day Singer's six-part "How To Sing" series, one part per
module, with a few videos from Ramsey Voice Studio, Singeo, Dr Dan, New York Vocal Coaching and
Jacobs Vocal Academy, and Justin's own singing lessons in module 7. Same rules: embedded or linked,
never copied.
