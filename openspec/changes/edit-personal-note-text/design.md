# Design

## Context

The self-hosted Library renders Markdown. The studio Tiptap view supports diagram controls with prose editing disabled. The [personal amendment contract](../../../server/personal-contract.ts) already checks unique body spans, versions and revisions. The hosted worker currently accepts agent jobs only.

## Goals / Non-Goals

Reuse the personal revision pipeline and existing Tiptap dependencies. Keep operator credentials in the worker. Avoid introducing a browser credential for MCP or changing the authority of existing clients.

## Decisions

1. Select an eligible paragraph by Markdown source position. Start with plain text and emphasis that round-trip safely. Restrict Tiptap to supported text and marks, treat pasted text as data, and preserve adjacent bytes. Re-serializing the entire document risks losing frontmatter and unfamiliar syntax.
2. Model the action on the separate owner attachment routes. In the host, verify the session and exact origin, resolve the current UUID and revision, and accept one bounded replacement. Keep the reader and its database role read-only. Do not proxy arbitrary MCP requests.
3. Bind the request to a distinct server-controlled owner identity with only the scope needed to read and revise. Validate authority at submission, receipt access and commit. Keep the hosted worker's agent checks intact and reject client-selected identities. If the existing grant model cannot enforce these boundaries, stop for design review. Direct database updates from the app would bypass worker validation.
4. Keep the draft and request ID in memory. On uncertain delivery, retry the identical request or check its receipt. A changed draft needs a fresh request. Verify the recorded revision by UUID, refresh the current view and restore search context without presenting an older revision as current.

## Risks / Trade-offs

- Duplicate paragraphs and unsupported markup can make edits ambiguous. Keep them readable and explain why saving is unavailable.
- Concurrent work can invalidate a draft. Preserve it while authorized and require a fresh comparison before resubmitting.
- In-memory drafts cannot survive a page reload. Warn before discarding unsaved changes and clear personal content on access loss.

## Rollout and recovery

Exercise app and worker together in an isolated installation. No schema migration is planned. Before reverting the app and worker, reconcile pending requests against their receipts. Preserve committed revisions and attachment associations.
