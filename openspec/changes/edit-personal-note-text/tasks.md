# Tasks

## 1. Owner save

- [ ] 1.1 Add separate same-origin owner save and receipt operations. Verify denial for missing sessions, cross-origin requests and agent credentials. Confirm that the reader still rejects writes.
- [ ] 1.2 Bind the complete body to its UUID, base version, revision and retry ID. Test worker authorization, metadata protection, concurrent revisions and failure before commit. Verify that agent permissions and amendment limits remain unchanged.
- [ ] 1.3 Save edits separated by more than 24,000 characters in one revision. Verify exact readback, an interrupted response, an identical retry and an invalid draft. Check for partial writes and duplicate revisions.

## 2. Full-document editor

- [ ] 2.1 Open one Tiptap draft for the entire note body. Verify typing at either end, selecting across blocks, inserting, deleting and moving paragraphs, and editing the second of two identical passages.
- [ ] 2.2 Exercise headings, bulleted and numbered lists, bold, italic and safe links. Verify undo and redo across sections, Cancel, a no-op save and navigation with unsaved changes.
- [ ] 2.3 Preserve original source for untouched content. Test editing unfamiliar markup as inert Markdown, unsafe paste, wiki links, diagram fences and mixed line endings.
- [ ] 2.4 Connect Save to the owner action. Verify that a conflict preserves the full draft for comparison, an invalid draft can be corrected, and loss of access clears private content.
- [ ] 2.5 Exercise keyboard and touch interactions on desktop and at 320 CSS pixels. Check focus, selection after formatting, status announcements and return to search.

## 3. End-to-end compatibility

- [ ] 3.1 Reopen a saved multi-section edit in a disposable installation. Compare Markdown bytes, note identity, attachment associations and the previous revision. Confirm another authorized client can read the complete result.
- [ ] 3.2 Run strict OpenSpec validation, typecheck, build, browser, Knowledge Base and self-host checks under repository guidance. Record gaps before review.

## Separate implementation PRs

- Inline diagrams will use the same draft, undo history and Save operation. Verify that inserting and editing a diagram alongside prose yields one revision.
- History will keep previews read-only and restore a selected body as a new revision after confirmation. Verify that a conflicting draft is never discarded.
