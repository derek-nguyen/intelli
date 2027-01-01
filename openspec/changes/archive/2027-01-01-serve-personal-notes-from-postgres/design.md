## Context

Can the owner open the exact note just saved through MCP, including after a restart? The current view lags behind a verified write and produces multiple readable copies.

## Goals / Non-Goals

Serve current PostgreSQL data through the existing owner route, keep agent writes versioned and preserve access checks. No browser editing, automatic Git import or data migration.

## Decisions

Use a protected Unix socket for a read-only Intelli API process in the private database network. Keep the network-isolated owner proxy and check identity before forwarding only known GET routes. Expose only current personal metadata and note bodies to a distinct web role. Match revision and rows in one repeatable-read transaction. Cache the search index in memory by revision, check the database on every request and fail closed when unavailable. Retain one-time recovery from old exports. The worker handles only authorized writes and heartbeat.

## Risks / Trade-offs

Loss of the database now interrupts browsing. Rehearse encrypted recovery before retiring the old reader. Agents follow the documented MCP convention. Host privileges and networks stay unchanged. This convention does not enforce access control for privileged sessions.
