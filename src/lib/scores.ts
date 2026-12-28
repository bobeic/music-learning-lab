/** One saved one-minute change: how many clean switches between two chords in 60 seconds. */
export interface Score {
  change: string // "A → D"
  score: number
  date: string // YYYY-MM-DD, local
  /** Grade 1 module the score was saved in. */
  module?: number
  /** Scores from the earlier 4-week course carry a week instead. */
  week?: number
  at: string // ISO time saved
}

/** "Module 3", or "Old course week 2" for scores saved before the switch to Grade 1. */
export const stageOf = (s: Score): string => (s.module ? `Module ${s.module}` : `Old course week ${s.week ?? '?'}`)

/** Scores for one chord pair, oldest first. */
export const historyFor = (all: Score[], change: string): Score[] =>
  all.filter((s) => s.change === change).sort((a, b) => a.at.localeCompare(b.at))

export function bestAndLast(all: Score[], change: string): { best: number; last: number } | null {
  const h = historyFor(all, change)
  if (!h.length) return null
  return { best: Math.max(...h.map((s) => s.score)), last: h[h.length - 1].score }
}

/** Pairs to show in the progress list: this module's first, then any others with scores. */
export function pairsWithScores(all: Score[], modulePairs: string[]): string[] {
  return [...new Set([...modulePairs, ...all.map((s) => s.change)])].filter((p) => all.some((s) => s.change === p))
}

/** Local date as YYYY-MM-DD (toISOString would give the UTC date). */
export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Text to paste into a Notion progress log, e.g.
 * "- Module 1: D → A 12, 15 · A → E 9".
 */
export function notionSummary(all: Score[]): string {
  const rank = (s: Score) => (s.module ? 100 + s.module : (s.week ?? 0))
  const stages = [...new Set([...all].sort((a, b) => rank(a) - rank(b)).map(stageOf))]
  return stages
    .map((st) => {
      const inStage = all.filter((s) => stageOf(s) === st)
      const pairs = [...new Set(inStage.map((s) => s.change))]
      const parts = pairs.map((p) => `${p} ${historyFor(inStage, p).map((s) => s.score).join(', ')}`)
      return `- ${st}: ${parts.join(' · ')}`
    })
    .join('\n')
}
