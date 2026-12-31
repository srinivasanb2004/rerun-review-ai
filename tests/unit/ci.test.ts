import { it, expect, describe } from 'vitest'
import { analyzeRuns, renderSummary, verdict } from '../../src/core/ci'
import { parseReport } from '../../src/core/junit'
import { sample } from '../../src/core/sample'

const suite = (cases: Record<string, string>) =>
  parseReport(
    '<testsuite name="Cart">' +
      Object.entries(cases)
        .map(([id, marker]) => '<testcase name="' + id + '">' + marker + '</testcase>')
        .join('') +
      '</testsuite>',
  )

describe('Pull request evidence', () => {
  it('compares the base separately from the two proposed runs', () => {
    const before = suite({ a: '', b: '' })
    const pr = suite({ a: '', b: '', c: '' })
    const m = analyzeRuns(pr, pr, before)
    expect(m).toMatchObject({ base: 2, first: 3, retry: 3, added: 1, removed: 0, regressions: 0 })
    expect(verdict(m)).toBe('clear')
  })
  it('flags a test removed on the branch even when both runs pass', () => {
    const pr = suite({ a: '' })
    const m = analyzeRuns(pr, pr, suite({ a: '', z: '' }))
    expect(m.removed).toBe(1)
    expect(verdict(m)).toBe('review')
  })
  it('separates regressions from recoveries', () => {
    const m = analyzeRuns(suite({ pay: '<failure/>' }), suite({ pay: '' }), suite({ pay: '' }))
    expect(m.regressions).toBe(1)
    expect(m.recovered).toBe(1)
    expect(verdict(m)).toBe('recovered')
  })
  it('blocks a green partial retry', () => {
    const r = sample()
    const m = analyzeRuns(r.original, r.retry)
    expect(m).toMatchObject({
      missing: 3,
      missingFailures: 3,
      retryFailures: 0,
      recovered: 2,
      base: null,
    })
    expect(verdict(m)).toBe('review')
    expect(renderSummary(m)).not.toMatch(/coupon|Checkout|Base branch/)
  })
  it('detects missing previously passing tests and retry-only identities', () => {
    const m = analyzeRuns(suite({ a: '' }), suite({ b: '' }))
    expect(m).toMatchObject({ missing: 1, missingFailures: 0, retryOnly: 1 })
    expect(verdict(m)).toBe('review')
  })
  it('distinguishes a new failure from an error in a new test', () => {
    const m = analyzeRuns(suite({ a: '' }), suite({ a: '<failure/>', b: '<error/>' }))
    expect(m).toMatchObject({ retryFailures: 2, retryOnly: 1, newFailures: 1 })
    expect(verdict(m)).toBe('review')
  })
  it('counts duplicate and skipped identities once across both runs', () => {
    const r = suite({ a: '<skipped/>', b: '<failure/><skipped/>' })
    const m = analyzeRuns(r, r)
    expect(m).toMatchObject({ ambiguous: 1, skipped: 1 })
    expect(verdict(m)).toBe('review')
  })
  it('requires review when the original skip turns into a pass', () => {
    expect(verdict(analyzeRuns(suite({ a: '<skipped/>' }), suite({ a: '' })))).toEqual('review')
  })
})
