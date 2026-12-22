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

### Combine meaning and exact wording

Route every query through one retrieval function, including source and inbox searches and the query portion of correction impact analysis. Fetches by ID, revision, exact link and change receipt remain deterministic. A backlink can establish a reference without a similarity score. Prefer compiled topics by default and keep source and inbox scopes explicit.

1. **Select the snapshot.** Authenticate, resolve current collection grants and apply scope and revision filters before either search. Pin both to the same verified generation. Split sections at paragraph boundaries into bounded passages. Identify each by collection, note ID, revision and source span. Retain section anchors and source references for citations.
2. **Run both searches independently.** Embed the natural-language query with the same pinned local encoder as the passages. Rank eligible passages by cosine similarity above a relevance floor calibrated on the fixture. In parallel, match the escaped query literally against permitted titles, aliases, headings and body text using a case-insensitive regex. An explicit `pattern` replaces only that literal expression. Rank exact title and alias matches ahead of heading and body matches, with earlier offsets first. Neither branch filters the other's candidates. A title match alone cannot substantiate a claim.
3. **Combine the lists.** Take up to 100 distinct passage hits per branch with stable passage IDs breaking ties. Use [reciprocal rank fusion](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion) to combine unlike scores without comparing cosine values directly to match offsets. Sum `1 / (60 + rank)` over the matching lists using one-based ranks. A missing hit contributes zero. Collapse duplicate spans, retain both match labels, sort by descending sum then stable ID and paginate only after fusion. Treat these initial limits as tunable against the retrieval fixtures.
4. **Return evidence.** Include matched text, heading, note ID, revision, source references, match labels and snapshot freshness. Bind opaque cursors to the caller, effective scope, query, pattern, generation, ranking configuration and participating branches. Reject mismatched cursors and require a restart after a generation or branch change. Never log raw queries or patterns.

For example, searching for “time until delivery” with pattern `PILOT-[0-9]+` can retrieve a paraphrase about a four-week lead time and an issue reference containing only the pilot code. An authorized passage matching both appears once. A restricted passage never enters either list, even if it is the closest semantic match.

### Keep retrieval private and recoverable

Store text, vectors and links in the existing PostgreSQL database. Start with exact similarity over the permitted collection and a bounded local scan for regex. Benchmark the fixture before adding another index or service. Use a pinned local model with [remote loading disabled](https://huggingface.co/docs/transformers.js/en/api/env). Keep the model identifier, dimensions, preprocessing version and content fingerprint with each generation. Exclude note bodies, queries and vectors from telemetry, Git and public artifacts.

Refresh changed passages and remove superseded or deleted spans on publication and external edits. Rebuild vectors on a model or preprocessing change. Publish a generation atomically only after all index components agree. If Git has advanced or freshness cannot be confirmed, identify the last verified snapshot as stale. Never mix model versions or silently reuse an older vector for revised text.

Validate inputs before execution. Accept a nonblank query and an optional nonempty pattern using [RE2-compatible syntax](https://github.com/google/re2). Bound query and pattern length, scanned bytes, execution time and results. Reject invalid or unsupported syntax and oversized expressions before retrieval. Never execute untrusted patterns with an unbounded backtracking engine. A valid search that exceeds a runtime budget marks that branch unavailable and discards its partial list.

If one branch fails, return the completed branch with an explicit degraded status, a reason and no claim of exhaustive recall. If both fail, report unavailable. A completed branch with zero hits is a healthy result. Keep freshness independent of branch health.

### Preserve files

Use the existing YAML parser and a Markdown syntax tree with source positions. Recognize Obsidian links and embeds outside code spans and fences. Patch only requested spans and their dated citations. Never append navigation or activity files during a save. Avoid whole-document serialization, which may alter comments or formatting. Export original bytes at a pinned revision. An owner-only local snapshot includes original relative paths and attachments. Assistant reads return bounded sections or paged Markdown at a fixed revision. Never expose a general filesystem or archive-download tool.

### Derive history and navigation

Keep one note identity per document. A typed inbox capture and typed source with the same capture ID and matching nonempty fingerprint share provenance. Preserve both texts. Reject extra or incompatible claimants. A retry targets the inbox original, while citations can name the promoted source by note ID.

Use indexed links and hybrid search for navigation. Reuse revision rows and the request journal for activity. Join a verified event to its actual candidate commit and affected note IDs. A no-op receipt can point to an existing commit and must never claim that commit. A Git revision remains readable without a matching request. Only the original client with the same effective grant IDs can retrieve its publication details. Preserve the distinction between request time, revision time and verification time.

An owner can explicitly export the current indexed head to a fresh private directory. Write a byte-exact vault under `vault/` and generate `index.md` and `log.md` alongside it. Use a consistent database snapshot scoped to the configured collection. Reject stale or mismatched heads, escape stored text and never write into the source repository. Plain export still accepts prior revisions. Consumers of automatic files must switch to native history or request the summaries.

### Use one connection with explicit grants

Reuse the existing authenticated HTTP and MCP handlers, client identity, error codes, schema validation and separate reader and append roles. No knowledge grants exist by default. Scope read, capture and revise permissions independently by owner, verified client, collection and expiry. Writes also require read access. A shared reader cannot inherit them. Every assistant using the same authorized Composio connection shares its identity.

| MCP tool | Local API | Result |
| --- | --- | --- |
| `search_notes` | `GET /api/notes` | Required `query`, optional `pattern`, scope, limit and cursor. Return fused passages, citations, match labels, branch status and freshness. |
| `get_note` | `GET /api/notes/{id}` | Select current or dated content, history, links, impact or Markdown. Pin pagination to the revision. |
| `save_notes` | `POST /api/actions/save_notes` | Submit one bounded change with a reason, request ID, expected version, evidence and optional hold. Return a change receipt. |
| `get_note_change` | `GET /api/note-changes/{id}` | Resume a permitted request and inspect checks, review feedback, conflicts and final revision. |

Use one security boundary per collection. Enforce access before ranking, traversal, counting, resolving IDs or building snippets. A cross-boundary link must not enrich a visible note with data from a hidden target. Original text can itself disclose information, so exclude mixed-sensitivity material from shared collections until reviewed. Treat unknown sensitivity as private. Scope cursors and receipts to the caller. Disable note tools when the collection is unavailable without affecting existing permissions.

### Publish one intent safely

1. Validate a bounded batch against the existing 32 KiB transport limit. Refuse oversized inputs without truncation. New notes require version zero and an unused identity. Each edit names its note, expected version and base revision. Use the primary note's version in the existing envelope. A batch needs grants for every operation. Never infer an instruction from stored text.
2. Under the owner lock, append one request keyed by owner, client and request ID. Compare its fingerprint and grants on retries. Use the existing request namespace across goal and note actions. Release the transaction before external work. The remote role can append a request but holds no Git credentials.
3. A trusted publisher run by the existing app consumes requests for a fixed private repository in an isolated checkout. Use a separate restricted credential, trusted validation tools outside the editable content and a narrow path allowlist. Refuse symlinks, traversal, arbitrary commands, executable files, hooks, workflow edits and unexpected generated changes. Do not mount an owner's working tree into MCP or expose the publisher on the sample listener.
4. Recheck grants, base versions and the live branch. Validate the candidate, inspect its scoped diff and commit only the requested notes. Refresh derived navigation when indexing the checked revision. Push the task branch without force. Require exact-head CI, repository protections and scoped review. Auto-merge eligible routine work. A requested hold stays a draft for owner review through Git. Record rejection feedback and require a fresh request to revise it.
5. Recheck authority before each external side effect, including merge. Reconcile ambiguous outcomes by request, branch and commit. Never auto-merge a changed or stale candidate. Verify the resulting main commit, its CI and indexed readback before reporting completion. Keep prepared, held, blocked, merged but unverified and verified states distinct. Preserve dirty local work and clean up only an isolated checkout belonging to this request.

### Walkthrough

A source reports six weeks. A later signed estimate says four. Capture the new evidence and amend the pilot summary together. Keep the original quote and date unchanged. Combine backlinks with hybrid retrieval for the old claim to catch both “six weeks” and “a month and a half”. Inspect which claims depend on it and record what changed or stayed unchanged and why. A similarly named restricted project cannot appear in suggestions or counts. If another editor has already updated the summary, show a conflict and re-read instead of overwriting it.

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
