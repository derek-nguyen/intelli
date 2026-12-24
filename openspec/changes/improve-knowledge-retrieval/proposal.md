# Proposal

## Why

A search can find a paragraph about a deadline while leaving out the next paragraph that names the exception. Repeated matches from one note can also crowd out other useful notes. Assistants need enough evidence to answer without treating surrounding text as a direct match.

## What Changes

- Enhance Knowledge Base with a `feat` change. Let callers request `context=nearby` for a bounded excerpt around each hit and a relevance adjustment within the existing hybrid candidates.
- Preserve the original matched span, match methods and citation identity. Keep today's results and cursors for callers that omit the option.
- Measure page ranking and evidence coverage separately. Keep real evaluation inputs and outputs private.

## Capabilities

### New Capabilities

- `knowledge-base` adds a nearby evidence requirement alongside the pending hybrid retrieval specification.

### Modified Capabilities

- `ontology-api` adds the same opt-in search mode to HTTP and MCP.

## Impact

This affects `search_notes` and `GET /api/notes`. It does not change the embedding model, stored notes, permissions, indexing, exact reads, impact queries or export. No personal import or release is part of this change. To revert, omit the option and restart pagination.
