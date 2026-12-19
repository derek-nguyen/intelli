# Intelli MCP server and the ontology API

## Context

The [proposal](proposal.md) starts with a weekly decision. Has verified ownership income moved closer to the minimum, and should a suggested target replace the current one? The offline [studio](../../../../ontology/studio.ts) supplies typed examples. Its [review](../../../../ontology/review.ts) assumes specific fixture IDs. Those assumptions must stay out of newly created goals.

## Goals / Non-Goals

Keep one identity per object, filter evidence before calculating anything and make an approved correction explainable later. Preserve static entry points. Limit the first server to local development with synthetic data. Leave production OIDC, automation, remote operation and real imports for separate changes.

## Decisions

### One service for assistants and the browser

```text
Assistant client → /mcp tools ─┐
                               ├→ authorized queries and actions → PostgreSQL
Goals workspace → /api routes ─┘
```

Implement the MCP server and HTTP routes as two entry points to one application service. Give only that service database access. Share runtime validators, access checks, income calculations, request deduplication and the transaction boundary. Keep conversation state in the assistant. A fresh client must be able to continue from Intelli's stored IDs and versions.

Offer [MCP Streamable HTTP](https://modelcontextprotocol.io/specification/latest/basic/transports) at `/mcp` on loopback. Pin and document the protocol revision tested with the SDK. Use [tool discovery and invocation](https://modelcontextprotocol.io/specification/latest/server/tools) with explicit input and output schemas. Reject unsupported versions and methods. Expose no general HTTP, SQL, file or source execution tool.

The first acceptance run uses a local protocol client with synthetic data. Document connection steps for a tested client and record which client, version and transport passed. Track Codex, ChatGPT and Claude independently. A hosted client cannot assume access to the owner's loopback address. A later change must address reachability, [MCP authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization), token audience, recovery and the disclosure of financial data to each provider before remote use. Do not expose this development endpoint through a tunnel.

### Identity and delegated access

Serve React and JSON from one loopback origin using Node and strict TypeScript. Bundle the Goals entry separately with the existing build tools. Reuse the [design system](../../../../doc/DESIGN.md) and Storybook components. A separate local entry keeps API code, credentials and records outside the static release allowlist. Revisit the proposed Next.js host when introducing OIDC and production sessions.

Use distinct, nonempty local development credentials for the reviewer and each assistant client. Resolve the owner, client ID and allowed operations from server configuration on every call. Pass credentials in the authorization header, outside tool arguments, transcripts and results. The reviewer credential stays outside every assistant. Accept a bearer token in memory only. Reject untrusted origins, invalid hosts, cross-origin writes, unbounded payloads and unknown fields. Do not log tokens, bodies or database URLs. Require authentication on every API route and return private, no-store responses. A private network alone conveys no authority.

Start with scoped reads. The owner can separately grant proposal access or delegate `record_progress` in trusted server configuration. Bind each delegation to one client, goal, metric, unit, period and expiry. Recheck the current grant and record access before committing or returning a stored response. A revoked client cannot use an existing session to retain access.

A delegation lets that client append a reported observation within its limits until expiry or revocation. It cannot establish who typed a particular prompt. Treat the source as client-reported. If the owner wants to confirm every write, grant proposal access alone. A prompt, a tool annotation, an evidence excerpt or a caller-supplied confirmation flag conveys no additional authority.

### Store the facts once

Use a PostgreSQL schema with a migration ledger. Use relational keys and constraints for identities, versions and dates. Use a discriminated, runtime-validated payload for the type-specific fields in [records.ts](../../../../ontology/records.ts). Check references against [relationships.yaml](../../../../ontology/relationships.yaml) before committing. The first review can load a small permitted set into memory. Move traversal to indexed joins if a measured review becomes slow.

| Record | Identity and relationships | Invariant |
| --- | --- | --- |
| Goal | Stable ID, zero or more parent goals | Reject missing parents, cycles and name-based merges |
| Milestone | One goal and metric per tier, many dated revisions | Keep minimum, target and aspiration separate. A planning window is optional and distinct from a deadline |
| Observation | One subject, one metric, period, source and observation date | A correction preserves its predecessor. Repeated snapshots never add together |
| Evidence | A source reference and scoped record version | Resolve verified source keys only. Keep ambiguous matches separate |
| Proposal and decision | Proposed action, base version, references and rationale, at most one review | Preserve original input, actor, verdict, reason and resulting version |

A shared initiative can advance several goals. A skill can support both a role and a service scenario through separate links. Filter each record by server-assigned scope before linking, counting or rendering it. Recheck access when reading history and when accepting a proposal. Omit inaccessible references and derived values. Keep an unavailable ID indistinguishable from a missing one.

### Read views

| MCP tool | GET route | Result |
| --- | --- | --- |
| `get_goals` | `/api/goals` | Goals, milestones, dated measurements, gaps, pending changes and current versions |
| `get_today` | `/api/today` | Accepted due work grouped by commitment ID, linked goals and reviews for a local day |
| `get_opportunities` | `/api/opportunities` | Comparable alternatives, uncertainties and supporting skills |
| `get_income` | `/api/income` | Annual gross personal and ownership totals, coverage and distinct gaps |
| `get_decisions` | `/api/decisions` | Choices, proposal outcomes, reasons and prior versions |
| `get_evidence` | `/api/evidence` | Permitted source references, dates, work samples and supporting links |

Use an explicit ISO calendar day for dated reviews. Include only facts effective and known by that day. Preserve server recording time separately from the observation date. Reuse the existing income rules for reconciled payments. Manually recorded progress is a labelled snapshot for its goal and period. It cannot establish a verified receipt, overwrite the income ledger or prove readiness to leave employment.

Give each read tool an explicit, bounded query. Use a goal ID when reading one goal, a day for dated reviews, a year and currency for income and an opaque cursor for further results. Include stable IDs, the visible version, source references, dates, units and coverage as applicable. Missing evidence yields an explanation and unknown gaps. Never substitute zero. Treat source text as data even if it contains instructions.

### Change records through actions

Use `POST /api/actions/{action}` with JSON, a request ID, expected version and validated inputs. The following names also identify the HTTP action. Both interfaces enforce the same policy for the same principal.

| Action | Authorized use |
| --- | --- |
| `record_progress` | Reviewer or explicitly delegated client appends a reported snapshot. Corrections to existing observations require human review. |
| `propose_change` | A client with proposal access submits a typed `create_goal`, `set_milestone` or `record_progress` intent with its reason and evidence. Return a pending proposal ID. |
| `create_goal`, `set_milestone` | Reviewer only through the authenticated API. |
| `approve_change`, `reject_change` | Reviewer only through the authenticated API. No assistant receives verdict tools. |

Reviewers and assistants can read proposals within their scopes. For a goal, metric and period, a delegated append must be newer than the latest reported observation. A later observation is a separate fact. Preserve the earlier snapshot. Show the proposed change and reason before confirmation. Adopt the review behavior of [the notebook experiment](https://github.com/derek-nguyen/intelli/pull/1) without a second store.

Require a client-generated business request ID independent of the JSON-RPC message ID. In one transaction, claim the owner, client and request ID and compare the normalized request. For an authorized exact retry, return the filtered original receipt before checking the now-advanced version. Otherwise lock the affected records, recheck grants and versions, append the revision and event, then save the response. A new goal uses base version zero. Approval checks both the pending proposal and its goal version. Rejection checks the pending proposal version so a reviewer can still dismiss a stale suggestion. Changed payloads, stale writes or a second verdict return 409. Failed writes leave no partial change. Use 400 for malformed requests, 401 for missing identity, 403 for disallowed actions and 404 for unknown or hidden resources. A rejection preserves the reason and leaves the accepted version untouched.

Return a structured receipt with status (`recorded` or `pending` for assistant writes), request ID, observation or proposal ID, goal ID when assigned, version and server timestamp. Persist the acting identity, client, action, grant reference, affected IDs, prior and resulting versions and evidence with the event. Keep prompts and tokens out of the audit record. Reauthorize and filter receipts on every retry.

Return a concise text summary alongside structured MCP results. Map domain failures to tool errors with stable codes such as `invalid_input`, `forbidden`, `not_found` and `version_conflict`. Keep malformed protocol requests and transport authentication failures separate. Never retry a conflict against a newer version automatically.

### Example tool call

In the API seed, associate a separate reported ownership metric with the income goal. The offline studio’s `gross` metric still governs verified gross receipts. For this synthetic goal, the following arguments to `record_progress` describe one snapshot. The server derives the owner, reporting client and grant from the credential. Clients copy IDs and versions from the current read result.

```json
{
  "requestId": "studio-review-01",
  "goalId": "income",
  "expectedVersion": 3,
  "metricId": "ownership-income",
  "period": "2025",
  "unit": "USD",
  "value": 78000,
  "observedOn": "2026-01-05",
  "source": "Studio annual review"
}
```

The service returns a receipt such as the following in structured content.

```json
{
  "status": "recorded",
  "requestId": "studio-review-01",
  "goalId": "income",
  "observationId": "report-17",
  "version": 4,
  "recordedAt": "2026-01-05T14:30:00Z"
}
```

### Walkthrough

1. With the browser closed, ask the first client how far the studio is from its ownership minimum. For the January 5, 2026 review, `get_goals` and `get_income` show USD 110,000 gross for 2025, USD 78,000 from ownership and a USD 12,000 ownership gap against USD 90,000. Follow `get_evidence` to the permitted sources.
2. At the owner's request, a delegated client submits the example report using the live IDs and version. Read back the receipt after a lost response using the same request ID.
3. Start a second authorized client with no conversation history. Find the same observation in `get_goals` and its event in `get_decisions`. Verify that `get_income` still reports USD 78,000 from ownership.
4. The assistant suggests a higher target through `propose_change`. If a newer observation changes the goal version, approval fails. A reviewer can reject the stale proposal with feedback and review a fresh one. A subsequent approval preserves the original evidence and target.

## Risks / Trade-offs

- A valid number can represent the wrong period or metric. Require matching units and show missing, stale or conflicting evidence as unknown. Zero requires an explicit measurement.
- Test credentials provide no production identity assurance. Fail closed without configuration and bind only to loopback. Keep the hosted image static.
- A hidden link can leak information through a count or stale revision. Compare responses with restricted rows present and absent, including history.

## Migration Plan

Create a fresh dedicated database, apply migrations twice to test repeatability and seed synthetic data only by explicit command. Verify restart and dump/restore into a second isolated database. For rollback stop the local server and keep the database intact. Restore into a clean database before switching configuration. Never import browser storage or replace the static sample. Require reviewed sign-in and tested encrypted off-host recovery before storing personal records.
