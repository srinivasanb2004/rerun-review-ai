import { it, expect, describe } from 'vitest'
import { parseReport } from '../../src/core/junit'
import { criteriaFrom, evidence, summary, testGaps } from '../../src/core/review'
import { keyword, nearest } from '../../src/core/rank'
import { sample } from '../../src/core/sample'
const wrap = (inside: string) => '<testsuite name="demo">' + inside + '</testsuite>'
const test = (data: string) => wrap('<testcase name="cart">' + data + '</testcase>')
describe('JUnit subset', () => {
  it.each([
    ['', 'Passed'],
    ['<failure/>', 'Failed'],
    ['<error/>', 'Error'],
    ['<skipped/>', 'Skipped'],
    ['<skipped/><failure/>', 'Ambiguous'],
    ['<rerunFailure/>', 'Ambiguous'],
  ])('reads %s as %s', (xml, status) => {
    expect([...parseReport(test(xml)).values()][0].result).toBe(status)
  })
  it('rejects XUnit roots that have another schema', () =>
    expect(() => parseReport('<Run/>')).toThrow())
  it('rejects malformed input', () => expect(() => parseReport('<testsuite>')).toThrow())
  it('rejects entity declarations', () =>
    expect(() => parseReport('<!DOCTYPE testsuite>' + test(''))).toThrow())
  it('rejects blank names', () => expect(() => parseReport(wrap('<testcase name=" "/>'))).toThrow())
  it('rejects an empty test suite', () => expect(() => parseReport(wrap(''))).toThrow())
  it('rejects excessive test counts', () =>
    expect(() => parseReport(wrap('<testcase name="x"/>'.repeat(2001)))).toThrow())
  it('treats unknown statuses conservatively', () =>
    expect([...parseReport(wrap('<testcase name="a" status="notrun"/>')).values()][0].result).toBe(
      'Ambiguous',
    ))
  it('keeps identical names in distinct classes', () =>
    expect(
      parseReport(wrap('<testcase name="x" classname="a"/><testcase name="x" classname="b"/>'))
        .size,
    ).toBe(2))
  it('detects duplicate test identities', () =>
    expect([...parseReport(wrap('<testcase name="x"/>'.repeat(2))).values()][0].result).toBe(
      'Ambiguous',
    ))
})
describe('Evidence', () => {
  it('identifies three missing results despite zero retry failures', () => {
    expect(evidence(sample()).map((x) => x.status)).toEqual([
      'Passed',
      'Missing',
      'Missing',
      'Passed',
      'Missing',
    ])
    expect(testGaps(sample()).missing).toHaveLength(3)
  })
  it('separates a skip from a failure and absence', () =>
    expect(evidence(sample(true)).map((x) => x.status)).toEqual([
      'Passed',
      'Failed',
      'Skipped',
      'Passed',
      'Missing',
    ]))
  it('never infers a link', () =>
    expect(evidence({ ...sample(), links: [] }).every((x) => x.status === 'Unlinked')).toBe(true))
  it('blocks passes from ambiguous originals', () => {
    const r = sample()
    r.original.get(r.links[0]!)!.result = 'Ambiguous'
    expect(evidence(r)[0].status).toBe('Ambiguous')
  })
  it('separates regressions from new identities', () => {
    const r = sample(true)
    r.original.get(r.links[1]!)!.result = 'Passed'
    r.original.delete(r.links[0]!)
    expect(testGaps(r).newFailures).toHaveLength(1)
    expect(testGaps(r).retryOnly).toHaveLength(1)
  })
  it('exports no criterion, title or test names by default', () => {
    const r = sample()
    expect(summary(r)).not.toMatch(/coupon|Checkout/)
    expect(summary(r, true)).toContain('apply_valid_coupon')
  })
  it('strips blank lines', () =>
    expect(criteriaFrom(' first\r\n\nsecond ')).toEqual(['first', 'second']))
  it('limits criteria', () => expect(() => criteriaFrom('x\n'.repeat(51))).toThrow())
  it('rejects duplicate criteria', () => expect(() => criteriaFrom('x\nx')).toThrow())
  it('ranks names by token overlap', () =>
    expect(keyword('apply valid coupon', [...sample().original.values()])[0]).toBe(
      sample().links[0],
    ))
  it('ranks normalized vectors without confirmation', () =>
    expect(
      nearest(
        [0, 1],
        [
          [1, 0],
          [0, 1],
          [0, -1],
        ],
      ),
    ).toEqual([1]))
})
