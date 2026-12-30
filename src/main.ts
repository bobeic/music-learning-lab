import './style.css'
import { EXTRA_CHORDS, MODULES, knownChords } from './lib/course.ts'
import { strum } from './ui/audio.ts'
import { initChordCheck, renderChordCheck, stopChordCheck } from './ui/chordcheck.ts'
import { $, chordButton, store } from './ui/dom.ts'
import { initPractice, stopMet } from './ui/practice.ts'
import { initSingback, renderSingback, stopSingback } from './ui/singback.ts'
import { initSinging, renderSinging, stopSingVideo } from './ui/singing.ts'
import { initSongs, renderSongs, stopSongs } from './ui/songs.ts'
import { initTuner, stopTuner } from './ui/tuner.ts'

const TABS = { practice: 'guitar', tune: 'guitar', chords: 'guitar', check: 'guitar', sing: 'singing', singback: 'singing', songs: 'singing' } as const
type Tab = keyof typeof TABS
const TAGLINE = { guitar: 'Tune, learn the shapes, do your 15 minutes.', singing: 'Warm up, match some notes, sing something.' }

function show(hash: string): void {
  // No tab in the address: open whichever of guitar or singing was used last.
  const t: Tab = hash in TABS ? (hash as Tab) : store.get<string>('area', 'guitar') === 'singing' ? 'sing' : 'practice'
  const area: keyof typeof TAGLINE = TABS[t]
  store.set('area', area)
  for (const x of Object.keys(TABS)) $(`v-${x}`).hidden = x !== t
  document.querySelectorAll<HTMLElement>('nav a').forEach((a) => {
    a.hidden = a.dataset.in !== area
    a.toggleAttribute('aria-current', a.dataset.tab === t)
  })
  document.querySelectorAll<HTMLElement>('.switch a').forEach((a) => a.toggleAttribute('aria-current', a.dataset.area === area))
  $('tagline').textContent = TAGLINE[area]
  if (t !== 'tune') stopTuner()
  if (t !== 'practice') stopMet()
  if (t !== 'singback') stopSingback()
  if (t !== 'check') stopChordCheck()
  if (t !== 'songs') stopSongs()
  if (t === 'singback') renderSingback()
  if (t === 'check') renderChordCheck()
  if (t === 'songs') renderSongs()
  if (t === 'sing') renderSinging()
  else stopSingVideo()
}

let chordFilter = 0
function renderChords(): void {
  // 0 = Grade 1 (all 8), 1..7 = new in that module, 8 = extra song chords
  const labels = ['Grade 1', ...MODULES.map((m) => `Module ${m.n}`), 'Extra']
  $('chPick').innerHTML = labels.map((l, i) => `<button class="chip" data-cf="${i}" aria-pressed="${chordFilter === i}">${l}</button>`).join('')
  const list = chordFilter === 0 ? knownChords(MODULES.length) : chordFilter === 8 ? EXTRA_CHORDS : MODULES[chordFilter - 1].newChords
  $('chordGrid').innerHTML = list.length ? list.map((n) => chordButton(n)).join('') : '<p class="muted">No new chords in this module: it pulls the 8 together.</p>'
}

$('chPick').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-cf]')
  if (!b) return
  chordFilter = Number(b.dataset.cf)
  renderChords()
})
// Any chord box anywhere in the app plays its chord.
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-chord]')
  if (b) strum(b.dataset.chord!)
})

initTuner()
initPractice()
initSinging()
initSingback()
initChordCheck()
void initSongs()
renderChords()
addEventListener('hashchange', () => show(location.hash.slice(1)))
show(location.hash.slice(1))
