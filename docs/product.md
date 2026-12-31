# Product requirements and demo

## The review decision

An engineer retries a checkout suite. Five tests originally failed, two pass on retry and the CI summary shows zero failures. Which requirements still lack evidence? A developer needs the test names to rerun. A QA reviewer needs to check the proposed links. A lead may only need the counts.

The product reconciles two reports in one tab. The success criterion for the included scenario is identifying all three missing results and exporting exactly those three follow-up tests without exposing logs.

## Acceptance criteria

| Situation | Required behaviour |
| --- | --- |
| Open the fictional partial retry | Show 2 of 5 passing, 3 missing and 0 retry failures |
| Import two JUnit files | Validate both before replacing a review. Start with all requirements unlinked |
| Accidentally reverse the reports | Swap selections without retyping the criteria |
| Identical or unrelated runs | Display a warning in the workspace and exports |
| Find a test | Show searchable original identities, keyword suggestions and opt-in MiniLM ranking |
| Review an uncertain match | Allow no selection, change and removal. Never create a link automatically |
| A skipped, failed, errored or ambiguous result | Keep the status distinct. All count as needing review |
| An unlinked test still fails | Include it in run-level findings and the named follow-up list |
| Share results | Preview a counts-only summary by default. Offer an explicit detailed summary and checklist |
| Offline or unavailable model | Manual linking, review and export remain usable |
| Narrow screen | Stack evidence below the list and scroll to it on selection |

## Interface

The header contains help and **New review**. The file names open **Run details**. The first three overview figures count criteria. The fourth counts distinct retry identities with failures or errors. Multiple criteria can point to the same test.

![The review workspace](images/workspace.png)

The left column filters requirements. The right column shows the selected requirement, linked identity, original outcome and retry evidence. On a phone the evidence follows the list. Statuses use both text and icons. **Escape** closes a dialog without confirming a change.

[See the mobile layout](images/mobile.png) · [See the import form](images/import.png)

### Confirming a link

![An AI-ranked test list with the original selection retained](images/ranking.png)

A badge indicates the suggestion source. The radio button indicates the current selection. A ranking changes display order only. The reviewer can always choose another test or leave a requirement unlinked.

### Exporting next steps

![Follow-up export for the mixed fictional run](images/checklist.png)

Use the named checklist to allocate investigation work. The default summary omits the review name, criteria, filenames and test names. Review both the names and the audience before sharing a detailed file.

## Two-minute demonstration

| Time | Action and talking point |
| --- | --- |
| 0–20 s | Open the partial retry. “Zero failures, but only two of five original tests came back.” |
| 20–40 s | Select **Needs review** and inspect **Reject an expired coupon**. Show the missing result. |
| 40–65 s | Choose **Try AI matching → Rank with local AI** and inspect the two coupon tests. Close with Escape to preserve the existing link. |
| 65–85 s | Open **Run details** and expand the original failures absent from the retry. |
| 85–105 s | Choose **New review → Mixed results**. Contrast failed, skipped and missing outcomes. |
| 105–120 s | Preview the counts-only summary, switch to the follow-up checklist and show the three named actions. |

## Scope and feedback

The app uses one confirmed original test per requirement. The [GitHub integration](github-actions.md) separately runs the unit suite on PRs and displays a counts-only report. It cannot inspect source assertions or certify release readiness. Local reviews are discarded when the tab reloads. The reports must come from comparable revisions and environments.

For an independent evaluation, give a teammate only the fictional sample files. Ask them to find missing results, explain a skip, correct a wrong link and produce an export without names. Record elapsed time and mistakes. Separate real user observations from the automated results in [validation](validation.md).