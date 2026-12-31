import type { Metrics } from './ci'
import { verdict } from './ci'

export const samplePr = 'https://github.com/srinivasanb2004/rerun-review-ai/pull/1'

export type PullRequest = { repository: string; number: number; url: string }
const invalid =
  'Use a public GitHub pull request URL such as https://github.com/owner/repo/pull/12.'
export function parsePullRequest(input: string): PullRequest {
  const match =
    /^https:\/\/github\.com\/([a-z0-9-]{1,39})\/([a-z0-9_.-]{1,100})\/pull\/([1-9]\d{0,9})\/?(?:[?#].*)?$/i.exec(
      input.trim(),
    )
  if (!match || ['.', '..'].includes(match[2])) throw Error(invalid)
  const repository = match[1] + '/' + match[2]
  return {
    repository,
    number: Number(match[3]),
    url: 'https://github.com/' + repository + '/pull/' + match[3],
  }
}
export function fromFragment(hash: string) {
  const match = /^#pr=([^/]+\/[^/]+)\/(\d+)$/.exec(hash)
  if (!match) return null
  try {
    return parsePullRequest('https://github.com/' + match[1] + '/pull/' + match[2]).url
  } catch {
    return null
  }
}

type RecordData = {
  run: number
  attempt: number
  head: string
  base: string
  passed: boolean
  counts: Metrics | null
}
const marker = '<!-- rerun-review-ai:v1 -->\n<!-- rr-data:'
const sha = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)
const natural = (value: unknown) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0
const count = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 4000

function validCounts(m: Metrics) {
  if (!m || typeof m !== 'object') return false
  const keys = [
    m.first,
    m.retry,
    m.firstFailures,
    m.retryFailures,
    m.missing,
    m.missingFailures,
    m.recovered,
    m.newFailures,
    m.retryOnly,
    m.skipped,
    m.ambiguous,
  ]
  const delta = [m.base, m.added, m.removed, m.regressions]
  return (
    keys.every(count) &&
    (delta.every((v) => v === null) || delta.every(count)) &&
    m.first > 0 &&
    m.first <= 2000 &&
    m.retry > 0 &&
    m.retry <= 2000 &&
    m.firstFailures <= m.first &&
    m.retryFailures <= m.retry &&
    m.missing <= m.first &&
    m.missingFailures <= m.missing &&
    m.missingFailures <= m.firstFailures &&
    m.recovered <= m.firstFailures &&
    m.newFailures <= m.retryFailures &&
    m.retryOnly <= m.retry &&
    m.first - m.missing === m.retry - m.retryOnly &&
    (m.base === null ||
      (m.base > 0 && m.base <= 2000 && m.base - (m.removed ?? 0) === m.first - (m.added ?? 0)))
  )
}
export function readRecord(comment: {
  user?: { login?: string }
  body?: string
}): RecordData | null {
  if (
    comment?.user?.login !== 'github-actions[bot]' ||
    typeof comment.body !== 'string' ||
    !comment.body.startsWith(marker)
  )
    return null
  const end = comment.body.indexOf(' -->', marker.length)
  if (end < 0 || end > 2200) return null
  try {
    const data: RecordData = JSON.parse(comment.body.slice(marker.length, end))
    if (
      !natural(data.run) ||
      !natural(data.attempt) ||
      !sha(data.head) ||
      !sha(data.base) ||
      typeof data.passed !== 'boolean'
    )
      return null
    if (data.counts !== null && !validCounts(data.counts)) return null
    if (data.passed && (!data.counts || verdict(data.counts) !== 'clear')) return null
    return data
  } catch {
    return null
  }
}

async function get(path: string, signal: AbortSignal) {
  const response = await fetch('https://api.github.com/repos/' + path, {
    headers: { Accept: 'application/vnd.github+json' },
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    signal,
  })
  if (response.status === 404)
    throw Error('Public pull request not found. Check the URL and repository visibility.')
  if (response.status === 403 || response.status === 429)
    throw Error('GitHub limited anonymous requests. Open the PR directly or try again later.')
  if (!response.ok) throw Error('GitHub is unavailable. Try again later.')
  return response.json()
}

export async function loadPullRequest(input: string, signal: AbortSignal) {
  const pr = parsePullRequest(input)
  const data = await get(pr.repository + '/pulls/' + pr.number, signal)
  if (!sha(data.head?.sha) || !sha(data.base?.sha) || data.number !== pr.number)
    throw Error('Unexpected pull request data from GitHub.')
  let record: RecordData | null = null
  for (let page = 1; page <= 10; page++) {
    const comments = await get(
      pr.repository + '/issues/' + pr.number + '/comments?per_page=100&page=' + page,
      signal,
    )
    if (!Array.isArray(comments)) throw Error('Unexpected comment data from GitHub.')
    for (const comment of comments) {
      const candidate = readRecord(comment)
      if (
        candidate &&
        (!record ||
          candidate.run > record.run ||
          (candidate.run === record.run && candidate.attempt > record.attempt))
      )
        record = candidate
    }
    if (comments.length < 100 || record) break
  }
  if (!record)
    throw Error(
      'No Rerun Review report found. Check the Actions tab. The run may still be starting, or this PR may use read-only checks.',
    )
  return {
    ...pr,
    ...record,
    stale:
      record.head !== data.head.sha || (data.state === 'open' && record.base !== data.base.sha),
    runUrl:
      'https://github.com/' +
      pr.repository +
      '/actions/runs/' +
      record.run +
      '/attempts/' +
      record.attempt,
  }
}
export type PRReport = Awaited<ReturnType<typeof loadPullRequest>>
