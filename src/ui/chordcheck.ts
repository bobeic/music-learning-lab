import { type ChangeResult, changeAdvice, judgeChanges, judgeString, judgeStrum, onsets, stringName, strumSound } from '../lib/chordcheck.ts'
import { CHORDS, EXTRA_CHORDS, MODULES, STRINGS, knownChords } from '../lib/course.ts'
import { detectPitch } from '../lib/pitch.ts'
import { SONG_RATE, resample } from '../lib/sing-song.ts'
import { audio, blip } from './audio.ts'
import { $, chordButton, esc, store } from './dom.ts'
import { micError } from './mic.ts'
import { type Recorder, openRecorder } from './recorder.ts'

type Mode = 'strum' | 'strings' | 'changes'
const MODES: Record<Mode, string> = { strum: 'Strum it', strings: 'String by string', changes: 'Chord changes' }
const ALL = [...knownChords(MODULES.length), ...EXTRA_CHORDS]

let mode = store.get<Mode>('cc.mode', 'strum')
let chord = store.get('cc.chord', 'D')
if (!CHORDS[chord]) chord = 'D'
let capo = store.get('cc.capo', 0)
let bpm = store.get('cc.bpm', 60)
let loop = store.get('cc.loop', 'D A')
let run = 0
let on = false
let rec: Recorder | null = null
let timer = 0
let clicks: OscillatorNode[] = []

/** String by string: where we are, and what each string did. */
let at = 0
let strings: ({ ok: boolean; text: string } | null)[] = []
let results: ChangeResult[] | null = null

const loops = (): string[] => {
  const pairs = MODULES.flatMap((m) => m.changes.map((c) => c.join(' ')))
  const songs = MODULES.flatMap((m) => m.songs.flatMap((s) => s.parts.map((p) => p[1])))
  return [...new Set([...songs, ...pairs])]
}
const say = (t: string, tone: '' | 'good' | 'bad' = '') => {
  $('ccPhase').textContent = t
  $('ccStage').dataset.tone = tone
}

export function initChordCheck(): void {
  $('v-check').addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('button')
    if (!t) return
    if (t.dataset.ccmode) {
      stopChordCheck()
      mode = t.dataset.ccmode as Mode
      store.set('cc.mode', mode)
      reset()
    } else if (t.dataset.ccchord) {
      chord = t.dataset.ccchord
      store.set('cc.chord', chord)
      reset()
    } else if (t.dataset.capo) {
      capo = Math.max(0, Math.min(7, capo + Number(t.dataset.capo)))
      store.set('cc.capo', capo)
      reset()
    } else if (t.id === 'ccGo') {
      if (on) stopChordCheck()
      else void start()
    } else if (t.id === 'ccAgain') reset()
  })
  $('v-check').addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement
    if (t.id === 'ccBpm') {
      bpm = Number(t.value)
      store.set('cc.bpm', bpm)
      $('ccBpmV').textContent = String(bpm)
    } else if (t.id === 'ccLoop') {
      stopChordCheck()
      loop = t.value
      store.set('cc.loop', loop)
      reset()
    }
  })
}

function reset(): void {
  strings = CHORDS[chord].frets.map(() => null)
  at = CHORDS[chord].frets.findIndex((f) => f >= 0)
  results = null
  $('ccMsg').textContent = ''
  renderChordCheck()
}

export function renderChordCheck(): void {
  if (!strings.length) return reset()
  $('ccMode').innerHTML = (Object.keys(MODES) as Mode[]).map((m) => `<button class="chip" data-ccmode="${m}" aria-pressed="${m === mode}">${MODES[m]}</button>`).join('')
  const changes = mode === 'changes'
  $('ccWhat').textContent = {
    strum: 'Strum the chord once and let it ring. The app says whether it sounds right.',
    strings: 'Pluck the strings one at a time, thickest first. The app says which finger to fix.',
    changes: 'Strum along in time. The app checks each chord is right, and that you got there on the beat.',
  }[mode]
  $('ccChords').hidden = changes
  $('ccChords').innerHTML = ALL.map((c) => `<button class="chip" data-ccchord="${c}" aria-pressed="${c === chord}">${c}</button>`).join('')
  $('ccSpeed').hidden = !changes
  const options = loops()
  if (!options.includes(loop)) loop = options[0]
  if (!$('ccLoop').childElementCount) $('ccLoop').innerHTML = options.map((l) => `<option value="${l}">${l.replace(/ /g, ' → ')}</option>`).join('')
  $<HTMLSelectElement>('ccLoop').value = loop
  $<HTMLInputElement>('ccBpm').value = String(bpm)
  $('ccBpmV').textContent = String(bpm)
  $('ccCapo').textContent = capo ? `fret ${capo}` : 'none'
  $('ccShow').innerHTML = changes ? barsHtml(-1) : chordButton(chord, 150)
  $('ccStrings').hidden = mode !== 'strings'
  renderStrings()
  if (!on) say(changes && results ? `${results.filter((r) => r.verdict === 'good').length} of ${results.length} changes on time` : 'Tap Start and play')
  $('ccGo').textContent = on ? 'Stop' : 'Start'
}

function renderStrings(): void {
  $('ccStrings').innerHTML =
    STRINGS.map((s, i) => {
      const f = CHORDS[chord].frets[i]
      const r = strings[i]
      const text = f < 0 ? 'Not played' : (r?.text ?? (i === at && on ? 'Pluck it now' : f ? `Fret ${f}` : 'Open'))
      return `<li class="${f < 0 ? 'skip' : r ? (r.ok ? 'good' : 'bad') : i === at && on ? 'now' : ''}"><b>${s.name}</b><span>${esc(text)}</span><i>${r ? (r.ok ? '✓' : '✗') : ''}</i></li>`
    }).join('')
}

export function stopChordCheck(): void {
  run++
  on = false
  clearInterval(timer)
  rec?.stop()
  rec = null
  for (const c of clicks) {
    try {
      c.stop()
    } catch {
      /* already stopped */
    }
  }
  clicks = []
  if (!$('v-check').hidden) renderChordCheck()
}

async function start(): Promise<void> {
  stopChordCheck()
  const id = ++run
  $('ccMsg').textContent = ''
  let r: Recorder
  try {
    r = await openRecorder(mode === 'changes' ? Infinity : 6)
  } catch (e) {
    if (id === run) $('ccMsg').textContent = micError(e, 'to hear your guitar')
    return
  }
  if (id !== run) return r.stop()
  rec = r
  on = true
  if (mode === 'strings' && (at < 0 || strings.every((s, i) => s || CHORDS[chord].frets[i] < 0))) {
    strings = CHORDS[chord].frets.map(() => null)
    at = CHORDS[chord].frets.findIndex((f) => f >= 0)
  }
  results = null
  renderChordCheck()
  if (mode === 'changes') runChanges(r, id)
  else runLive(r)
}

/** Wait for each strum (or pluck), let it ring for half a second, then judge it. */
function runLive(r: Recorder): void {
  const a = audio()
  let judged = a.currentTime
  say(mode === 'strum' ? `Strum ${chord}` : `Pluck the ${stringName(at)}`)
  timer = window.setInterval(() => {
    const now = a.currentTime
    const from = now - 2
    const x = resample(r.cut(from, now), a.sampleRate)
    // The newest start of a sound that we haven't judged and that has rung long enough.
    const hits = onsets(x)
    const i = hits.length - 1
    if (i < 0 || hits[i] < 0.1 || from + hits[i] <= judged + 0.15 || 2 - hits[i] < 0.62) return
    judged = from + hits[i]
    if (mode === 'strum') {
      const res = judgeStrum(strumSound(x, hits[i]), chord, capo)
      say(res.ok ? `${chord} ✓` : res.slip ? `Nearly ${chord}` : res.heard ? `Sounds like ${res.heard}` : 'Not quite', res.ok ? 'good' : 'bad')
      $('ccMsg').textContent = res.ok ? 'Sounds right. Strum again to check you can repeat it, or pick another chord.' : res.text
      return
    }
    const freqs: number[] = []
    for (let t = hits[i] + 0.08; t < hits[i] + 0.5; t += 0.03) {
      const f = detectPitch(x.subarray(Math.round(t * SONG_RATE), Math.round((t + 0.085) * SONG_RATE)), SONG_RATE)
      if (f > 0) freqs.push(f)
    }
    const res = judgeString(freqs, chord, at, capo)
    strings[at] = res
    if (res.ok) {
      const next = CHORDS[chord].frets.findIndex((f, k) => k > at && f >= 0)
      if (next < 0) {
        stopChordCheck()
        say(`Every string of ${chord} rings ✓`, 'good')
        $('ccMsg').textContent = 'Now strum it, and try to find the shape again from scratch.'
        return
      }
      at = next
      say(`Good. Now the ${stringName(at)}`, 'good')
      $('ccMsg').textContent = ''
    } else {
      say(`Fix the ${stringName(at)}, then pluck it again`, 'bad')
      $('ccMsg').textContent = ''
    }
    renderStrings()
  }, 120)
}

const BARS = 8
const plan = () => {
  const c = loop.split(' ')
  return Array.from({ length: Math.max(BARS, c.length * 2) }, (_, i) => c[i % c.length])
}
const WORD = { good: 'on time', slow: 'late', wrong: 'wrong', missed: 'not heard' }
const barsHtml = (now: number) =>
  `<div class="cbars">${plan()
    .map((c, i) => {
      const r = results?.[i]
      return `<div class="${r ? r.verdict : i === now ? 'now' : ''}"><b>${esc(c)}</b><small>${r ? (r.verdict === 'wrong' && r.heard ? `heard ${r.heard}` : WORD[r.verdict]) : '&nbsp;'}</small></div>`
    })
    .join('')}</div><div class="beats" id="ccBeats">${'<i></i>'.repeat(4)}</div>`

/** Four clicks to count in, then silent: clicks during the playing would be mistaken for strums. */
function runChanges(r: Recorder, id: number): void {
  const a = audio()
  const beat = 60 / bpm
  const chords = plan()
  const t0 = a.currentTime + 0.4
  clicks = [0, 1, 2, 3].map((i) => blip(t0 + i * beat, i === 0, 0.04))
  const first = t0 + 4 * beat
  let shown = -2
  timer = window.setInterval(() => {
    const t = a.currentTime - first
    const b = Math.floor(t / beat)
    if (t >= (chords.length * 4 + 0.6) * beat) {
      clearInterval(timer)
      const from = first - beat * 0.4
      const x = resample(r.cut(from, a.currentTime), a.sampleRate)
      const res = judgeChanges(x, chords.map((c, i) => ({ chord: c, at: i * 4 * beat + first - from })), 4 * beat, beat, capo)
      if (id !== run) return
      results = res
      stopChordCheck()
      say(`${res.filter((q) => q.verdict === 'good').length} of ${res.length} changes on time`)
      $('ccMsg').textContent = changeAdvice(res)
      return
    }
    if (b === shown) return
    shown = b
    const bar = Math.floor(b / 4)
    if (b % 4 === 0 || b < 0) $('ccShow').innerHTML = barsHtml(b < 0 ? 0 : bar)
    const next = chords[bar + 1]
    say(b < 0 ? `${Math.max(1, b + 5)}` : b % 4 === 3 && next ? `Next: ${next}` : (chords[bar] ?? ''))
    document.querySelectorAll('#ccBeats i').forEach((d, i) => d.classList.toggle('now', i === ((b % 4) + 4) % 4))
  }, 25)
}
