# OpenHands for Intelli

The [factory dashboard](https://github.com/derek-nguyen/intelli/issues/15) shows the approved backlog, current phase, blocked tasks, draft PRs and recent merges. A timer checks for work about three minutes after each scan finishes. A running task reports phase changes about every 30 seconds. The heartbeat updates on changes or about every ten minutes. Treat a heartbeat older than 20 minutes as stale. Idle means the scheduler last saw no running worker. A draft can still need your review.

For delivery times, retries and operating costs, see the [private factory scorecard](factory-scorecard.md).

## Queue one task

1. As the repository owner, [create an issue](https://github.com/derek-nguyen/intelli/issues/new?template=factory.md). The repository is public. Use public facts and synthetic examples only. Write a Conventional Commit title such as `docs: clarify the local setup`.
2. List up to 20 exact file paths, a bounded task and observable acceptance criteria. Reference the approved OpenSpec change for product behavior. The worker receives the title and issue body. It does not receive comments.
3. Apply `factory:ready` **after** the final edit. Only owner-authored issues labeled by the owner qualify. Remove the label or close the issue to withdraw before publication. For a manual retry, check for an existing branch or draft before removing and reapplying the label.

```md
Files: README.md

## Task
Add a link to the existing Offline sample heading near the top of the README.

## Acceptance
Check the anchor against the heading. Keep the current links and change only README.md.
```

The controller processes one task at a time, oldest issue first, on a fresh branch from the fetched main revision. It records the approval before starting. It checks the owner, label event, brief, base revision, review verdict, run ID, check result, patch digest, Git patch, paths and published head. A changed base or missing evidence blocks publication. Only ordinary, non-executable file additions and edits qualify. Hidden paths, deployment files, package manifests, agent instructions and the controller are outside this queue. Use manual review for those changes. The queue stops if more than 50 open issues carry the label.

A verified patch opens a draft using the Intelli template. Full GitHub CI runs separately. A CI failure appears under Blocked. Approval never authorizes a merge, deployment, direct change to main or access to private records. Removing a label does not undo an existing push or PR. The dashboard tracks factory jobs only. Other PRs and manual chats stay separate.

## From issue to draft

OpenHands is the only implementation platform. The host timer and optional queue signal wake the same locked GitHub controller. The controller uses the owner’s GitHub login to check issue history, refresh the dashboard and publish verified drafts. Credentials stay on the host. The controller can dispatch only the configured private OpenHands automation and checks its uploaded bundle ID first.

The implementation job receives a run-specific ticket for one brief, base and file list. An unticketed run only checks readiness. The writer proposes exact replacements on a fresh clone of the public repository. A separate read-only Codex invocation reviews the staged patch against the brief. Both can request more tracked text files within the context budget. Split a task if the inputs exceed the limits. Neither role gets a shell or direct GitHub access.

The controller applies the patch to a disposable checkout. Bubblewrap isolates strict OpenSpec validation, typechecking, ontology tests and vault compatibility checks from the network, host credentials and writable source. The controller checks the digest and revalidates the approval and current main before publishing from a private Git index. A completed automation alone cannot publish a patch.

A `needs_changes` verdict with matching evidence permits one correction under the same approval, within the same 45-minute window. OpenHands receives the prior patch and findings on the same base, then repeats review and checks. A second rejection, missing evidence or failed check blocks the task. A new approval of an unchanged brief may reuse the latest rejected patch when the approved files have not changed. Prior attempts remain in the ledger. Closed historical failures do not appear as current blockers.

## Operations

Install the controller and its two TypeScript modules together with Node 24, Git, GitHub CLI, npm and Bubblewrap. Keep the operator’s Canvas authentication, automation identifiers and private deployment settings outside the repository. The [systemd service](../scripts/factory/intelli-factory.service) reads the installed release and the [timer](../scripts/factory/intelli-factory.timer) provides the queue heartbeat. Configure `INTELLI_SOFTWARE_ID`, `INTELLI_WRITER_ID` and `INTELLI_WRITER_BUNDLE` from the tested private installation. Use the private OpenHands deployment runbook to install and verify the worker. A new checkout cannot change a running installation.

Inspect `systemctl status intelli-factory.timer intelli-factory.service` and the private Software factory run history. Run `node tests/factory.ts` and `node tests/factory-scorecard.ts` after controller changes. Keep the private ledger, run receipts and scorecard under the operator’s state directory. Pausing requires stopping both the timer and the queue signal listener. Never start a second writer to recover a missed run. Check the remote branch and draft before retrying a publication failure.

## Native Software factory

The [OpenHands reference workflow](https://docs.openhands.dev/openhands/usage/use-cases/software-factory) uses separate triage, developer, reviewer and watchdog automations. The instructions below apply only to the native workflow. Keep the host controller and native developer mutually exclusive. During migration, the host queue continues to use the process above until the operator verifies the switch.

1. **Triage.** Apply `factory:triage` to an owner-authored public issue with a bounded task, exact Files line and observable acceptance criteria. Triage may recommend priority and add `ready-for-dev` when dependencies and open questions are resolved. Triage cannot grant owner approval.
2. **Development.** After reviewing the final issue, the owner adds `factory:ready`. Both readiness labels are required. Before pushing, compare the issue and base with the inputs you received, verify the owner's approval still follows the last edit, inspect the diff against the Files line and run the relevant checks. Reject changes outside the approved files, including hidden files, deployment code, manifests and factory controls. Open one draft on `factory/issue-N` for issue N, reference the issue, disclose OpenHands' role and apply `openhands-review`. For revisions, update the existing branch and request fresh review. Never force-push.
3. **Review.** Inspect the exact head and linked issue. Publish findings as a GitHub review. Use a comment when the same login opened the PR. Report `software-factory/review` and `software-factory/tests` on the reviewed commit. A failed check must stay visible. Report incomplete verification as pending. Recheck any changed commit before acceptance.
4. **Delivery.** The watchdog checks commit statuses, Check Intelli CI and base freshness. Merges and branch updates require a person. Before merging, verify the latest commit, review, test evidence, approved paths and CI. A green status on an older commit does not count.

To stop new dispatches, remove `factory:ready`. Cancel any active conversation in Canvas and inspect GitHub for partial work. The host dashboard and its historical scorecard do not track native runs. Follow the linked issue, PR, commit statuses and private Canvas activity for native work.
