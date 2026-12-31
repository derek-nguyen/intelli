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

Configure a local Streamable HTTP client with `http://127.0.0.1:4310/mcp` and a bearer authorization header from the client's secret store. The tested protocol is `2025-11-25`. The integration suite uses two independent TypeScript MCP SDK 1.32.3 clients against the running service. The service accepts one JSON-RPC message per POST. It has no long-lived transport sessions.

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
| /api/today | Due work with goal IDs and reviews, or a Workspace mode below |
| /api/income | Optional year, currency and goalId. Defaults to the prior year and USD. Only ledger-backed goals apply. |
| /api/opportunities | Optional goalId and opportunityId. Compare linked scenarios, findings and skills. |
| /api/evidence | Optional id for a source, observation, payment or work sample |
| /api/decisions | Optional goalId for the action history and studio decisions |

POST JSON to `/api/actions/{action}`. Use a unique requestId per intent and the current expectedVersion. For example, a reviewer can send `{"requestId":"new-1","expectedVersion":0,"label":"Expand the studio","unit":"USD"}` to `create_goal`. Optional parents are existing goal IDs. For `set_milestone` use the inner proposal fields above without action, plus requestId and expectedVersion. Tiers are minimum, target and aspiration. Optional window and deadline are separate. For `record_progress` use a nonnegative whole-unit amount, YYYY or YYYY-MM period and a valid observation date. Only a reviewer may correct an earlier snapshot. The latest value for a period replaces the prior display without summing reports.

A proposal can carry evidenceIds. Use `approve_change` or `reject_change` with requestId, proposalId, the proposal's expectedVersion and reason. Approval checks the goal version too. A reviewer can reject a stale suggestion. Exact authorized retries return the previous receipt. A different payload under the same request ID or a competing edit returns 409. Reload and review before retrying. Invalid input returns 400, missing authentication 401, disallowed actions 403 and inaccessible or unknown records 404. Tool errors carry a stable code.

## Workspace through one connection

Use the same Composio for You connection and `get_today` for each step. The six default reads are unchanged. Without `workspace`, Today still returns due commitments followed by decision reviews. The examples use the optional `studioAreas()` fixture in the isolated tests. The baseline seed has no areas or memberships.

1. Call `{"workspace":"areas","day":"2026-01-05"}` to discover Business and Finance. Use IDs to distinguish identical labels.
2. Call `{"workspace":"projects","day":"2026-01-05"}`. Project `studio` has `areaIds` of `["business","finance"]`. Each corresponding `linkIds` entry identifies one membership. Both lists include entries with no due work and sort by label then ID.
3. Call `{"workspace":"week","areaId":"finance","day":"2026-01-05"}`, equivalent to `GET /api/today?workspace=week&areaId=finance&day=2026-01-05`. Switch to `workspace=today` to check the daily list. Both return `interview` once with its label, `initiative` of `studio`, both area IDs, `goalIds` of `["income","lead"]`, `due` of `2026-01-05` and `dueStatus` of `today`. It drops out on January 6.
4. For projects, today or week, omit the filter for all work or replace `areaId` with `unassigned=true` (boolean true in MCP) for projects without visible memberships. Combining filters or using one in areas or history returns `invalid_input`. Empty areas return empty pages when used as filters. Unknown and inaccessible area IDs both return `not_found`.

Each mode returns `day`, `items` and `nextCursor`. The default limit is 25. Keep the same mode, date and filters across pages. The UTC week starts Monday and ends Sunday. Both work lists include older overdue work. Today stops at the requested day. Week also includes upcoming work through Sunday. Only accepted, dated commitments still open on the requested day appear, ordered by due date then ID. All records and links must already be effective, recorded and visible on that day under current permissions.

### Creating and reviewing areas

Only a local reviewer can POST directly to `/api/actions/create_area` with `{"requestId":"area-1","expectedVersion":0,"label":"Learning"}`. Names are trimmed to 1–200 characters and may repeat. Use the returned `areaId` in a separate POST to `/api/actions/link_area` with `{"requestId":"link-1","expectedVersion":0,"areaId":"<accepted ID>","initiativeId":"studio"}`. Substitute the actual ID. A successful link returns `linkId`. Each new record starts at version 1 with the accepting client as source and the acceptance day UTC for both dates. Linking leaves project and goal versions unchanged. Final linking and link approval require a reviewer covering personal and deal scopes, even for two personal endpoints.

A current proposal grant allows `propose_change` through MCP or the corresponding local HTTP action. Reader and report-only access confer no proposal rights. No remote grant permits direct creation, linking or verdicts. Expiry, revocation and disabled remote writes also block cached calls and retries.

```json
{"requestId":"suggest-1","expectedVersion":0,"reason":"Group training","change":{"action":"create_area","label":"Learning"}}
```

The pending receipt contains a proposal ID and version 0. The local reviewer sends `{"requestId":"review-1","proposalId":"<proposal ID>","expectedVersion":0,"reason":"Reviewed training"}` to `approve_change` or `reject_change`. After approval, suggest a link with a new request ID, version 0, a reason and `change` of `{"action":"link_area","areaId":"<accepted ID>","initiativeId":"studio"}`. Only visible memberships count when proposing. Approval rechecks uniqueness under the owner lock. A stale link can still be rejected at the pending version.

Read `{"workspace":"history"}` newest first. Direct actions have status `recorded`. Proposals retain the original pending event and any later approved or rejected event with the same `proposalId`. Match verdicts across pages before treating a suggestion as open. History includes the change, client, timestamp, versions, evidence IDs, reason when supplied and accepted IDs when applicable. If any event known by the requested day is inaccessible, the entire proposal thread is withheld. Workspace events stay separate from Goals pending items and decisions.

History uses the acting client as `source` and the UTC event day as `recorded`. Only accepted changes have an `effective` date. Pending and rejected events return `null` for that field.

### Local recovery

Workspace is enabled by default. To suspend it, set `INTELLI_WORKSPACE=0` for both the local reviewer and the remote MCP process, restart them and reload the private page. The switch hides the destination and removes Workspace options from tool discovery. It blocks Workspace reads, direct writes, suggestions, verdicts and retries. Existing Goals decisions and default Today remain available. Keep this version of the record and event decoders in place. No backfill, deletion or schema downgrade is needed.

To recover, remove the setting from both processes and restart them. Refresh tool discovery and reload before reviewing pending items. Check history and the original client and request IDs before retrying a write.

## Remote access through Composio for You

Use one Intelli connection to read, report and check history in the synthetic studio. Six views are always available to an authenticated reader. Current grants add `propose_change` and `record_progress` independently. Chat interfaces using the same connection share its identity, permissions and request IDs. Only the local reviewer can approve or reject proposals.

Horizon hosts the remote MCP tools. Its dedicated connection reaches the private HTTP listener on port 4311 through Tailscale. Only set `INTELLI_REMOTE_BIND=bridge` inside the isolated Compose network with a loopback-only host port. Never publish the reviewer or database. The local MCP endpoint stays on internal port 4310.

### Private API for Horizon

The following routes use the `/api/v1` prefix, an independent bearer binding and no browser Origin. Responses are JSON with private, no-store caching. Failure bodies contain only a code. The API rejects paths outside this table. During migration only, `node server/remote.ts --transition` also serves the previous authenticated POST /mcp. The two-container studio starts the private API without that flag.

| Method and path | Purpose |
| --- | --- |
| GET /capabilities | Current tool names, Workspace mode and permitted capture or revise operations |
| GET /goals, /today, /evidence, /decisions, /opportunities, /income | Scoped studio views using the local query fields |
| GET /notes, /notes/{id}, /note-changes/{id} | Scoped search, content and receipt reads |
| POST /actions/record_progress, /actions/propose_change | Independently delegated JSON commands |
| POST /actions/save_notes | Reviewed JSON submission with hold=true, current snapshot and revision-pinned evidence spans |

For example, `GET /api/v1/income?year=2025&currency=USD&day=2026-01-05` returns 78000 in verified ownership income for the synthetic studio. Run `npm run test:api` and `bash tests/reviewed/check.sh` with the pinned test model to check that example, denied operations, held edits and replay after a transport change. Review stays with the local operator. A receipt from a save request alone does not mean the note was published.

The listener uses the following settings.

- `INTELLI_DATABASE_URL` supplies the SELECT-only role used for every view.
- `INTELLI_ACTION_DATABASE_URL` supplies the separate SELECT and INSERT role with sequence usage for authorized actions. Omit it for a read-only deployment.
- `INTELLI_REMOTE_FILE` binds the gateway's private credentials to verified connection IDs. Missing, disabled or invalid authentication rejects all requests.
- `INTELLI_GRANTS_FILE` delegates actions to one owner connection. Missing or invalid grants leave authenticated reads available. Replace files atomically in a mounted directory to update permissions without restarting.

Start with the following disabled configuration outside the checkout. Replace the token placeholder with an independent random 32-byte hex backend secret and set a suitable credential expiry. Bind the actual owner connection using a stable ID prefixed with `composio-`. The gateway must authenticate that one connection separately and strip caller-controlled headers. Never give Composio a backend token or reviewer credential.

```json
{
  "enabled": false,
  "audience": "intelli-mcp",
  "owner": "studio",
  "clients": [
    { "id": "composio-example", "token": "<separate private token>", "expiresAt": "2027-03-01T00:00:00Z" }
  ]
}
```

Enable authentication with the grant file absent and verify six reads plus anonymous and wrong-key rejection. To authorize actions, supply only the desired entries in the separate grant file.

```json
{
  "clientId": "composio-example",
  "proposal": { "id": "suggest-01", "expiresAt": "2027-01-01T00:00:00Z" },
  "report": {
    "id": "report-01", "expiresAt": "2027-01-01T00:00:00Z",
    "goalId": "income", "metricId": "ownership-income", "unit": "USD", "period": "2025"
  }
}
```

Check the connected account and sync discovery in Composio after permission changes. For a new intent use a fresh request ID and current goal version. Retry an ambiguous result with the exact same arguments and verified connection. Confirm client, grant, timestamp and source through `get_decisions`. Reports never create payments. Proposed goals and targets stay pending until local review.

Remove one grant to revoke that action or withdraw the grant file to disable both. Verify cached calls fail and the same account still reads history. Credential expiry or removal blocks all tools. During rotation keep the original grant deadlines and do not reassign identity or reuse withdrawn grant IDs for another account. Before retiring a split deployment, reconcile outstanding receipts, migrate saved toolkit references and verify the single connection. Restore prior authorized routing on failure without replacing live history.

See the [single-project Docker setup](../deploy/studio.md) for installation and recovery.

## Verify and recover

With Docker and Codex CLI installed, run `npm run test:codex` to exercise the Codex app server's MCP client. The test creates a temporary Codex home, a disposable PostgreSQL database and separate synthetic identities. It uses direct tool calls without a model turn or personal login. Codex CLI 0.170.0 requested protocol `2025-06-18` over HTTP, which Intelli rejected. The test's [stdio adapter](../tests/codex-stdio.ts) negotiates with Codex and the local HTTP service separately using the MCP SDK.

The check submits a scoped report, retries it, proposes a target, revokes reporting and tests the old request again. A fresh read-only session checks the recorded measurement and both audit entries. Reported progress can change a gap. Accepted milestones and verified income must stay unchanged. This local check does not test a hosted assistant, Composio authorization or the owner's configured clients.

After building, run `npm run test:api` with Docker and Playwright Chromium. The suite creates a disposable network and loopback PostgreSQL 17 container. It exercises the SDK, HTTP API and browser, restarts the app, then dumps and restores the database into a separate database and compares records and audit history.

For a local backup stop the service, use `pg_dump -Fc -f studio.dump intelli_studio` in a private directory, create a clean database with `createdb intelli_recovered`, then run `pg_restore -e -d intelli_recovered studio.dump`. Point INTELLI_DATABASE_URL at the restored database and verify the records before resuming. Keep the original intact. The access file is separate. Stopping the local server does not affect the static sample.
