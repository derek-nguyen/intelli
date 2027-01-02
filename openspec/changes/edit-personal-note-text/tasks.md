# Tasks

## 1. Owner action

- [ ] 1.1 Add the separate same-origin owner amendment and receipt operations. Verify that unauthenticated, cross-origin and agent-only requests fail, and that reader endpoints still reject writes.
- [ ] 1.2 Bind the owner request to the current UUID, version, revision and unique body span. Verify worker authorization, duplicate retries, conflicts and failed publication with synthetic notes. Confirm existing agent saves still work.
- [ ] 1.3 Verify exact readback of the committed revision and test that pending and uncertain responses cannot signal success.

## 2. Paragraph editor

- [ ] 2.1 Offer Tiptap editing on supported paragraphs. Verify text changes, bold, italic, undo, cancellation, unchanged input and safe handling of ambiguous or unsupported content.
- [ ] 2.2 Connect explicit Save to the owner action. Check that authorized drafts survive conflicts, loss of access clears them and retrying an interrupted response creates at most one revision.
- [ ] 2.3 Exercise the flow with a keyboard and at desktop and 320-pixel phone widths. Verify visible focus, status announcements, navigation and return to the original search.

## 3. End-to-end compatibility

- [ ] 3.1 In a disposable installation, reopen the note after a verified edit. Compare the Markdown download, previous revision, attachment bytes and note identity. Check that another authorized client can read the result.
- [ ] 3.2 Run strict OpenSpec validation, typecheck, build, browser, Knowledge Base and self-host checks under the repository instructions. Record gaps before review.
