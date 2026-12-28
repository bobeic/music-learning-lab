import './style.css'
import { EXTRA_CHORDS, MODULES, knownChords } from './lib/course.ts'
import { strum } from './ui/audio.ts'
import { $, chordButton } from './ui/dom.ts'
import { initPractice, stopMet } from './ui/practice.ts'
import { initTuner, stopTuner } from './ui/tuner.ts'

const TABS = ['practice', 'tune', 'chords'] as const

function show(tab: string): void {
  const t = (TABS as readonly string[]).includes(tab) ? tab : 'practice'
  for (const x of TABS) $(`v-${x}`).hidden = x !== t
  document.querySelectorAll<HTMLElement>('nav a').forEach((a) => a.toggleAttribute('aria-current', a.dataset.tab === t))
  if (t !== 'tune') stopTuner()
  if (t !== 'practice') stopMet()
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
renderChords()
addEventListener('hashchange', () => show(location.hash.slice(1)))
show(location.hash.slice(1))
