# Design

## Context

The self-hosted Library renders Markdown. The studio Tiptap view has prose editing disabled. The [agent amendment contract](../../../server/personal-contract.ts) requires a unique original passage, limits each replacement to 24,000 characters and disallows multiple edits to the same note in a batch. It cannot represent every full-document edit. The hosted worker currently processes agent requests.

## Goals / Non-Goals

Provide a single editable document and a single commit for a changed draft. Preserve source fidelity, existing client contracts and the separation of browser and agent access. Keep operator credentials in the worker. Leave live collaboration and metadata editing outside the editor.

## Decisions

1. Open the latest verified body in one Tiptap document with a shared selection, formatting toolbar and undo history. Keep search context outside the draft. Use accessible keyboard and touch controls, restore selection after formatting and warn before discarding unsaved work.
2. Map nodes to their original Markdown ranges and track changes by position through editor transactions. Reuse original source for untouched content. Preserve source when moving intact blocks and regenerate only changed syntax and necessary separators. This distinguishes repeated paragraphs and avoids normalizing the entire file on save. Represent unsupported syntax as editable inert source. Treat pasted markup and link targets as untrusted data.
3. Submit one proposed Markdown body with the UUID, base version, revision and retry ID to a separate same-origin owner action. Verify the session and origin, set the owner identity on the server and scope receipt access to that owner. Keep the reader API read-only. Keep the agent payload limits and grants unchanged.
4. Use a distinct, bounded owner request in the existing worker pipeline. Validate authority and the exact current base again inside the write transaction. Retain the original frontmatter on the server and reject changes to the metadata boundary. Validate the resulting document and update content, links, history and receipt atomically. A series of paragraph saves could leave a partial revision after a failure.
5. Verify the committed UUID, revision and body against the submitted draft before showing success. Retry an uncertain submission with its original ID and payload. A changed submission requires a new ID. If the base has moved, keep the authorized draft and show the current note for comparison. Require a deliberate resolution before saving against the newer base.

## Risks / Trade-offs

- Large notes increase memory and request size. Enforce the supported document bounds on both sides, disclose an exceeded limit and retain the entire authorized draft on failure. A small edit at either end of a long note must work in one save.
- Drafts held in memory disappear on reload. Warn before navigation and clear protected content on access loss.
- A visual conversion can damage uncommon syntax. Compare exact untouched bytes in round-trip tests, including mixed line endings, wiki links and diagram fences.

## Rollout and recovery

Verify the app and worker together with synthetic records. No schema migration is planned. Reconcile pending receipts before reverting either service. Preserve committed revisions and attachment associations.

The editor PR keeps diagram fences intact. The diagram PR adds inline insertion and editing to the same document transactions. The restoration PR previews a pinned revision and uses the same verified save path after confirmation, protecting any unsaved draft.
