import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

function run(t, first, second, gate = 'strict', base = '') {
  const dir = mkdtempSync(join(tmpdir(), 'rerun-action-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const summary = join(dir, 'summary'),
    output = join(dir, 'output')
  const child = spawnSync(process.execPath, ['ci/analyze.mjs', first, second, base], {
    env: { ...process.env, RR_GATE: gate, GITHUB_STEP_SUMMARY: summary, GITHUB_OUTPUT: output },
    encoding: 'utf8',
    timeout: 20000,
  })
  assert.ifError(child.error)
  const report = existsSync(output) ? readFileSync(output, 'utf8') : ''
  return {
    code: child.status,
    report,
    markdown: readFileSync(summary, 'utf8'),
    logs: child.stdout + child.stderr,
  }
}
const partial = 'samples/retry.xml'
test('strict mode fails a partial retry, with a counts-only summary', (t) => {
  const result = run(t, 'samples/original.xml', partial)
  assert.equal(result.code, 1)
  assert.match(result.report, /verdict=review/)
  assert.match(result.markdown, /Missing from retry \| 3/)
  assert.doesNotMatch(result.markdown + result.logs + result.report, /coupon|CheckoutFlow/i)
})
test('the same partial retry annotates without failing in report mode', (t) => {
  const result = run(t, 'samples/original.xml', partial, 'report')
  assert.equal(result.code, 0)
  assert.match(result.logs, /::warning/)
})
test('identical complete suites produce machine-readable counts', (t) => {
  const result = run(t, partial, partial, 'strict', partial)
  assert.equal(result.code, 0)
  assert.match(result.report, /verdict=clear/)
  assert.equal(JSON.parse(result.report.split('report=')[1]).first, 2)
})
test('missing files are errors even in report mode', (t) => {
  const result = run(t, partial, 'no-such-file.xml', 'report')
  assert.equal(result.code, 2)
  assert.equal(result.report, '')
  assert.match(result.markdown, /Retry report missing/)
})
test('malformed inputs cannot inject workflow commands', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'rerun-xml-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'input.xml')
  writeFileSync(file, '<testsuite>untrusted\n::notice::attacker')
  const result = run(t, file, partial)
  assert.equal(result.code, 2)
  assert.doesNotMatch(result.markdown + result.logs, /attacker|untrusted/)
})

// Run the exact inline GitHub script against a fake client, without credentials or network calls.
const workflow = readFileSync('.github/workflows/pr-comment.yml', 'utf8')
const script = workflow.split(/script: \|\r?\n/)[1]
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
const comment = new AsyncFunction('github', 'context', 'process', script)
const pr = {
  head: { sha: 'a'.repeat(40) },
  base: { sha: 'b'.repeat(40) },
  number: 7,
  changed_files: 3,
}
async function exercise({ history = [], latest = pr, report = '{}', run = 33, attempt = 1 } = {}) {
  const calls = []
  const github = {
    paginate: async () => history,
    rest: {
      pulls: { get: async () => ({ data: latest }) },
      issues: {
        listComments: async () => {},
        createComment: async (data) => calls.push({ method: 'POST', ...data }),
        updateComment: async (data) => calls.push({ method: 'PATCH', ...data }),
      },
    },
  }
  await comment(
    github,
    {
      repo: { owner: 'team', repo: 'demo' },
      payload: { pull_request: pr, repository: { private: false } },
    },
    {
      env: {
        GITHUB_RUN_ID: String(run),
        GITHUB_RUN_ATTEMPT: String(attempt),
        REPORT: report,
        PASSED: 'true',
      },
    },
  )
  return calls
}
test('the bot upserts only its own report and drops arbitrary text', async (t) => {
  const counts = JSON.parse(run(t, partial, partial).report.split('report=')[1])
  const report = JSON.stringify({ ...counts, unexpected: '@someone' })
  const [create] = await exercise({ report })
  assert.equal(create.method, 'POST')
  assert.match(create.body, /Checks passed/)
  assert.doesNotMatch(create.body, /@someone/)
  const existing = { body: create.body, id: 31, user: { login: 'github-actions[bot]' } }
  const [update] = await exercise({
    report,
    history: [{ ...existing, id: 8, user: { login: 'other' } }, existing],
    run: 34,
  })
  assert.equal(update.method, 'PATCH')
  assert.equal(update.comment_id, 31)
  assert.deepEqual(await exercise({ report, history: [existing], run: 29 }), [])
})
test('a superseded PR head cannot publish', async () => {
  assert.deepEqual(await exercise({ latest: { ...pr, head: { sha: 'c'.repeat(40) } } }), [])
})
test('an invalid report never produces a passing comment', async () => {
  const [res] = await exercise({ report: '{"first":"@someone"}' })
  assert.match(res.body, /Incomplete/)
  assert.doesNotMatch(res.body, /Checks passed|@someone/)
})
