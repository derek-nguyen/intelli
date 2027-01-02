# Proposal

## Why

Owners can read saved personal notes in the browser, but today they need another client to rewrite a section. They should be able to reorganize a whole note in one sitting and save the result as one revision.

## What Changes

- Open the full note body in one continuous Tiptap editor. Click or tap anywhere in the text, select across paragraphs, and insert, delete or move content between sections.
- Support headings, bulleted and numbered lists, links, bold, italic, undo and redo throughout the draft. Save all edits together or cancel them together.
- Keep unchanged Markdown intact. If a construct has no rich-text representation, let the owner edit its Markdown safely in the same draft.
- Use a separate same-origin owner action. Preserve the read-only reader API, existing agent permissions and previous revisions. Keep authorized drafts recoverable when saves conflict.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `private-library` gains full-document editing for the signed-in owner and a verified save for each changed draft.

## Impact

This `feat` affects the self-hosted app and worker. Each save preserves the note UUID, frontmatter and attachment associations. No database migration or MCP contract change is planned. Editing frontmatter, managing attachments through text edits, live collaboration and changes to the offline sample are outside scope.

Delivery uses three implementation PRs. The editor establishes one document and save workflow. [Inline diagrams and version restoration](../add-tiptap-note-editor/specs/knowledge-base/spec.md) each follow in their own PR. Diagram insertion and corrections will participate in the same draft and undo history. Restoration will create a new revision after confirmation.
