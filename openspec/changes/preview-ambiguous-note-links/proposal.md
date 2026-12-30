# Proposal

## Why

The vault compatibility report tells the owner where a link failed. To decide what `[[Pilot]]` meant, the owner still has to find every matching filename and alias, open the notes and check the requested heading.

## What Changes

- Enhance Knowledge Base with an optional, read-only preview of one unresolved bare wikilink from a local migration report.
- Show its source context, the possible destinations, why each matched and whether the requested heading exists. Distinguish multiple matches from missing notes and missing headings.
- Limit the preview to ten destinations and short text excerpts. Show when anything was omitted.
- Preserve the default report and all link resolution rules. The owner decides whether to edit a note separately.

## Capabilities

### New Capabilities

- `knowledge-base` — Add a migration review requirement alongside the pending [Knowledge Base specification](../add-knowledge-base/specs/knowledge-base/spec.md).

### Modified Capabilities

None.

## Impact

Implementation would extend `scripts/vault-compatibility.ts`, share matching logic with `server/markdown.ts`, add synthetic cases in `tests/vault-compatibility.ts` and document local use in `doc/knowledge-base.md`. The preview would expose small amounts of note content only on explicit request. No new dependencies, stored records, permissions, hosted routes or assistant tools are needed.
