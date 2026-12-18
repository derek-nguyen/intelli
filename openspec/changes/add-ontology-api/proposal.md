# Persist Goals and review proposed changes

## Why

The current Decision review can explain a fictional studio’s choices, but every review starts from the same bundled records. A person tracking an income goal needs to see what changed since the last review, what supports the new figure and whether a proposed target has been accepted.

## What Changes

Primary commit type is `feat`.

- Add a strict TypeScript API over PostgreSQL. Share identities, dated evidence and typed links across Goals, Finance, Business, Career and Learning.
- Let a reviewer create a goal, set distinct milestones and record dated progress in a React Goals workspace. Show the source, unit, period and remaining gap after reload.
- Let an agent propose a change with a reason. Show the current and proposed values together. Only a human reviewer can accept or reject it. Preserve decisions, rejected proposals and previous values.
- Provide read-only views of due work, opportunities, income, decisions and supporting evidence over the same permitted records.

## Capabilities

### New Capabilities

- `ontology-api` provides authorized, durable views and validated actions with review history.
- `goals-workspace` supports setting milestones, recording progress and reviewing changes from the browser.

### Modified Capabilities

None. [Goal Tracking & Decision Support](../../specs/goal-decisions/spec.md) continues to define how to interpret evidence. [Today](../../specs/today-briefing/spec.md) remains a read-only offline briefing.

## Impact

Add a local server, PostgreSQL migration, API contract, React entry point and integration tests. Use a separate database with synthetic records only. Protect reads, proposals and decisions on the server. Leave the hosted sample, standalone and embedded filing builds and browser storage untouched.

This change includes no personal import, live connector, production sign-in, remote database rollout or autonomous action. The [private deployment plan](../add-private-deployment/design.md) still requires an identity and recovery review before personal records are introduced.
