import { appendFile, open } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
import { LIMIT, parseReport } from '../src/core/junit.ts'
import { analyzeRuns, renderSummary, verdict } from '../src/core/ci.ts'

const { window } = new JSDOM('')
globalThis.DOMParser = window.DOMParser

async function load(path, label) {
  let file
  try {
    if (!path) throw Error()
    file = await open(path, 'r')
    const info = await file.stat()
    if (!info.isFile() || info.size > LIMIT) throw Error()
    return parseReport(await file.readFile('utf8'))
  } catch {
    // Never echo report text, file paths or user-controlled exceptions into workflow commands.
    throw Error(label + ' report missing, invalid or beyond the supported JUnit limits.')
  } finally {
    await file?.close()
  }
}
async function summarize(text) {
  if (process.env.GITHUB_STEP_SUMMARY)
    await appendFile(process.env.GITHUB_STEP_SUMMARY, text + '\n')
  console.log(text)
}
try {
  const [original, retry, baseline] = process.argv.slice(2)
  const mode = process.env.RR_GATE ?? 'strict'
  if (!['strict', 'report'].includes(mode)) throw Error('Choose strict or report mode.')
  const first = await load(original, 'First')
  const second = await load(retry, 'Retry')
  const base = baseline ? await load(baseline, 'Base') : undefined
  const counts = analyzeRuns(first, second, base)
  const result = verdict(counts)
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(
      process.env.GITHUB_OUTPUT,
      'verdict=' + result + '\nreport=' + JSON.stringify(counts) + '\n',
    )
  }
  await summarize(renderSummary(counts))
  if (result !== 'clear') {
    const severity = mode === 'strict' ? 'error' : 'warning'
    console.log(
      '::' +
        severity +
        ' title=Rerun Review AI::' +
        counts.retryFailures +
        ' retry failures, ' +
        counts.missing +
        ' missing, ' +
        counts.recovered +
        ' recovered, ' +
        counts.skipped +
        ' skipped, ' +
        counts.ambiguous +
        ' ambiguous. Open the run summary for all changes.',
    )
    if (mode === 'strict') process.exitCode = 1
  }
} catch (err) {
  const reason = /^(First|Retry|Base) report missing|^Choose strict/.test(err?.message)
    ? err.message
    : 'Unable to complete analysis.'
  console.error('::error title=Rerun Review AI::' + reason)
  await summarize(
    '## Rerun Review AI · Incomplete\n\n' + reason + ' Check the test jobs and file paths.',
  )
  process.exitCode = 2
} finally {
  window.close()
}
