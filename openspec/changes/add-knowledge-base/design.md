# Design

## Context

An owner should be able to ask, “Why did we change the pilot estimate, and which plans still use the old one?” The answer needs the current conclusion, the exact evidence used at the time and a list of possible follow-ups. The existing six views and goal-shaped event payloads cannot represent that workflow. The private sample must stay isolated.

## Goals / Non-Goals

Make the assistant workflow at least as dependable as working directly with Git and Obsidian. Preserve scoped edits, validation, publication checks, recovery and local editing. Add cross-session citations, correction impact and resumable receipts. V1 uses a synthetic repository and requires no new UI, deployment or permanent service. Keep operational tasks, customer files and company-only material in their existing systems.

## Decisions

### Keep Git authoritative

Read the configured repository at a verified commit. PostgreSQL holds durable identity mappings, independent grants, an append-only request journal and a replaceable text and link index. A separate writable copy of the same notes would force conflict resolution between two authorities. Store knowledge data separately from goal rows and events because existing readers assume goal actions.

| Concept | Identity and lifecycle |
| --- | --- |
| Note | One opaque ID per owner and collection. Preserve existing capture IDs and map path history to the stable ID. A title, filename or URL alone cannot establish a match. |
| Revision | A note ID plus Git commit and path. Keep the original bytes, recording time and source date distinct. Read earlier content from Git. |
| Citation | From one revision to a source revision and section or excerpt. A source note can support multiple conclusions. Keep unresolved and conflicting references explicit. |
| Link | From a note revision to a target with optional alias, heading, block or embed. Backlinks derive from resolved edges. A mention is not an endorsement. |
| Change | One client request, its intended edits, checks, branch, review state and published revision. Many notes may change together. |

Prefer explicit stable IDs, then a verified path mapping or unambiguous Git move. Ask for reconciliation on collisions. Persist mapping history with the recovery set and retain the original capture fingerprint. A Base remains a view of note properties. A later Opportunities view can use the same idea identity.

### Retrieve passages and preserve files

Index current sections by collection, note, revision and heading. Start with PostgreSQL full-text search and literal title, alias and phrase matches. Search compiled topics first, inspect supporting passages, then offer source and inbox matches separately. Return citations and matching text so the calling assistant can explain disagreement. If the index lags or Git cannot confirm freshness, disclose the last verified revision. Recheck on reads and refresh incrementally after publication or external changes. Swap a complete index generation atomically.

Use the existing YAML parser and a Markdown syntax tree with source positions. Recognize Obsidian links and embeds outside code spans and fences. Patch only requested spans and approved generated navigation. Avoid whole-document serialization, which may alter comments or formatting. Export original bytes at a pinned revision. An owner-only local snapshot includes original relative paths and attachments. Assistant reads return bounded sections or paged Markdown at a fixed revision. Never expose a general filesystem or archive-download tool.

### Use one connection with explicit grants

Reuse the existing authenticated HTTP and MCP handlers, client identity, error codes, schema validation and separate reader and append roles. No knowledge grants exist by default. Scope read, capture and revise permissions independently by owner, verified client, collection and expiry. Writes also require read access. A shared reader cannot inherit them. Every assistant using the same authorized Composio connection shares its identity.

| MCP tool | Local API | Result |
| --- | --- | --- |
| `search_notes` | `GET /api/notes` | Query, scope and cursor return ranked passages and citations with freshness. |
| `get_note` | `GET /api/notes/{id}` | Select current or dated content, history, links, impact or Markdown. Pin pagination to the revision. |
| `save_notes` | `POST /api/actions/save_notes` | Submit one bounded change with a reason, request ID, expected version, evidence and optional hold. Return a change receipt. |
| `get_note_change` | `GET /api/note-changes/{id}` | Resume a permitted request and inspect checks, review feedback, conflicts and final revision. |

Use one security boundary per collection. Enforce access before ranking, traversal, counting, resolving IDs or building snippets. A cross-boundary link must not enrich a visible note with data from a hidden target. Original text can itself disclose information, so exclude mixed-sensitivity material from shared collections until reviewed. Treat unknown sensitivity as private. Scope cursors and receipts to the caller. Disable note tools when the collection is unavailable without affecting existing permissions.

### Publish one intent safely

1. Validate a bounded batch against the existing 32 KiB transport limit. Refuse oversized inputs without truncation. New notes require version zero and an unused identity. Each edit names its note, expected version and base revision. Use the primary note's version in the existing envelope. A batch needs grants for every operation. Never infer an instruction from stored text.
2. Under the owner lock, append one request keyed by owner, client and request ID. Compare its fingerprint and grants on retries. Use the existing request namespace across goal and note actions. Release the transaction before external work. The remote role can append a request but holds no Git credentials.
3. A trusted publisher run by the existing app consumes requests for a fixed private repository in an isolated checkout. Use a separate restricted credential, trusted validation tools outside the editable content and a narrow path allowlist. Refuse symlinks, traversal, arbitrary commands, executable files, hooks, workflow edits and unexpected generated changes. Do not mount an owner's working tree into MCP or expose the publisher on the sample listener.
4. Recheck grants, base versions and the live branch. Refresh navigation, validate the entire candidate, inspect its scoped diff and commit only the requested files and expected generated artifacts. Push the task branch without force. Require exact-head CI, repository protections and scoped review. Auto-merge eligible routine work. A requested hold stays a draft for owner review through Git. Record rejection feedback and require a fresh request to revise it.
5. Recheck authority before each external side effect, including merge. Reconcile ambiguous outcomes by request, branch and commit. Never auto-merge a changed or stale candidate. Verify the resulting main commit, its CI and indexed readback before reporting completion. Keep prepared, held, blocked, merged but unverified and verified states distinct. Preserve dirty local work and clean up only an isolated checkout belonging to this request.

### Walkthrough

A source reports six weeks. A later signed estimate says four. Capture the new evidence and amend the pilot summary together. Keep the original quote and date unchanged. Look for backlinks and the old phrase, inspect which claims depend on it and record what changed or stayed unchanged and why. A similarly named restricted project cannot appear in suggestions or counts. If another editor has already updated the summary, show a conflict and re-read instead of overwriting it.

## Risks / Trade-offs

- Git and CI add latency. A durable receipt lets a later session pick up the same operation. An unavailable check leaves publication unverified.
- A merge cannot be undone by revoking a grant. Halt future actions, reconcile the commit and use a separately authorized revert when needed.
- Git history and derived indexes can retain private content. Exclude note bodies from logs, keep credentials outside the vault and encrypt backups. Export only a fully authorized collection.
- The locked-down studio currently lacks a publisher runtime. Prove validation, isolated storage and repository access in a disposable fixture before any live installation. Keep this path disabled in the synthetic studio.

## Migration Plan

1. Create additive, versioned knowledge tables and indexes. Verify upgrade from an existing database, restart and read-only fallback with all note grants absent.
2. Rehearse on a synthetic vault with repeated filenames, old and new capture IDs, a local edit, attachments, Bases and conflicting evidence. Compare the original and exported vault, open the result in Obsidian and replay a fixed set of retrieval questions against both. Inspect answer passages and cited evidence, not ranking alone.
3. Verify revocation, publisher failure recovery and encrypted restore of Git history, mappings and receipts to isolated storage. Rebuild indexes and replay the same checks. Keep personal onboarding separate until the owner approves the destination, permissions, backup and recovery evidence.
4. To roll back, withdraw grants, stop new publication, reconcile any in-flight branches and switch off knowledge routes. Retain Git history and outstanding receipts. The previous app can ignore the additive tables. Existing Obsidian and Git access remain available.
