# Local Goals, API and MCP

Use a dedicated local PostgreSQL database and synthetic data only. The service binds to `127.0.0.1`. Keep it off public and private proxies. The static sample and offline pages do not need this service.

## Start

Use Node 22.20 or newer, npm and PostgreSQL 17. Create an empty local database named `intelli_studio` using a dedicated owner account. The example assumes local PostgreSQL authentication is configured for that account.

```sh
npm ci
npm run build
export INTELLI_DATABASE_URL=postgres://127.0.0.1:5432/intelli_studio
export INTELLI_ACCESS_FILE="$HOME/.intelli-studio.json"
node scripts/local-access.ts
npm run db -- migrate
npm run db -- seed
npm start
```

The helper generates three distinct random credentials in a new owner-only file. It refuses to overwrite an existing file. Keep the file outside the repository and any assistant's working directory. Use separate OS access controls if running a local agent with shell access. Never paste the file or reviewer credential into a chat. Give each assistant only its own token via its secret manager. Open [Goals](http://127.0.0.1:4310/) and enter the reviewer token. Reload to clear it. Set `INTELLI_PORT` to change the port. The seed command refuses to replace existing records. Skip it for an empty workspace.

The configuration is read on each request. One owner namespace has a reviewer and named clients with personal scope. Add `deal: true` only for a client allowed to see synthetic diligence evidence. Set `propose: true` on the assistant entry to enable suggestions. For the walkthrough, add this optional property to that entry, choosing a short future expiry before testing.

```json
"report": {
  "id": "studio-annual-review",
  "goalId": "income",
  "metricId": "ownership-income",
  "unit": "USD",
  "period": "2025",
  "expiresAt": "2027-01-01T00:00:00Z"
}
```

The client may append reports within that grant until expiry. A grant does not prove who sent a prompt. Remove the property to revoke reporting, or remove the client to revoke all access. Never reuse a client ID for another person. Close any open browser session after removing access. This is a development mechanism. Production sign-in and encrypted off-host recovery remain prerequisites for personal data.

## Assistant walkthrough

Configure a local Streamable HTTP client with `http://127.0.0.1:4310/mcp` and a bearer authorization header from the client's secret store. The tested protocol is `2025-11-25`. The integration suite uses two independent TypeScript MCP SDK 1.32.3 clients against the running service. Codex, ChatGPT, Claude and hosted access have not been verified. The service accepts one JSON-RPC message per POST. It has no long-lived transport sessions.

1. Discover tools. Call `get_income` with `{"day":"2026-01-05","year":2025,"currency":"USD"}`. Confirm USD 78,000 of USD 110,000 came from ownership. The USD 90,000 minimum leaves a USD 12,000 gap. After the synthetic source expires, the verified figure is unknown.
2. Use `get_goals` with `{"goalId":"income"}` for the current metric ID and version. Supply that version in the following `record_progress` example. The initial current version is 5 after three initial milestones and one revision.
3. In another authorized client, read the same goal and `get_decisions`. Compare the receipt's observation ID and the history entry. Recheck the original income query. Reported progress is separate from verified receipts.

```json
{"requestId":"studio-report-1","expectedVersion":5,"goalId":"income","metricId":"ownership-income","value":78000,"unit":"USD","observedOn":"2026-01-05","period":"2025","source":"Synthetic annual review"}
```

To suggest a new target, read the current version again and use `propose_change`. Review the proposal in Goals. Enter the reason for approval or rejection. Check the decision in the other client. Only the reviewer can decide.

```json
{"requestId":"studio-target-1","expectedVersion":6,"reason":"Budget for a second operator","change":{"action":"set_milestone","goalId":"income","metricId":"ownership-income","tier":"target","unit":"USD","value":175000}}
```

## HTTP contract

Send `Authorization: Bearer <client credential>` on each call. All six GET views map to identically named `get_` tools. Use `day` for the UTC calendar day by which facts were known and effective. Omit it for today. Supply a limit of 1–100 and return the opaque next cursor with unchanged filters to continue. Results contain day, items and nextCursor. Reads are snapshots. Restart pagination after a write.

| Path | Filters and interpretation |
| --- | --- |
| /api/goals | Optional goalId and period. Latest reported snapshot, independent gaps and recent reports. Pending proposals are listed separately. |
| /api/today | Due work with goal IDs and reviews |
| /api/income | Optional year, currency and goalId. Defaults to the prior year and USD. Only ledger-backed goals apply. |
| /api/opportunities | Optional goalId and opportunityId. Compare linked scenarios, findings and skills. |
| /api/evidence | Optional id for a source, observation, payment or work sample |
| /api/decisions | Optional goalId for the action history and studio decisions |

POST JSON to `/api/actions/{action}`. Use a unique requestId per intent and the current expectedVersion. For example, a reviewer can send `{"requestId":"new-1","expectedVersion":0,"label":"Expand the studio","unit":"USD"}` to `create_goal`. Optional parents are existing goal IDs. For `set_milestone` use the inner proposal fields above without action, plus requestId and expectedVersion. Tiers are minimum, target and aspiration. Optional window and deadline are separate. For `record_progress` use a nonnegative whole-unit amount, YYYY or YYYY-MM period and a valid observation date. Only a reviewer may correct an earlier snapshot. The latest value for a period replaces the prior display without summing reports.

A proposal can carry evidenceIds. Use `approve_change` or `reject_change` with requestId, proposalId, the proposal's expectedVersion and reason. Approval checks the goal version too. A reviewer can reject a stale suggestion. Exact authorized retries return the previous receipt. A different payload under the same request ID or a competing edit returns 409. Reload and review before retrying. Invalid input returns 400, missing authentication 401, disallowed actions 403 and inaccessible or unknown records 404. Tool errors carry a stable code.

## Verify and recover

After building, run `npm run test:api` with Docker and Playwright Chromium. The suite creates a disposable network and loopback PostgreSQL 17 container. It exercises the SDK, HTTP API and browser, restarts the app, then dumps and restores the database into a separate database and compares records and audit history.

For a local backup stop the service, use `pg_dump -Fc -f studio.dump intelli_studio` in a private directory, create a clean database with `createdb intelli_recovered`, then run `pg_restore -e -d intelli_recovered studio.dump`. Point INTELLI_DATABASE_URL at the restored database and verify the records before resuming. Keep the original intact. The access file is separate. Stopping the local server does not affect the static sample.
