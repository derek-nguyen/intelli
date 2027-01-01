## Why

Operating Intelli currently requires host scripts, a privileged proxy and an external MCP gateway. A new operator should be able to start from a public checkout with Docker Compose alone.

## What Changes

- feat! enables first-run owner setup, session sign-in, token management and native MCP from one origin.
- **BREAKING** The installable Compose file moves to the repository root. Its services manage their own credentials, model and database. Existing hosts must preserve their previous configuration, rehearse an isolated database transfer and switch traffic only after verifying it. Restore the previous services and routing if the handoff fails.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `self-hosting` adds automatic installation, authenticated browser and agent access and persistence.

## Impact

Changes the installation contract and adds owner sessions and scoped agent tokens. The same API and worker enforce Knowledge Base grants, versions and receipts. Existing external MCP integrations and self-hosted data remain separate until an operator chooses to migrate. Running a production migration, publishing images and multi-user membership are outside this change.
