# Knowledge Base

## Why

Today an assistant needs direct access to a Markdown repository and its maintenance scripts to remember an idea, verify a source or correct a conclusion. Intelli should let the owner do the same work through Composio across sessions while keeping Git history, Obsidian editing and the ability to inspect every change.

## What Changes

The product change is a `feat`. The first implementation targets a synthetic vault.

- Give the owner one Knowledge Base across workspaces. Capture a thought, record a source and update a related topic in one request. Keep the original evidence distinct from the conclusion.
- Preserve a promoted source and its inbox capture as separate notes with shared provenance. Keep replay and collision checks independent of search similarity.
- **BREAKING** Saves stop maintaining `index.md` and `log.md`. Use native search, backlinks, history and checked receipts for daily work. Keep legacy files intact and offer a separate, on-demand Markdown index and activity log with an operator export.
- Combine semantic embeddings and regular expression (regex) matching on every query-based retrieval. Find paraphrases and precise terms together, cite each passage once and explain how it matched. Flag incomplete searches.
- Let an authorized assistant follow links in either direction, compare revisions and retrieve original Markdown by exact note ID and revision.
- Preserve the existing Git publication workflow. With the appropriate grants, routine saves and corrections proceed through validation and checked publication without a separate owner approval on every edit. Honor explicit review holds. Keep new capture, revision and reading independently revocable.
- Show what a correction affects, including linked conclusions that need review. Keep earlier evidence and expose unresolved conflicts.
- Verify round-trip compatibility on a synthetic vault before connecting any personal repository.

## Capabilities

### New Capabilities

- `knowledge-base` covers capture, retrieval, linked evidence, revision history, checked publication and portable Markdown.

### Modified Capabilities

- `ontology-api` extends the existing single MCP connection and local API with opt-in note operations. Existing clients keep their catalog, permissions and goal review rules.

## Impact

Use the existing TypeScript service and PostgreSQL for access, request receipts and a rebuildable search index. Run embedding inference and bounded regex matching locally. The index includes derived vectors that require the same protection as the notes.

In v1 the configured private Git repository remains authoritative. Obsidian users can continue editing the same files. Intelli replaces the need for each assistant to operate Git directly. The [notebook draft](https://github.com/derek-nguyen/intelli/pull/1) informs history, feedback and stale-write checks. Its separate server and database are outside this plan.

No existing client migration, new public endpoint or change to the hosted synthetic sample. This proposal excludes personal data import, retirement of the original repository, background two-way sync, a new editor, autonomous crawling, changes to financial records and mirroring operational tools. A later cutover requires separate approval and demonstrated recovery.
