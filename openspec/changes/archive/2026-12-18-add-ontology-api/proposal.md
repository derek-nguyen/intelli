# Use Intelli through assistants and the Goals workspace

## Why

Today, Intelli’s offline review can explain a fictional studio’s decisions. The owner wants to ask an assistant how far ownership income is from a milestone, record reported progress and check the saved result from another client without opening Intelli’s web app.

## What Changes

Primary commit type is `feat`.

- Make an Intelli Model Context Protocol (MCP) server the primary interface for assistants. Start with a local client and synthetic data. Codex, ChatGPT and Claude are intended clients. Report compatibility only for clients we test.
- Add a strict TypeScript API over PostgreSQL. Share identities, dated evidence and typed links across Goals, Finance, Business, Career and Learning.
- Let a client with explicit, limited permission append reported progress. Return a receipt identifying the observation that another authorized client can check. Keep verified payments separate.
- Keep the React Goals workspace as a companion for creating goals, setting milestones, visualizing progress and reviewing changes.
- Let an assistant propose a goal, milestone or measurement with a reason. Show the current and proposed values together. Only a human reviewer can accept or reject it. Preserve decisions, rejected proposals and previous values.
- Provide read-only views of due work, opportunities, income, decisions and supporting evidence over the same permitted records.

## Capabilities

### New Capabilities

- `ontology-api` provides shared queries, actions and history. MCP exposes the subset available to assistants.
- `goals-workspace` supports setting milestones, recording progress and reviewing changes from the browser.

### Modified Capabilities

None. [Goal Tracking & Decision Support](../../../specs/goal-decisions/spec.md) continues to define how to interpret evidence. [Today](../../../specs/today-briefing/spec.md) remains a read-only offline briefing.

## Impact

Add a local MCP endpoint, HTTP routes, shared TypeScript contracts, PostgreSQL migration, React entry point and cross-client integration tests. Use a separate database with synthetic records only. Protect reads, proposals and decisions on the server. Leave the hosted sample, standalone and embedded filing builds and browser storage untouched.

This change includes no personal import, external data connector, production sign-in, hosted assistant access, remote database rollout or unattended automation. The [private deployment plan](../../add-private-deployment/design.md) still requires an identity and recovery review before personal records are introduced.
