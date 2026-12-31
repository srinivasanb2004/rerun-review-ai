// A small, repeatable live-model check when the reviewer changes.
// Model accuracy is reported separately from the checks on the actual diff.
import { infer, splitPatch } from '../../ci/line-review.mjs'
import { appendFileSync } from 'node:fs'

const summary = [
  '### Model examples',
  '',
  'These fictional examples exercise the live reviewer. Only actual diff diagnostics affect the lint result.',
  '',
]
for (const [kind, expression] of [
  ['Faulty', 'a + b'],
  ['Correct', 'a - b'],
]) {
  const [sample] = splitPatch(
    'examples/amount.ts',
    [
      '@@ -0,0 +1,4 @@',
      '+// Returns the difference of the two amounts.',
      '+export function subtract(a: number, b: number) {',
      '+  return ' + expression,
      '+}',
    ].join('\n'),
  )
  const { findings } = await infer(sample, [])
  const result = kind === 'Faulty' ? findings.some((f) => f.line === 3) : findings.length === 0
  const label = kind + ' example: ' + (result ? 'matched expectation' : 'did not match expectation')
  console.log(label)
  summary.push('- ' + label)
  if (result && kind === 'Faulty') {
    const item = findings.find((f) => f.line === 3)
    summary.push('  - Line 3 · `' + item.problem + ' ' + item.fix + '`')
  }
}
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n')
