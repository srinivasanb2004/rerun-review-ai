import { describe, it, expect } from 'vitest'
import { fromFragment, parsePullRequest, readRecord, samplePr } from '../../src/core/pullRequest'
import { analyzeRuns } from '../../src/core/ci'
import { sample } from '../../src/core/sample'

const { original, retry } = sample()
const record = {
  head: 'a'.repeat(40),
  base: 'b'.repeat(40),
  run: 123,
  attempt: 1,
  passed: false,
  counts: analyzeRuns(original, retry),
}
function comment(data: unknown, user = 'github-actions[bot]') {
  return {
    user: { login: user },
    body:
      '<!-- rerun-review-ai:v1 -->\n<!-- rr-data:' +
      JSON.stringify(data) +
      ' -->\n## Rerun Review AI',
  }
}
describe('GitHub PR integration', () => {
  it('accepts a PR link and removes tracking and comment fragments', () => {
    expect(parsePullRequest(samplePr + '?ref=share#issuecomment-1').url).toBe(samplePr)
    expect(fromFragment('#pr=srinivasanb2004/rerun-review-ai/1')).toBe(samplePr)
  })
  it.each([
    'https://example.com/example/repo/pull/12',
    'https://github.com/owner/../pull/1',
    'https://github.com/owner/name/issues/1',
    'https://github.com/owner/name/pull/0',
  ])('rejects %s', (url) => {
    expect(() => parsePullRequest(url)).toThrow()
  })
  it('accepts a counts-only report from the Actions bot', () => {
    expect(readRecord(comment(record))).toEqual(record)
  })
  it('ignores copied reports from other authors', () => {
    expect(readRecord(comment(record, 'other'))).toBeNull()
  })
  it('rejects contradictory counts and unexpected values', () => {
    expect(readRecord(comment({ ...record, passed: true }))).toBeNull()
    expect(readRecord(comment({ ...record, counts: { ...record.counts, missing: 0 } }))).toBeNull()
    expect(readRecord(comment({ ...record, run: 'https://example.com' }))).toBeNull()
    expect(
      readRecord({
        user: { login: 'github-actions[bot]' },
        body: '<!-- rerun-review-ai:v1 -->\n<!-- rr-data:{ -->',
      }),
    ).toBeNull()
  })
})
