# Tasks

## 1. Owner save

- [ ] 1.1 Install the private owner schema and scoped permissions on both fresh and upgraded installations. Verify reader writes and MCP access to owner operations are denied. Exercise rollback with pending receipts.
- [ ] 1.2 Add same-origin open, save and receipt operations. Reject missing sessions, cross-origin requests and agent credentials. Return the UUID, version, revision and exact body from one verified note snapshot. Check leading whitespace and unavailable reads.
- [ ] 1.3 Bind the save to its note base and retry ID. Check both version and revision at submission and again before commit. Change B while editing A, then race a second edit to A. Verify that only the latter conflicts. Test metadata protection and failure before commit.
- [ ] 1.4 Bind the queue entry to the submitting session. Pause the worker, then test logout, expiry, missing permission and a fresh login. Race logout against final authorization in both orders. Check refusal receipts, inaccessible private content and absence of partial writes.
- [ ] 1.5 Enforce 1,048,576 UTF-8 body bytes in editor, host and worker. Test exact and one-byte-over bodies with multibyte characters, line breaks and frontmatter. Cover missing Content-Length, HTTP 413 before enqueue, invalid UTF-8, oversized queued data and readable larger notes. Keep agent limits unchanged.
- [ ] 1.6 Save edits separated by more than 24,000 characters in one revision. Verify pinned readback even after another commit. Interrupt a response, retry identically and reject changed input under the same ID. Check for partial writes and duplicate revisions.

## 2. Full-document editor

- [ ] 2.1 Open one Tiptap draft for the entire note body. Verify typing at either end, selecting across blocks, inserting, deleting and moving paragraphs, and editing the second of two identical passages.
- [ ] 2.2 Exercise headings, bulleted and numbered lists, bold, italic and safe links. Verify undo and redo across sections, Cancel, a no-op save and navigation with unsaved changes.
- [ ] 2.3 Preserve original source for untouched content. Test editing unfamiliar markup as inert Markdown, unsafe paste, wiki links, diagram fences and mixed line endings.
- [ ] 2.4 Freeze the submitted snapshot and delay its receipt. Type and undo while pending, block a second submission and retry only the frozen bytes after a lost response. Verify later edits, selection, undo history and navigation warnings survive. Check clean state after undo to the saved bytes, a fresh ID and base on the next Save, and late duplicate receipts.
- [ ] 2.5 Verify conflict comparison, rejection and size errors retain the latest authorized draft. Confirm access loss clears protected content even if a delayed response arrives.
- [ ] 2.6 Exercise keyboard and touch interactions on desktop and at 320 CSS pixels. Check focus, selection after formatting, pending and unsaved status announcements and return to search.

## 3. End-to-end compatibility

- [ ] 3.1 Reopen a saved multi-section edit in a disposable installation. Compare Markdown bytes, note identity, attachment associations and the previous revision. Confirm another authorized client can read the complete result.
- [ ] 3.2 Run strict OpenSpec validation, typecheck, build, browser, Knowledge Base and self-host checks under repository guidance. Record gaps before review.

## Separate implementation PRs

- Inline diagrams will use the same draft, undo history and Save operation. Verify that inserting and editing a diagram alongside prose yields one revision.
- History will keep previews read-only and restore a selected body as a new revision after confirmation. Verify that a conflicting draft is never discarded.
