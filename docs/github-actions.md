# Automatic pull request analysis

[Open a real report](https://srinivasanb2004.github.io/rerun-review-ai/#pr=srinivasanb2004/rerun-review-ai/2) · [Read the bot comment](https://github.com/srinivasanb2004/rerun-review-ai/pull/2#issuecomment-8251932481) · [View the workflow](../.github/workflows/pr-analysis.yml)

## What happens on this repository

Opening, updating, reopening or marking a PR ready starts the **Rerun Review AI** workflow. It checks out the PR base and the proposed merge separately. It runs the Vitest unit suite once on the base and twice on the proposed merge. Each command writes its own JUnit XML file in the temporary runner directory.

The [reusable Action](../action.yml) compares the reports with the same identity and status rules used by the app. It writes counts to the job summary. The check fails when a command fails, a report is unreadable or the comparison needs attention. A failed first run stays visible even if the retry succeeds. The repository also tests the Action with simulated failures and invalid reports. The Pages workflow separately runs lint, build and browser checks before publishing from main.

A separate job updates one bot comment on same-repository PRs. For forks and Dependabot runs the analysis remains read-only. Open **Checks** on the PR for details. The protected branch requires each check listed below.

## Line-by-line code review

The [review script](../ci/line-review.mjs) reads the three-dot Git diff. It sends numbered nonblank additions and surrounding context to **Qwen2.5-Coder-1.5B-Instruct**, served through llama.cpp on loopback inside a standard Ubuntu runner. Every eligible addition belongs to a review group. Replacements use the new line number. Deleted lines supply context only. A documentation-only change exits without downloading the model.

- Supported extensions include JS, TS, JSX, TSX, Python, Go, Rust, Java, Kotlin, C#, C/C++, Ruby, PHP, shell and SQL. See `allowed` in the script. This code review covers a PR in this repository. Pasting a link in the public viewer reads existing results.
- Each group contains up to 70 rows and approximately 3,700 bytes with context. Split changes exceeding 80 source files or 48 groups. An oversized added line, an unavailable model or incomplete analysis fails the job. Inspect **AI line review** and rerun a transient download failure.
- A second model pass checks proposed issues. A model-only suggestion must reference the exact expression on an added line and supply a concrete input and different expected and observed outcomes. For simple two-argument numeric JS and TS functions, the reviewer calculates the original and proposed arithmetic using a fixed operator list. It never executes suggested code. Other examples are model predictions. Verify the intended behavior yourself. Oxlint provides separate JS/TS diagnostics. The model can propose a repair but cannot clear a lint error.
- Up to one model finding per group and twelve findings overall are shown, prioritizing blockers. GitHub annotations and the job summary remain available when an inline comment cannot be placed. The summary counts cover all accepted findings.
- The job verifies SHA-256 digests for [the quantized Qwen model](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF) and [llama.cpp b7649](https://github.com/ggml-org/llama.cpp/releases/tag/b7649). Budget about 1.1 GB of downloads for a run with source additions. Inference uses the runner CPU. No model API key or paid endpoint is needed.

## How merging works

GitHub branch protection on `main` applies to administrators as well. Work on a branch, open a PR, update it if the base changes, and wait for these four required GitHub Actions checks. No additional human approval is required. Force pushes and deletion of `main` are disabled.

| Required check | What must succeed |
| --- | --- |
| Compare base, first run and retry | All test runs, complete evidence, a clear comparison and the Action tests |
| Build, lint and browser tests | Oxlint including `use-isnan` and `no-debugger`, the TypeScript build and default Playwright suite |
| AI line review | Complete source review with zero blocking line diagnostics, or no eligible source changes |
| PR merge gate | All three jobs above plus the report job when the PR is eligible for comments |

An AI suggestion alone does not fail a check. Read the comments before merging. [See a blocked run](https://github.com/srinivasanb2004/rerun-review-ai/actions/runs/52951709412) and [its inline logic finding](https://github.com/srinivasanb2004/rerun-review-ai/pull/2#discussion_r5108508570). The temporary examples are absent from the final revision. Branch rules are GitHub repository settings. Copying YAML to another repository does not enable those settings.

![An early run of the PR viewer on the first integration pull request](images/pr-report.png)

The screenshot captures the first run on PR #1. Later pushes update the same comment. The live report may show a larger test count.

## Use the viewer

Choose **PR reports → Try a real PR**, or paste a public GitHub PR URL with a Rerun Review bot comment. The app reads PR metadata and up to ten pages of comments through the anonymous GitHub API. Refresh after a new push. A changed head, or a changed base on an open PR, triggers an outdated-report warning. The link to GitHub shows the underlying run.

There is no browser token field. The viewer cannot read private PRs or infer counts from unrelated CI jobs. Anonymous rate limits may apply. Opening a report requests public metadata from GitHub. Local XML and requirement text are excluded from the requests. The browser displays validated counts and, for a current report with findings, fetches the latest 100 inline comments and shows up to twelve matching GitHub Actions notes originally posted on the head commit. Always consult the linked workflow for the actual job status.

## Add the JUnit comparison to another Vitest repository

This example installs the test comparison only. The line reviewer also needs this repository’s review script, pinned runtime setup, lint dependencies and updated publisher. The example expects a Node 24 project with a lockfile, `npm test` set to `vitest run`, and a suite that produces one JUnit XML file per command. Copy the following into `.github/workflows/rerun-review.yml`. The check works without secrets. The optional comment job uses the repository's automatic token with PR write permission only in that job.

```yaml
name: Rerun Review
on: pull_request

permissions:
  contents: read

concurrency:
  group: rerun-review-${{ github.event.pull_request.number }}
  cancel-in-progress: true

jobs:
  tests:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    outputs:
      report: ${{ steps.review.outputs.report }}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: '24'
      - run: npm ci --ignore-scripts
      - id: first
        continue-on-error: true
        run: npm test -- --reporter=junit --outputFile="$RUNNER_TEMP/first.xml"
      - id: retry
        continue-on-error: true
        run: npm test -- --reporter=junit --outputFile="$RUNNER_TEMP/retry.xml"
      - id: review
        uses: srinivasanb2004/rerun-review-ai@483a66f20c3fa7a18b9259e8d9e086aa7877cab2
        with:
          original: ${{ runner.temp }}/first.xml
          retry: ${{ runner.temp }}/retry.xml
          gate: report
      - name: Enforce test exits and comparison
        if: >-
          steps.first.outcome != 'success' || steps.retry.outcome != 'success' ||
          steps.review.outputs.verdict != 'clear'
        run: exit 1

  comment:
    needs: tests
    if: >-
      always() && !cancelled() &&
      github.event.pull_request.head.repo.full_name == github.repository &&
      github.actor != 'dependabot[bot]'
    permissions:
      pull-requests: write
    uses: srinivasanb2004/rerun-review-ai/.github/workflows/pr-comment.yml@483a66f20c3fa7a18b9259e8d9e086aa7877cab2
    with:
      report: ${{ needs.tests.outputs.report }}
      passed: ${{ needs.tests.result == 'success' }}
```

This minimal setup compares two full runs on the proposed merge. To track deleted or renamed tests and regressions from the base, generate a third JUnit file on the base revision and pass its path as `baseline`. See the [three-run workflow](../.github/workflows/pr-analysis.yml). Other test runners can supply matching JUnit files by changing the commands. Avoid parallel output paths that can overwrite another report.

## Inputs, outputs and failure policy

| Input | Meaning |
| --- | --- |
| `original`, `retry` | Required paths to two full runs on one revision. The order matters. |
| `baseline` | Optional JUnit from a separate base revision. Without it the base fields are null. |
| `gate` | `strict` by default. `report` returns counts for downstream policy checks. Invalid input fails both modes. |

The `report` output contains counts as JSON. The `verdict` output can be `clear`, `recovered` or `review`. Strict mode exits 0 for clear evidence, 1 for discrepancies including recovery and 2 for invalid input. In report mode the calling workflow must enforce its own policy, including the test commands' exit codes.

This check expects a full retry. A deliberately narrow retry can be useful, but it still leaves evidence missing. Renamed tests can appear as one removal and one addition. Skips, duplicate identities, missing records, retry-only tests, unresolved failures and removed base tests require inspection. A recovery deserves investigation. It cannot establish flakiness on its own.

## Run locally

From a checkout with Node 24 or later and `npm ci --ignore-scripts` completed, run the following. The fictional partial retry deliberately returns exit code 1 in strict mode.

```powershell
npm.cmd run review:ci -- samples/original.xml samples/retry.xml
npm.cmd run test:action
```

Raw JUnit reports stay on the runner. The JUnit comparison publishes counts and commit metadata. Code review comments may quote public source code and suggested fixes. Individual runner logs may contain test output. The PR test job only has read permission. The separate comment job checks the current commit, validates numeric fields, avoids executing PR code and never checks out the repository. Only the separate line review job runs a code model. The publisher checks each proposed location against the current diff before creating inline comments.