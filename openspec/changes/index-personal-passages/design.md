## Context

The personal reader and heartbeat require the Markdown collection marker. The existing ranking code accepts a map of embeddings keyed by passage fingerprint. The gateway validates upstream JSON against a generated catalog.

## Goals / Non-Goals

Enable local retrieval by meaning and preserve exact reads, current grants and asynchronous receipts. Leave studio ranking and the owner reader unchanged.

## Decisions

Use a background thread in the personal worker so local inference cannot stall the save loop. Store resumable batches in the existing scoped vector table. Qualify fingerprints by model, dimensions and passage format. Add nullable collection metadata for generation, state and coverage. Check the generation at publication and validate all current vectors in the same read snapshot as search. Project only aggregate status to personal clients. Update the optional Horizon contract first so both API versions remain readable.

## Risks / Trade-offs

Indexing consumes CPU and storage. Bound transactions, retry failed builds and keep literal fallback. Downgrade the app before reverting the gateway. A previous worker ignores the additive metadata and old generations cannot pass readiness checks.
