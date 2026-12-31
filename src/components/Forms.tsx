import { useState, type FormEvent } from 'react'
import { FileCode2, Download, LockKeyhole, ArrowDownUp } from 'lucide-react'
import { Dialog } from './Dialog'
import { readReport } from '../core/junit'
import { checklist, criteriaFrom, summary, type Review } from '../core/review'
import { sample } from '../core/sample'

export function NewReview({ close, start }: { close: () => void; start: (r: Review) => void }) {
  const [error, err] = useState(''),
    [busy, setBusy] = useState(false)
  const [swapped, swap] = useState(false)
  const order = swapped ? ['second', 'first'] : ['first', 'second']
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget),
      node = e.currentTarget
    const first = form.get('original') as File,
      second = form.get('retry') as File
    try {
      err('')
      setBusy(true)
      const criteria = criteriaFrom(String(form.get('criteria')))
      const read = async (file: File, label: string) => {
        try {
          return await readReport(file)
        } catch (e) {
          throw Error(label + ': ' + (e as Error).message)
        }
      }
      const original = await read(first, 'Original report')
      const retry = await read(second, 'Retry report')
      if (node.isConnected)
        start({
          original,
          retry,
          criteria,
          files: [first.name, second.name],
          sample: false,
          title: String(form.get('title')).trim() || 'Untitled review',
          links: criteria.map(() => null),
        })
    } catch (e) {
      err((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title="New review" close={close}>
      <p>
        Use two JUnit XML reports for the same revision and environment. Starting over replaces this
        review.
      </p>
      <form onSubmit={submit}>
        <label>
          Review name
          <input name="title" placeholder="e.g. Checkout flow" maxLength={80} />
        </label>
        <label>
          Acceptance criteria
          <textarea
            name="criteria"
            rows={4}
            placeholder="One requirement per line, up to 50"
            required
          />
        </label>
        <div className="between report-controls">
          <strong>JUnit files</strong>
          <button className="plain" type="button" disabled={busy} onClick={() => swap(!swapped)}>
            <ArrowDownUp />
            Swap files
          </button>
        </div>
        {order.map((key, i) => (
          <label key={key} className="report-field">
            <FileCode2 />
            {i ? 'Retry' : 'Original'} report
            <input
              type="file"
              name={i ? 'retry' : 'original'}
              accept=".xml,application/xml,text/xml"
              required
            />
          </label>
        ))}
        <p className="small">
          Up to 2 MiB and 2,000 tests per file. File order matters. Confirm the revision yourself.
        </p>
        {error && <p role="alert">{error}</p>}
        <button className="primary full" disabled={busy}>
          Compare reports
        </button>
      </form>
      <div className="divider">Or open a fictional sample with prelinked tests</div>
      <div className="actions">
        <button onClick={() => start(sample())}>Partial retry</button>
        <button onClick={() => start(sample(true))}>Mixed results</button>
      </div>
    </Dialog>
  )
}
export function Export({ review, close }: { review: Review; close: () => void }) {
  const [detail, details] = useState(false)
  const [tasks, setTasks] = useState(false)
  const text = tasks ? checklist(review) : summary(review, detail)
  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = tasks ? 'rerun-follow-up.txt' : 'rerun-review.txt'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  return (
    <Dialog title="Export review" close={close}>
      <p>Preview the exact content below. Check names for private information before sharing.</p>
      <div className="toggle export-options" aria-label="Report type" role="group">
        <button aria-pressed={!tasks} onClick={() => setTasks(false)}>
          Summary
        </button>
        <button aria-pressed={tasks} onClick={() => setTasks(true)}>
          Follow-up checklist
        </button>
      </div>
      {tasks ? (
        <p className="small">
          Includes title, test names and unlinked requirements. Each unresolved test appears once.
        </p>
      ) : (
        <label className="check">
          <input type="checkbox" checked={detail} onChange={(e) => details(e.target.checked)} />
          Include title, requirements and linked test names
        </label>
      )}
      <pre>{text}</pre>
      <button className="primary full" onClick={download}>
        <Download />
        Download text file
      </button>
    </Dialog>
  )
}
export function Help({ close }: { close: () => void }) {
  return (
    <Dialog title="How to review a retry" close={close}>
      <h3>1. Compare two runs</h3>
      <p>
        Use New review to select the original and retry XML, then paste one acceptance criterion per
        line. The sample has five prelinked tests. Your own files always start unlinked.
      </p>
      <h3>2. Confirm the evidence</h3>
      <p>
        Select a requirement and choose a test. Search manually or ask for suggestions. Read the
        test before confirming a link. You can change it at any time.
      </p>
      <h3>3. Check what is missing</h3>
      <p>
        Missing means there is no matching test record. Skipped means the retry explicitly skipped
        it. Ambiguous records need inspection. A passing test cannot establish complete feature
        coverage.
      </p>
      <h3>4. Share the next steps</h3>
      <p>
        Use Export review for a counts-only summary or a named follow-up checklist. The checklist
        also catches unresolved failures outside your links.
      </p>
      <h3>
        <LockKeyhole /> Local processing
      </h3>
      <p>
        Reviews live in memory. Reloading clears your work and restores the sample. Export before
        leaving. The source app offers optional on-device AI using downloaded model assets. No
        inference API is required.
      </p>
    </Dialog>
  )
}
