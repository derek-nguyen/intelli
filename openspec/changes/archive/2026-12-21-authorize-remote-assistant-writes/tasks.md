# Tasks

## 1. Verify Composio identity and reads

- [x] 1.1 Verify the active Composio for You account and run the six Intelli read tools through it. The synthetic 2026-01-05 check returned 2025 gross of 110000 USD, ownership of 78000 USD and a 12000 USD minimum gap. The catalog contained only reads.
- [x] 1.2 Test a fresh session, an unauthorized connection and a caller claiming a different client name. Confirm the existing reader cannot discover or invoke writes and that chat names confer no permissions.
- [x] 1.3 Verify a dedicated client mapping with both valid and invalid credentials, including wrong audience, absent proof, expiry and revocation. Document which connections remain read-only.

## 2. Restrict remote actions

- [x] 2.1 Add a disabled-by-default writer path with a distinct private credential for the authorized Composio writer. Test network restrictions and confirm that reader credentials, arbitrary destinations and reviewer routes are rejected.
- [x] 2.2 Adapt the existing authorization checks for expiring proposal and report grants. Exercise cached invocation, retries after revocation, incorrect goal, metric, unit and period, and concurrent edits. Confirm denied requests leave no new records.
- [x] 2.3 Persist the authenticated connection and grant with existing receipts. Submit a report and a proposal via Composio and retry from a new session. Verify attribution, deduplication, accepted targets, verified payments, restricted evidence and stale income coverage. Run `npm run test:api` for local regressions.
- [x] 2.4 Document provisioning, review, rotation and recovery. Inspect logs and tool results for credential disclosure and verify the reviewer alone can approve or reject.

## 3. Rehearse rollout and rollback

- [x] 3.1 Restore a synthetic backup separately. Enable the authorized Composio writer and verify that another connection cannot invoke its grant or replay its receipt.
- [x] 3.2 Disable remote writing and revoke the writer. Confirm stale calls fail, six authorized reads still work, local grants remain usable and accepted history and pending proposals survive.
