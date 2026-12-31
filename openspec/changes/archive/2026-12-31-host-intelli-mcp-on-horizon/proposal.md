# Proposal

## Why

Horizon currently authenticates Composio and forwards MCP traffic to a second MCP server on the VPS. Hosting Intelli’s tools directly on Horizon lets the studio serve a narrow private API and removes the extra deployment while keeping the same assistant workflows.

## What Changes

- Host the reviewed tool catalog and MCP protocol in the existing Intelli Horizon project. Keep the Composio connection, endpoint, schemas, summaries, receipts and permission checks compatible.
- Provide a private, versioned HTTP API in the app for scoped reads, delegated actions and reviewed note requests. Keep PostgreSQL, authorization, the local reviewer and the independent publisher under operator control.
- **BREAKING** for the gateway and operators. Replace the private remote MCP transport with HTTP operations and remove the Compose `mcp` service. Migrate Horizon and Komodo in stages, verify through Composio and retain the paired rollback configuration until checks pass.

## Capabilities

### New Capabilities

None. The existing assistant workflows keep their current scope.

### Modified Capabilities

- `ontology-api` — specify the private HTTP contract, Horizon tool selection and the two-container studio. Preserve local MCP access.

## Impact

Primary commit type is `refactor!`. This changes how the hosted client reaches Intelli. It adds no user-facing feature. Coordinate the Intelli TypeScript service, the separate Python Horizon repository, the Komodo procedure, production configuration and tests. Recover by restoring the matching gateway and service versions with writes paused and reconciling receipts against current data.

No schema migration, new grants, grant renewals, automatic deployments, changes to sample content or imports of personal data are in scope.
