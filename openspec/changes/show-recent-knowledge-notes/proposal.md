# Proposal

## Why

On a first visit, a signed-in reader sees a search box and a blank page. Finding a note requires knowing something to search for and submitting the form before Intelli gives any feedback.

## What Changes

- Enhance Knowledge Base (`feat`) with a list of recently changed notes. Open the latest saved version in one tap and return to the same place in the list.
- Match visible recent titles and paths while the reader types. After a short pause, replace these suggestions with the existing ranked hybrid results. Keep Search and Enter immediate.
- Distinguish a genuinely empty collection from loading, unavailable data, stale metadata and a search with no matches. Preserve keyboard and touch access on narrow screens.
- Add a bounded read of current note metadata for the private editor and authorized assistants. Use recorded revisions so opening a note never changes its position.

## Capabilities

### New Capabilities

- `knowledge-base` already has pending deltas in `add-knowledge-base` and `add-tiptap-note-editor`. Extend that same capability with discovery on entry and feedback during search.

### Modified Capabilities

- `ontology-api` gains an authorized recent-note listing over HTTP and MCP. Existing search continues to require a nonblank query.

## Impact

The private React editor, API, MCP tool discovery, synthetic fixtures and accessibility checks are affected. The existing collection read grant controls the new metadata read. No new tables, viewing history, browser storage, grants, writes or ranking changes are required. The public sample remains isolated. Personal migration, deep links, autocomplete in the note body and release of a new image are separate decisions.
