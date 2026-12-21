# Proposal

## Why

An owner currently switches between separate Intelli reader and writer integrations to look up a goal, report progress and check its history. One authenticated Composio for You connection should support that workflow while retaining separate database permissions and local review.

## What Changes

- Deliver a `feat` that serves the six existing reads and up to two delegated actions through one Horizon MCP endpoint, one private listener and one Composio toolkit.
- Separate credential validity from action grants. An authenticated reader with no grants keeps all six reads. A valid owner with both grants also sees `record_progress` and `propose_change`. Every invocation rechecks authorization.
- Operate one three-service Compose application. Serve the approved sample from the app alongside its local reviewer, run MCP separately from the same API build and retain the existing PostgreSQL volume.
- **BREAKING** Retire the split endpoints after the owner migrates. Clients using an old endpoint or toolkit prefix must switch to the chosen Intelli connection, refresh discovery and update saved tool references. Keep a tested rollback route until the new connection passes the release checks. Never forward legacy credentials or replay an ambiguous request under a new identity.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ontology-api` gains a single remote catalog with per-connection grants, separate database roles and a safe transition from the two existing gateways.

## Impact

Affects the MCP service, private gateway, Composio catalog, deployment configuration, operator instructions and integration tests. Preserve local Goals, HTTP and MCP clients, tool inputs and receipts, PostgreSQL records, audit history and request namespaces. Existing shared reader credentials cannot gain write authority. Keep the studio synthetic. No new grant duration, remote review, financial integration, schema migration or change to the offline pages.
