import { useState, useEffect, type FormEvent } from 'react'
import {
  ArrowUpRight,
  GitPullRequest,
  CodeXml,
  RefreshCw,
  CircleCheck,
  Info,
  ExternalLink,
} from 'lucide-react'
import { Dialog } from './Dialog'
import { loadPullRequest, parsePullRequest, samplePr, type PRReport } from '../core/pullRequest'

function ReportCard({ report }: { report: PRReport }) {
  const m = report.counts
  const good = report.passed && !report.stale
  const label = report.stale
    ? 'Outdated report'
    : !m
      ? 'Analysis incomplete'
      : good
        ? 'Checks passed'
        : 'Needs review'
  return (
    <section className="pr-card" aria-label="Pull request evidence">
      <div className="between pr-meta">
        <a href={report.url} target="_blank" rel="noreferrer">
          {report.repository} #{report.number}
          <ArrowUpRight />
        </a>
        <code>{report.head.slice(0, 7)}</code>
      </div>
      <div className={'pr-verdict ' + (good ? 'ok' : 'attention')}>
        {good ? <CircleCheck /> : <Info />}
        <strong>{label}</strong>
      </div>
      {report.stale ? (
        <p>The report predates a change to this PR. Wait for a new check before relying on it.</p>
      ) : !m ? (
        <p>GitHub did not produce a valid comparison. Check the workflow log.</p>
      ) : !good ? (
        <p>Inspect the test and code checks on GitHub before merging.</p>
      ) : (
        <p>Both runs passed with the same test identities.</p>
      )}
      {report.code && !report.stale && (
        <section className="code-findings" aria-label="AI line review">
          <div className="between">
            <strong>
              <CodeXml /> AI line review
            </strong>
            <a href={report.url + '/files'} target="_blank" rel="noreferrer">
              View diff <ArrowUpRight />
            </a>
          </div>
          {report.code.lines === 0 ? (
            <p>No supported source additions.</p>
          ) : (
            <>
              <p>
                Qwen2.5-Coder reviewed {report.code.lines} changed lines in {report.code.files}{' '}
                {report.code.files === 1 ? 'file' : 'files'}.
              </p>
              <div className="code-counts">
                <span>
                  {report.code.total} {report.code.total === 1 ? 'finding' : 'findings'}
                </span>
                <span>
                  {report.code.blockers} blocking lint{' '}
                  {report.code.blockers === 1 ? 'error' : 'errors'}
                </span>
              </div>
              {report.notes.map((note) => (
                <details key={note.id} className="code-note">
                  <summary>
                    {note.path}:{note.line}
                  </summary>
                  <small>{note.label}</small>
                  <p>{note.problem}</p>
                  <p>
                    <b>Suggested fix</b> · {note.fix}
                  </p>
                  <a href={report.url + '#discussion_r' + note.id} target="_blank" rel="noreferrer">
                    Open inline comment <ExternalLink />
                  </a>
                </details>
              ))}
              {report.notes.length < report.code.total && (
                <p>See the GitHub diff and run summary for all findings.</p>
              )}
              <small>AI suggestions are advisory. Check the code before applying a fix.</small>
            </>
          )}
        </section>
      )}
      {m && (
        <>
          <div className="pr-metrics">
            <div>
              First run<strong>{m.first}</strong>
            </div>
            <div>
              Retry<strong>{m.retry}</strong>
            </div>
            <div>
              Missing<strong>{m.missing}</strong>
            </div>
          </div>
          <dl>
            {m.base !== null && (
              <>
                <div>
                  <dt>Base tests</dt>
                  <dd>{m.base}</dd>
                </div>
                <div>
                  <dt>Added / removed since base</dt>
                  <dd>
                    {m.added} / {m.removed}
                  </dd>
                </div>
                <div>
                  <dt>Base passes that now fail</dt>
                  <dd>{m.regressions}</dd>
                </div>
              </>
            )}
            <div>
              <dt>Failures or errors, first / retry</dt>
              <dd>
                {m.firstFailures} / {m.retryFailures}
              </dd>
            </div>
            <div>
              <dt>Original failures missing from retry</dt>
              <dd>{m.missingFailures}</dd>
            </div>
            <div>
              <dt>Passed only on retry</dt>
              <dd>{m.recovered}</dd>
            </div>
            <div>
              <dt>Passed then failed / retry-only</dt>
              <dd>
                {m.newFailures} / {m.retryOnly}
              </dd>
            </div>
            <div>
              <dt>Skipped / ambiguous</dt>
              <dd>
                {m.skipped} / {m.ambiguous}
              </dd>
            </div>
          </dl>
        </>
      )}
      <a href={report.runUrl} target="_blank" rel="noreferrer">
        View GitHub Actions run <ExternalLink />
      </a>
    </section>
  )
}

export function PullRequestDialog({ initial, close }: { initial: string; close: () => void }) {
  const [value, setValue] = useState(initial)
  const [request, setRequest] = useState(() => ({ url: initial }))
  const [error, setError] = useState('')
  const [report, setReport] = useState<PRReport | null>(null)
  const loading = Boolean(request.url && !report && !error)
  useEffect(() => {
    if (!request.url) return
    const controller = new AbortController()
    let current = true
    const timeout = window.setTimeout(() => controller.abort(), 15000)
    loadPullRequest(request.url, controller.signal)
      .then((data) => {
        if (current) setReport(data)
      })
      .catch((err: unknown) => {
        if (current)
          setError(
            controller.signal.aborted
              ? 'GitHub took too long. Try again.'
              : err instanceof Error && !(err instanceof TypeError)
                ? err.message
                : 'Could not reach GitHub. Check your connection.',
          )
      })
      .finally(() => window.clearTimeout(timeout))
    return () => {
      current = false
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [request])
  function lookup(input: string) {
    setReport(null)
    setError('')
    try {
      const { url } = parsePullRequest(input)
      setValue(url)
      setRequest({ url })
    } catch (err) {
      setRequest({ url: '' })
      setError((err as Error).message)
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    lookup(value)
  }
  return (
    <Dialog title="GitHub pull requests" close={close}>
      <div className="pr-panel">
        <p>
          Read the latest Rerun Review comment on a public pull request. Only the repository and PR
          number are sent to GitHub.
        </p>
        <form onSubmit={submit}>
          <label>
            Public PR URL
            <input
              type="url"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="https://github.com/owner/repo/pull/12"
              required
              disabled={loading}
            />
          </label>
          <div className="actions">
            <button className="primary" disabled={loading}>
              {report && value === report.url ? (
                <>
                  <RefreshCw />
                  Refresh
                </>
              ) : (
                <>
                  <GitPullRequest />
                  Load report
                </>
              )}
            </button>
            <button
              className="plain"
              type="button"
              disabled={loading}
              onClick={() => lookup(samplePr)}
            >
              Try a real PR
            </button>
          </div>
        </form>
        {loading && <p role="status">Reading GitHub checks…</p>}
        {error && <p role="alert">{error}</p>}
        {report && <ReportCard report={report} />}
        <div className="divider">
          <a
            href="https://github.com/srinivasanb2004/rerun-review-ai/blob/main/docs/github-actions.md"
            target="_blank"
            rel="noreferrer"
          >
            Set up automatic PR reviews <ArrowUpRight />
          </a>
        </div>
      </div>
    </Dialog>
  )
}
