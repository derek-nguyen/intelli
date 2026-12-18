# Goals and the ontology API

## Context

The [proposal](proposal.md) starts with a weekly decision. Has verified ownership income moved closer to the minimum, and should a suggested target replace the current one? The offline [studio](../../../ontology/studio.ts) supplies typed examples. Its [review](../../../ontology/review.ts) assumes specific fixture IDs. Those assumptions must stay out of newly created goals.

## Goals / Non-Goals

Keep one identity per object, filter evidence before calculating anything and make an approved correction explainable later. Preserve static entry points. Limit the first server to local development with synthetic data. Leave production OIDC, automation, remote operation and real imports for separate changes.

## Decisions

### One local service

Serve React and JSON from one loopback origin using Node and strict TypeScript. Bundle the Goals entry separately with the existing build tools. Reuse the [design system](../../../doc/DESIGN.md) and Storybook components. A separate local entry keeps API code, credentials and records outside the static release allowlist. Revisit the proposed Next.js host when introducing OIDC and production sessions.

Use separate, nonempty, distinct server-configured development credentials for a human reviewer and an agent. Accept a bearer token in memory only. Reject untrusted origins, invalid hosts, cross-origin writes, unbounded payloads and unknown fields. Do not log tokens, bodies or database URLs. Require authentication on every API route and return private, no-store responses. A private network alone conveys no authority.

### Store the facts once

Use a PostgreSQL schema with a migration ledger. Use relational keys and constraints for identities, versions and dates. Use a discriminated, runtime-validated payload for the type-specific fields in [records.ts](../../../ontology/records.ts). Check references against [relationships.yaml](../../../ontology/relationships.yaml) before committing. The first review can load a small permitted set into memory. Move traversal to indexed joins if a measured review becomes slow.

| Record | Identity and relationships | Invariant |
| --- | --- | --- |
| Goal | Stable ID, zero or more parent goals | Reject missing parents, cycles and name-based merges |
| Milestone | One goal and metric per tier, many dated revisions | Keep minimum, target and aspiration separate. A planning window is optional and distinct from a deadline |
| Observation | One subject, one metric, period, source and observation date | A correction preserves its predecessor. Repeated snapshots never add together |
| Evidence | A source reference and scoped record version | Resolve verified source keys only. Keep ambiguous matches separate |
| Proposal and decision | Proposed action, base version, references and rationale, at most one review | Preserve original input, actor, verdict, reason and resulting version |

A shared initiative can advance several goals. A skill can support both a role and a service scenario through separate links. Filter each record by server-assigned scope before linking, counting or rendering it. Recheck access when reading history and when accepting a proposal. Omit inaccessible references and derived values. Keep an unavailable ID indistinguishable from a missing one.

### Read views

| GET route | Result |
| --- | --- |
| `/api/goals` | Goals, milestones, dated measurements, gaps, pending changes and current versions |
| `/api/today` | Accepted due work grouped by commitment ID, linked goals and reviews for a local day |
| `/api/opportunities` | Comparable alternatives, uncertainties and supporting skills |
| `/api/income` | Annual gross personal and ownership totals, coverage and distinct gaps |
| `/api/decisions` | Choices, proposal outcomes, reasons and prior versions |
| `/api/evidence` | Permitted source references, dates, work samples and supporting links |

Use an explicit ISO calendar day for dated reviews. Include only facts effective and known by that day. Preserve server recording time separately from the observation date. Reuse the existing income rules for reconciled payments. Manually recorded progress is a labelled snapshot for its goal and period. It cannot establish a verified receipt, overwrite the income ledger or prove readiness to leave employment.

### Change records through actions

Use `POST /api/actions/{action}` with JSON, a request ID, expected version and validated inputs. A reviewer can create a goal, set a milestone or record progress. An agent can only propose one of those intents. Both can read permitted proposals. Only a reviewer can approve or reject a pending proposal. Show the proposed change and reason before confirmation. Adopt the review behavior of [the notebook experiment](https://github.com/derek-nguyen/intelli/pull/1) without a second store.

In one transaction, claim the actor and request ID, compare the normalized request, lock the affected goal and proposal, recheck access and version, append the revision and event, then save the response. Exact retries return the same result after authorization. Changed payloads, stale writes or a second verdict return 409. Failed writes leave no partial change. Use 400 for malformed requests, 401 for missing identity, 403 for disallowed actions and 404 for unknown or hidden resources. A rejection preserves the reason and leaves the accepted version untouched.

### Walkthrough

The synthetic studio shows USD 110,000 in gross receipts, of which USD 78,000 comes from ownership. The ownership gap against USD 90,000 is USD 12,000. An agent proposes changing the target. A reviewer records a newer measurement before opening the proposal. The stale proposal cannot overwrite that change. The reviewer can reject it with feedback and inspect a fresh proposal. A subsequent approval leaves the earlier review reconstructible.

## Risks / Trade-offs

- A valid number can represent the wrong period or metric. Require matching units and show missing, stale or conflicting evidence as unknown. Zero requires an explicit measurement.
- Test credentials provide no production identity assurance. Fail closed without configuration and bind only to loopback. Keep the hosted image static.
- A hidden link can leak information through a count or stale revision. Compare responses with restricted rows present and absent, including history.

## Migration Plan

Create a fresh dedicated database, apply migrations twice to test repeatability and seed synthetic data only by explicit command. Verify restart and dump/restore into a second isolated database. For rollback stop the local server and keep the database intact. Restore into a clean database before switching configuration. Never import browser storage or replace the static sample. Require reviewed sign-in and tested encrypted off-host recovery before storing personal records.
