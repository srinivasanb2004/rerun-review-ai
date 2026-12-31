# Rerun Review AI

**[Open the live demo](https://srinivasanb2004.github.io/rerun-review-ai/)** · [Two-minute walkthrough](docs/product.md#two-minute-demonstration) · [Measured results](docs/validation.md) · [Build status](https://github.com/srinivasanb2004/rerun-review-ai/actions/workflows/pages.yml)

**A green retry can still leave three failures unaccounted for.** Compare two JUnit XML reports, check each acceptance criterion against a test you choose, and export the remaining work. This is a browser application for developers and QA reviewers. It runs without a backend, paid API, account or database.

![A fictional checkout review with two passing criteria and three missing retry results](docs/images/workspace.png)

## Automatic pull request checks

**[See a real PR report](https://srinivasanb2004.github.io/rerun-review-ai/#pr=srinivasanb2004/rerun-review-ai/2)** · [Bot comment](https://github.com/srinivasanb2004/rerun-review-ai/pull/2#issuecomment-8251932481) · [Setup and branch rules](docs/github-actions.md)

GitHub Actions tests the base once and the proposed merge twice. It compares JUnit results, flags missing or renamed tests, separates new failures from recoveries and updates one comment on same-repository PRs. On supported source changes, Qwen2.5-Coder runs on the GitHub runner and suggests fixes directly on the changed lines. [See a logic error it caught](https://github.com/srinivasanb2004/rerun-review-ai/pull/2#discussion_r5108508570) during the live acceptance test. The browser uses a separate, optional MiniLM model for matching requirements.

**Merging to main requires a current PR and four passing checks.** Test failures, build errors, enforced lint errors and incomplete AI analysis block merging. Model suggestions are advisory. A solo maintainer can merge a passing PR without another reviewer.

Open **PR reports** in the app to inspect a public report without a token. The viewer fetches public PR metadata and comments. It leaves your local review untouched. Fork PRs get a read-only Actions summary.

## Try it without uploading files

The demo starts with two fictional checkout reports. Five tests failed in the original run. The retry lists two passes and zero failures. Select **Needs review** to identify all three missing results. Then choose **Try AI matching → Rank with local AI** to compare the selected requirement with the original tests.

The first online ranking downloads about 45 MB of browser runtime and MiniLM assets. The browser runs inference locally. Review data stays in memory. AI suggests tests and you decide whether to link them. On a small synthetic exercise, MiniLM placed the intended answer in its first three suggestions for 14 of 15 matchable examples. It also offered a wrong suggestion for one of five examples without a match.

## Run it on Windows

If the app is running, use [localhost:5173](http://localhost:5173/). To reopen it later, double-click **Start Rerun Review.cmd** in this folder. Keep the terminal open while using the app. The launcher opens the local address chosen by Vite. Press Ctrl+C in that terminal to stop it.

A fresh clone or source ZIP excludes dependencies and model weights. Extract the ZIP before using the launcher. It installs locked dependencies when `node_modules` is absent. A fresh installation requires internet. Node.js 26.13 and npm 11.20 were used here.

### Start a fresh copy manually

Run these commands from the extracted folder in PowerShell. Use `npm` in other shells.

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd run model:prepare
npm.cmd run dev
```

Preparing MiniLM is optional. The script downloads about 24 MB from the pinned model revision, verifies the files and saves them in `public/models`. Restart Vite after preparing them. Without a prepared model, selecting **Rank with local AI** requests the model from Hugging Face. Search, keyword suggestions, linking, analysis and export work without the model.

## See the problem in 60 seconds

1. Open the included **Checkout flow**. Two retry records passed. Three linked tests are missing. Select **Needs review** to isolate them.
2. Choose **Reject an expired coupon → Change → Rank with local AI**. MiniLM ranks names. Only **Confirm link** applies a selection. The sample already has links. Your imports start unlinked.
3. Open **Run details** to inspect original failures missing from the retry, new failures and retry-only identities.
4. Open **Export review**. The default preview shares counts. Choose **Follow-up checklist** to inspect the named items before downloading. This includes failures outside the selected links.
5. Open **New review → Mixed results** to compare failed, skipped and missing evidence.

## Use your own reports

Paste one requirement per line in **New review**. Choose the original and retry XML from comparable runs. Check the revision, environment and order. **Swap files** corrects reversed selections. **Compare reports** rejects invalid input without replacing your review.

Use **Link a test** for each criterion. Inspect the test assertions in your project before confirming. Leave a requirement unlinked if no candidate fits. A passing result describes one selected test. The app cannot certify complete coverage or release readiness.

Each report accepts 1–2,000 test cases and at most 2 MiB. A review accepts 1–50 unique, nonempty criteria up to 300 characters each. AI is available for up to 200 original identities. Large reports retain manual search.

**Privacy and retention.** Review data stays in tab memory. Reloading clears it. Export first. The application retains test identities and outcomes while reviewing, discards log bodies and has no upload endpoint. A detailed export and the checklist can contain sensitive names. When using the unprepared version, the model host receives ordinary asset requests. Input text is processed by a worker in the browser.

## Development and verification

| Command | Purpose |
| --- | --- |
| `npm.cmd run check` | Lint, unit and Action tests, production build and default Chrome tests |
| `npm.cmd run test:action` | Test the CLI, diff parser, model output checks and GitHub comments |
| `npm.cmd run build` | Type-check source and tests, then write `dist/` |
| `npm.cmd run preview` | Serve the production build on loopback |
| `npm.cmd run build:portable` | Generate `portable/Rerun-Review.html`, a self-contained keyword-only demo |
| `npm.cmd run model:prepare` | Download or recheck the pinned model files |

Chrome is used by default for browser tests. To use an installed Edge instead, set `$env:RR_BROWSER='msedge'`. The three model checks require explicit flags. See [validation and measured results](docs/validation.md).

## Publishing and development notes

The [Pages workflow](.github/workflows/pages.yml) runs on pushes to `main`. It installs the lockfile, lints, runs unit tests, builds, tests the production workflow in Chrome and publishes `dist/` only after the checks pass. The hosted build loads model assets on demand. Real CI files should stay outside this repository.

Built with Codex for the Build with Codex challenge. Codex assisted with product design, implementation, tests, documentation and deployment. The [project brief](docs/product.md) describes the review problem and how to demonstrate it.

## Project guide

- [Product requirements, interface and demo](docs/product.md)
- [System architecture, file map and data rules](docs/architecture.md)
- [Test results and reproduction](docs/validation.md) and [raw ranking data](docs/ranking-results.json)
- [Engineering conventions](docs/conventions.md) and [third-party notices](THIRD-PARTY-NOTICES.txt)
- [Fictional requirements](samples/criteria.txt), [original run](samples/original.xml), [partial retry](samples/retry.xml) and [mixed retry](samples/mixed-retry.xml)

If Vite selects a different port, open the URL printed in its terminal. A blank production page opened from disk needs `npm.cmd run preview`. Only the portable HTML is designed to open as a file. If the AI reports unavailable, use manual search, check the model setup and rebuild before retrying.