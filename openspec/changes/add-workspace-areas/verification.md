# Workspace pilot verification

The local pilot exercised all seven added requirements and 16 scenarios on an isolated PostgreSQL 17 database with synthetic records. Archon's read-only review found no confirmed backend defect and could not run the Docker tests. The integration run exercised the real HTTP server, MCP transport, separate database roles and browser against the combined implementation.

| Requirement | Observed result | Reproduction |
| --- | --- | --- |
| Named areas and shared projects | Two Finance entries had distinct IDs. Selecting the original showed the shared studio. Neither membership duplicated the interview or changed its two goals. Empty and overlong labels failed. | `tests/ontology.ts`, `tests/api.ts`, `tests/goals.ts` |
| Dated commitment lists | January 1 included three open items for Today and four for Week, including older overdue work and Sunday. Limit-one pages returned the shared interview once. The January 6 completion removed it. | `tests/ontology.ts` and the calendar and paging fixtures in `tests/api.ts` |
| Private owner companion | Starting unassigned, the reviewer created areas, linked a project, compared a suggestion and approved it. A second session saw a conflict and reloaded without resubmission. Rejection added no membership. The hosted sample excluded reviewer routes and assets. Offline Today retained its local day, events, priorities and saved research without network or storage writes. | `tests/goals.ts`, `tests/storybook.ts`, `tests/today.ts`, `tests/sample.ts`, `test_hosted.py` |
| Workspace discovery and read parity | Six default reads remained available. HTTP and MCP agreed on identifiers, filters, empty results, ordering and cursors. Omitting Workspace retained due work and review items. Goals queues and history stayed separate. | `tests/api.ts`, `tests/remote.ts` |
| Visibility before traversal | Removing hidden areas and links left scoped outputs and summaries identical. Hidden and absent IDs returned the same error. The January 6 recording first appeared on January 6 despite its January 3 effective date. | `tests/ontology.ts`, `tests/api.ts`, `tests/remote.ts` |
| Reviewed Workspace actions | Approved and rejected events survived restart. Unauthorized, expired, revoked and report-only calls failed. Removing a grant while a writer waited for the lock blocked the action. | `tests/api.ts`, `tests/remote.ts` |
| Atomic Workspace writes | Exact retries returned the original receipt. Competing links produced one success and one conflict. Hidden and absent memberships gave equivalent pending results and restricted reviewers could accept neither. Wrong endpoint types failed. A forced event failure rolled back the record. | `tests/api.ts`, `tests/postgres.ts` |

## Recovery and scope

With `INTELLI_WORKSPACE=0`, the test created a pending Goals suggestion. Enabling Workspace left existing records and its receipt unchanged. Disabling it again with an open area suggestion removed Workspace discovery and blocked cached calls, direct writes and verdicts. Re-enabling restored the same authorized history and retries. A separate database restore reproduced the records and event log.

Passed `npm run typecheck`, `npm run build`, `node tests/ontology.ts` (10 tests), `npm run test:api`, `npm run test:browser` (10 tests), `python3 -m unittest test_hosted` and `npx --no-install openspec validate --all --strict --no-interactive`. The browser checks used Chromium at 320 and 1280 pixels for the companion. No physical device, live Composio connection, production data or deployment was involved.
