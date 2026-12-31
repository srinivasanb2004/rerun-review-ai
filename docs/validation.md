# Validation report

## Tested configuration

The prepared Windows workspace ran Node.js 26.13.0, npm 11.20.0, Vite 8.4.6, Vitest 4.1.12 and Google Chrome via Playwright. All fixtures were fictional. No developer team or production CI evaluation is claimed.

| Check | Observed result |
| --- | --- |
| Oxlint and TypeScript production build | Passed |
| Unit tests | 59 passed across four files |
| Action and bot tests | 21 passed, covering comparison, diff locations, model validation, stale runs and inline comments |
| Browser workflows | 18 passed, including PR line details, both live model cases and the synthetic benchmark |
| External requests blocked in the two AI workflows | Local MiniLM ranked the expired-coupon test first and returned no candidates for an unrelated weather request |
| Unavailable model | Manual selection remained usable after the worker request was blocked |
| Narrow viewport | 360 px import, review and export checks passed |
| Single-file demo | Opened offline in Chrome, changed a link and previewed a mixed-result checklist |
| Vite development server | Loaded the prepared model and WebAssembly via localhost with external browser requests blocked |

## Real pull request check

[PR #1](https://github.com/srinivasanb2004/rerun-review-ai/pull/1) exercised the workflow against this project. Its [first hosted run](https://github.com/srinivasanb2004/rerun-review-ai/actions/runs/52945153477) compared 40 base tests with two runs of 48 tests. The [bot comment](https://github.com/srinivasanb2004/rerun-review-ai/pull/1#issuecomment-8250950245) reported eight additions and no missing results. The browser fetched the real PR and the comment anonymously. Counts track the latest run and change as tests are added.

## Live code review and merge protection

[PR #2](https://github.com/srinivasanb2004/rerun-review-ai/pull/2) exercised the required checks with two temporary, unused fixtures. On [revision 75d716f](https://github.com/srinivasanb2004/rerun-review-ai/actions/runs/52951709412) all 56 Vitest tests passed twice. GitHub still returned a blocked merge state. The line check and lint job identified a [comparison against NaN](https://github.com/srinivasanb2004/rerun-review-ai/pull/2#discussion_r5108508507). The model independently spotted [addition inside a subtraction function](https://github.com/srinivasanb2004/rerun-review-ai/pull/2#discussion_r5108508570). The viewer displayed both comments on the correct lines.

The first model prompt also produced false positives on valid code. [A stricter single-pass version](https://github.com/srinivasanb2004/rerun-review-ai/actions/runs/52952368569) suppressed the spurious reports and missed the arithmetic mistake. The reviewer now locates a possible defect before asking for an exact expression and a counterexample. A local replay showed that even a plausible fix can come with an incorrect result. The numeric check recomputes simple arithmetic and rejects repairs that fail the proposed example. Other model claims still need human judgment. When the reviewer changes, the workflow checks a faulty and a corrected example against the actual model. See the AI job summary for both outcomes. These examples test functional behavior. They are too few to measure accuracy.

## What the model comparison shows

The fixture contains 30 candidate test names, 15 English queries with one intended answer each and five queries without a match. Both rankers see the same candidates. [Raw queries and outputs](ranking-results.json) include all misses.

| Ranker | Correct first | Correct within three | Suggested something when no link existed |
| --- | ---: | ---: | ---: |
| Keyword overlap | 7 / 15 | 8 / 15 | 1 / 5 |
| Quantized MiniLM with a 0.35 cutoff | 12 / 15 | 14 / 15 | 1 / 5 |

The synthetic comparison is a development exercise. The cutoff was added after observing the earlier version on these examples. The set is small and familiar, so the results cannot estimate production accuracy. MiniLM missed the stock restriction and suggested a discontinued-product test instead. For store credit, it offered payment-related tests even though no correct match existed. Keep the reviewer in control.

## Reproduce in PowerShell

Start with dependencies installed. Stop any previous test preview on port 4287. Chrome is the default. To use Edge, first run `$env:RR_BROWSER='msedge'`.

```powershell
npm.cmd run model:prepare
$env:RR_LIVE_AI='1'
$env:RR_BENCH='1'
$env:RR_OFFLINE_AI='1'
npm.cmd run check
npm.cmd run build:portable
```

The flags apply to this terminal. The first two enable the two live AI cases and one benchmark. The last blocks non-loopback requests in the two live AI tests. Without the flags, fourteen UI tests run and three opt-in cases skip. The benchmark writes `test-results/ranking.json`. A later Playwright invocation can replace this temporary folder.

## Manual acceptance exercise

1. Open the default example. Confirm 40%, three missing and zero retry failures.
2. Import `samples/original.xml` and `samples/retry.xml` with the five lines from `samples/criteria.txt`. Verify that the requirements start unlinked.
3. Confirm the corresponding tests in order. Confirm three missing records, including guest checkout.
4. Repeat with `samples/mixed-retry.xml`. Expect two passes, one failed coupon test, a skipped cart test and one missing guest checkout test.
5. Download a counts-only summary and a named checklist. The summary should contain no test names. The checklist should contain three distinct tests. Neither should include log bodies.

## Remaining limits

Browser automation used desktop Chrome with mobile viewport emulation. Other engines, physical phones and production reports remain unverified. A changed suite path can break identity matching. Nonstandard reporters may need an adapter. The PR workflow also checks the build, lint, default browser flows and source changes. The report viewer cannot infer why a result is missing or verify individual assertions.