## Why

Personal search currently misses paraphrases. The local model is available, but the personal collection stores Markdown without a compatible passage index.

## What Changes

Enhance the Knowledge Base (`feat`) with local asynchronous indexing of current personal passages. Enable the existing default hybrid search for personal notes without changing MCP tools.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ontology-api` uses the existing hybrid search behavior for indexed personal notes.

## Impact

The personal worker builds derived vectors in PostgreSQL. Index progress stays internal. The private API and Horizon retain the existing request and response schemas. Preserve personal collection identity, owner views, grants, existing note content, history, search inputs and save contracts. Studio indexing, Git sources and the reader remain independent.
