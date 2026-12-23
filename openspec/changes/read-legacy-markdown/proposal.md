# Proposal

## Why

A single early note without YAML can prevent a complete vault from being indexed even after the owner adds properties in a later revision. Owners need to read those earlier versions without editing Git history.

## What Changes

- Enhance Knowledge Base with a `feat` change. Accept Markdown without a frontmatter block at snapshot check and during historical indexing. Use the filename stem as the display title and the existing path-based scope.
- Retain original Markdown, links, passage offsets, note identity and exact export. Apply explicit metadata only to the revisions that declare it.
- Keep rejecting invalid or incomplete leading YAML blocks and unsafe vault entries.

## Capabilities

### New Capabilities

- `knowledge-base` gains a compatibility requirement alongside the [pending Knowledge Base requirements](../add-knowledge-base/specs/knowledge-base/spec.md).

### Modified Capabilities

None in the main inventory.

## Impact

The snapshot checker and indexer share the Markdown parser. HTTP and MCP readers can retrieve additional authorized revisions through existing tools. No new schema, grants, write operations, deployment, personal import or source rewrite. Earlier builds may refuse to reindex a vault with headerless revisions. Keep the source and previous compatible index available for recovery.
