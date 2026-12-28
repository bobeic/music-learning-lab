import { type ExerciseId, type Voice } from '../lib/singing.ts'
import { BEAT, EXERCISES, LATE, type NoteResult, type Reading, START, START_RANGE, type SingScore, type Slot, centsOff, judge, midiFreq, percent, singAdvice, singHistory, slots } from '../lib/singback.ts'
import { detectPitch, noteOf } from '../lib/pitch.ts'
import { localDate } from '../lib/scores.ts'
import { audio, hum } from './audio.ts'
import { $, esc, store } from './dom.ts'
import { type Mic, micError, openMic } from './mic.ts'

let ex = store.get<ExerciseId>('sg.ex', 'one')
if (!EXERCISES[ex]) ex = 'one'
let scores = store.get<SingScore[]>('sg.scores', [])
export const singScores = (): SingScore[] => scores

const voice = () => store.get<Voice>('sg.voice', 'low')
const startNote = (): number => store.get<Partial<Record<Voice, number>>>('sg.start', {})[voice()] ?? START[voice()]
const noteName = (midi: number) => {
  const n = noteOf(midiFreq(midi))
  return n.name + n.octave
}

let mic: Mic | null = null
let raf = 0
/** Goes up each time a run starts or stops, so an old run waiting on something knows to give up. */
let run = 0
let running = false
let playingNotes: OscillatorNode[] = []

export function chooseExercise(id: ExerciseId): void {
  stopSingback()
  ex = id
  store.set('sg.ex', ex)
  $('sbMsg').textContent = ''
  renderSingback()
}

export function initSingback(): void {
  $('v-singback').addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('button')
    if (!t) return
    if (t.dataset.ex) chooseExercise(t.dataset.ex as ExerciseId)
    else if (t.dataset.voice) {
      stopSingback()
      store.set('sg.voice', t.dataset.voice)
      renderSingback()
    } else if (t.dataset.shift) {
      stopSingback()
      const [lo, hi] = START_RANGE[voice()]
      const next = Math.min(hi, Math.max(lo, startNote() + Number(t.dataset.shift)))
      store.set('sg.start', { ...store.get('sg.start', {}), [voice()]: next })
      renderSingback()
      hum(midiFreq(next), audio().currentTime + 0.03, 0.8)
    } else if (t.id === 'sbHear') {
      stopSingback()
      play(slots(EXERCISES[ex], startNote(), 0), audio().currentTime + 0.1)
    } else if (t.id === 'sbGo') {
      if (running) stopSingback()
      else void start()
    }
  })
}

export function renderSingback(): void {
  const e = EXERCISES[ex]
  $('sbVoice').innerHTML = (['low', 'high'] as const).map((x) => `<button class="chip" data-voice="${x}" aria-pressed="${voice() === x}">${x === 'low' ? 'Lower voice' : 'Higher voice'}</button>`).join('')
  $('sbPick').innerHTML = (Object.keys(EXERCISES) as ExerciseId[]).map((k) => `<button class="chip" data-ex="${k}" aria-pressed="${k === ex}">${EXERCISES[k].name}</button>`).join('')
  $('sbWhat').textContent = e.what
  $('sbStart').textContent = noteName(startNote())
  if (!running) {
    draw(slots(e, startNote(), 0), [], null, -1)
    $('sbPhase').textContent = 'Tap Start, listen, then sing it back'
    $('sbRound').textContent = `${e.rounds} rounds, each a little higher`
  }
  $('sbGo').textContent = running ? 'Stop' : 'Start'
  const names = (Object.keys(EXERCISES) as ExerciseId[]).filter((k) => scores.some((s) => s.ex === k))
  $('sbProg').innerHTML = names.length
    ? names
        .map((k) => {
          const all = singHistory(scores, k).map(percent)
          const h = all.slice(-14)
          return `<div class="prow"><b>${EXERCISES[k].name}</b><div class="bars" aria-label="${EXERCISES[k].name}, percent in tune: ${h.join(', ')}">${h.map((x) => `<i style="height:${Math.max(6, x)}%" title="${x}%"></i>`).join('')}</div><div class="best" title="Best">${Math.max(...all)}%</div></div>`
        })
        .join('')
    : '<p class="muted">No scores yet. Finish an exercise and it is saved here.</p>'
}

function play(round: Slot[], at: number): void {
  playingNotes = round.map((s) => hum(midiFreq(s.midi), at + s.start, s.end - s.start))
}

export function stopSingback(): void {
  run++
  running = false
  cancelAnimationFrame(raf)
  mic?.stop()
  mic = null
  for (const o of playingNotes) {
    try {
      o.stop()
    } catch {
      /* already stopped */
    }
  }
  playingNotes = []
  $('sbGo').textContent = 'Start'
  renderSingback()
}

async function start(): Promise<void> {
  stopSingback()
  const id = ++run
  running = true
  $('sbMsg').textContent = ''
  $('sbGo').textContent = 'Stop'
  let m: Mic
  try {
    m = await openMic()
  } catch (e) {
    if (id !== run) return
    stopSingback()
    $('sbMsg').textContent = micError(e, 'to hear you sing')
    return
  }
  // Stopped (or left the tab) while the permission question was open.
  if (id !== run) return m.stop()
  mic = m
  const e = EXERCISES[ex]
  const all: NoteResult[] = []
  for (let r = 0; r < e.rounds; r++) {
    const res = await oneRound(slots(e, startNote(), r), `Round ${r + 1} of ${e.rounds}`, id)
    if (id !== run) return
    all.push(...res)
  }
  const good = all.filter((x) => x.verdict === 'good').length
  if (all.some((x) => x.verdict !== 'missed')) {
    scores = [...scores, { ex, good, total: all.length, date: localDate(), at: new Date().toISOString() }]
    store.set('sg.scores', scores)
  }
  stopSingback()
  $('sbPhase').textContent = `${good} of ${all.length} notes in tune`
  $('sbMsg').textContent = singAdvice(all)
}

/** Play the pattern, wait a beat, then follow the singer. Resolves with a result for each note. */
function oneRound(round: Slot[], label: string, id: number): Promise<NoteResult[]> {
  const a = audio()
  const len = round[round.length - 1].end
  const playAt = a.currentTime + 0.3
  const singAt = playAt + len + BEAT
  const readings: Reading[] = []
  let last = 0
  play(round, playAt)
  $('sbRound').textContent = label
  return new Promise((resolve) => {
    const tick = (now: number) => {
      if (id !== run || !mic) return resolve([])
      const t = a.currentTime
      const sing = t - singAt
      $('sbPhase').textContent = t < playAt + len ? 'Listen…' : sing < 0 ? 'Get ready…' : 'Sing "ah"'
      $('sbStage').classList.toggle('sing', sing >= 0)
      if (sing >= 0 && now - last > 40) {
        last = now
        const freq = detectPitch(mic.read(), a.sampleRate)
        if (freq > 0) readings.push({ t: sing, freq })
      }
      if (sing > len + LATE) {
        const res = judge(round, readings)
        draw(round, readings, res, -1)
        $('sbPhase').textContent = res.every((x) => x.verdict === 'good') ? 'In tune ✓' : `${res.filter((x) => x.verdict === 'good').length} of ${res.length} in tune`
        $('sbStage').classList.remove('sing')
        window.setTimeout(() => resolve(res), 1100)
        return
      }
      draw(round, readings, null, sing >= 0 ? sing : t - playAt)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
  })
}

const W = 640
const H = 260
const COLOR = { good: '#3fe0c5', flat: '#ffb454', sharp: '#ffb454', missed: '#7a5a45' }
const WORD = { good: '✓', flat: 'low', sharp: 'high', missed: '–' }

/** Bars are the notes to sing (higher on screen = higher note); the dots are your voice. */
function draw(round: Slot[], readings: Reading[], results: NoteResult[] | null, playhead: number): void {
  const len = round[round.length - 1].end
  const lo = Math.min(...round.map((s) => s.midi)) - 2.5
  const hi = Math.max(...round.map((s) => s.midi)) + 2.5
  const x = (t: number) => 14 + (t / len) * (W - 28)
  const y = (m: number) => H - 14 - ((m - lo) / (hi - lo)) * (H - 28)
  const half = Math.max(7, Math.min(16, (H - 28) / (hi - lo) / 2))
  let s = ''
  round.forEach((n, i) => {
    const v = results?.[i].verdict
    const now = playhead >= n.start && playhead < n.end
    s += `<rect x="${x(n.start) + 2}" y="${y(n.midi) - half}" width="${x(n.end) - x(n.start) - 4}" height="${half * 2}" rx="7" fill="${v ? COLOR[v] : now ? '#ff5a36' : '#7a4c33'}" fill-opacity="${v ? 0.45 : 1}"/>`
    if (v) s += `<text x="${(x(n.start) + x(n.end)) / 2}" y="${y(n.midi) - half - 8}" text-anchor="middle" font-size="19" font-weight="600" fill="${COLOR[v]}">${esc(WORD[v])}</text>`
  })
  for (const r of readings) {
    const t = Math.max(0, r.t - LATE)
    const n = round.find((q) => t < q.end) ?? round[round.length - 1]
    const m = n.midi + centsOff(r.freq, n.midi) / 100
    if (m > lo && m < hi) s += `<circle cx="${x(Math.min(len, t)).toFixed(1)}" cy="${y(m).toFixed(1)}" r="4" fill="#f6ede4"/>`
  }
  if (playhead >= 0 && playhead <= len) s += `<line x1="${x(playhead)}" y1="6" x2="${x(playhead)}" y2="${H - 6}" stroke="#f6ede4" stroke-opacity=".5" stroke-width="2"/>`
  $('sbRoll').innerHTML = s
}
