## Context

The public repository already owns the reader, MCP schemas, note operations and worker. The managed deployment depends on private identity headers and gateway bindings.

## Goals / Non-Goals

Bootstrap a single-owner instance using only Docker Compose. Preserve private data and prevent automatic permission grants. Keep hosted integrations optional.

## Decisions

Use one local origin and a session cookie for the web UI. Give agents individual expiring bearer tokens, store only their digests and check grants at enqueue and commit. Reuse the existing SDK transport and operation schemas. Keep PostgreSQL private and isolate operator credentials from the app. Provision the pinned model automatically with literal search available during startup.

## Risks / Trade-offs

Initialize the owner only on loopback. Require a matching configured HTTPS origin for remote use. Rebuilds and restarts must preserve credentials and notes. An unreachable model host must not block saves. Local builds are the source fallback for installations without a published package.

## Migration Plan

Keep old deployments pinned. Back up first and rehearse restoration to a separate instance. Stop writes before the final handoff and avoid concurrent workers. Return to the previous routing and preserved data on failure.
