import { COOLDOWN, SING_MODULES, SING_RESOURCES, type SingLesson, type Voice, WARMUPS } from '../lib/singing.ts'
import { EXERCISES, percent, singHistory } from '../lib/singback.ts'
import { localDate } from '../lib/scores.ts'
import { $, esc, store } from './dom.ts'
import { lessonRows, playerHtml, watchButtons } from './lessons.ts'
import { chooseExercise, singScores } from './singback.ts'

let mod = store.get('sg.module', 1)
let watched = store.get<Record<string, boolean>>('sg.lessons', {})
let done = store.get<Record<string, boolean | string>>('sg.done', {})
/** The video that is open, and where: in the lesson list or inside a practice step. */
let playing = { id: '', at: '' }

const M = () => SING_MODULES[mod - 1]
const url = (id: string) => `https://www.youtube.com/watch?v=${id}`
const by = (l: SingLesson) => `<span class="by">${esc(l.by)} · ${l.mins} min</span>`
const isDone = (k: string) => done.d === localDate() && !!done[k]

export const voice = (): Voice => store.get<Voice>('sg.voice', 'low')

export function initSinging(): void {
  $('sgResources').innerHTML = SING_RESOURCES.map((r) => `<li><a href="${r.url}" target="_blank" rel="noopener">${esc(r.title)}</a>: ${esc(r.what)}</li>`).join('')
  $('v-sing').addEventListener('click', (e) => {
    const t = e.target as HTMLElement
    const hit = (attr: string) => t.closest<HTMLElement>(`[data-${attr}]`)?.dataset[attr]
    const m = hit('mod')
    const w = hit('watched')
    const p = hit('play')
    const d = hit('done')
    if (m) {
      mod = Number(m)
      store.set('sg.module', mod)
      playing = { id: '', at: '' }
    } else if (w) {
      watched = { ...watched, [w]: !watched[w] }
      store.set('sg.lessons', watched)
    } else if (p) {
      const at = t.closest<HTMLElement>('[data-at]')!.dataset.at!
      playing = playing.id === p && playing.at === at ? { id: '', at: '' } : { id: p, at }
    } else if (d) {
      done = { ...(done.d === localDate() ? done : { d: localDate() }), [d]: !isDone(d) }
      store.set('sg.done', done)
    } else if (hit('voice')) {
      store.set('sg.voice', hit('voice'))
      playing = { id: '', at: '' }
    } else if (t.closest('#toSingback')) {
      chooseExercise(M().exercise)
      return
    } else return
    renderSinging()
    if (p && playing.id) document.querySelector('#v-sing .vid')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  })
}

/** Close any open video, so it doesn't play on behind another tab. */
export function stopSingVideo(): void {
  if (!playing.id) return
  playing = { id: '', at: '' }
  renderSinging()
}

const openIn = (at: string) => (playing.at === at ? playing.id : '')
const videoRows = (at: string, list: SingLesson[]) =>
  `<div data-at="${at}">${playerHtml(list.find((l) => l.id === openIn(at)))}${list.map((l) => `<div class="vrow"><span class="t">${esc(l.title)}${by(l)}</span>${watchButtons(l, openIn(at), url(l.id))}</div>`).join('')}</div>`

export function renderSinging(): void {
  const m = M()
  $('sgPick').innerHTML = SING_MODULES.map((x) => {
    const all = x.lessons.every((l) => watched[l.id])
    return `<button class="chip${all ? ' done' : ''}" data-mod="${x.n}" aria-pressed="${x.n === mod}" aria-label="Module ${x.n}${all ? ', all lessons watched' : ''}">${all ? '✓ ' : ''}${x.n}</button>`
  }).join('')
  $('sgTitle').textContent = `Module ${m.n}: ${m.title}`
  $('sgFocus').textContent = m.focus
  $('sgCount').textContent = `${m.lessons.filter((l) => watched[l.id]).length} of ${m.lessons.length} watched`
  $('sgPlayer').innerHTML = playerHtml(m.lessons.find((l) => l.id === openIn('lessons')))
  $('sgLessons').innerHTML = lessonRows(m.lessons, watched, openIn('lessons'), url, by)
  $('sgReady').textContent = m.ready

  const v = voice()
  $('sgVoice').innerHTML = (['low', 'high'] as const).map((x) => `<button class="chip" data-voice="${x}" aria-pressed="${v === x}">${x === 'low' ? 'Lower voice' : 'Higher voice'}</button>`).join('')
  const ex = EXERCISES[m.exercise]
  const h = singHistory(singScores(), m.exercise)
  const daily = m.lessons.find((l) => l.id === m.daily)!
  const steps = [
    { k: 'warm', t: 'Warm up', m: '5 to 10 min', b: `<p>Sing along gently. Don't push for the high ones.</p>${videoRows('warm', WARMUPS[v])}` },
    {
      k: 'back', t: 'Sing it back', m: '3 min',
      b: `<p><b>${ex.name}.</b> ${ex.what} The app listens and shows which notes were in tune.</p>
      <p class="muted small">${h.length ? `Last time ${percent(h[h.length - 1])}%, best ${Math.max(...h.map(percent))}%.` : 'No score yet.'}</p>
      <a class="btn" id="toSingback" href="#singback">Open the exercise</a>`,
    },
    { k: 'daily', t: "This module's exercise", m: `${daily.mins} min`, b: `<p>The same video each day. It gets easier because you repeat it.</p>${videoRows('daily', [daily])}` },
    {
      k: 'song', t: 'Sing a song', m: '5 min',
      b: `<p>${esc(m.songTask)}</p><p class="small">Want to know how you did? <a href="#songs">Sing a song with feedback</a>.</p>${m.songs
        .map((s) => `<div class="song"><h3>${esc(s.title)} <span>${esc(s.artist)}</span></h3><p class="muted small">${esc(s.tip)}</p>
        <a class="small" href="https://open.spotify.com/search/${encodeURIComponent(`${s.title} ${s.artist}`)}" target="_blank" rel="noopener">Find it on Spotify</a></div>`)
        .join('')}<div style="margin-top:12px"><p class="muted small">Sung for a while? Finish with this.</p>${videoRows('cool', [COOLDOWN[v]])}</div>`,
    },
  ]
  $('sgSteps').innerHTML = steps
    .map(
      (s, i) => `<div class="step"><button class="tick" data-done="${s.k}" aria-pressed="${isDone(s.k)}" aria-label="Mark ${s.t} done">${isDone(s.k) ? '✓' : i + 1}</button>
      <div class="card"><h3>${s.t}<span>${s.m}</span></h3>${s.b}</div></div>`,
    )
    .join('')
}
