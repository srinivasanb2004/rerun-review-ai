import { describe, expect, it } from 'vitest'
import { parseReport, readReport, LIMIT } from '../../src/core/junit'
import { checklist, comparisonWarning, evidence, followUps, summary } from '../../src/core/review'
import { nearest } from '../../src/core/rank'
import { sample } from '../../src/core/sample'

const xml = (name: string, outcome = '') =>
  '<testsuite name="Checkout"><testcase classname="CheckoutFlow" name="' +
  name +
  '">' +
  outcome +
  '</testcase></testsuite>'

describe('Report comparison safeguards', () => {
  it('rejects a test hidden inside log content', () => {
    expect(() =>
      parseReport('<testsuite><system-out><testcase name="log"/></system-out></testsuite>'),
    ).toThrow()
  })
  it('treats plain text outcomes as ambiguous', () => {
    expect([...parseReport(xml('a', 'FAILED')).values()][0].result).toBe('Ambiguous')
  })
  it('detects unrelated reports and keeps that warning in redacted exports', () => {
    const r = { ...sample(), retry: parseReport(xml('unrelated_payment')) }
    expect(comparisonWarning(r)).toContain('No shared')
    expect(summary(r)).toContain('No shared')
    expect(summary(r)).not.toContain('unrelated_payment')
    expect(evidence(r).every((x) => x.status === 'Missing')).toBe(true)
  })
  it('warns when all identities and outcomes coincide, irrespective of order', () => {
    const r = sample()
    r.retry = new Map([...r.original].reverse())
    expect(comparisonWarning(r)).toContain('identical')
    expect(comparisonWarning(sample())).toBe('')
  })
  it('rejects an oversized file before loading its contents', async () => {
    await expect(readReport(new File(['x'.repeat(LIMIT + 1)], 'example.xml'))).rejects.toThrow(
      /2 MiB/,
    )
  })
  it('distinguishes nested suite paths containing punctuation', () => {
    const report = parseReport(
      '<testsuites><testsuite name="a / b"><testcase name="c"/></testsuite><testsuite name="a"><testsuite name="b"><testcase name="c"/></testsuite></testsuite></testsuites>',
    )
    expect(report.size).toBe(2)
  })
  it('abstains on weak similarities', () => {
    expect(
      nearest(
        [1, 0],
        [
          [0, 1],
          [-1, 0],
        ],
      ),
    ).toEqual([])
  })
  it('sorts strong similarities and caps results at three', () => {
    expect(
      nearest(
        [1, 0],
        [
          [0.6, 0.8],
          [0.8, 0.6],
          [1, 0],
          [0.6, -0.8],
        ],
      ),
    ).toEqual([2, 1, 0])
  })
})
describe('Follow-up checklist', () => {
  it('keeps failed, skipped and missing outcomes separate', () => {
    const r = sample(true)
    expect(followUps(r).map((item) => item.retry)).toEqual(['Failed', 'Skipped', 'Missing'])
    expect(checklist(r)).not.toContain('apply_valid_coupon')
  })
  it('does not double-count multiple links to one test', () => {
    const r = sample()
    r.links.fill(r.links[1])
    expect(followUps(r)).toHaveLength(3)
    expect(checklist(r).match(/reject_expired_coupon/g)).toHaveLength(1)
  })
  it('lists retry-only failures, unlinked criteria and missing failed tests', () => {
    const r = sample()
    r.links.fill(null)
    r.retry = parseReport(xml('new_test', '<error/>'))
    expect(followUps(r)).toHaveLength(6)
    expect(checklist(r)).toContain('Retry-only failure')
    expect(checklist(r)).toContain(r.criteria[0])
  })
  it('includes a missing prior pass only if a criterion needs it', () => {
    const r = sample()
    r.original.get(r.links[1]!)!.result = 'Passed'
    expect(followUps(r)).toHaveLength(3)
    r.links[1] = null
    expect(followUps(r)).toHaveLength(2)
  })
  it('flags ambiguous originals even when the retry passed', () => {
    const r = sample()
    r.original.get(r.links[0]!)!.result = 'Ambiguous'
    expect(followUps(r)[0].reason).toContain('Inspect identity')
  })
  it('identifies new failures and excludes confirmed recoveries', () => {
    const r = sample(true)
    r.original.get(r.links[1]!)!.result = 'Passed'
    expect(followUps(r)[0].reason).toBe('New failure')
    r.retry.get(r.links[1]!)!.result = 'Passed'
    expect(followUps(r)).toHaveLength(2)
  })
})
