# Measuring the Intelli factory

This report covers the retired host queue. For current activity, see the [native Software factory](factory.md#native-software-factory). To compare the cost of running the factory with alternative ways of delivering work, refresh the private scorecard from the Intelli checkout on the factory host.

```sh
node scripts/factory-scorecard.ts
```

The host ledger retains historical attempts. This command reads the attempt times and verdicts in that ledger plus GitHub issue, PR and check history. It refreshes `scorecard.md` and `scorecard.json` under `~/.local/state/intelli-factory/`. It adds empty entries for new issues to `costs.json`. All three files are private. Keep them out of GitHub. Refresh while source evidence is retained and save a copy for each comparison. No additional scheduled job is installed.

## What to record

Use cumulative totals covering the same period as the ledger. Leave unknowns as `null`. Use zero only for a measured zero.

| Field in costs.json | How to measure |
| --- | --- |
| hourlyUSD | Value of one hour of your time, held constant across options |
| platformUSD | Allocated software, inference, CI and infrastructure spend. Count each charge once. |
| maintenanceMinutes | Time fixing the queue, credentials, runner and factory code after setup |
| setupMinutes | One-time setup, reported separately from recurring costs |
| issues → handsOnMinutes | Active time writing the brief, answering questions, reviewing and reworking that issue across all attempts. Exclude unattended waiting. |
| issues → manualEstimateMinutes | Before approval, estimate active minutes to deliver this issue with your usual coding assistant and no factory. Prefer timings from comparable previous changes. |
| issues → followUpFix | After seven days, record whether a regression needed a correction. Keep it unknown until assessed. |

## What counts

An accepted issue has a verified factory run, a merged PR and successful Check Intelli CI on its final head by merge time. Each issue counts once. Changed heads indicate potential rework. They do not prove a defect. Check the PR manually when an edit changes scope. The scorecard uses the latest owner approval label before each attempt and the first CI attempt on the initial draft commit. The CI timestamp is GitHub's run update time. The setup pilot is excluded from routine latency.

Operating cost per accepted issue equals total platform spend plus the value of hands-on and maintenance time, divided by accepted issues. Count time spent on failures too. Estimated net human minutes saved equals the manual baseline for accepted issues less all hands-on and maintenance minutes. Subtract setup minutes separately when assessing payback. Missing costs, missing labor or no accepted work leave the relevant metric unreported.

## Decision rule

Review the next ten comparable tasks as an initial sample. Keep documentation, fixes and features separate when interpreting results. Compare equivalent briefs and acceptance criteria on any candidate platform. Hold quality constant by checking first-pass CI, follow-up fixes and acceptance rates. Include any human intervention. Compare recurring costs over equal periods and similar volumes. A platform that costs more is worthwhile if its reduction in labor exceeds its extra cost after accounting for migration. A single README run provides a timing check only.

Run `node tests/factory-scorecard.ts` to verify the calculations.

## Ten-issue comparison

Before the first measured approval, create `~/.local/state/intelli-factory/sample-start.json` once with a UTC start time, for example `{"since":"2026-10-11T00:00:00Z"}`. Keep that boundary fixed. Run the sample command once to create `sample-costs.json`. To enter an estimate before approval, add the issue number as a key under `issues` with a value such as `{"manualEstimateMinutes":30,"handsOnMinutes":null,"followUpFix":null}`.

Run `node scripts/factory-scorecard.ts --sample` to refresh the private comparison. The start time in `sample-start.json` fixes the boundary. The first ten distinct factory issues started from that time count regardless of outcome. Retries for older issues stay excluded. Retries for included issues still count after the tenth issue starts. Compare like tasks separately before drawing conclusions.

Use `sample-costs.json` for labor and spending attributed to these ten issues only. The results are in `sample-scorecard.md` and `sample-scorecard.json` alongside the all-time files. The ledger stopped collecting attempts at the native cutover. The reports refresh when run.
