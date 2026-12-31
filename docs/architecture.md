# System architecture

Rerun Review AI is a React and TypeScript application. Vite serves static assets and builds the app. The browser reads files, compares results, runs optional inference and creates downloads. There is no application server or database.

```mermaid
flowchart TD
  Input[Local JUnit XML and requirements] --> Parser[Validate and normalize]
  Parser --> Review[Review in React state]
  Review --> Engine[Evidence and test gaps]
  Engine --> UI[Criteria list and evidence pane]
  Review --> Picker[Manual test selection]
  Picker -->|Opt-in criterion and names| Worker[MiniLM worker]
  Worker -->|Candidate indices| Picker
  Picker -->|Reviewer confirms| Review
  Engine --> Export[Summary or checklist preview]
  Export --> File[Local text download]
```

## File map

| Location | Responsibility |
| --- | --- |
| `index.html`, `src/main.tsx` | Browser entry, React strict mode and global styles |
| `src/App.tsx` | Review state, selection, search, filters, metrics, dialogs and run details |
| `src/components/ReviewHeader.tsx`, `Dialog.tsx` | Navigation and native modal behaviour |
| `src/components/Forms.tsx`, `Picker.tsx` | Input, file swapping, exports, manual linking and worker lifetime |
| `src/index.css`, `src/App.css` | Theme, breakpoints, review and export controls |
| `src/core/junit.ts` | Size checks, XML normalization and collision handling |
| `src/core/review.ts` | Criteria, evidence, warnings, follow-ups and summaries |
| `src/core/rank.ts`, `src/ai/ranker.worker.ts` | Keyword retrieval and optional browser embeddings |
| `src/core/sample.ts`, `samples/` | Fictional checkout examples |
| `model.json`, `scripts/prepare-model.mjs` | Fixed revision, expected digests and optional local download |
| `vite.config.ts`, `scripts/inline.mjs` | Build modes, worker packaging and single-file demo |
| `tests/unit/`, `tests/ui/` | Vitest logic tests, Chrome workflows and synthetic comparison |

## Input contract and evidence rules

1. Inspect file size before reading. Parse UTF-8 XML with the browser DOM parser. Reject DTDs, entity declarations, malformed XML and roots other than `testsuite` or `testsuites`. Require 1–2,000 testcase elements, direct children of a suite. Suite nesting is limited to 20. Suite, class and test fields are trimmed and limited to 300 characters. Test names cannot be empty.
2. Use a serialized tuple of the ordered suite names, classname and test name as the case-sensitive identity. Compare exact identities across maps. A renamed test may appear as missing and retry-only. Repeated test identities in one report become ambiguous. A displayed slash between fields is a label separator.
3. Read the individual testcase markers. `failure`, `error` and `skipped` are distinct. A record with no outcome marker is a pass in the supported subset. Standard output, standard error and properties are ignored. Conflicts, repeated outcomes, unsupported child elements, plain-text outcomes and unrecognized status values lead to ambiguity. Suite totals cannot override individual records. This is a deliberately limited JUnit dialect.
4. Align each criterion with a reviewer-selected original identity. An ambiguous original blocks a pass. Otherwise use the matching retry outcome, or **Missing** when absent. **Unlinked** means no original identity was selected.
5. Keep run findings independent of links. Check all retry failures, errors, skips and ambiguous identities. Include absent original failures and absent linked tests. Deduplicate the checklist by exact identity. List unlinked criteria separately. An unlinked original pass absent from a partial retry needs no checklist item.
6. Warn if the reports share no identities or have exactly the same identity and outcome sets. These checks cannot establish that the reports came from the same revision.

## Ranking and failure behaviour

The immediate baseline splits camel case, normalizes punctuation, removes short or common tokens and sorts positive Jaccard overlaps against test and class names. MiniLM uses only the requested criterion and original test names. It runs the quantized feature-extraction model in batches of eight with mean pooling, unit normalization and single-threaded WebAssembly. The dot product of those vectors is cosine similarity. Return up to three candidates at or above 0.35. This is a heuristic cutoff, with no probability interpretation.

The worker is created on demand for at most 200 distinct original tests and terminated on completion, cancellation, failure or a 90-second timeout. Missing assets leave keyword matching and manual selection available. A weak result can return zero AI suggestions. The model never sets an outcome, changes a link or writes an export.

## Local assets and distribution

`npm.cmd run model:prepare` checks the manifest digests and downloads any missing or mismatched assets. The project ignores `public/models` in Git. Vite detects the prepared revision and file set at startup. Prepared builds serve model assets and the installed ONNX runtime locally. Unprepared builds request the pinned model revision from Hugging Face only when AI is activated. The model host may cache those assets in the browser. The application saves no report content to browser storage.

The production directory can be served over HTTP from a static host. A build prepared with local weights includes those files in `dist/models`. Review the model terms and third-party notices before distributing such a build. The source ZIP excludes generated output and model weights. The portable HTML contains the keyword workflow only.

## GitHub Actions and public PR reports

The [PR workflow](../.github/workflows/pr-analysis.yml) checks out the base and proposed merge in separate paths, runs the base once and the candidate twice, then invokes [action.yml](../action.yml). Node 24 loads the browser parser with a jsdom DOMParser. The pure comparison in [ci.ts](../src/core/ci.ts) computes count deltas. The [comment workflow](../.github/workflows/pr-comment.yml) consumes bounded counts and validated line findings in an isolated job. See [configuration and limits](github-actions.md).

[PullRequestDialog](../src/components/PullRequestDialog.tsx) is independent of the local review state. [pullRequest.ts](../src/core/pullRequest.ts) validates public URLs and the bot payload, compares commit IDs and builds links only to GitHub. A shared PR fragment or an explicit lookup triggers the public GitHub requests. The local review flow works without those requests.
### Changed lines and branch protection

The read-only line review job checks out the head and computes the merge-base diff. [line-review.mjs](../ci/line-review.mjs) groups additions with nearby context and collects Oxlint diagnostics. llama.cpp serves a pinned quantized Qwen model on 127.0.0.1. Structured output ties model findings to eligible line numbers. For model-only suggestions a second pass asks for the faulty expression, concrete input and two different outcomes. Code is data for the model. Its answers never execute commands. Model-proposed counterexamples are hypotheses for a reviewer.

The publisher checks the PR head and the changed lines from the GitHub API before sending a review. It writes the test comparison and code totals to one bot comment. The viewer filters inline comments by author, format, side and commit. The final merge gate requires successful test, quality and review jobs and the publisher on eligible PRs. GitHub branch protection enforces these requirements. GitHub Pages publishes only after a separate verification run on main.