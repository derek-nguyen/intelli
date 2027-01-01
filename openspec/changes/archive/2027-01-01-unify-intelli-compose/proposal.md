## Why

Operators currently have to coordinate two Compose projects and discover a running database container ID. Intelli should have one deployment model for every self-host.

## What Changes

- **BREAKING** Replace the split deployment templates with one project. Run the private read API in the application container and retain the write and indexing worker.
- Preserve the owner proxy, MCP workflows and stored data. Document the handoff from the previous services.
- Publish one architecture guide and enforce the Compose layout in project guidance and CI.

## Capabilities

### New Capabilities

- `self-hosting` defines the supported Compose deployment and upgrade contract.

### Modified Capabilities

None.

## Impact

Changes operator paths, container ownership and release checks. Existing agents, note identifiers, role grants and data formats remain compatible. Static sample tests use a disposable project.
