# Retrieval checks for Intelli

Intelli decides which comparisons to run. GitHub Actions runs the existing `sample` checks. A separate `retrieval` job handles the private comparison for same-repository Software Factory drafts against main. Both must succeed after cutover. During enforcement, a bot submission on a reserved branch must remain a valid draft during verification. Malformed submissions and ambiguous PR associations cannot trigger private work. Other contributors and forks keep the existing public checks and cannot request private data.

## Review a decision

The **Observe retrieval impact** step prints the proposed lane for the complete PR diff. It does not grant access to the evaluator. The trusted publisher recomputes the decision from its own bare Git mirror at the exact revisions.

| Lane | Changes | Evidence |
| --- | --- | --- |
| Standard | Recognized Markdown documentation and presentation CSS only | Usual CI, including the existing docs optimization where applicable |
| Targeted | TypeScript tests or the compatibility command, possibly with standard files | Existing full sample checks, including the Knowledge Base tests |
| Full | Server code, policy, evaluator, tooling, dependencies, or unknown diff formats | Sample plus a private comparison for eligible drafts |

The highest impact wins. Both sides of a rename count. Keep Markdown resolution and vault processing in full until narrower changes can be reliably distinguished from changes to citations or indexing. A missing or moved revision blocks verification.

## Rehearse safely

Use a reviewed Node 24 checkout. Run `node --test tests/retrieval-ci.ts`, `node tests/ci-scope.ts`, `node tests/recall.ts` and `npm run typecheck`. The socket and GitHub publish/read tests use synthetic data.

To classify one open factory draft, use an empty, private bare repository. Substitute its PR number below. This fetches public Git objects and prints only revisions and the lane. It never checks out the PR, opens the evaluator socket or publishes results.

```sh
git init --bare "$HOME/intelli-ci-preview.git"
INTELLI_CI_MIRROR="$HOME/intelli-ci-preview.git" node scripts/retrieval-ci.ts --preview "$PR_NUMBER"
```

## Activate in coordination with the factory

1. Merge and review the integration before switching the reader on. While `INTELLI_RETRIEVAL_MODE` is unset or `observe`, the retrieval job is informational. Keep the current comparison active. Compare the logged decisions with the existing checks. Confirm the issuer, suite, harness, group sizes and supported draft restrictions against the installed evaluator.
2. Prepare a dedicated low-privilege service account on the private evaluator host. Install only the reviewed `scripts/ci-scope.ts`, `scripts/recall-score.ts` `scripts/retrieval-ci.ts` and `.github/workflows/check.yml` at their original paths plus a private package manifest with module type, using Node 24 and Git. Provide a fresh writable bare mirror via `INTELLI_CI_MIRROR` and access to the existing socket via `INTELLI_RECALL_SOCKET`. Never run candidate tooling or use a public self-hosted Actions runner on this machine.
3. Provide an Intelli-only credential to the publisher through its protected environment as `INTELLI_STATUS_TOKEN`. It needs read access to Actions, PRs and commit statuses, and permission to write commit statuses. Use an identity dedicated to this check. Set `INTELLI_RETRIEVAL_PUBLISHER` on the host and in GitHub repository variables to the numeric status creator ID. The hosted reader uses its read-only workflow token. Never place the publisher credential in Actions.
4. Schedule `node scripts/retrieval-ci.ts --poll` once a minute with a single instance lock, for example `flock -n "$INTELLI_CI_MIRROR/poll.lock" node scripts/retrieval-ci.ts --poll`. Retain restricted timestamps and attempt outcomes on the host. Only an active waiting job following successful sample checks for the same PR and revisions can trigger work. A single worker serializes requests. The driver never starts work just because a draft is open. It verifies the installed workflow against both revisions before sending a comparison and rechecks the run attempt and live job before each submission. A workflow edit requires separate review and a refreshed publisher release.
5. Drain intake before cutover. Coordinate the switch to generic required checks so only one service submits each comparison. Set `INTELLI_RETRIEVAL_MODE=enforce` on both the host and GitHub. Leave the scheduled poller off until both are configured. Verify a synthetic factory draft, a targeted change, a deliberately failed check and a stale revision. The reader runs the reviewed base version. Require both `sample` and `retrieval` from GitHub Actions on main with strict branch updates. Verify the factory reads both on the PR run before resuming intake. Do not count observation runs as proof of enforcement.

## Interpret and recover

The publisher writes a [commit status](https://docs.github.com/en/rest/commits/statuses) on the exact head with the PR number, task and base SHA in its context. The reader accepts only the configured publisher, checks the live draft again before passing and times out if evidence is missing. Keep questions, passages, scores, secrets and raw exceptions out of Actions. The [scoring rules](knowledge-base.md#continuous-retrieval-evaluation) still apply.

- A measured regression fails once. Investigate lost cases before repairing the code.
- A confirmed incomplete baseline or candidate gets at most three additional comparisons with 5, 20 and 60 second delays. Each attempt rechecks both revisions. The evaluator's own baseline recovery remains internal to each comparison.
- A broken connection, malformed receipt, changed suite, mismatched revision or unknown outcome cannot produce success. Check the private record before intervening. A pending or terminal status prevents automatic resubmission on the same revision pair. A fresh revision requires new evidence. Never replace an incomplete candidate with a baseline or a replay.
- If the publisher or integration fails, pause delivery and drain active work. Restore and verify the former factory gate before reverting to observation. Stop the poller, restore the prior reviewed scripts and keep receipts. Never drop a required check while its replacement is unverified.
