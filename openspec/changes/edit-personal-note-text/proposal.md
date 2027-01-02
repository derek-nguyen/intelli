# Proposal

## Why

Owners can read saved personal notes in the browser, but today they need another client to rewrite a section. They should be able to reorganize a whole note in one sitting and save the result as one revision.

## What Changes

- Open one consistent snapshot of the body and its note version and revision in a continuous Tiptap editor. Changes to other notes leave this draft valid. Click or tap anywhere in the text, select across paragraphs, and insert, delete or move content between sections.
- Support headings, bulleted and numbered lists, links, bold, italic, undo and redo throughout the draft. Save the whole draft or cancel before submitting. Owners can keep typing while a save is pending and see which changes still need saving.
- Keep unchanged Markdown intact. If a construct has no rich-text representation, let the owner edit its Markdown safely in the same draft.
- Accept Markdown bodies up to 1 MiB (1,048,576 UTF-8 bytes) through a separate same-origin owner action. Check the submitting session again before committing. Preserve the read-only reader API, existing agent permissions and previous revisions. Keep authorized drafts recoverable when saves conflict.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `private-library` gains full-document editing for the signed-in owner and a verified save for each changed draft.

## Impact

This `feat` affects the self-hosted app and worker. Each save preserves the note UUID, frontmatter and attachment associations. The worker installs an additive private schema for owner save permissions, requests and receipts. Existing notes, reader access and the MCP contract stay unchanged. Editing frontmatter, managing attachments through text edits, live collaboration and changes to the offline sample are outside scope.

Delivery uses three implementation PRs. The editor establishes one document and save workflow. [Inline diagrams and version restoration](../add-tiptap-note-editor/specs/knowledge-base/spec.md) each follow in their own PR. Diagram insertion and corrections will participate in the same draft and undo history. Restoration will create a new revision after confirmation.
