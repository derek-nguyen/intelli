# Knowledge Base

## Purpose

Let the owner maintain one portable, source-backed collection through assistants and Obsidian, with a verifiable history of what changed and why.

## ADDED Requirements

### Requirement: Capture and synthesize
Intelli SHALL preserve original words, supplied provenance, dates and capture identity separately from later interpretations. A single authorized save SHALL support related new notes and targeted edits, with valid frontmatter, source references, indexed navigation and a dated revision history. Saves SHALL leave existing Markdown indexes and logs unchanged and SHALL NOT create them. A capture without provenance SHALL remain identifiable as an unsourced thought.

#### Scenario: Save a thought without inventing evidence
- **WHEN** the owner asks an authorized assistant to remember a possible pilot without supplying a source
- **THEN** the original wording appears in the inbox after publication with a stable identity and capture time
- **AND** no source URL, customer commitment or goal progress is inferred

#### Scenario: Add evidence to an existing topic
- **WHEN** the assistant submits a source excerpt and a supported amendment to the existing pilot topic
- **THEN** one published change preserves the excerpt, links the amendment to it and refreshes search, links and native history
- **AND** replaying the same capture identity and identical content reuses that source while different content requires reconciliation

#### Scenario: Promote evidence without losing the capture
- **WHEN** one typed inbox capture and one typed source share a capture ID and matching nonempty fingerprint
- **THEN** each retains its own note identity, history and original bytes, and replay resolves to the inbox capture
- **AND** ambiguous roles, a third claimant or conflicting fingerprints prevent publication of the new index

#### Scenario: Avoid duplicate bookkeeping
- **WHEN** a note is published, replayed and then corrected
- **THEN** only the affected note revisions appear in history, the replay adds no publication and authored navigation and log files remain untouched

### Requirement: Grounded recall across sessions
Intelli SHALL search permitted current synthesis first and support explicit source and inbox lookup. Each match SHALL identify the note, matching passage, section, revision and available source references. The response SHALL distinguish absent support, conflicting evidence and an outdated collection from a verified current answer.

#### Scenario: Return from another assistant
- **WHEN** a fresh authorized session asks what supports a pilot estimate after a restart
- **THEN** it can find the current conclusion and follow its citation to the passage and revision used without prior chat history
- **AND** a title match alone is not presented as supporting evidence

#### Scenario: Check a fresh Obsidian edit
- **WHEN** an external edit reaches the configured main branch after the last index refresh
- **THEN** reads identify any stale snapshot until refresh succeeds and the next refreshed search reflects that edit
- **AND** rebuilding the index twice preserves note identities, links and result counts

### Requirement: Hybrid passage retrieval
Every valid query-based retrieval SHALL run both local embedding similarity and regex matching independently over the same authorized snapshot. This includes ordinary recall, source and inbox queries and searches for claims affected by a correction. Intelli SHALL combine the ranked lists, cite each matching passage once and retain its match methods. Direct retrieval by identity or pinned revision SHALL remain exact.

#### Scenario: Recover meaning and precise wording together
- **WHEN** an authorized session asks about “time until delivery” with a pattern for pilot codes
- **THEN** a relevant paraphrase about lead time can appear without the code and a code-only passage can appear without a semantic match
- **AND** a passage found by both methods appears once with both match labels and its source revision

#### Scenario: Run both methods even when one already matches
- **WHEN** a query has a literal hit in a compiled note, a source or an inbox capture
- **THEN** each requested scope also considers semantic matches and combines the results before pagination
- **AND** pages over unchanged inputs and snapshot have stable ordering without repeated passages

#### Scenario: Preserve scope and freshness
- **WHEN** a restricted passage would rank first by both methods and an accessible passage has been corrected
- **THEN** the restricted passage has no effect on visible results or order
- **AND** after refresh neither method retrieves the superseded content as current, while exact authorized history still shows the original

#### Scenario: Distinguish incomplete retrieval from missing evidence
- **WHEN** one method cannot complete within its limits or its local model or index is unavailable
- **THEN** the response labels surviving results as degraded, names the unavailable method and avoids claiming the collection has no relevant evidence
- **AND** failure of both methods reports unavailability while two successful searches with no hits report a complete empty result

### Requirement: Durable links and history
Each note SHALL keep one identity across supported moves and renames. Intelli SHALL resolve Markdown links, wikilinks, display aliases, heading and block references and local embeds in context. It SHALL show permitted backlinks and allow comparison of dated revisions. Ambiguous or missing targets SHALL remain unresolved.

#### Scenario: Two notes share a filename
- **WHEN** two folders contain a Pilot note, a third note uses an ambiguous bare reference and a fourth explicitly links to one Pilot heading with an alias
- **THEN** the bare reference stays unresolved and only the intended note receives the qualified backlink
- **AND** after a confirmed rename its history and earlier citation remain available under the same ID

### Requirement: Traceable corrections
A correction SHALL preserve earlier evidence, record the reason and dated replacement evidence, and identify dependent conclusions for inspection using backlinks and the old wording. Only explicitly scoped edits SHALL change. A reference alone SHALL NOT establish agreement or justify rewriting another note.

#### Scenario: Correct a lead time
- **WHEN** a dated source revises a pilot estimate from six weeks to four and the owner asks to correct the summary
- **THEN** a fresh session finds four weeks with the new citation and can inspect the earlier six-week explanation and original source
- **AND** a linked checklist, an unlinked literal mention and a paraphrase of the old estimate are surfaced for inspection while unrelated text remains unchanged

#### Scenario: Evidence disagrees
- **WHEN** two equally applicable sources disagree and neither supersedes the other
- **THEN** both remain attributable and the current conclusion identifies the unresolved disagreement

### Requirement: Checked publication and recovery
Routine authorized edits SHALL follow the configured Git checks automatically, respecting requested review holds and repository protections. A receipt SHALL distinguish preparation, pending review, merge, verification and indexing. A change is complete only after successful checks on the intended head and merged revision, synchronization and verified readback.

#### Scenario: Save without another approval step
- **WHEN** a scoped change passes validation, diff review and all required repository checks and reviews, with no hold
- **THEN** it proceeds to merge and verification without another Intelli approval and returns the published revision and affected note IDs
- **AND** an explicit review hold instead leaves the candidate available for inspection with accepted search unchanged

#### Scenario: Concurrent or interrupted work
- **WHEN** another editor changes a target before publication, validation fails or the merge outcome is uncertain
- **THEN** the assistant reports the affected stage and reconciles the recorded request against Git before retrying
- **AND** no unrelated edit is included, no newer text is overwritten and no second publication is created

#### Scenario: Main checks fail
- **WHEN** a change merges but the resulting revision fails CI or indexing
- **THEN** its status exposes the merged revision and incomplete verification, and the last verified view is labeled stale
- **AND** recovery can resume from that revision or apply a checked revert without rewriting Git history

### Requirement: Portable vault
The owner SHALL be able to export an authorized Markdown revision and round-trip a complete authorized vault. Preserve paths, frontmatter, aliases, links, attachments, sidecar files and saved views. Report omissions or unsupported references. A saved view SHALL NOT create duplicate notes.

#### Scenario: Reopen a synthetic vault
- **WHEN** an owner indexes and exports an unchanged fixture with YAML comments, custom properties, a relative attachment, an embed and a Base
- **THEN** untouched files match their original bytes, links resolve as before and the Base shows the same underlying notes
- **AND** exporting a prior revision returns its original Markdown without modifying the current collection

#### Scenario: Request a portable index and activity log
- **WHEN** the trusted local operator requests summaries for the current indexed head
- **THEN** a fresh directory contains an exact vault copy, a separate linked Markdown index and a dated Markdown revision log
- **AND** mismatched or stale snapshots and existing destinations are refused without changing the vault
