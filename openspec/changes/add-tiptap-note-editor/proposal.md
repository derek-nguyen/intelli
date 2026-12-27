## Why

The owner wants to ask an assistant to diagram a process in a note and refine it in conversation. Intelli already accepts authorized Markdown amendments. The missing piece is a mobile-friendly way to read and correct the resulting diagrams.

## What Changes

- Enhance Knowledge Base with a Tiptap note view and editable diagram blocks. The owner selected Tiptap after trying both editors on a phone.
- Let an authorized assistant add or revise a flow, binary decision or one-level hierarchy using existing note tools. No diagram syntax, copy and paste, or editor interaction is required of the owner.
- Open the latest verified version as one note. A separate History panel shows changes and available attribution. Restoring an earlier version creates a new revision and keeps intervening work recoverable.
- Render supported Mermaid fences locally. Keep other content inspectable and preserve the exact saved source and note history.

## Capabilities

### New Capabilities

- `knowledge-base` adds assistant-authored editable diagrams alongside the unarchived [Knowledge Base requirements](../add-knowledge-base/specs/knowledge-base/spec.md).

### Modified Capabilities

None.

## Impact

Primary commit type is `feat`. Today an assistant can write Markdown and a reader sees source text. With this change the same authorized note shows a diagram in Intelli. Reuse the existing revision model, MCP endpoint, grants, evidence, review and publication checks. Add Tiptap to the note view and Intelli's design system examples. Exclude a new AI provider, automatic grants, vault migration, live deployment, general drawing software and changes to search ranking.
