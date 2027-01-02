# Design

## Context

The [reader](../../../server/library-api.ts) returns a collection revision. Changing another note advances it. The [agent amendment contract](../../../server/personal-contract.ts) instead checks a note version and revision, requires a unique original passage and limits each replacement to 24,000 characters. The [host](../../../server/host.ts) checks browser sessions in the studio database. The worker processes agent jobs in the personal database.

## Goals / Non-Goals

Provide a single editable document and a single commit for a changed draft. Preserve source fidelity, existing client contracts and the separation of browser and agent access. Keep operator credentials in the worker. Leave live collaboration and metadata editing outside the editor.

## Decisions

### Open a consistent edit snapshot

Use a separate same-origin owner operation to read the current verified note by UUID. Return its UUID, version, revision and exact Markdown body together from one database snapshot. Use the stored body boundary so leading whitespace survives. Refuse stale or unavailable reads. Keep the reader API read-only.

Compare both version and revision for that UUID at submission and inside the write transaction. A change to a different note leaves this base valid. If the target changed, preserve the authorized draft, show the current note for comparison and require deliberate resolution against the new base.

### Keep one editable document

Open the body in one Tiptap document with a shared selection, formatting toolbar and undo history. Keep search context outside the draft. Use accessible keyboard and touch controls, restore selection after formatting and warn before discarding unsaved work.

Map nodes to their original Markdown ranges and track changes by position through editor transactions. Reuse original source for untouched content. Preserve source when moving intact blocks and regenerate only changed syntax and necessary separators. This distinguishes repeated paragraphs and avoids normalizing the entire file on save. Represent unsupported syntax as editable inert source. Treat pasted markup and link targets as untrusted data.

### Bound the owner request

Send the exact Markdown body as UTF-8 `text/markdown` with bounded headers for UUID, base version, note revision and retry ID. The limit is 1 MiB (1,048,576 bytes) inclusive, excluding frontmatter and headers. This avoids JSON escaping overhead and leaves the [32 KiB JSON parser](../../../server/mcp.ts) and agent limits unchanged.

Count encoded bytes in the editor. Reject oversized input with HTTP 413 before enqueueing, counting streamed bytes even without Content-Length. Reject invalid UTF-8. Check the byte limit again in the worker. Show the limit and keep the entire authorized draft for correction. Existing larger notes remain readable and downloadable.

### Verify the submitting session at commit

Check origin and active owner session for opening, saving and reading receipts. Derive identity on the server. Use a separate owner queue and receipts in the personal database. Give the host only narrowly scoped operations. Keep the worker independent of studio credentials and keep reader and MCP roles outside this schema.

At sign-in, register a revocable save permission keyed by a one-way, domain-separated identifier derived from the session. Use the studio session’s absolute expiry and never recreate a revoked permission. Keep cookies and bearer tokens out of jobs and logs. Bind each request to its original permission on the server. A new login cannot revive an old job. If a permission is missing, require fresh sign-in before editing.

Revoke that permission before deleting the studio session on logout or invalidation. Make revocation safe to repeat if the second step fails. Serialize revocation and final authorization on the same permission row. In the note transaction, lock the row and check the owner, session binding and revocation state, then check expiry against the database wall clock immediately before commit. If the check fails, roll back all note effects and record a refusal. If authority cannot be established, leave the note unchanged. A commit that wins the lock and passes the final check survives later logout. Clear protected client state on access loss.

Retain original frontmatter on the server and reject changes to the metadata boundary. Validate the resulting document and update content, links, history and the verified receipt atomically. Bind each retry ID to one owner and exact payload, including the note base. Return the original receipt for identical retries before rechecking a now-advanced base. Reject reuse with changed input.

### Preserve edits made during a save

Freeze the submitted bytes, base and retry ID. Allow typing and undo while a save is pending or uncertain. Disable a second submission until the first resolves. Distinguish the submitted snapshot from any newer unsaved edits in the status message. Retry only the frozen request and announce progress. Cancel cannot recall an accepted request.

Match the receipt to the request and verify the pinned committed UUID, version, revision and body against the frozen snapshot, even if the current note has since advanced. Ignore duplicate receipts and responses that no longer match the active session, draft and pending request. Advance the saved base to the verified snapshot without replacing the live document, selection or undo history. Mark the draft clean only if its current bytes match. Otherwise announce “Earlier changes saved. New changes unsaved.” Keep navigation protection and use a fresh retry ID for the next Save. On rejection keep all authorized edits and the previous base.

## Risks / Trade-offs

- Holding the original, submitted and live content costs memory. The byte limit bounds each submission. Drafts held in memory disappear on reload.
- A visual conversion can damage uncommon syntax. Compare exact untouched bytes in round-trip tests, including mixed line endings, wiki links and diagram fences.
- Separate session and note databases require an explicit revocation order. Fail closed on missing permissions and surface a failed revocation before reporting logout complete.

## Rollout and recovery

Install the private schema and permissions idempotently through worker initialization on fresh and existing installations. Enable editing only when both services support it. Existing sessions without save access can still read. Verify upgrades with synthetic records. Before rollback, disable new submissions and reconcile outstanding receipts. Retain additive tables, committed revisions and attachment associations.

The editor PR keeps diagram fences intact. The diagram PR adds inline insertion and editing to the same document transactions. The restoration PR previews a pinned revision and uses the same verified save path after confirmation, protecting any unsaved draft.
