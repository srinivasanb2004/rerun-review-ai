import type { Outcome, Report, TestCase } from './junit'
export type Status = Outcome | 'Missing' | 'Unlinked'
export interface Review {
  title: string
  sample: boolean
  criteria: string[]
  original: Report
  retry: Report
  files: [string, string]
  links: (string | null)[]
}
export function criteriaFrom(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
  if (!lines.length || lines.length > 50 || lines.some((x) => x.length > 300))
    throw Error('Provide 1 to 50 criteria, up to 300 characters each.')
  if (new Set(lines).size < lines.length) throw Error('Remove repeated criteria.')
  return lines
}
export function evidence(r: Review) {
  return r.criteria.map((text, i) => {
    const id = r.links[i]
    const test = id ? r.original.get(id) : undefined
    const retry = id ? r.retry.get(id) : undefined
    const status: Status = !test
      ? 'Unlinked'
      : test.result === 'Ambiguous'
        ? 'Ambiguous'
        : (retry?.result ?? 'Missing')
    return { text, i, test, retry, status }
  })
}
export type Row = ReturnType<typeof evidence>[number]
export const issue = (t?: TestCase) => t?.result === 'Failed' || t?.result === 'Error'
export function testGaps(r: Review) {
  const missing = [...r.original.values()].filter((t) => issue(t) && !r.retry.has(t.id))
  const newFailures = [...r.retry.values()].filter(
    (t) => issue(t) && r.original.get(t.id)?.result === 'Passed',
  )
  const retryOnly = [...r.retry.values()].filter((t) => !r.original.has(t.id))
  const ambiguous = new Set(
    [...r.original.values(), ...r.retry.values()]
      .filter((t) => t.result === 'Ambiguous')
      .map((t) => t.id),
  )
  return { missing, newFailures, retryOnly, ambiguous }
}
export const nameOf = (t: TestCase) => [t.suite, t.group, t.name].filter(Boolean).join(' / ')
export function comparisonWarning(r: Review) {
  const shared = [...r.original.values()].filter((t) => r.retry.has(t.id))
  if (!shared.length)
    return 'No shared test identities. Check the reports, suite paths and class names before reviewing.'
  if (
    shared.length === r.original.size &&
    shared.length === r.retry.size &&
    shared.every((t) => r.retry.get(t.id)?.result === t.result)
  )
    return 'Both reports have identical test identities and outcomes. Check that you selected two different runs.'
  return ''
}

// One entry per test, including failures the reviewer has not linked to a criterion.
export function followUps(r: Review) {
  const linked = new Set(r.links)
  const ids = new Set([...r.original.keys(), ...r.retry.keys()])
  return Array.from(ids).flatMap((id) => {
    const before = r.original.get(id)
    const after = r.retry.get(id)
    const test = before ?? after!
    const ambiguous = before?.result === 'Ambiguous' || after?.result === 'Ambiguous'
    if (!ambiguous && after?.result === 'Passed') return []
    if (!after && !ambiguous && !issue(before) && !linked.has(id)) return []
    const reason = ambiguous
      ? 'Inspect identity or outcome'
      : !after
        ? 'Missing from retry'
        : after.result === 'Skipped'
          ? 'Check skip reason'
          : !before
            ? 'Retry-only failure'
            : before.result === 'Passed'
              ? 'New failure'
              : 'Inspect retry failure'
    return [
      { test, reason, original: before?.result ?? 'Absent', retry: after?.result ?? 'Missing' },
    ]
  })
}

export function checklist(r: Review) {
  const items = followUps(r)
  const unlinked = evidence(r).filter((x) => x.status === 'Unlinked')
  return [
    'Rerun Review AI · Follow-up checklist' + (r.sample ? ' · fictional sample' : ''),
    r.title,
    comparisonWarning(r),
    'Test identities to check — ' + items.length,
    ...items.map(
      ({ test, reason, original, retry }) =>
        '[ ] ' + nameOf(test) + '\n    ' + original + ' → ' + retry + ' · ' + reason,
    ),
    'Unlinked requirements — ' + unlinked.length,
    ...unlinked.map((x) => '[ ] ' + x.text),
    'Check the revision, environment and test selection in CI before making a decision.',
  ]
    .filter(Boolean)
    .join('\n')
}

export function summary(r: Review, details = false) {
  const rows = evidence(r),
    gaps = testGaps(r)
  const statuses = [...new Set(rows.map((x) => x.status))]
  return [
    'Rerun Review AI' + (r.sample ? ' · fictional sample' : ''),
    details ? r.title : 'Counts only',
    ...(comparisonWarning(r) ? [comparisonWarning(r)] : []),
    rows.length +
      ' acceptance criteria · ' +
      rows.filter((x) => x.status !== 'Passed').length +
      ' need review',
    ...statuses.map((s) => s + ' — ' + rows.filter((x) => x.status === s).length),
    'Original failures missing from retry — ' + gaps.missing.length,
    'New failures among originally passing tests — ' + gaps.newFailures.length,
    'Retry-only identities — ' + gaps.retryOnly.length,
    'Ambiguous test identities — ' + gaps.ambiguous.size,
    'Distinct tests to check — ' + followUps(r).length,
    ...(details
      ? rows.map((x) =>
          [x.text, x.test ? nameOf(x.test) : 'No link', x.test?.result ?? '—', x.status].join(
            ' | ',
          ),
        )
      : []),
    'Passing evidence refers only to the linked test. Missing means absent from this report. No release decision is implied.',
  ].join('\n')
}
