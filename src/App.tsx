import { useState, useEffect } from 'react'
import {
  ArrowRight,
  ArrowDown,
  ArrowUpRight,
  ArrowRightLeft,
  ChevronRight,
  CircleHelp,
  Download,
  FileCode2,
  Check,
  Link2,
  AlertTriangle,
  Minus,
  X,
  CircleDashed,
  FastForward,
  Info,
  Search,
  RotateCcw,
  ClipboardList,
  Sparkles,
} from 'lucide-react'
import { sample } from './core/sample'
import {
  comparisonWarning,
  followUps,
  evidence,
  issue,
  nameOf,
  testGaps,
  type Review,
  type Status,
} from './core/review'
import { Dialog } from './components/Dialog'
import { NewReview, Help, Export } from './components/Forms'
import './App.css'
import { ReviewHeader } from './components/ReviewHeader'
import { PullRequestDialog } from './components/PullRequestDialog'
import { fromFragment } from './core/pullRequest'
import { Picker } from './components/Picker'

const icons = {
  Passed: Check,
  Failed: X,
  Error: AlertTriangle,
  Missing: CircleDashed,
  Skipped: FastForward,
  Ambiguous: CircleHelp,
  Unlinked: Minus,
}
function Badge({ s }: { s: Status }) {
  const Icon = icons[s]
  return (
    <span className={'badge ' + s}>
      <Icon />
      {s}
    </span>
  )
}
const explanations: Record<Status, string> = {
  Passed:
    'The linked test has a passing retry record. Check that its assertions cover this requirement.',
  Missing:
    'No matching record in the retry. Check the test selection and report completeness before signing off.',
  Skipped:
    'The retry marked this test as skipped. Check the skip reason and run it when appropriate.',
  Failed: 'This test failed on retry. Inspect the failure in your original testing tool.',
  Error: 'The retry reported a test error. Inspect the test environment and error log.',
  Unlinked: 'Select a test from the original run. You can review suggestions or search by name.',
  Ambiguous:
    'The test identity or outcome is unclear. Inspect duplicate names and unsupported status fields.',
}
const tag = (i: number) => 'AC-' + String(i + 1).padStart(2, '0')
type Modal = 'new' | 'help' | 'link' | 'export' | 'files' | 'reset' | 'pr' | null
export default function App() {
  const [r, set] = useState<Review>(() => sample())
  const [prUrl, setPrUrl] = useState(() => fromFragment(location.hash) ?? '')
  const [index, pick] = useState(1),
    [modal, show] = useState<Modal>(prUrl ? 'pr' : null)
  const [q, search] = useState(''),
    [filter, scope] = useState(false)
  const rows = evidence(r),
    passed = rows.filter((x) => x.status === 'Passed').length
  const visible = rows.filter(
    (x) =>
      (!filter || x.status !== 'Passed') &&
      [x.text, x.test?.name ?? '', tag(x.i), x.status]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  )
  const current = visible.find((x) => x.i === index) ?? visible[0]
  const gaps = testGaps(r)
  const warning = comparisonWarning(r)
  const failed = [...r.retry.values()].filter(issue).length
  const missing = rows.filter((x) => x.status === 'Missing').length
  const noResult = rows.filter((x) => x.status === 'Unlinked').length
  useEffect(() => {
    function openShared() {
      const link = fromFragment(location.hash)
      if (link) {
        setPrUrl(link)
        show('pr')
      } else show((prev) => (prev === 'pr' ? null : prev))
    }
    window.addEventListener('hashchange', openShared)
    return () => window.removeEventListener('hashchange', openShared)
  }, [])
  const close = () => {
    if (modal === 'pr' && fromFragment(location.hash)) {
      history.replaceState(null, '', location.pathname + location.search)
      setPrUrl('')
    }
    show(null)
  }
  function start(next: Review) {
    set(next)
    pick(next.sample ? 1 : 0)
    search('')
    scope(false)
    close()
  }
  function confirmLink(id: string | null) {
    set({ ...r, links: r.links.map((v, i) => (i === current.i ? id : v)) })
    search('')
    scope(false)
    pick(current.i)
    close()
  }
  return (
    <>
      {modal === 'pr' && <PullRequestDialog key={prUrl} initial={prUrl} close={close} />}
      <ReviewHeader onPR={() => show('pr')} onHelp={() => show('help')} onNew={() => show('new')} />
      <main className="wrap">
        <section className="between title">
          <div>
            <div className="actions">
              <h1>{r.title}</h1>
              {r.sample && <span className="sample">Sample</span>}
            </div>
            <button className="fileline" onClick={() => show('files')}>
              <FileCode2 />
              <span>{r.files[0]}</span>
              <ArrowRight />
              <span>{r.files[1]}</span>
              <ArrowUpRight />
            </button>
          </div>
          <div className="actions">
            {!r.sample && (
              <button aria-label="Clear review" className="icon" onClick={() => show('reset')}>
                <RotateCcw />
              </button>
            )}
            <button onClick={() => show('export')}>
              <Download />
              Export<span className="wide"> review</span>
            </button>
          </div>
        </section>
        <section className="overview card" aria-label="Review overview">
          <div className="primaryStat">
            <svg className="donut" viewBox="0 0 84 84" aria-hidden="true">
              <circle cx="42" cy="42" r="34" fill="none" stroke="#e7eeef" strokeWidth="9" />
              {passed > 0 && (
                <circle
                  cx="42"
                  cy="42"
                  r="34"
                  fill="none"
                  stroke="#008975"
                  strokeWidth="9"
                  strokeLinecap="round"
                  pathLength="100"
                  strokeDasharray={(100 * passed) / rows.length + ' 100'}
                  transform="rotate(-90 42 42)"
                />
              )}
              <text x="42" y="47" fontSize="16" fill="#163741" fontWeight="700" textAnchor="middle">
                {Math.round((100 * passed) / rows.length)}%
              </text>
            </svg>
            <div>
              <div className="number">
                {passed}
                <span> / {rows.length}</span>
              </div>
              <div className="muted">Criteria with a passing retry</div>
            </div>
          </div>
          <div className="stat">
            <div className="metric">
              <ClipboardList />
              Needs review
            </div>
            <strong>{rows.length - passed}</strong>
            <small>All other criteria</small>
          </div>
          <div className="stat">
            <div className="metric">
              <CircleDashed />
              Missing results
            </div>
            <strong>{missing}</strong>
            <small>Linked criteria only</small>
          </div>
          <div className="stat">
            <div className="metric">
              <FileCode2 />
              Retry failures
            </div>
            <strong>{failed}</strong>
            <small>Test failures or errors</small>
          </div>
        </section>
        <div className={warning ? 'notice warning' : 'notice'}>
          {warning ? <AlertTriangle /> : <Info />}
          <span>
            {warning ||
              (noResult
                ? noResult + ' unlinked. Choose a requirement and confirm which test checks it.'
                : missing
                  ? missing +
                    ' ' +
                    (missing === 1 ? 'criterion lacks' : 'criteria lack') +
                    ' a matching retry record. A missing result does not count as a pass.'
                  : 'Review each linked test and verify the run details before sharing your summary.')}
          </span>
          <div className="notice-actions">
            {r.sample && current && import.meta.env.MODE !== 'portable' && (
              <button className="plain" onClick={() => show('link')}>
                <Sparkles />
                Try AI matching
              </button>
            )}
            <button className="plain" onClick={() => show('files')}>
              Run details
              <ChevronRight />
            </button>
          </div>
        </div>
        <div className="layout">
          <section className="card list">
            <div className="inset">
              <h2>Acceptance criteria</h2>
              <div className="between filters">
                <div className="toggle">
                  <button aria-pressed={!filter} onClick={() => scope(false)}>
                    All {rows.length}
                  </button>
                  <button aria-pressed={filter} onClick={() => scope(true)}>
                    Needs review {rows.length - passed}
                  </button>
                </div>
                <label className="search">
                  <Search />
                  <input
                    type="search"
                    aria-label="Search criteria"
                    value={q}
                    placeholder="Search criteria"
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
              </div>
            </div>
            <div className="items">
              {visible.map((row) => (
                <button
                  key={row.i}
                  aria-current={current?.i === row.i}
                  className="criterion"
                  onClick={() => {
                    pick(row.i)
                    if (window.matchMedia('(max-width: 850px)').matches)
                      document.getElementById('evidence')?.scrollIntoView({ block: 'start' })
                  }}
                >
                  <code>{tag(row.i)}</code>
                  <span className="name">{row.text}</span>
                  <Badge s={row.status} />
                  <ChevronRight />
                </button>
              ))}
              {!visible.length && (
                <div className="blank">
                  No matching criteria.
                  <button
                    onClick={() => {
                      search('')
                      scope(false)
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </div>
          </section>
          <section className="card detail" id="evidence" aria-label="Test evidence">
            <div className="between">
              <h2>Test evidence</h2>
              {current && <code>{tag(current.i)}</code>}
            </div>
            {current ? (
              <>
                <h3>{current.text}</h3>
                <div className="linked">
                  <div className="between">
                    <span className="metric">
                      <Link2 />
                      Linked test
                    </span>
                    <button className="plain" onClick={() => show('link')}>
                      {current.test ? (
                        <>
                          <ArrowRightLeft />
                          Change
                        </>
                      ) : (
                        <>
                          Link a test
                          <ChevronRight />
                        </>
                      )}
                    </button>
                  </div>
                  {current.test ? (
                    <>
                      <code>{current.test.name}</code>
                      <small>
                        {[current.test.suite, current.test.group].filter(Boolean).join(' / ')}
                      </small>
                    </>
                  ) : (
                    <span>No linked test yet</span>
                  )}
                </div>
                <div className="timeline">
                  <div className="between">
                    <span>Original run</span>
                    {current.test ? <Badge s={current.test.result} /> : <span>—</span>}
                  </div>
                  <ArrowDown />
                  <div className="between">
                    <span>Retry evidence</span>
                    <Badge s={current.status} />
                  </div>
                </div>
                <p className="note">{explanations[current.status]}</p>
              </>
            ) : (
              <p>Choose a visible criterion to inspect the evidence.</p>
            )}
          </section>
        </div>
        <footer>
          <span>Session only · Reloading clears your review. Export before leaving.</span>
          <a
            href="https://github.com/srinivasanb2004/rerun-review-ai"
            target="_blank"
            rel="noopener noreferrer"
          >
            View on GitHub <ArrowUpRight />
          </a>
        </footer>
      </main>
      {modal === 'new' && <NewReview close={close} start={start} />}
      {modal === 'help' && <Help close={close} />}
      {modal === 'export' && <Export close={close} review={r} />}
      {modal === 'link' && current && (
        <Picker row={current} review={r} close={close} link={confirmLink} />
      )}
      {modal === 'reset' && (
        <Dialog title="Clear this review?" close={close}>
          <p>The current reports and links will be replaced by the fictional sample.</p>
          <button className="primary" onClick={() => start(sample())}>
            Clear and load sample
          </button>
        </Dialog>
      )}
      {modal === 'files' && (
        <Dialog title="Run details" close={close}>
          <p>
            Report counts use distinct test identities. Requirement counts depend on the links you
            choose.
          </p>
          {[r.original, r.retry].map((report, i) => (
            <div className="report" key={i}>
              <h3>
                {i ? 'Retry' : 'Original'} · {r.files[i]}
              </h3>
              {report.size} identities · {[...report.values()].filter(issue).length} failed or
              errored · {[...report.values()].filter((x) => x.result === 'Passed').length} passed
            </div>
          ))}
          <p>
            Check that the revision and environment match. This app cannot verify them
            automatically.
          </p>
          {(
            [
              ['Original failures absent from retry', gaps.missing],
              ['New failures after a pass', gaps.newFailures],
              ['Retry-only tests', gaps.retryOnly],
            ] as const
          ).map(([title, items]) => (
            <details key={title}>
              <summary>
                {title} ({items.length})
              </summary>
              {items.length ? (
                items.map((t) => (
                  <p key={t.id}>
                    {nameOf(t)} · {t.result}
                  </p>
                ))
              ) : (
                <p>None</p>
              )}
            </details>
          ))}
          <p>Ambiguous identities across reports · {gaps.ambiguous.size}</p>
          {warning && <p className="warning">{warning}</p>}
          <div className="next-steps">
            <strong>Tests to check · {followUps(r).length}</strong>
            <p>
              Includes unresolved failures even when no requirement is linked. Open Export review to
              preview the follow-up checklist.
            </p>
            <button onClick={() => show('export')}>
              <Download />
              Export review
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
