import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  groundedFinding,
  splitPatch,
  cleanMessage,
  inspect,
  promptFor,
  infer,
  allowed,
  readDiff,
} from '../../ci/line-review.mjs'

const patch = [
  'diff --git a/app.ts b/app.ts',
  '--- a/app.ts',
  '+++ b/app.ts',
  '@@ -7,3 +7,4 @@',
  ' before',
  '-old',
  '+new',
  '+',
  ' kept',
  '@@ -35,0 +36,1 @@',
  '+answer',
].join('\n')
const blocks = splitPatch('app.ts', patch)
const issue = {
  line: 8,
  problem: 'Comparison always fails.',
  fix: 'Check whether the value is NaN.',
}
test('tracks right-hand additions, blank lines and offsets across diff hunks', () => {
  assert.deepEqual(
    blocks.flatMap((b) => b.rows.filter((r) => r.added).map((r) => r.line)),
    [8, 36],
  )
  assert.deepEqual(splitPatch('only.ts', '@@ -1 +0,0 @@\n-old'), [])
  assert.deepEqual(splitPatch('x.ts', '@@ -9 +9 @@\n unchanged'), [])
})
test('includes surrounding context but limits eligible line numbers to additions', () => {
  const request = promptFor(blocks[0], [])[1].content
  assert.match(request, / 7 \| before/)
  assert.match(request, /- \| old/)
  assert.match(request, /\+8 \| new/)
})
test('partitions all lines without silently discarding long changes', () => {
  const many = splitPatch('app.ts', '@@ -0,0 +1,210 @@\n' + Array(210).fill('+return 3').join('\n'))
  assert.equal(many.length, 3)
  assert.equal(many.flatMap((b) => b.rows).length, 210)
  assert.throws(() => splitPatch('app.ts', '@@ -0,0 +1 @@\n+' + 'x'.repeat(3900)))
  assert.throws(() => readDiff('--help', 'bad'))
  assert.equal(allowed.test('app.tsx'), true)
  assert.equal(allowed.test('data.png'), false)
})
test('rejects invented lines and keeps model-only findings advisory', async () => {
  const result = await inspect(blocks, [], async () => ({
    findings: [issue, { ...issue, line: 7 }],
  }))
  assert.deepEqual(result.items, [{ ...issue, path: 'app.ts', origin: 'model' }])
  assert.equal(result.lines, 2)
  assert.equal(result.blockers, 0)
})
test('does not allow generated feedback to suppress a lint error', async () => {
  const hints = [{ path: 'app.ts', line: 8, message: 'Check a comparison.' }]
  const combined = await inspect(blocks, hints, async () => ({ findings: [issue] }))
  assert.equal(combined.items[0].origin, 'both')
  assert.equal(combined.blockers, 1)
  const only = await inspect(blocks, hints, async () => ({ findings: [] }))
  assert.equal(only.items[0].origin, 'lint')
  assert.equal(only.blockers, 1)
})
test('fails on incomplete inference and does no inference without source additions', async () => {
  await assert.rejects(
    inspect(blocks, [], async () => ({})),
    /Invalid review/,
  )
  const result = await inspect([], [], () => assert.fail())
  assert.equal(result.groups, 0)
  for (const value of ['@person', 'http://example.com', 'multi\nline', '<!--comment-->', null])
    assert.equal(cleanMessage(value), '')
})
test('the model request goes only to loopback and incomplete generations fail', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'http://127.0.0.1:8321/v1/chat/completions')
    assert.equal(options.redirect, 'error')
    assert.equal(JSON.parse(options.body).messages[0].role, 'system')
    return Response.json({ choices: [{ finish_reason: 'length' }] })
  })
  await assert.rejects(infer(blocks[0], []), /Incomplete/)
})

const arithmetic = splitPatch(
  'math.ts',
  '@@ -0,0 +1,3 @@\n+function difference(a,b) {\n+  return a + b\n+}',
)[0]
const counterexample = {
  line: 2,
  expression: 'a + b',
  input: 'difference(7, 2)',
  actual: '9',
  expected: '5',
  fix: 'return a - b',
}
test('requires an exact expression, a specific input and different outcomes', () => {
  for (const change of [
    { line: 1 },
    { expression: 'a / b' },
    { input: '' },
    { actual: '5' },
    { input: 'unknown' },
    { fix: 'Change indentation.' },
  ])
    assert.equal(groundedFinding(arithmetic, { ...counterexample, ...change }), null)
})
test('checks a proposed repair and computes small numeric counterexamples without executing code', () => {
  const wrong = { ...counterexample, actual: 'errors' }
  assert.equal(
    groundedFinding(arithmetic, wrong)?.problem,
    'For difference(7, 2), expected 5 but got 9.',
  )
  for (const change of [
    { fix: 'return a + b' },
    { fix: 'return a * b' },
    { fix: 'run()' },
    { input: 'other(2, 1)' },
    { input: 'difference(7, 0)' },
    { expected: 'incorrect' },
  ]) {
    assert.equal(groundedFinding(arithmetic, { ...wrong, ...change }), null)
  }
})
test('rejects code fragments presented as observed values', () => {
  const b = splitPatch('app.ts', '@@ -0,0 +1 @@\n+  return amount')[0]
  const item = {
    ...counterexample,
    expression: 'amount',
    line: 1,
    input: 'amount = 1',
    actual: '1',
    expected: '0',
  }
  assert.ok(groundedFinding(b, item))
  for (const change of [
    { actual: 'await page.goto()' },
    { expected: 'if (!files.every(count))' },
    { input: 'await mock(page)' },
  ])
    assert.equal(groundedFinding(b, { ...item, ...change }), null)
})
test('translates a grounded model response into a line-specific counterexample', async (t) => {
  t.mock.method(globalThis, 'fetch', async (_url, opts) => {
    const body = JSON.parse(opts.body)
    const fields = body.response_format.json_schema.schema.properties.findings.items.required
    if (fields.includes('problem')) {
      return Response.json({
        choices: [
          {
            finish_reason: 'stop',
            message: {
              content: JSON.stringify({
                findings: [
                  {
                    line: 2,
                    problem: 'Adds the operands instead of subtracting.',
                    fix: 'Subtract b.',
                  },
                ],
              }),
            },
          },
        ],
      })
    }
    assert.ok(fields.includes('expression'))
    assert.match(body.messages[1].content, /Adds the operands/)
    const content = JSON.stringify({
      findings: [counterexample, { ...counterexample, expression: 'wrong' }],
    })
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content } }] })
  })
  const result = await inspect([arithmetic], [])
  assert.deepEqual(result.items, [
    {
      path: 'math.ts',
      line: 2,
      origin: 'model',
      problem: 'For difference(7, 2), expected 5 but got 9.',
      fix: 'return a - b',
    },
  ])
  assert.equal(result.blockers, 0)
})

const fn = Object.getPrototypeOf(async function () {}).constructor
const script = readFileSync('.github/workflows/pr-comment.yml', 'utf8').split(/script: \|\r?\n/)[1]
const publish = new fn('github', 'context', 'process', script)
async function post(history = [], override = {}) {
  const pr = {
    number: 2,
    head: { sha: 'a'.repeat(40) },
    base: { sha: 'b'.repeat(40) },
    changed_files: 1,
  }
  const lines = await inspect(blocks, [], async () => ({ findings: [issue] }))
  Object.assign(lines.items[0], override)
  const reviews = [],
    summaries = []
  const pulls = {
    get: async () => ({ data: pr }),
    listFiles: 'files',
    listReviewComments: 'comments',
    createReview: async (data) => reviews.push(data),
  }
  const issues = {
    listComments: 'summary',
    createComment: async (data) => summaries.push(data.body),
  }
  const github = {
    rest: { pulls, issues },
    paginate: async (key) =>
      key === 'files'
        ? [{ filename: 'app.ts', patch: patch.slice(patch.indexOf('@@')) }]
        : key === 'comments'
          ? history
          : [],
  }
  await publish(
    github,
    {
      repo: { owner: 'team', repo: 'app' },
      payload: { pull_request: pr, repository: { private: false } },
    },
    { env: { LINE_REVIEW: JSON.stringify(lines), GITHUB_RUN_ID: '12', GITHUB_RUN_ATTEMPT: '1' } },
  )
  return { reviews, summaries }
}
test('creates a right-side inline comment at the exact head commit and avoids duplicate feedback', async () => {
  const { reviews, summaries } = await post()
  assert.equal(reviews.length, 1)
  assert.equal(reviews[0].commit_id, 'a'.repeat(40))
  assert.equal(reviews[0].comments[0].side, 'RIGHT')
  assert.equal(reviews[0].comments[0].line, 8)
  assert.match(summaries[0], /Qwen2.5-Coder reviewed 2 changed lines/)
  const previous = {
    ...reviews[0].comments[0],
    commit_id: reviews[0].commit_id,
    user: { login: 'github-actions[bot]' },
  }
  assert.equal((await post([previous])).reviews.length, 0)
  assert.equal(
    (await post([{ ...previous, original_commit_id: 'b'.repeat(40) }])).reviews.length,
    1,
  )
  assert.equal((await post([{ ...previous, commit_id: 'b'.repeat(40) }])).reviews.length, 1)
})
test('the publisher independently rejects off-diff and unsafe comments', async () => {
  for (const override of [{ line: 7 }, { path: 'hidden.ts' }, { problem: '@everyone' }])
    assert.equal((await post([], override)).reviews.length, 0)
})
