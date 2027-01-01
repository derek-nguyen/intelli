## ADDED Requirements

### Requirement: Personal collection cutover
An operator SHALL be able to import the approved committed library into a dedicated PostgreSQL collection, retaining permanent UUIDs, preference keys, paths, Markdown bytes, resolvable links and source provenance. The original Git repository SHALL remain intact.

#### Scenario: Import once
- **WHEN** a complete approved collection is imported and projected
- **THEN** the existing reader opens the original UUIDs, favorites and exact downloads with unchanged owner checks
- **AND** missing or ambiguous identities and reimport over a populated collection cannot partially replace records

#### Scenario: Recover portable notes
- **WHEN** an agent change is committed and the export worker runs
- **THEN** a complete private Markdown export and reader snapshot reflect the same database revision
- **AND** export failure preserves the last complete files and can be retried without resubmitting the save

#### Scenario: Run independently
- **WHEN** the original repository changes or is offline after the one-time snapshot import
- **THEN** the personal reader, saves, retrieval and automatic Markdown export use only Intelli data

#### Scenario: Restore Markdown
- **WHEN** the operator restores a verified export into an empty personal database
- **THEN** the current note UUIDs, keys and Markdown survive and a damaged Markdown file fails validation

## MODIFIED Requirements

### Requirement: Committed notes
The reader SHALL show the indexed revision of its configured database or legacy Git source and allow browsing, full text search and exact Markdown downloads of approved note paths. It MUST exclude uncommitted files, symlinks and tooling.

#### Scenario: Find evidence
- **WHEN** the owner searches for a phrase in a committed note
- **THEN** the owner can open the note, follow unambiguous wiki links and download its original Markdown

#### Scenario: Refresh safely
- **WHEN** the configured source advances to a new committed revision
- **THEN** a refresh replaces the snapshot atomically and removed notes are no longer retrievable
