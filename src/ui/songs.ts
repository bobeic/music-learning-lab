import type { Reading } from '../lib/singback.ts'
import { centsOff } from '../lib/singback.ts'
import { detectPitch } from '../lib/pitch.ts'
import { renderBacking, renderGuide } from '../lib/render.ts'
import { type Line, type LineResult, SONG_RATE, type SongResult, judgeSong, lineAdvice, readPitches, resample, songAdvice, toLines, toNotes } from '../lib/sing-song.ts'
import type { Voice } from '../lib/singing.ts'
import { HOME, SHIFT, SONGS, builtInLines } from '../lib/songs.ts'
import { localDate } from '../lib/scores.ts'
import { audio } from './audio.ts'
import { $, esc, store } from './dom.ts'
import { micError } from './mic.ts'
import { type Recorder, openRecorder } from './recorder.ts'
import { type MySong, allSongs, removeSong, saveSong } from './songdb.ts'

interface Take { song: string; score: number; date: string }

let mine: MySong[] = []
let cur = store.get('ss.song', 'row')
let guide = store.get('ss.guide', true)
let takes = store.get<Take[]>('ss.takes', [])

/** The open song, ready to play: a music track, a voice track (guide tune or singer), and its lines. */
interface Ready { key: string; music: AudioBuffer | null; voice: AudioBuffer; lines: Line[] }
let ready: Ready | null = null

let result: SongResult | null = null
/** Which lines were sung, and the recording each line's result came from, for "Hear me". */
let sung: Line[] = []
let heardFrom: { rec: Float32Array; from: number; rate: number }[] = []

let run = 0
let mode: 'idle' | 'busy' | 'sing' | 'listen' = 'idle'
let rec: Recorder | null = null
let nodes: AudioBufferSourceNode[] = []
let raf = 0

const voiceType = () => store.get<Voice>('sg.voice', 'low')
const shift = () => store.get<Record<string, number>>('ss.shift', {})[cur] ?? 0
const builtIn = () => SONGS.find((s) => s.id === cur)
const own = () => mine.find((s) => s.id === cur)
const say = (t: string) => ($('ssPhase').textContent = t)
const msg = (t: string) => ($('ssMsg').textContent = t)

export async function initSongs(): Promise<void> {
  $('v-songs').addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('button')
    if (!t) return
    if (t.dataset.song) pick(t.dataset.song)
    else if (t.dataset.key) {
      stopSongs()
      const s = store.get<Record<string, number>>('ss.shift', {})
      store.set('ss.shift', { ...s, [cur]: Math.max(-SHIFT, Math.min(SHIFT, shift() + Number(t.dataset.key))) })
      clear()
      renderSongs()
    } else if (t.id === 'ssGuide') {
      guide = !guide
      store.set('ss.guide', guide)
      stopSongs()
    } else if (t.id === 'ssGo') {
      if (mode !== 'idle') stopSongs(true)
      else void sing()
    } else if (t.id === 'ssHear') void listen()
    else if (t.dataset.practise) void sing(Number(t.dataset.practise))
    else if (t.dataset.orig) void listen(Number(t.dataset.orig))
    else if (t.dataset.me) hearMe(Number(t.dataset.me))
    else if (t.id === 'ssRemove') void remove()
  })
  $('ssFiles').addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement
    const files = [...(input.files ?? [])]
    input.value = ''
    if (files.length) void add(files)
  })
  try {
    mine = await allSongs()
  } catch {
    /* no storage (private mode): built-in songs still work */
  }
  if (!$('v-songs').hidden) renderSongs()
}

function clear(): void {
  ready = null
  result = null
  sung = []
  heardFrom = []
  msg('')
}

function pick(id: string): void {
  stopSongs()
  cur = id
  store.set('ss.song', id)
  clear()
  renderSongs()
}

/* ---------- your own songs ---------- */

const VOICE_FILE = /vocal|voice|acapella|a cappella|singer/i
const MUSIC_FILE = /no[_ -]?vocal|without[_ -]?vocal|instrumental|karaoke|backing|accompaniment|music|other/i

async function add(files: File[]): Promise<void> {
  stopSongs()
  const id = run
  const music = files.find((f) => MUSIC_FILE.test(f.name))
  const voice = files.find((f) => f !== music && VOICE_FILE.test(f.name)) ?? (music && files.length === 2 ? files.find((f) => f !== music) : undefined)
  if (!voice || files.length > 2 || (files.length === 2 && !music)) {
    $('ssAddMsg').textContent = 'Pick two files together: one with “vocals” in its name and one with “instrumental” or “karaoke” in its name. A normal song file won’t work, because the app needs the singer on their own.'
    return
  }
  mode = 'busy'
  const status = (t: string) => ($('ssAddMsg').textContent = t)
  try {
    status('Reading the files…')
    const [v, m] = [await voice.arrayBuffer(), music ? await music.arrayBuffer() : null]
    const buf = await audio().decodeAudioData(v.slice(0))
    const x = resample(mono(buf), buf.sampleRate)
    const readings = await readPitches(x, async (p) => {
      status(`Learning the tune… ${Math.round(p * 100)}%`)
      await new Promise((ok) => setTimeout(ok))
    })
    const lines = toLines(toNotes(readings))
    if (!lines.length) throw new Error('no tune')
    if (id !== run) return
    const title = voice.name.replace(/\.[^.]+$/, '').replace(/[ _-]*\(?(no[_ -]?)?(vocals?|voice|acapella)\)?.*$/i, '').replace(/_/g, ' ').trim() || 'My song'
    const song: MySong = { id: `my-${Date.now()}`, title, voice: v, music: m, lines }
    await saveSong(song)
    mine = [...mine, song]
    mode = 'idle'
    status('')
    pick(song.id)
    $('v-songs').scrollIntoView({ behavior: 'smooth' })
  } catch (e) {
    mode = 'idle'
    status(
      (e as Error).message === 'no tune'
        ? 'I couldn’t find a sung tune in the voice file. Check you picked the vocals.'
        : (e as DOMException).name === 'QuotaExceededError'
          ? 'There isn’t enough free space on this device to keep the song.'
          : 'I couldn’t read one of those files. MP3, M4A and WAV work best.',
    )
  }
}

async function remove(): Promise<void> {
  const s = own()
  if (!s) return
  const b = $('ssRemove')
  // Two taps instead of a pop-up question.
  if (b.dataset.sure !== '1') {
    b.dataset.sure = '1'
    b.textContent = 'Tap again to remove it'
    return
  }
  await removeSong(s.id)
  mine = mine.filter((x) => x.id !== s.id)
  pick('row')
}

function mono(b: AudioBuffer): Float32Array {
  const out = b.getChannelData(0).slice()
  for (let c = 1; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c)
    for (let i = 0; i < out.length; i++) out[i] += d[i]
  }
  if (b.numberOfChannels > 1) for (let i = 0; i < out.length; i++) out[i] /= b.numberOfChannels
  return out
}

const toBuffer = (x: Float32Array, rate: number): AudioBuffer => {
  const b = audio().createBuffer(1, Math.max(1, x.length), rate)
  b.getChannelData(0).set(x)
  return b
}

const keyNow = () => `${cur}:${shift()}:${voiceType()}`
async function load(): Promise<Ready> {
  const key = keyNow()
  if (ready?.key === key) return ready
  const b = builtIn()
  const a = audio()
  let next: Ready
  if (b) {
    const home = HOME[voiceType()] + shift()
    const lines = builtInLines(b, home)
    next = { key, lines, music: toBuffer(renderBacking(b, home, a.sampleRate), a.sampleRate), voice: toBuffer(renderGuide(lines, a.sampleRate), a.sampleRate) }
  } else {
    const s = own()!
    const voice = await a.decodeAudioData(s.voice.slice(0))
    const music = s.music ? await a.decodeAudioData(s.music.slice(0)) : null
    next = { key, lines: s.lines, music, voice }
  }
  ready = next
  return next
}

/* ---------- playing and listening ---------- */

function playBuffer(b: AudioBuffer, when: number, from: number, seconds: number, volume: number): void {
  if (from >= b.duration) return
  const a = audio()
  const n = a.createBufferSource()
  const g = a.createGain()
  g.gain.value = volume
  n.buffer = b
  n.connect(g).connect(a.destination)
  n.start(when, Math.max(0, from), seconds)
  nodes.push(n)
}

/** Stop everything. `judgeSoFar`: you tapped Stop during a take, so judge the lines you finished. */
let finish: (() => void) | null = null
export function stopSongs(judgeSoFar = false): void {
  if (judgeSoFar && finish) return finish()
  run++
  finish = null
  mode = 'idle'
  cancelAnimationFrame(raf)
  rec?.stop()
  rec = null
  silence()
  if (!$('v-songs').hidden) renderSongs()
}
function silence(): void {
  for (const n of nodes) {
    try {
      n.stop()
    } catch {
      /* already stopped */
    }
  }
  nodes = []
}

/** Sing the whole song, or practise line `only` again. */
async function sing(only?: number): Promise<void> {
  stopSongs()
  const id = ++run
  mode = 'busy'
  msg('')
  say('Getting ready…')
  $('ssGo').textContent = 'Stop'
  let r: Recorder
  let song: Ready
  try {
    // The microphone first: iPhones only allow it straight from a tap.
    r = await openRecorder()
  } catch (e) {
    if (id !== run) return
    stopSongs()
    msg(micError(e, 'to hear you sing'))
    return
  }
  if (id !== run) return r.stop()
  rec = r
  try {
    song = await load()
  } catch {
    if (id === run) {
      stopSongs()
      msg('I couldn’t open this song. Try removing it and adding it again.')
    }
    return
  }
  if (id !== run) return
  mode = 'sing'
  const known = only == null ? undefined : (result ?? undefined)
  const lines = only == null ? song.lines : [sung[only]]
  if (only == null) {
    result = null
    $('ssResult').innerHTML = ''
  } else $('ssStage').scrollIntoView({ behavior: 'smooth', block: 'center' })
  const from = only == null ? 0 : Math.max(0, lines[0].start - 2.5)
  const to = lines[lines.length - 1].end + 0.9
  const a = audio()
  const t0 = a.currentTime + 0.25 - from // the audio-clock time of second 0 of the song
  if (song.music) playBuffer(song.music, t0 + from, from, to - from, song.music.numberOfChannels > 1 || own() ? 0.8 : 1)
  if (guide || !song.music) playBuffer(song.voice, t0 + from, from, to - from, 0.6)
  const live: Reading[] = []
  let last = 0
  const done = async () => {
    finish = null
    cancelAnimationFrame(raf)
    const until = Math.min(to, a.currentTime - t0)
    const start = from - 0.2
    const x = r.cut(t0 + start, t0 + until + 0.1)
    r.stop()
    rec = null
    silence()
    mode = 'busy'
    say('Checking…')
    const readings = await readPitches(resample(x, a.sampleRate), async (p) => {
      say(`Checking… ${Math.round(p * 100)}%`)
      await new Promise((ok) => setTimeout(ok))
    })
    if (id !== run) return
    for (const q of readings) q.t += start
    const finished = lines.filter((l) => l.end <= until + 0.2)
    if (!finished.length) {
      stopSongs()
      msg('Stopped before the end of the first line, so there is nothing to check yet.')
      return
    }
    const res = judgeSong(finished, readings, known)
    const clip = { rec: x, from: start, rate: a.sampleRate }
    if (only == null) {
      result = res
      sung = finished
      heardFrom = finished.map(() => clip)
      // Only whole songs count as a score, or stopping after one good line would look like a record.
      if (finished.length === song.lines.length && res.heard > 0.25) {
        takes = [...takes, { song: cur, score: Math.round(res.score * 100), date: localDate() }]
        store.set('ss.takes', takes)
      }
    } else if (result) {
      result.lines[only] = res.lines[0]
      heardFrom[only] = clip
    }
    stopSongs()
    if (only != null) {
      say(`${Math.round(res.lines[0].score * 100)}% in tune`)
      msg(lineAdvice(lines[0], res.lines[0]))
      drawRoll(lines, readings.map((q) => ({ ...q, t: q.t - res.offset })), lines[0].start + 2, res.lines[0])
    } else $('ssResult').scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  finish = () => void done()
  const tick = (now: number) => {
    if (id !== run) return
    const t = a.currentTime - t0
    if (now - last > 45) {
      last = now
      const x = r.last(0.064)
      const freq = x.length > 900 ? detectPitch(x, SONG_RATE) : -1
      if (freq > 0) live.push({ t: t - 0.12, freq })
    }
    const next = lines.find((l) => l.end > t)
    say(!next ? 'Last bit…' : t < next.start - 0.3 ? (next.start - t > 3 ? `Singing starts in ${Math.ceil(next.start - t)}` : 'Get ready…') : 'Sing')
    $('ssStage').classList.toggle('sing', !!next && t >= next.start - 0.3)
    drawRoll(lines, live, t)
    if (t >= to) void done()
    else raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}

/** Hear how it should go: the whole song, or one line. */
async function listen(only?: number): Promise<void> {
  stopSongs()
  const id = ++run
  mode = 'busy'
  $('ssGo').textContent = 'Stop'
  const a = audio()
  let song: Ready
  try {
    song = await load()
  } catch {
    if (id === run) {
      stopSongs()
      msg('I couldn’t open this song. Try removing it and adding it again.')
    }
    return
  }
  if (id !== run) return
  mode = 'listen'
  const lines = only == null ? song.lines : [sung[only]]
  const from = only == null ? 0 : Math.max(0, lines[0].start - 0.3)
  const to = lines[lines.length - 1].end + 0.5
  const t0 = a.currentTime + 0.1 - from
  if (song.music && only == null) playBuffer(song.music, t0 + from, from, to - from, 0.7)
  playBuffer(song.voice, t0 + from, from, to - from, 0.7)
  say('Listen…')
  const tick = () => {
    if (id !== run) return
    const t = a.currentTime - t0
    if (t >= to) return stopSongs()
    drawRoll(lines, [], t)
    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}

/** Play back your own recording of a line. */
function hearMe(i: number): void {
  stopSongs()
  const clip = heardFrom[i]
  if (!clip || !result) return
  const id = ++run
  mode = 'listen'
  $('ssGo').textContent = 'Stop'
  say('This was you')
  const l = sung[i]
  const at = l.start + result.offset + result.lines[i].late - clip.from - 0.3
  playBuffer(toBuffer(clip.rec, clip.rate), audio().currentTime + 0.05, at, l.end - l.start + 0.7, 1)
  nodes[0]?.addEventListener('ended', () => id === run && stopSongs())
}

/* ---------- drawing ---------- */

const W = 440
const H = 260
const COLOR = { good: '#3fe0c5', flat: '#ffb454', sharp: '#ffb454', missed: '#7a5a45' }

/** The notes scroll past a fixed line. Your voice is drawn as dots on top of them. */
function drawRoll(lines: Line[], readings: Reading[], t: number, res?: LineResult): void {
  const all = lines.flatMap((l) => l.notes)
  const lo = Math.min(...all.map((n) => n.midi)) - 2
  const hi = Math.max(...all.map((n) => n.midi)) + 2
  const whole = res && lines[0]
  const span = whole ? whole.end - whole.start + 0.4 : 5
  const left = whole ? whole.start - 0.2 : t - 1.2
  const x = (s: number) => ((s - left) / span) * W
  const y = (m: number) => H - 40 - ((m - lo) / (hi - lo)) * (H - 56)
  const half = Math.max(4, Math.min(12, (H - 56) / (hi - lo) / 2))
  let s = ''
  for (const l of lines)
    l.notes.forEach((n, i) => {
      if (n.end < left || n.start > left + span) return
      const v = res?.notes[i].verdict
      const now = !res && t >= n.start && t < n.end
      s += `<rect x="${x(n.start).toFixed(1)}" y="${(y(n.midi) - half).toFixed(1)}" width="${Math.max(4, x(n.end) - x(n.start) - 2).toFixed(1)}" height="${half * 2}" rx="${Math.min(6, half)}" fill="${v ? COLOR[v] : now ? '#ff5a36' : '#7a4c33'}" fill-opacity="${v ? 0.5 : 1}"/>`
      if (l.words) s += `<text x="${x(n.start).toFixed(1)}" y="${H - 10}" font-size="${n.end - n.start < 0.4 ? 14 : 20}" font-weight="600" fill="${now ? '#fff' : '#cdb9a8'}">${esc(l.words[i].replace(/-$/, ''))}</text>`
    })
  for (const r of readings) {
    if (r.t < left || r.t > left + span) continue
    const n = all.find((q) => r.t < q.end + 0.05) ?? all[all.length - 1]
    if (r.t < n.start - 0.3) continue
    const m = n.midi + centsOff(r.freq, n.midi) / 100
    if (m > lo - 1 && m < hi + 1) s += `<circle cx="${x(r.t).toFixed(1)}" cy="${y(m).toFixed(1)}" r="4" fill="#f6ede4"/>`
  }
  if (!res) s += `<line x1="${x(t)}" y1="6" x2="${x(t)}" y2="${H - 34}" stroke="#f6ede4" stroke-opacity=".6" stroke-width="2"/>`
  $('ssRoll').innerHTML = s
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const MARK = { good: '', flat: '↓', sharp: '↑', missed: '–' }

/** The line's words with a mark on each one that was off, or a small picture if we have no words. */
function lineHead(l: Line, r: LineResult): string {
  if (l.words)
    return `<div class="words">${l.words.map((w, i) => `<span class="${r.notes[i].verdict}">${esc(w.replace(/-$/, ''))}${MARK[r.notes[i].verdict]}</span>${w.endsWith('-') ? '' : ' '}`).join('')}</div>`
  const lo = Math.min(...l.notes.map((n) => n.midi))
  const hi = Math.max(...l.notes.map((n) => n.midi), lo + 4)
  const bars = l.notes
    .map((n, i) => `<rect class="${r.notes[i].verdict}" x="${(((n.start - l.start) / (l.end - l.start)) * 300).toFixed(1)}" y="${(44 - ((n.midi - lo) / (hi - lo)) * 38).toFixed(1)}" width="${Math.max(3, ((n.end - n.start) / (l.end - l.start)) * 300 - 1.5).toFixed(1)}" height="7" rx="3"/>`)
    .join('')
  return `<div class="muted small">${clock(l.start)} to ${clock(l.end)} in the song</div><svg class="mini" viewBox="0 0 300 54" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>`
}

export function renderSongs(): void {
  if (!builtIn() && !own()) cur = 'row'
  // The voice type was changed on another tab: the old result was for other notes.
  if (mode === 'idle' && ready && ready.key !== keyNow()) clear()
  const b = builtIn()
  $('ssPick').innerHTML = [...SONGS, ...mine].map((s) => `<button class="chip" data-song="${esc(s.id)}" aria-pressed="${s.id === cur}">${esc(s.title)}</button>`).join('')
  $('ssAbout').textContent = b ? `${b.by}. ${b.about}` : 'Your own song. It is only on this device.'
  $('ssKeyRow').hidden = !b
  $('ssKey').textContent = shift() === 0 ? 'normal' : `${Math.abs(shift())} ${shift() > 0 ? 'higher' : 'lower'}`
  $('ssGuide').setAttribute('aria-pressed', String(guide))
  $('ssGuide').textContent = `${b ? 'Guide tune' : 'Original singer'}: ${guide ? 'on' : 'off'}`
  $('ssRemove').hidden = !!b
  $('ssRemove').dataset.sure = ''
  $('ssRemove').textContent = 'Remove this song'
  $('ssGo').textContent = mode === 'idle' ? 'Start singing' : 'Stop'
  $('ssStage').classList.remove('sing')
  if (mode === 'idle') {
    say('Headphones on, tap Start')
    const lines = b ? builtInLines(b, HOME[voiceType()] + shift()) : own()!.lines
    drawRoll(lines, [], lines[0].start - 0.6)
  }
  renderResult()
  const h = takes.filter((t) => t.song === cur).map((t) => t.score)
  $('ssProg').innerHTML = h.length
    ? `<div class="prow"><b>In tune</b><div class="bars" aria-label="Percent in tune: ${h.slice(-14).join(', ')}">${h.slice(-14).map((x) => `<i style="height:${Math.max(6, x)}%" title="${x}%"></i>`).join('')}</div><div class="best" title="Best">${Math.max(...h)}%</div></div>`
    : '<p class="muted">Sing the whole song once and your score is saved here.</p>'
}

function renderResult(): void {
  const r = result
  if (!r) return void ($('ssResult').innerHTML = '')
  const worst = r.lines.map((l, i) => ({ i, s: l.score })).sort((a, b) => a.s - b.s)[0]
  $('ssResult').innerHTML = `<div class="card">
    <h2>${Math.round(r.score * 100)}% in tune</h2>
    <ul class="res">${songAdvice(sung, r).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    ${worst.s < 0.85 ? `<p style="margin:14px 0 0"><button class="btn" data-practise="${worst.i}">Practise your weakest line</button></p>` : ''}
    <h3 style="margin-top:22px">Line by line</h3>
    <p class="muted small" style="margin:4px 0 6px">↓ too low, ↑ too high, – not heard. Singing an octave lower or higher than the original is fine.</p>
    ${r.lines
      .map(
        (l, i) => `<div class="sline"><div class="pct ${l.score >= 0.8 ? 'good' : l.score >= 0.5 ? 'mid' : 'bad'}">${Math.round(l.score * 100)}%</div>
      <div><div class="muted small">Line ${i + 1}</div>${lineHead(sung[i], l)}<p class="small">${esc(lineAdvice(sung[i], l))}</p>
      <div class="chips"><button class="btn sm" data-practise="${i}">Practise</button><button class="btn sm ghost" data-me="${i}">Hear me</button><button class="btn sm ghost" data-orig="${i}">Hear the tune</button></div></div></div>`,
      )
      .join('')}
  </div>`
}
