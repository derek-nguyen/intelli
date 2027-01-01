# Proposal

## Why

The personal Knowledge Base already uses PostgreSQL. The old timer and installer can still reconnect the separate Git vault. Removing the second deployment path keeps the owner reader and agents on one collection.

## What Changes

- **BREAKING** Remove the Git projector and legacy reader deployment (`feat!`). Operators still using them must keep the last verified snapshot, migrate it once to an empty personal database and verify the reader before uninstalling the timer. If verification fails, retain the prior working reader until the migration is repaired.
- Keep the existing owner route, Markdown exports and the separate offline identity migration.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `private-library` serves only the personal worker's published view.

## Impact

Operators lose the Git refresh command. The personal service has no Git checkout, polling, pushes or fallback. Existing database records, reader and MCP access rules, release checkout automation and synthetic studio workflows are unchanged.
