import { CHORDS } from '../lib/course.ts'

export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T

/** Escape text before it goes into an HTML string. */
export const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const v = localStorage.getItem(key)
      return v == null ? fallback : (JSON.parse(v) as T)
    } catch {
      return fallback
    }
  },
  set(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* private mode or full: the app still works, it just forgets */
    }
  },
}

/** A chord box: strings top to bottom of the neck, nut at the top, dots show fret and finger. */
export function diagram(name: string, width = 150): string {
  const c = CHORDS[name]
  const L = 22, R = 128, T = 34, H = 26
  const x = (i: number) => L + (i * (R - L)) / 5
  const tab = c.frets.map((f) => (f < 0 ? 'x' : f)).join(' ')
  let s = `<svg viewBox="0 0 150 ${T + H * 4 + 10}" width="${width}" role="img" aria-label="${esc(name)} chord: ${tab}">`
  for (let i = 0; i < 6; i++) s += `<line x1="${x(i)}" y1="${T}" x2="${x(i)}" y2="${T + H * 4}" stroke="currentColor" stroke-opacity=".55" stroke-width="${1.6 - i * 0.15}"/>`
  for (let j = 1; j <= 4; j++) s += `<line x1="${L}" y1="${T + j * H}" x2="${R}" y2="${T + j * H}" stroke="currentColor" stroke-opacity=".35" stroke-width="1.5"/>`
  s += `<rect x="${L - 1}" y="${T - 5}" width="${R - L + 2}" height="6" rx="2" fill="currentColor"/>`
  c.frets.forEach((f, i) => {
    if (f < 0) s += `<text x="${x(i)}" y="${T - 12}" text-anchor="middle" font-size="16" fill="currentColor" opacity=".6">×</text>`
    else if (f === 0) s += `<circle cx="${x(i)}" cy="${T - 17}" r="5" fill="none" stroke="currentColor" stroke-width="1.6"/>`
    else
      s += `<circle cx="${x(i)}" cy="${T + (f - 0.5) * H}" r="10" fill="#ff5a36"/><text x="${x(i)}" y="${T + (f - 0.5) * H + 5}" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">${c.fingers[i] || ''}</text>`
  })
  return s + '</svg>'
}

export const chordButton = (name: string, width = 150, extra = ''): string =>
  `<button class="chord" data-chord="${esc(name)}"><div class="nm">${esc(name)}${extra}</div>${diagram(name, width)}</button>`
