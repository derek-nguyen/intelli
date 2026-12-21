# Archon for Intelli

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

The controller processes one task at a time, oldest issue first, on a fresh branch from the fetched main revision. It records the approval before starting. It checks the owner, label event, brief, base revision, review verdict, completed nodes, Git patch, paths and published head. A changed base or missing evidence blocks publication. Only ordinary, non-executable file additions and edits qualify. Hidden paths, deployment files, package manifests, agent instructions and the controller are outside this queue. Use manual review for those changes. The queue stops if more than 50 open issues carry the label.

A verified patch opens a draft using the Intelli template. Full GitHub CI runs separately. A CI failure appears under Blocked. Approval never authorizes a merge, deployment, direct change to main or access to private records. Removing a label does not undo an existing push or PR. The dashboard tracks factory jobs only. Other PRs and manual Archon runs stay separate.

## Correct a rejected patch

A completed implementation with a `needs_changes` review gets one automatic correction on the same approved revision. The controller rechecks the approval, revision and completed steps. A fresh worktree receives the prior patch and review as evidence. Checks and an independent read-only review run again. Both attempts share the 45-minute limit and have separate ledger entries, branches and receipts.

A second rejection, a blocked review, missing evidence, failed checks, a changed base or withdrawn approval stops the automatic path. Nothing starts from a historical rejection alone. Reapplying the owner label to the same brief can reuse its last rejected patch if the approved paths have not changed on main. That run is itself a correction. A changed brief or changed target files starts fresh.

## Operate the scheduler

The host needs the registered Intelli project, trusted local workflow files, working Codex and GitHub CLI logins, and permission to push issue branches and manage issues and drafts. The CLI account must match the repository owner. A trusted operator installs a pinned copy of [the controller](../scripts/factory.ts) and both `.archon` files under `/usr/local/lib/intelli-factory`, preserving relative paths below `.archon`. The [service](../scripts/factory/intelli-factory.service) and [timer](../scripts/factory/intelli-factory.timer) belong in the system unit directory. Check the working directory and executable paths before enabling. A PR does not update the installed copy. Compare the installed workflow with the project before changing either. The service uses `archon workflow try --source` to load the installed definition and `--from` to pin the approved code revision independently. This is a real execution. Only `dry-run` simulates the steps.

```sh
systemctl list-timers --all intelli-factory.timer
systemctl show intelli-factory.service -p Result -p ExecMainStatus
journalctl -u intelli-factory.service -n 20
archon workflow status
archon workflow runs --limit 5
```

Use `systemctl disable --now intelli-factory.timer` to pause new scans. Withdraw approval for an active task, or stop the service and inspect `archon workflow status` before restarting. Use `systemctl enable --now intelli-factory.timer` to resume. Keep the private ledger in `~/.local/state/intelli-factory` across upgrades. Never delete it to retry. For an interrupted start or publication, compare the recorded branch, actual PR head and Archon evidence before reapplying the label. For a changed PR head, review the new revision manually. The worker has a 45-minute limit. Keep the dashboard issue open and preserve its management marker. An unavailable dashboard prevents new starts.

## Manual workflow

The [Intelli workflow](../.archon/workflows/intelli.yaml) also supports one local review or patch without the scheduler. For manual runs the operator selects the task and revision. Archon creates a linked worktree and records evidence in its local installation.

## Run a review

From the Intelli repository, select a trusted commit and a fresh branch name. This example checks the committed revision of your current branch. Local uncommitted app changes stay in your checkout.

```sh
export DO_NOT_TRACK=1
archon validate workflows intelli
archon workflow run --project intelli --workflow intelli \
  --branch "codex/archon-review-$(date +%s)" --from "$(git rev-parse HEAD)" \
  --input 'task=Compare the six documented assistant views with the MCP catalog and report any mismatch.'
```

To implement, add `--input mode=implement` and replace the task with an approved brief. Name the OpenSpec change for behavior changes, permitted files, acceptance checks and stop condition. Use one writer per shared contract. Each run needs a clean linked worktree. Never use `--no-worktree`.

1. The workflow checks its inputs, records the starting commit and installs locked dependencies with lifecycle scripts disabled.
2. In implementation mode, one Codex worker edits the worktree. Archon saves an unstaged patch including new files. A missing patch fails the run.
3. Strict OpenSpec validation, TypeScript checking and the ontology suite run before a fresh read-only Codex review. When present, the vault compatibility test runs with a writable temporary directory and read-only checkout. The reviewer can inspect the resulting check log.
4. The result records the base commit, verdict and summary. A completed run can be **blocked** by missing evidence or **needs_changes** because of a defect. **Verified** applies only to the requested scope. The owner still decides whether to accept the patch.

## Inspect the evidence

```sh
archon workflow runs --limit 5
archon workflow get RUN_ID
archon workflow get RUN_ID --json | jq '{status, completed_outcome}'
archon workflow artifacts RUN_ID review.md
archon workflow artifacts RUN_ID checks.log
```

Implementation runs also save `implementation.md` and `changes.patch`. Inspect the worktree path from `workflow get` and review all files, including new ones. Run the relevant [repository checks](../AGENTS.md#development) and any external acceptance scenarios against the exact proposed change. A changed revision or patch needs fresh verification. Publishing, merging and releasing remain separate decisions.

## Setup on a new host

The pilot was tested on Linux with [Archon CLI](https://archon.diy/getting-started/installation/) 0.20.2, Codex CLI 0.170.0 authenticated in the default user profile, Node 24, npm, Git, Bash and jq. Install the matching Codex provider if using Archon's native provider elsewhere. The Intelli workflow calls the CLI directly to set explicit read-only and workspace-write sandboxes. Check `archon project list` first and register the checkout once if missing.

```sh
export DO_NOT_TRACK=1
archon project add --name intelli --path "$PWD" --base-branch main
archon workflow list
archon workflow dry-run intelli --input 'task=Review the current API documentation' --default-stubs
```

Archon can load local workflow definitions even when the code starts on a different branch. Check the definitions and commit reported by `workflow get`. Dry runs with default stubs simulate the steps and provide no verification evidence. Keep the workflow and its inputs trusted. A worktree separates files, and a Codex sandbox limits writes. Neither guarantees private host files are unreadable. Use synthetic inputs, keep secrets out of task text and store artifacts privately. The pilot does not require personal vault access, production credentials or a Docker socket.
