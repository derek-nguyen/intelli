# Tasks

## 1. Model and calendar

- [ ] 1.1 Add Area and AreaInitiative types, relationship rules and isolated studio fixtures. Document cardinality and verify stable IDs, same-name areas, invalid references, duplicate pairs and unchanged goal links in tests/ontology.ts.
- [ ] 1.2 Implement scoped membership projection and daily and weekly selection. Test both date cutoffs, Monday and Sunday across years, carryover, completion on and after D, missing due dates, suggestions, hidden endpoints and independent link restrictions.

## 2. Assistant discovery and reads

- [ ] 2.1 Extend Today contracts, queries and MCP schemas for areas, projects and work. In tests/api.ts compare HTTP and tool results for empty areas, unassigned projects, invalid dates and filters, hidden versus unknown IDs and stable limit-one pages with shared tasks and tied due dates.
- [ ] 2.2 Document the one-connection walkthrough in doc/ontology-api.md. Replay it with synthetic clients in tests/remote.ts and verify exactly six default reads, unchanged legacy Today reviews and goals, and identical summaries, pages and cursors with hidden records removed.

## 3. Owner actions and proposal history

- [ ] 3.1 Add reviewer creation and linking with durable receipts under the owner lock. Test trimmed and invalid names, wrong types, unauthorized scopes, concurrent links, exact and altered retries, rollback on failure and restart readback in tests/api.ts.
- [ ] 3.2 Extend propose_change, verdicts and Workspace history with scoped event filtering. Test pending, approval, rejection, stale bases, evidence denial, equivalent pending results for hidden and absent pairs, uniform denial before duplicate checks for restricted reviewers, private receipt replay and isolation from Goals queues, versions and history.
- [ ] 3.3 Document grant limits and version examples. Compare MCP and HTTP results with tests/api.ts and tests/remote.ts for reader, proposer, reporter, expired and revoked grants, disabled writes, waiting writers, forbidden direct actions and unchanged goal suggestions.

## 4. Private companion

- [ ] 4.1 Build shared controls and states in Storybook and the offline design guide using synthetic examples. Verify keyboard access and phone and desktop layouts for empty, unassigned, loading, sign-in, unavailable, pending, conflict and saved states.
- [ ] 4.2 Integrate the local reviewer destination and document its workflow. Exercise creation, linking, Today, week, filtering, approval, rejection and reload after conflict in tests/goals.ts. Verify offline Today makes no requests or storage changes in tests/today.ts and the hosted sample excludes private routes in tests/sample.ts.

## 5. Integrated verification

- [ ] 5.1 Run npm run typecheck, npm run build, node tests/ontology.ts, npm run test:api and npm run test:browser. Check every scenario against the isolated synthetic app and record outcomes including existing Goals and offline regressions.
- [ ] 5.2 Rehearse enabling and disabling Workspace locally with pre-existing synthetic records and pending proposals. Confirm no backfill, preserved retry ownership and readable history, then run npx --no-install openspec validate --all --strict --no-interactive.
