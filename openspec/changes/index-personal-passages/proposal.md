## Why

Personal search currently misses paraphrases. The local model is available, but the personal collection stores Markdown without a compatible passage index.

## What Changes

Enhance the Knowledge Base (`feat`) with local asynchronous indexing of current personal passages. Allow assistants to find relevant wording and literal matches together, see indexing progress and understand degraded results.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ontology-api` gains personal hybrid retrieval and search coverage reporting.

## Impact

The personal worker builds derived vectors in PostgreSQL. The private API and Horizon expose optional search metadata. Preserve personal collection identity, owner views, grants, existing note content, history, search inputs and save contracts. Studio indexing, Git sources and the reader remain independent.
