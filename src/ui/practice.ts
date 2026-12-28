import { GRADE1_PLAYLIST, MODULES, PATTERNS, RESOURCES, embedUrl, knownChords, pairName, watchUrl } from '../lib/course.ts'
import { type Score, bestAndLast, historyFor, localDate, notionSummary, pairsWithScores } from '../lib/scores.ts'
import { audio, blip } from './audio.ts'
import { $, chordButton, esc, store } from './dom.ts'

let mod = store.get('gp.module', 1)
let pair = 0
let phase: 'idle' | 'count' | 'run' | 'score' = 'idle'
let score = 0
let taps = 0
let timer = 0
let scheduled: OscillatorNode[] = []
let scores: Score[] = store.get<Score[]>('gp.scores', [])
let done = store.get<Record<string, boolean | string>>('gp.done', {})
let watched = store.get<Record<string, boolean>>('gp.lessons', {})
let playing = ''

const W = () => MODULES[mod - 1]
const currentPair = () => W().changes[pair] ?? W().changes[0]
const isDone = (k: string) => done.d === localDate() && !!done[k]
function markDone(k: string, value: boolean): void {
  if (done.d !== localDate()) done = { d: localDate() }
  done[k] = value
  store.set('gp.done', done)
}

export function initPractice(): void {
  $('playlist').setAttribute('href', GRADE1_PLAYLIST)
  $('resources').innerHTML = RESOURCES.map((r) => `<li><a href="${r.url}" target="_blank" rel="noopener">${esc(r.title)}</a>: ${esc(r.what)}</li>`).join('')
  $('lessons').addEventListener('click', (e) => {
    const t = e.target as HTMLElement
    const w = t.closest<HTMLElement>('[data-watched]')
    if (w) {
      const id = w.dataset.watched!
      watched[id] = !watched[id]
      store.set('gp.lessons', watched)
      renderLessons()
      renderModulePicker()
      return
    }
    const p = t.closest<HTMLElement>('[data-play]')
    if (p) {
      playing = playing === p.dataset.play ? '' : p.dataset.play!
      stopMet()
      renderLessons()
      if (playing) $('player').scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  })
  $('modPick').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-mod]')
    if (!b) return
    mod = Number(b.dataset.mod)
    store.set('gp.module', mod)
    pair = 0
    playing = ''
    resetTimer()
    met.bpm = 0
    stopMet()
    render()
  })
  $('steps').addEventListener('click', (e) => {
    const t = e.target as HTMLElement
    const p = t.closest<HTMLElement>('[data-pair]')
    if (p) {
      pair = Number(p.dataset.pair)
      resetTimer()
      render()
      return
    }
    const d = t.closest<HTMLElement>('[data-done]')
    if (d) {
      markDone(d.dataset.done!, !isDone(d.dataset.done!))
      render()
      return
    }
    const sl = t.closest<HTMLElement>('[data-song-lesson]')
    if (sl) {
      e.preventDefault()
      playing = sl.dataset.songLesson!
      stopMet()
      renderLessons()
      $('player').scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    if (t.id === 'metBtn') {
      if (met.on) stopMet()
      else startMet()
      return
    }
    const a = t.closest<HTMLElement>('[data-t]')
    if (a) timerAction(a.dataset.t!)
  })
  $('steps').addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement
    if (t.id === 'bpm') {
      met.bpm = Number(t.value)
      $('bpmV').textContent = String(met.bpm)
    }
    if (t.id === 'score') score = clamp(parseInt(t.value) || 0)
  })
  $('copyNotion').addEventListener('click', async () => {
    const text = notionSummary(scores)
    try {
      await navigator.clipboard.writeText(text)
      $('copyMsg').textContent = 'Copied. Paste it under "Progress log" in the course page.'
    } catch {
      $('copyMsg').textContent = text
    }
  })
  render()
}

const clamp = (n: number) => Math.max(0, Math.min(99, n))

function renderModulePicker(): void {
  $('modPick').innerHTML = MODULES.map((m) => {
    const all = m.lessons.every((l) => watched[l.id])
    return `<button class="chip${all ? ' done' : ''}" data-mod="${m.n}" aria-pressed="${m.n === mod}" aria-label="Module ${m.n}${all ? ', all lessons watched' : ''}">${all ? '✓ ' : ''}${m.n}</button>`
  }).join('')
}

function renderLessons(): void {
  const m = W()
  const n = m.lessons.filter((l) => watched[l.id]).length
  $('lessonCount').textContent = `${n} of ${m.lessons.length} watched`
  const cur = m.lessons.find((l) => l.id === playing)
  // The player loads only when asked: nothing is sent to YouTube until you tap Watch.
  $('player').innerHTML = cur
    ? `<div class="vid"><iframe src="${embedUrl(cur.id)}" title="${esc(cur.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`
    : ''
  $('lessons').innerHTML = m.lessons
    .map((l) => {
      const on = !!watched[l.id]
      return `<li class="${on ? 'done' : ''}"><button class="tick" data-watched="${l.id}" aria-pressed="${on}" aria-label="Watched ${esc(l.title)}">${on ? '✓' : ''}</button>
      <span class="t">${esc(l.title)}${l.songs ? '<span class="songtag">songs</span>' : ''}</span>
      <span class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn sm${playing === l.id ? '' : ' ghost'}" data-play="${l.id}">${playing === l.id ? 'Close' : 'Watch'}</button><a class="small" href="${watchUrl(l.id)}" target="_blank" rel="noopener" aria-label="Open ${esc(l.title)} on YouTube">YouTube</a></span></li>`
    })
    .join('')
}

export function render(): void {
  const w = W()
  $('modTitle').textContent = `Module ${w.n}: ${w.title}`
  $('modFocus').textContent = w.focus
  renderModulePicker()
  renderLessons()
  const pr = currentPair()
  const bl = bestAndLast(scores, pairName(pr))
  const pat = PATTERNS[w.pattern]
  const songLesson = w.lessons.find((l) => l.songs)
  const bpm = met.bpm || w.bpm

  const steps = [
    { k: 'tune', t: 'Tune up', m: '1 min', b: `<p>Every string, every time. <a href="#tune">Open the tuner</a></p>` },
    {
      k: 'shapes', t: 'Shapes', m: '4 min',
      b: `<p>Make each chord slowly, strum once, check every string rings. If one buzzes, press closer to the fret wire. Tap a chord to hear how it should sound.</p>
      <div class="chords sm">${knownChords(mod).map((n) => chordButton(n, 120, w.newChords.includes(n) ? '<span class="new">new</span>' : '')).join('')}</div>`,
    },
    {
      k: 'changes', t: 'One-minute changes', m: '5 min',
      b: `<p>Pick a pair, switch between the two chords for 60 seconds, and count your clean switches.</p>
      <div class="chips">${w.changes.map((p, i) => `<button class="chip" data-pair="${i}" aria-pressed="${p === pr}">${pairName(p)}</button>`).join('')}</div>
      <div class="pair">${chordButton(pr[0], 130)}<div class="arrow">⇄</div>${chordButton(pr[1], 130)}</div>
      <div class="timer" id="timer"></div>
      <p class="muted small center">${bl ? `Last time ${bl.last}, best ${bl.best}.` : 'No score for this pair yet.'}</p>`,
    },
    {
      k: 'song', t: 'Strum and play a song', m: '5 min',
      b: `${w.songs
        .map(
          (s) => `<div class="song"><h3>${esc(s.title)} <span>${esc(s.artist)}</span></h3>
        <div><span class="capo">${s.capo ? `Capo on fret ${s.capo}` : 'No capo'}</span></div>
        ${s.parts.map(([l, c]) => `<div class="row"><span class="muted small lbl">${l}</span><div class="loop">${c.split(' ').map((x) => `<b>${x}</b>`).join('')}</div></div>`).join('')}
        ${s.tip ? `<p class="muted small">${esc(s.tip)}</p>` : ''}
        <a class="small" href="https://open.spotify.com/search/${encodeURIComponent(`${s.title} ${s.artist}`)}" target="_blank" rel="noopener">Find it on Spotify</a></div>`,
        )
        .join('')}
      ${songLesson ? `<p class="small">${w.songs.length ? 'More songs' : 'Songs for this module'}: Justin's <a href="#" data-song-lesson="${songLesson.id}">${esc(songLesson.title)}</a> lesson.</p>` : ''}
      <div class="card inset">
        <div class="row spread"><b>Strum: ${pat.name}</b><span class="muted small">Keep the hand moving down and up; miss the strings on the gaps.</span></div>
        <div class="pat" id="pat" style="grid-template-columns:repeat(${pat.slots.length},minmax(0,1fr))">${[...pat.slots].map((c, i) => `<div class="${c === '-' ? 'rest' : ''}">${c === '-' ? '·' : c}<small>${pat.counts[i]}</small></div>`).join('')}</div>
        <div class="row"><button class="btn" id="metBtn">${met.on ? 'Stop' : 'Start'} strum guide</button>
          <label class="row small nowrap" for="bpm">Speed <input type="range" id="bpm" min="40" max="120" step="2" value="${bpm}"><b id="bpmV">${bpm}</b> bpm</label></div>
      </div>`,
    },
  ]
  $('steps').innerHTML = steps
    .map(
      (s, i) => `<div class="step"><button class="tick" data-done="${s.k}" aria-pressed="${isDone(s.k)}" aria-label="Mark ${s.t} done">${isDone(s.k) ? '✓' : i + 1}</button>
      <div class="card"><h3>${s.t}<span>${s.m}</span></h3>${s.b}</div></div>`,
    )
    .join('')
  renderTimer()
  renderProgress()
}

/* ---------- one-minute timer ---------- */
function resetTimer(): void {
  clearInterval(timer)
  phase = 'idle'
  taps = 0
  scheduled.forEach((o) => {
    try {
      o.stop()
    } catch {
      /* already stopped */
    }
  })
  scheduled = []
}

function renderTimer(): void {
  const el = document.getElementById('timer')
  if (!el) return
  if (phase === 'idle')
    el.innerHTML = `<div id="tsec">60</div><p class="dim">A 3-2-1 count-in, then 60 seconds. A long beep means stop.</p><button class="btn big" data-t="start">Start one minute</button>`
  else if (phase === 'count' || phase === 'run')
    el.innerHTML = `<div id="tsec" class="${phase === 'run' ? 'go' : ''}">${phase === 'run' ? 60 : 3}</div><div id="tlbl" class="dim">${phase === 'run' ? 'Switch!' : 'Get ready…'}</div>
      <button class="tap" data-t="tap" id="tapBtn">Tap after each clean switch<br><span id="tapN">${taps}</span></button>
      <p class="small dim">Tapping is optional; you can also count in your head.</p><button class="btn ghost light" data-t="cancel">Cancel</button>`
  else
    el.innerHTML = `<h3 class="light">How many clean switches?</h3>
      <div class="stepper"><button data-t="dec" aria-label="One less">−</button><input id="score" type="number" inputmode="numeric" min="0" max="99" value="${score}"><button data-t="inc" aria-label="One more">+</button></div>
      <div class="row center"><button class="btn big" data-t="save">Save score</button><button class="btn ghost light" data-t="cancel">Discard</button></div>`
}

function timerAction(a: string): void {
  if (a === 'start') {
    const t = audio().currentTime + 0.05
    scheduled = [blip(t, false), blip(t + 1, false), blip(t + 2, false), blip(t + 3, true, 0.25), blip(t + 63, true, 0.7)]
    taps = 0
    phase = 'count'
    renderTimer()
    const t0 = performance.now()
    clearInterval(timer)
    timer = window.setInterval(() => {
      const el = (performance.now() - t0) / 1000
      const s = document.getElementById('tsec')
      if (!s) return clearInterval(timer)
      if (el < 3) s.textContent = String(3 - Math.floor(el))
      else if (el < 63) {
        if (phase !== 'run') {
          phase = 'run'
          s.className = 'go'
          $('tlbl').textContent = 'Switch!'
        }
        s.textContent = String(Math.ceil(63 - el))
      } else {
        clearInterval(timer)
        scheduled = []
        phase = 'score'
        score = taps
        renderTimer()
      }
    }, 100)
  } else if (a === 'tap') {
    if (phase === 'run') $('tapN').textContent = String(++taps)
  } else if (a === 'cancel') {
    resetTimer()
    renderTimer()
  } else if (a === 'inc' || a === 'dec') {
    score = clamp(score + (a === 'inc' ? 1 : -1))
    $<HTMLInputElement>('score').value = String(score)
  } else if (a === 'save') {
    scores.push({ change: pairName(currentPair()), score, date: localDate(), module: mod, at: new Date().toISOString() })
    store.set('gp.scores', scores)
    resetTimer()
    markDone('changes', true)
    render()
  }
}

/* ---------- progress ---------- */
function renderProgress(): void {
  const el = $('prog')
  const names = pairsWithScores(scores, W().changes.map(pairName))
  $('copyNotion').hidden = !scores.length
  if (!names.length) {
    el.innerHTML = `<p class="muted">No scores yet. Do a one-minute change above and save it.</p>`
    return
  }
  el.innerHTML = names
    .map((n) => {
      const all = historyFor(scores, n)
      const h = all.slice(-14)
      const max = Math.max(...h.map((x) => x.score), 1)
      const best = Math.max(...all.map((x) => x.score))
      return `<div class="prow"><b>${esc(n)}</b><div class="bars" aria-label="${esc(n)} scores: ${h.map((x) => x.score).join(', ')}">${h
        .map((x) => `<i title="${esc(x.date)}: ${x.score}" style="height:${Math.max(6, (x.score / max) * 100)}%"></i>`)
        .join('')}</div><div class="best" title="Best">${best}</div></div>`
    })
    .join('')
}

/* ---------- strum guide: a metronome that lights up the pattern ---------- */
// Clicks are scheduled slightly ahead on the audio clock (steady timing even if the page is
// busy), and the highlight follows the clock in requestAnimationFrame.
const met = { on: false, bpm: 0, next: 0, slot: 0, iv: 0, raf: 0, queue: [] as { t: number; i: number }[] }

function startMet(): void {
  const a = audio()
  met.on = true
  met.bpm = met.bpm || W().bpm
  met.slot = 0
  met.next = a.currentTime + 0.1
  met.queue = []
  met.iv = window.setInterval(schedule, 25)
  schedule()
  met.raf = requestAnimationFrame(draw)
  $('metBtn').textContent = 'Stop strum guide'
}

export function stopMet(): void {
  met.on = false
  clearInterval(met.iv)
  cancelAnimationFrame(met.raf)
  document.querySelectorAll('#pat div').forEach((d) => d.classList.remove('now'))
  const b = document.getElementById('metBtn')
  if (b) b.textContent = 'Start strum guide'
}

function schedule(): void {
  const a = audio()
  const p = PATTERNS[W().pattern]
  while (met.next < a.currentTime + 0.12) {
    const i = met.slot % p.slots.length
    if (i % p.perClick === 0) blip(met.next, p.accents.includes(i), 0.04) // click on the beats, accent on beat 1
    met.queue.push({ t: met.next, i })
    met.next += 60 / met.bpm / p.perClick
    met.slot++
  }
}

function draw(): void {
  if (!met.on) return
  const now = audio().currentTime
  let cur: { t: number; i: number } | undefined
  while (met.queue.length && met.queue[0].t <= now) cur = met.queue.shift()
  if (cur) document.querySelectorAll('#pat div').forEach((d, i) => d.classList.toggle('now', i === cur!.i))
  met.raf = requestAnimationFrame(draw)
}
