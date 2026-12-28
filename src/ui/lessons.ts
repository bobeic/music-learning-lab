import { type Lesson, embedUrl } from '../lib/course.ts'
import { esc } from './dom.ts'

/** The YouTube player. It loads only when asked: nothing is sent to YouTube until you tap Watch. */
export const playerHtml = (l: Lesson | undefined): string =>
  l
    ? `<div class="vid"><iframe src="${embedUrl(l.id)}" title="${esc(l.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`
    : ''

export const watchButtons = (l: Lesson, playing: string, url: string): string =>
  `<span class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn sm${playing === l.id ? '' : ' ghost'}" data-play="${l.id}">${playing === l.id ? 'Close' : 'Watch'}</button><a class="small" href="${url}" target="_blank" rel="noopener" aria-label="Open ${esc(l.title)} on YouTube">YouTube</a></span>`

/** One row per lesson: tick, title, Watch button, YouTube link. `note` adds small text after the title. */
export const lessonRows = <T extends Lesson>(lessons: T[], watched: Record<string, boolean>, playing: string, url: (id: string) => string, note: (l: T) => string): string =>
  lessons
    .map((l) => {
      const on = !!watched[l.id]
      return `<li class="${on ? 'done' : ''}"><button class="tick" data-watched="${l.id}" aria-pressed="${on}" aria-label="Watched ${esc(l.title)}">${on ? '✓' : ''}</button>
      <span class="t">${esc(l.title)}${note(l)}</span>
      ${watchButtons(l, playing, url(l.id))}</li>`
    })
    .join('')
