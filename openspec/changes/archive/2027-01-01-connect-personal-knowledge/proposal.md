# Proposal

## Why

An agent using the studio cannot find the owner's personal notes. A capture in one conversation needs to be available by the same UUID in another conversation and in the owner's existing Knowledge Base.

## What Changes

- Enhance the Knowledge Base (`feat`) with a separately authorized PostgreSQL collection for the personal reader and agents.
- Import approved notes once with their permanent IDs, Markdown, paths, source revisions, links and browser keys. Keep the original repository and its history fully independent.
- Process versioned saves, project committed data for the existing reader and export portable Markdown automatically.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `private-library` gains a database source, migration and export.
- `ontology-api` supports personal notes through explicit scoped MCP grants.

## Impact

A separate private database and operator process isolate personal data from the sample, synthetic publisher and reviewer. Existing installations keep their current behavior until explicit cutover. No end-user editor, public sharing, mass permission inheritance or deletion. Retain the original vault and disable personal delegation before rollback. Save post-cutover changes separately.
