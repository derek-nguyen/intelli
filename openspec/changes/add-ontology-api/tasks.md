# Tasks

## 1. Store and read scoped records

- [ ] 1.1 Add the strict TypeScript server, PostgreSQL schema, migrations and explicit synthetic seed with a distinct reported ownership metric. Document local setup and recovery. Apply migrations twice and verify stable IDs across restart and a restore into a separate database.
- [ ] 1.2 Bind both entry points to loopback. Document per-client development credentials, owner-controlled grants and revocation. Test missing or identical credentials, invalid host and origin, unauthorized requests, oversized inputs and no-store responses.
- [ ] 1.3 Implement shared typed queries and document the six GET views. Compare the January 5, 7 and 9 results with the offline studio, including one shared interview, offer evidence, related skills and distinct income gaps. Compare all visible output with restricted records present and absent.

## 2. Validate and review actions

- [ ] 2.1 Define typed create-goal, set-milestone and record-progress operations. Document JSON examples and test invalid references, cycles, dates, tiers, mismatched units, explicit zero and historical corrections.
- [ ] 2.2 Add propose, approve and reject actions with versioned history. Test reviewer-only decisions, feedback, revoked evidence, duplicate requests, stale proposals, concurrent verdicts and rollback on failed writes.
- [ ] 2.3 Enforce scoped reporting separately from proposal and reviewer permissions. Test grant mismatch, expiry, revocation, attempted corrections, forged approval flags, audit fields and replay after access loss.

## 3. Complete a review through MCP

- [ ] 3.1 Serve Streamable HTTP at `/mcp`. Pin the tested SDK and protocol revision. Document local configuration without secrets. Use a protocol client to check discovery by grant, schemas, unsupported versions, malformed requests and direct calls to withheld tools.
- [ ] 3.2 Expose all six read tools over the shared queries. Compare structured results and summaries with the HTTP views for the same identity and date. Test missing coverage, invisible links, instruction-like evidence and bounded pagination.
- [ ] 3.3 Expose `record_progress` and `propose_change` through the shared actions. Verify recorded and pending receipts, reviewer-only verdicts, sanitized errors, independent request IDs, stale versions and lost-response retries. Check that no prompts or tokens enter logs or history.
- [ ] 3.4 With the web app closed, run the synthetic income walkthrough from the design. Resolve the goal and ownership metric IDs from the read results, read the gap, save a report, reconnect from a second authorized client and verify the observation, history and unchanged payment totals. Document the tested clients, transports and versions and flag untested hosted clients.

## 4. Use Goals as a companion

- [ ] 4.1 Build a separate React Goals entry using shared styling. Show sign-in, loading, empty, saved and unavailable states in Storybook and the offline guide. Check keyboard navigation and layout at 320 and 1280 pixels.
- [ ] 4.2 Connect goal creation, milestones and dated progress to the API. Verify fresh-browser persistence, independent gaps, missing evidence, provisional dates, consecutive snapshots and unchanged verified income.
- [ ] 4.3 Inspect a report saved through MCP. Add side-by-side review, feedback and history. Exercise approval, rejection, failed saves and a two-session conflict in the browser. Verify permitted verdicts and versions from the proposing client. Document how to repeat the walkthrough.

## 5. Check the release boundary

- [ ] 5.1 Run strict OpenSpec validation, typecheck, build, MCP, API and database integration tests and the isolated release rehearsal. Confirm the offline pages and hosted sample work with the server stopped and contain no credentials, private records, MCP endpoint or API calls.
