import type { TestCase } from './junit'
export const simplify = (s: string) =>
  s
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
const words = (s: string) =>
  new Set(
    simplify(s)
      .split(/\s+/)
      .filter((x) => x.length > 1 && !['the', 'an', 'for', 'to', 'of', 'in', 'and'].includes(x)),
  )
export function keyword(query: string, tests: TestCase[]) {
  const tokens = words(query)
  return tests
    .map((t) => {
      const labels = words(t.name + ' ' + t.group)
      const n = [...tokens].filter((w) => labels.has(w)).length
      return { t, score: n / Math.max(1, tokens.size + labels.size - n) }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.t.id)
}
// Inputs are L2-normalized. This is a similarity cutoff, not a probability.
export const MIN_SIMILARITY = 0.35
export function nearest(query: number[], vectors: number[][]) {
  return vectors
    .map((v, i) => ({ i, score: v.reduce((s, n, j) => s + n * query[j], 0) }))
    .filter(({ score }) => score >= MIN_SIMILARITY)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.i)
}
