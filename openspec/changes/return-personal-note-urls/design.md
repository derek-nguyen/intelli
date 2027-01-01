# Design

## Context

The database worker assigns UUIDs asynchronously. The receipt ID identifies a request. Horizon already validates the private host and the API payloads.

## Goals / Non-Goals

Make saved notes directly accessible from chat. Preserve queued and synthetic behavior, reader authorization, stored receipts and retry semantics.

## Decisions

Horizon validates the unchanged backend payload first. It builds reader URLs from the trusted host and canonical UUIDs on reads and the final verified event on saves. Advertise the additive fields only in the personal output schemas. Return identical data in text and structured results. Keep the generated HTTP catalog compatible with Intelli.

## Risks / Trade-offs

Reader URLs open the latest version. Keep revision metadata for historical citations. If the reader route changes, update the gateway and client fallback together. Rollback restores the prior gateway without touching data.
