import './style.css'
import { WEEKS } from './lib/course.ts'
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
  $('chPick').innerHTML = ['All', 'Week 1', 'Week 2', 'Week 3', 'Week 4']
    .map((l, i) => `<button class="chip" data-cf="${i}" aria-pressed="${chordFilter === i}">${l}</button>`)
    .join('')
  const list = chordFilter ? WEEKS[chordFilter - 1].chords : WEEKS.flatMap((w) => w.chords)
  $('chordGrid').innerHTML = list.map((n) => chordButton(n)).join('')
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
