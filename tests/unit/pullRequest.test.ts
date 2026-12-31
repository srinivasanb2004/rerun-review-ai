import { describe, it, expect } from 'vitest'
import {
  parseInline,
  fromFragment,
  parsePullRequest,
  readRecord,
  samplePr,
} from '../../src/core/pullRequest'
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
    expect(fromFragment('#pr=srinivasanb2004/rerun-review-ai/2')).toBe(samplePr)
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

describe('AI review payloads', () => {
  const code = { files: 2, lines: 60, groups: 3, blockers: 1, total: 2 }
  const note = {
    user: { login: 'github-actions[bot]' },
    id: 77,
    line: 42,
    path: 'src/app.ts',
    commit_id: record.head,
    side: 'RIGHT',
    body: '<!-- rr-inline:v1 -->\n**AI suggestion**\n\n`This comparison always fails`\n\nSuggested fix · `Use Number.isNaN`',
  }
  it('accepts a bounded code summary and a matching inline comment', () => {
    expect(readRecord(comment({ ...record, code }))?.code).toEqual(code)
    expect(parseInline(note, record.head)).toMatchObject({
      id: 77,
      path: 'src/app.ts',
      line: 42,
      fix: 'Use Number.isNaN',
    })
  })
  it('ignores stale, copied and off-side comments', () => {
    for (const patch of [
      { user: { login: 'other' } },
      { side: 'LEFT' },
      { commit_id: record.base },
      { commit_id: record.head, original_commit_id: record.base },
      { line: null },
      { body: 'fake' },
    ])
      expect(parseInline({ ...note, ...patch }, record.head)).toBeNull()
  })
  it('rejects impossible counts and a passing report with lint blockers', () => {
    for (const patch of [{ files: -2 }, { total: 100 }, { total: 0 }, { groups: 'not a number' }])
      expect(readRecord(comment({ ...record, code: { ...code, ...patch } }))).toBeNull()
    expect(
      readRecord(comment({ ...record, counts: analyzeRuns(retry, retry), passed: true, code })),
    ).toBeNull()
  })
})
