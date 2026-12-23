# OpenHands for Intelli

## Native Software factory

The Software factory runs the four [OpenHands automations](https://docs.openhands.dev/openhands/usage/use-cases/software-factory) in private Agent Canvas. Follow the [triage queue](https://github.com/derek-nguyen/intelli/issues?q=is%3Aissue+is%3Aopen+label%3Afactory%3Atriage), [owner approvals](https://github.com/derek-nguyen/intelli/issues?q=is%3Aissue+is%3Aopen+label%3Afactory%3Aready) and [factory pull requests](https://github.com/derek-nguyen/intelli/pulls?q=is%3Apr+is%3Aopen+head%3Afactory%2Fissue-). The private Canvas run history shows the scans and the agent conversations they started.

1. **Triage.** Apply `factory:triage` to an owner-authored public issue with a bounded task, exact Files line and observable acceptance criteria. Triage may recommend priority and add `ready-for-dev` when dependencies and open questions are resolved. Triage cannot grant owner approval.
2. **Development.** After reviewing the final issue, the owner adds `factory:ready`. Both readiness labels are required. Before pushing, compare the issue and base with the inputs you received, verify the owner's approval still follows the last edit, inspect the diff against the Files line and run the relevant checks. Reject changes outside the approved files, including hidden files, deployment code, manifests and factory controls. Open one draft on `factory/issue-N` for issue N, reference the issue, disclose OpenHands' role and apply `openhands-review`. For revisions, update the existing branch and request fresh review. Never force-push.
3. **Review.** Inspect the exact head and linked issue. Publish findings as a GitHub review. Use a comment when the same login opened the PR. Report `software-factory/review` and `software-factory/tests` on the reviewed commit. A failed check must stay visible. Report incomplete verification as pending. Recheck any changed commit before acceptance.
4. **Delivery.** The watchdog checks commit statuses, Check Intelli CI and base freshness. Merges and branch updates require a person. Before merging, verify the latest commit, review, test evidence, approved paths and CI. A green status on an older commit does not count.

To stop new dispatches, remove `factory:ready`. Cancel any active conversation in Canvas and inspect GitHub for partial work.

## Queue one task

As the owner, [open a public issue](https://github.com/derek-nguyen/intelli/issues/new?template=factory.md) with a Conventional Commit title such as `docs: clarify the local setup`. Use public facts and synthetic examples only. List up to 20 exact file paths. Link the approved OpenSpec change for product behavior.

```md
Files: README.md

## Task
Add a link to the existing Offline sample heading near the top of the README.

## Acceptance
Check the anchor against the heading. Keep the current links and change only README.md.
```

Add `factory:triage` first. Read the triage edits before granting approval. After a title or body change, remove and reapply `factory:ready` only after reviewing the new scope. Remove both `factory:triage` and `factory:ready` to take a task out of rotation.

## Verify delivery

Triage, development and review scan every five minutes. The read-only watchdog runs every fifteen minutes. A completed scan can start a conversation that is still working. Check the linked issue, branch, OpenHands disclosure, review and statuses for the latest commit. The three roles may share the same GitHub username. A failed `software-factory/review` status asks the developer to revise the existing branch while approval remains valid.

GitHub requires a PR and the up-to-date `sample` check from Check Intelli on `main` for everyone. The two factory statuses are additional evidence for manual review. Check the changed files yourself. The developer follows the approved paths by instruction, and GitHub's branch rule does not enforce that list. Never merge or deploy automatically.

[Issue #15](https://github.com/derek-nguyen/intelli/issues/15) and the [private scorecard](factory-scorecard.md) retain the history of the retired host queue. Native runs do not update the old ledger.
