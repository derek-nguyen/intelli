# Proposal

## Why

A relevant passage can fall below the semantic cutoff and lack an exact phrase match even when it shares distinctive terms with the question. Reranking cannot select a passage neither search method returned. An assistant needs a bounded way to broaden a difficult search without changing routine results.

## What Changes

- Enhance Knowledge Base search with optional `recall=expanded` over HTTP and MCP, usable alone or with nearby context.
- Keep both existing branches and every existing candidate. Let semantic search consider a small additional set with corroborating query words. Preserve scope, exact citations, match methods and degraded behavior.
- Test fresh questions independently of the development set. Keep private inputs, individual results and embeddings outside GitHub and the factory.

## Capabilities

### New Capabilities

- `knowledge-base` gains an expanded candidate rule alongside its pending hybrid search requirements.

### Modified Capabilities

- `ontology-api` exposes one optional search input and binds it to pagination.

## Impact

The enhancement affects only `search_notes` and `GET /api/notes`. Existing requests, note reads, correction impact, storage, grants, model and index are unchanged. No import or deployment is included. Omit the option and restart pagination to revert.
