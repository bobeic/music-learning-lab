/** One saved one-minute change: how many clean switches between two chords in 60 seconds. */
export interface Score {
  change: string // "A → D"
  score: number
  date: string // YYYY-MM-DD, local
  week: number
  at: string // ISO time saved
}

/** Scores for one chord pair, oldest first. */
export const historyFor = (all: Score[], change: string): Score[] =>
  all.filter((s) => s.change === change).sort((a, b) => a.at.localeCompare(b.at))

export function bestAndLast(all: Score[], change: string): { best: number; last: number } | null {
  const h = historyFor(all, change)
  if (!h.length) return null
  return { best: Math.max(...h.map((s) => s.score)), last: h[h.length - 1].score }
}

/** Pairs to show in the progress list: this week's first, then any others with scores. */
export function pairsWithScores(all: Score[], weekPairs: string[]): string[] {
  return [...new Set([...weekPairs, ...all.map((s) => s.change)])].filter((p) => all.some((s) => s.change === p))
}

/** Local date as YYYY-MM-DD (toISOString would give the UTC date). */
export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Text to paste into the "Progress log" on the Notion course page, e.g.
 * "- Week 1: A → D 12, 15 · D → E 9".
 */
export function notionSummary(all: Score[]): string {
  const weeks = [...new Set(all.map((s) => s.week))].sort((a, b) => a - b)
  return weeks
    .map((w) => {
      const inWeek = all.filter((s) => s.week === w)
      const pairs = [...new Set(inWeek.map((s) => s.change))]
      const parts = pairs.map((p) => `${p} ${historyFor(inWeek, p).map((s) => s.score).join(', ')}`)
      return `- Week ${w}: ${parts.join(' · ')}`
    })
    .join('\n')
}
