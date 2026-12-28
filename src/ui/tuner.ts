import { STRINGS } from '../lib/course.ts'
import { IN_TUNE_CENTS, advice, cents, detectPitch, foldOctave, median, nearestString, noteOf } from '../lib/pitch.ts'
import { audio, pluck } from './audio.ts'
import { $, esc } from './dom.ts'

const ORDINAL = ['6th, thickest', '5th', '4th', '3rd', '2nd', '1st, thinnest']

let stream: MediaStream | null = null
let source: MediaStreamAudioSourceNode | null = null
let analyser: AnalyserNode | null = null
let buf = new Float32Array(4096)
let raf = 0
let lastRun = 0
let lastHeard = 0
let readings: number[] = []
let lock = -1 // -1 = pick the nearest string automatically
let inTuneFrames = 0
let shown = { string: -1, cents: 0 } // smoothed value on screen
const tuned = new Set<number>()

export function initTuner(): void {
  let ticks = ''
  for (let c = -50; c <= 50; c += 10) {
    const a = ((c / 50) * 80 * Math.PI) / 180
    const r2 = c % 50 ? 184 : 192
    ticks += `<line x1="${(200 + Math.sin(a) * 172).toFixed(1)}" y1="${(210 - Math.cos(a) * 172).toFixed(1)}" x2="${(200 + Math.sin(a) * r2).toFixed(1)}" y2="${(210 - Math.cos(a) * r2).toFixed(1)}" stroke="#cdb9a8" stroke-width="2"/>`
  }
  $('ticks').innerHTML = ticks
  renderStrings()

  $('strings').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-str]')
    if (!b) return
    const i = Number(b.dataset.str)
    lock = lock === i ? -1 : i
    pluck(STRINGS[i].freq, undefined, 0.5, 3.2)
    renderStrings()
    $('tSub').textContent =
      lock < 0 ? 'Finding the nearest string by itself.' : `Tuning only the ${STRINGS[i].name} string (${ORDINAL[i]}). Tap it again to go back to automatic.`
  })
  $('micBtn').addEventListener('click', () => (stream ? stopTuner() : void startTuner()))
}

function renderStrings(): void {
  $('strings').innerHTML = STRINGS.map((s, i) => {
    const label = i === 0 ? 'thick' : i === 5 ? 'thin' : `${s.name}${s.octave}`
    return `<button class="str${lock === i ? ' on' : ''}${tuned.has(i) ? ' done' : ''}" data-str="${i}" aria-pressed="${lock === i}">${s.name}<small>${label}</small></button>`
  }).join('')
}

async function startTuner(): Promise<void> {
  const msg = $('micMsg')
  msg.hidden = true
  // Make the audio engine now, while we're still inside the tap. iPhones won't start it later
  // (after waiting for the mic permission), and then the tuner hears only silence.
  const a = audio()
  try {
    // Echo cancellation and noise suppression are made for voices and would bend the pitch.
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
  } catch (e) {
    stream = null
    msg.hidden = false
    msg.textContent =
      (e as DOMException)?.name === 'NotFoundError'
        ? 'No microphone found on this device.'
        : 'The app needs the microphone to hear your guitar. Allow it in your browser settings and try again. You can still tune by ear: tap a string under the dial to hear its note.'
    return
  }
  if (a.state !== 'running') await a.resume()
  source = a.createMediaStreamSource(stream)
  analyser = a.createAnalyser()
  analyser.fftSize = 4096
  buf = new Float32Array(analyser.fftSize)
  source.connect(analyser)
  $('micBtn').textContent = 'Stop tuner'
  $('cents').textContent = 'Listening… pluck a string'
  raf = requestAnimationFrame(tick)
}

export function stopTuner(): void {
  cancelAnimationFrame(raf)
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
  source?.disconnect()
  source = null
  readings = []
  $('micBtn').textContent = 'Start tuner'
}

function tick(now: number): void {
  raf = requestAnimationFrame(tick)
  if (!analyser || now - lastRun < 45) return // about 20 readings a second is plenty
  lastRun = now
  analyser.getFloatTimeDomainData(buf)
  const f = detectPitch(buf, audio().sampleRate)
  const gauge = $('gauge')
  if (f < 0) {
    if (readings.length && now - lastHeard > 900) {
      readings = []
      shown = { string: -1, cents: 0 }
      gauge.classList.remove('intune')
      $('needle').style.transform = 'rotate(0deg)'
    }
    return
  }
  lastHeard = now
  readings.push(foldOctave(f, lock < 0 ? STRINGS.map((x) => x.freq) : [STRINGS[lock].freq]))
  if (readings.length > 5) readings.shift()
  const fm = median(readings)
  const si = lock < 0 ? nearestString(fm) : lock
  const s = STRINGS[si]
  // Smooth what's shown so the needle glides instead of twitching; jump straight to a new string.
  const raw = cents(fm, s.freq)
  shown = si === shown.string ? { string: si, cents: shown.cents + 0.35 * (raw - shown.cents) } : { string: si, cents: raw }
  const c = shown.cents
  $('needle').style.transform = `rotate(${(Math.max(-50, Math.min(50, c)) / 50) * 80}deg)`
  const note = noteOf(fm)
  $('note').innerHTML = `${esc(note.name)}<sub>${note.octave}</sub>`
  $('hz').textContent = `${fm.toFixed(1)} Hz · target ${s.name}${s.octave} ${s.freq} Hz`
  const ok = Math.abs(c) <= IN_TUNE_CENTS
  gauge.classList.toggle('intune', ok)
  $('cents').textContent = advice(c, s.name)
  // Only tick a string off once it has stayed in tune for a moment.
  inTuneFrames = ok ? inTuneFrames + 1 : 0
  if (inTuneFrames >= 8 && !tuned.has(si)) {
    tuned.add(si)
    renderStrings()
  }
}
