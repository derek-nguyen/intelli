## Why

The owner wants the same evidence and revision as an authorized MCP session without leaving a readable copy of every note on the host. The worker currently writes both a reader snapshot and a complete Markdown directory on every revision.

## What Changes

- **BREAKING** Replace file publication with a private, read-only personal API and a queue-only worker (`feat!`). Operators must verify an encrypted PostgreSQL restore, install the reader role and private socket and switch the web reader before removing files. On failure keep the database intact and revert to the prior compatible deployment before cleanup.
- Keep owner-only browsing, exact downloads and the independent Git service. Record the architecture and document MCP as the agent workflow.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `private-library` reads the latest validated personal revision without persistent projections.

## Impact

The worker no longer supplies automatic portable exports. Existing database records, MCP note tools, browser URLs and preference keys stay intact. Preserve one-time legacy import and restore. Host-level restrictions and live permission changes are out of scope.
