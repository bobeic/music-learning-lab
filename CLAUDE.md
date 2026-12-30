# CLAUDE.md

Briefing for Claude sessions working in this repo. Read `README.md` first.

## What this is

Music Learning Lab: Toby's personal music practice PWA, hosted free on GitHub Pages.
Guitar first: tuner, chord diagrams, and a practice path that follows JustinGuitar's free
Beginner Course Grade 1 (switched from our own 4-week Notion course on 2026-12-28, Toby's choice).
Singing (added 2026-12-28): 7 modules in `src/lib/singing.ts`, plus "Sing it back", a pitch exercise.
Toby is a beginner: plain words, no jargon in the UI.

## Stack

TypeScript, Vite, vanilla DOM (no framework), Node 22, vite-plugin-pwa, Vitest. Same setup as
`bobeic/language-learning-lab`. `pages.yml` deploys on every push to main; `ci.yml` runs typecheck + tests.

## Rules

- Keep logic DOM-free in `src/lib/` and test it. Small PRs; explain *why* in PR descriptions (Toby is learning).
- Keep it free to run. Never commit secrets.
- Course content lives in `src/lib/course.ts`. Module order and video ids come from Justin's Grade 1
  playlist (PLlwfspJqZ126JHOY5rTkKCSAp2Ua907-v). Link to and embed his videos; never copy his text,
  tabs or videos into this public repo. Summaries and practice plans are written in our own words.
- justinguitar.com is behind Cloudflare and can't be fetched from here; the YouTube playlist page can.
- Singing course: our own order, built on 30 Day Singer's "How To Sing" parts 1-6. Before adding a video, check
  `https://www.youtube.com/oembed?format=json&url=<watch url>`: 200 means it exists and can be embedded.
  Fetching many watch pages gets this environment rate-limited (429); oembed and playlist pages are fine.
- The tuner must stay accurate: `tests/lib.test.ts` checks detection and the reference tones to within a few cents.

- Feedback features: `sing-song.ts` (songs) and `chordcheck.ts` (chords). Thresholds were set on real recordings
  (VocalSet singers, GuitarSet strums, tonejs guitar samples), so re-check on those before changing them.
  Only public-domain songs go in `songs.ts`. Toby's commercial songs are added in the app and stay on the device.

## Next up

1. Log scores to the Notion "Guitar practice log" DB (collection://43dcfe2d-6cd6-81e5-a211-000b867f1672,
   inline in the course page). Needs a small server function holding a Notion token; not from the browser.
2. Grade 2 when Toby finishes Grade 1 (same pattern: playlist → modules).
3. More instruments or theory (Toby is learning pop music theory).
