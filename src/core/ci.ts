import type { Report } from './junit.ts'
import { issue } from './review.ts'

// Compare full runs, independently of any requirement links in the browser.
export function analyzeRuns(first: Report, retry: Report, base?: Report) {
  const original = [...first.values()]
  const rerun = [...retry.values()]
  const previous = base && [...base.values()]
  const absent = original.filter((t) => !retry.has(t.id))
  const uncertain = new Set(
    [...original, ...rerun].filter((t) => t.result === 'Ambiguous').map((t) => t.id),
  )
  return {
    first: first.size,
    retry: retry.size,
    firstFailures: original.filter(issue).length,
    retryFailures: rerun.filter(issue).length,
    missing: absent.length,
    missingFailures: absent.filter(issue).length,
    recovered: original.filter((t) => issue(t) && retry.get(t.id)?.result === 'Passed').length,
    newFailures: rerun.filter((t) => issue(t) && first.get(t.id)?.result === 'Passed').length,
    retryOnly: rerun.filter((t) => !first.has(t.id)).length,
    skipped: new Set([...original, ...rerun].filter((t) => t.result === 'Skipped').map((t) => t.id))
      .size,
    ambiguous: uncertain.size,
    base: base?.size ?? null,
    added: base ? original.filter((t) => !base.has(t.id)).length : null,
    removed: previous?.filter((t) => !first.has(t.id)).length ?? null,
    regressions: base
      ? original.filter((t) => issue(t) && base.get(t.id)?.result === 'Passed').length
      : null,
  }
}
export type Metrics = ReturnType<typeof analyzeRuns>
export type Verdict = 'review' | 'recovered' | 'clear'

export function verdict(m: Metrics): Verdict {
  if (
    m.missing ||
    m.retryFailures ||
    m.skipped ||
    m.ambiguous ||
    m.removed ||
    m.retryOnly ||
    m.firstFailures !== m.recovered
  )
    return 'review'
  return m.recovered ? 'recovered' : 'clear'
}

export function renderSummary(m: Metrics) {
  const messages = {
    clear: 'The two test runs agree and all reported tests passed.',
    recovered: 'Some tests passed only on retry. Investigate possible instability.',
    review: 'Review the gaps or failures before relying on the retry.',
  }
  return [
    '## Rerun Review AI · ' + verdict(m).toUpperCase(),
    '',
    messages[verdict(m)],
    '',
    '| Test evidence | Count |',
    '| --- | ---: |',
    ...(m.base === null
      ? []
      : [
          '| Base branch tests | ' + m.base + ' |',
          '| Added on first run | ' + m.added + ' |',
          '| Removed or renamed since base | ' + m.removed + ' |',
          '| Previously passing, failed on first run | ' + m.regressions + ' |',
        ]),
    '| First run / retry | ' + m.first + ' / ' + m.retry + ' |',
    '| Failures or errors, first run / retry | ' + m.firstFailures + ' / ' + m.retryFailures + ' |',
    '| Missing from retry | ' + m.missing + ' |',
    '| Originally failed and missing | ' + m.missingFailures + ' |',
    '| Passed only on retry | ' + m.recovered + ' |',
    '| Passed then failed | ' + m.newFailures + ' |',
    '| Retry-only tests | ' + m.retryOnly + ' |',
    '| Skipped on either run | ' + m.skipped + ' |',
    '| Ambiguous identities | ' + m.ambiguous + ' |',
    '',
    'Counts use exact suite, class and test names. Check individual test job logs for details. A passing retry does not establish full coverage.',
    '',
  ].join('\n')
}
