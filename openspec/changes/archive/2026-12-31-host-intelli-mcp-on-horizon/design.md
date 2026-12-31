# Design

## Context

Today the Python project in `derek-nguyen/intelli-mcp` uses FastMCPProxy over Tailscale. Its upstream is the dedicated TypeScript MCP service. The local app also has an independent reviewer API and local MCP server. PostgreSQL owns the network namespace and both host port mappings. See [the proposal](proposal.md) for the intended change.

The live MCP and publisher contain independent review checks absent from the main checkout. Main also defines a recent-notes operation absent from the installed pilot. Treat the deployed, authorized catalog as the compatibility baseline. Check the concurrent reviewed-release work before combining changes.

## Goals / Non-Goals

Preserve the question an assistant can answer, the evidence it can cite and the actions it can request. Keep the current Composio identity and authorization deadlines. Leave domain records, local clients, editor, web image and publisher lifecycle intact.

## Decisions

### Use a reviewed catalog in Horizon

Follow [OpenBB’s catalog approach](https://github.com/Driftward-LLC/openbb-mcp) with explicit names, schema snapshots and negative tests. Follow Mealie’s Horizon client pattern for private HTTPS over Tailscale. Register native FastMCP tools in the existing Horizon repository. Automatic conversion of every API route would expose new operations before review.

Generate the approved schema fixtures from TypeScript contracts with synthetic grants. Include allowed variants for Workspace and reviewed note writes. Compare discovery by name, inputs, outputs, annotations and authorized operations. Intersect that catalog with fresh capabilities from Intelli. Reject unknown variants and avoid sharing results across connections. Keep private schema fixtures free of records and credentials.

### Map each tool to a fixed operation

Use a dedicated versioned root on the existing private origin. Accept authenticated requests only. Derive the principal from the existing verified backend binding. Bind paths and HTTP methods in code, encode identifiers as individual path segments, reject redirects, impose size and timeout limits and discard inbound identity and routing headers.

| Hosted operation | Private route below `/api/v1` |
| --- | --- |
| Discovery permissions | `GET /capabilities` |
| Six studio reads | `GET /goals`, `/today`, `/opportunities`, `/income`, `/decisions`, `/evidence` |
| Delegated reports and suggestions | `POST /actions/record_progress`, `/actions/propose_change` |
| Knowledge search, content and receipts | `GET /notes`, `/notes/{id}`, `/note-changes/{id}` |
| Reviewed submissions | `POST /actions/save_notes` |

Keep tool presentation and MCP transport in Horizon. Return validated domain results and safe errors from Intelli. Reuse the typed read, write and knowledge functions. Enforce role verification, evidence visibility and current grants again inside the action lock. Preserve request IDs across transport retries. Avoid logging search text, note bodies or credentials. Keep unrestricted routes and generic forwarding out of the API.

For example, a synthetic ownership report can explain a gap without changing verified payments. Missing coverage yields an unknown gap. A correction can create one held request. A later revoked caller cannot retrieve a private receipt, approve a change or cause a second write.

### Separate authority inside the app container

Reusing the local reviewer listener would expose administrative operations. Run the remote HTTP listener and reviewer as separate non-root processes with distinct user IDs, private file permissions and separate environments. A minimal launcher must drop any startup privileges before serving and supervise both lifetimes. Check that the remote user cannot read reviewer files, process environments or publisher credentials. Keep the sample listener isolated. Use verified read-only and limited append database roles and fail closed if isolation cannot be demonstrated.

## Risks / Trade-offs

- Shared container failures can interrupt both listeners. Check both plus the sample in app health checks and rehearse recovery with the existing database identity.
- Different release schedules can cause schema drift. Test both repositories against the same fixtures and record both revision IDs. Preserve reviewed saves, including hold, snapshot, source spans and independent approval. Never enable extra tools from a newer branch by accident.
- The existing Komodo procedure targets two services. Update it before removing the old service. Keep automatic updates disabled.

## Migration Plan

1. Rehearse with synthetic records and separate credentials. Capture the current catalog, route versions, approved images, grant deadlines, queue, publisher state, database identity and rollback files. Preserve the existing sample receipt and prepare a paired recovery backup.
2. Stage an approved transitional release on the existing remote listener supporting both the old MCP path and the private API. This lets the existing Horizon gateway continue working while the native tools are tested. Keep the existing private route, host port and PostgreSQL container.
3. Deploy the tested Horizon revision at the same endpoint and verify discovery, authorized reads, denial and permitted retry behavior through Composio. Use synthetic test grants for write checks. Never approve held work or renew production grants as a migration step.
4. After verification, pause new writes and reconcile receipts. During a brief maintenance window release port 4311 from the transitional service and start the approved app with its private HTTP listener on that port. Use targeted Komodo operations, preserve the database namespace and switch the manual procedure to app only.
5. Recheck Composio, isolation, identities, sample, publisher, deadlines and holds. Retire the old service and remote MCP path only after verification. Update both runbooks, project instructions and health probes. Restore normal access only to the extent still authorized.
6. On failure keep writes paused. Release the listener from the failed candidate, restore the previous app and transitional service, then restore the matching Horizon version and Komodo targets. Recheck access and reconcile any new receipts against current history before reopening writes. Do not overwrite newer data.
