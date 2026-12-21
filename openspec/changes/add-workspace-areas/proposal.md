# Proposal

## Why

Today already connects a due commitment to multiple goals, but an owner cannot organize the project by area or ask what is due across the week. The Workspace milestone gives the owner and their assistant one answer even when a project serves both Business and Finance.

## What Changes

- Enhance Workspace (`feat`) with named areas and many-to-many links to existing projects. Keep one identity per task and preserve goal links.
- Let an assistant discover areas and projects, then browse Today or the week across all work, one area or unassigned work through the same Composio for You connection.
- Support pending suggestions through authorized proposal access and deliberate creation, linking and review in a minimal private owner interface.

## Capabilities

### New Capabilities

- `workspace-areas` covers organization, dated work lists and private owner workflows.

### Modified Capabilities

- `ontology-api` gains optional Workspace reads and reviewed actions with HTTP and MCP parity.

## Impact

Extend the existing ontology, PostgreSQL records and events, typed API, assistant schemas and local reviewer app using synthetic data. Existing calls, six read tools, grant boundaries, Goals proposals and offline sample remain compatible. Areas grant no access. No new service, personal import, provider integration, task management replacement, direct remote write authority, deployment or grant renewal is included.
