# Music Learning Lab

Toby's music practice app. Right now it's for guitar, following the
[4-week beginner chord course](https://app.notion.com/p/436cfe2d6cd6813ca79dec304759ac3c) in Notion.

- **Practice:** pick your course week and do the 15 minutes: tune, chord shapes, one-minute
  chord changes (with a 3-2-1 count-in timer and saved scores), then the week's songs with the
  capo fret and a strum guide that clicks and lights up the strumming pattern.
- **Tuner:** listens through the microphone and finds the nearest string. Tap a string to hear
  its note and tune by ear.
- **Chords:** the course's 9 chords with finger numbers. Tap one to hear it.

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

- `src/lib/course.ts`: the course (chords, weeks, songs, strum patterns). Edit here if the Notion course changes.
- `src/lib/pitch.ts`: pitch detection for the tuner (McLeod pitch method).
- `src/lib/synth.ts`: the plucked-string sound for chords and reference notes (Karplus-Strong).
- `src/lib/scores.ts`: one-minute change scores and the Notion summary.
- `src/ui/`: the three screens. `src/main.ts` switches between them.

Scores are kept in the browser (localStorage). "Copy scores for Notion" copies a summary
to paste into the course page's progress log.
