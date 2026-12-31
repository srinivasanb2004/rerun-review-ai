import { useState, useEffect, useRef } from 'react'
import { Sparkles, Check, Search } from 'lucide-react'
import { Dialog } from './Dialog'
import { nameOf, type Review, type Row } from '../core/review'
import { keyword, simplify } from '../core/rank'
const portable = import.meta.env.MODE === 'portable'
export function Picker({
  review,
  row,
  close,
  link,
}: {
  review: Review
  row: Row
  close: () => void
  link: (id: string | null) => void
}) {
  const [selected, select] = useState(row.test?.id ?? '')
  const [q, search] = useState(''),
    [ai, result] = useState<string[] | null>(null),
    [ranking, setRanking] = useState(false),
    [message, msg] = useState('')
  const worker = useRef<Worker | null>(null)
  const timer = useRef<number | undefined>(undefined)
  function stop() {
    worker.current?.terminate()
    worker.current = null
    window.clearTimeout(timer.current)
  }
  useEffect(() => () => stop(), [])
  const tests = Array.from(review.original.values())
  const candidates = ai ?? keyword(row.text, tests)
  const matches = tests.filter((t) => simplify(nameOf(t)).includes(simplify(q)))
  const sorted = q
    ? matches
    : [
        ...candidates.map((id) => review.original.get(id)!),
        ...tests.filter((t) => !candidates.includes(t.id)),
      ]
  function ask() {
    if (portable || tests.length > 200 || worker.current) return
    setRanking(true)
    msg('Loading model and ranking tests…')
    const fail = () => {
      stop()
      setRanking(false)
      msg('AI unavailable. Keyword suggestions and manual search still work.')
    }
    try {
      const w = new Worker(new URL('../ai/ranker.worker.ts', import.meta.url), { type: 'module' })
      worker.current = w
      timer.current = window.setTimeout(fail, 90000)
      w.onerror = fail
      w.onmessage = ({ data }) => {
        if (data.error) return fail()
        result(data.indices.map((i: number) => tests[i].id))
        search('')
        setRanking(false)
        const count = data.indices.length
        msg(
          count === 0
            ? 'No close AI match. Search the original tests or leave this unlinked.'
            : 'AI ranked ' +
                count +
                (count === 1 ? ' test.' : ' tests.') +
                ' Check each suggestion.',
        )
        stop()
      }
      w.postMessage({ query: row.text, names: tests.map((t) => t.name) })
    } catch {
      fail()
    }
  }
  return (
    <Dialog title="Link a test" close={close}>
      <p>{row.text}</p>
      <div className="ai">
        {portable ? (
          <span>Offline preview · Keyword matching. Run the source project to try local AI.</span>
        ) : tests.length > 200 ? (
          <span>AI is limited to 200 original test identities. Use search for larger reports.</span>
        ) : (
          <>
            <button className="soft" onClick={ask} disabled={ranking || ai !== null}>
              <Sparkles />
              Rank with local AI
            </button>
            <p className="small">
              {import.meta.env.RR_LOCAL_MODEL
                ? 'MiniLM runs from this installation.'
                : 'First use downloads about 45 MB, including MiniLM from Hugging Face and the local runtime.'}{' '}
              Only names and the criterion go to the local worker. Suggestions never confirm a link.
            </p>
          </>
        )}
        <div role="status">{message}</div>
      </div>
      <label className="search">
        <Search />
        <input
          type="search"
          aria-label="Search tests"
          placeholder="Search all original tests"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="choices" role="radiogroup" aria-label="Original tests">
        <label className="choice">
          <input type="radio" name="test" checked={!selected} onChange={() => select('')} />
          None of these · Leave unlinked
        </label>
        {sorted.map((t) => (
          <label key={t.id} className="choice">
            <input
              type="radio"
              name="test"
              checked={selected === t.id}
              onChange={() => select(t.id)}
            />
            <span>
              <b>{t.name}</b>
              <small>
                {t.suite} / {t.group || 'No class'} · {t.result}
              </small>
              {!q && candidates.includes(t.id) && (
                <em>{ai !== null ? 'AI' : 'Keyword'} suggestion</em>
              )}
            </span>
          </label>
        ))}
        {!matches.length && <p>No matching tests.</p>}
      </div>
      <button className="primary full" onClick={() => link(selected || null)}>
        <Check />
        {selected ? 'Confirm link' : 'Leave unlinked'}
      </button>
    </Dialog>
  )
}
