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
export function summary(r: Review, details = false) {
  const rows = evidence(r),
    gaps = testGaps(r)
  const statuses = [...new Set(rows.map((x) => x.status))]
  return [
    'Rerun Review AI' + (r.sample ? ' · fictional sample' : ''),
    details ? r.title : 'Counts only',
    rows.length +
      ' acceptance criteria · ' +
      rows.filter((x) => x.status !== 'Passed').length +
      ' need review',
    ...statuses.map((s) => s + ' — ' + rows.filter((x) => x.status === s).length),
    'Original failures missing from retry — ' + gaps.missing.length,
    'New failures among originally passing tests — ' + gaps.newFailures.length,
    'Retry-only identities — ' + gaps.retryOnly.length,
    'Ambiguous test identities — ' + gaps.ambiguous.size,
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
