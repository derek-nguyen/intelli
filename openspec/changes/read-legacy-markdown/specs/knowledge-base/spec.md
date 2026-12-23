# Spec Delta

## Purpose

Allow owners to use historical Markdown in the Knowledge Base without rewriting their notes to add YAML metadata.

## ADDED Requirements

### Requirement: Read legacy Markdown without frontmatter

Intelli SHALL accept a valid UTF-8 Markdown note without a leading YAML block during snapshot checks and historical indexing. It SHALL preserve its complete text and use the filename stem for the title and existing path rules for scope. It SHALL NOT infer provenance, dates, aliases, classification or capture identity from body text. Access controls and safety checks SHALL continue to apply.

#### Scenario: Retrieve an original passage

- **WHEN** a vault contains a headerless `wiki/Harbor.md` with a heading, a linked source and a paragraph that mentions `type: generated-housekeeping`
- **THEN** the snapshot check accepts the note and compiled search can find its body under the title Harbor
- **AND** links resolve normally and the cited offsets select the exact text in the original Markdown, including when a UTF-8 BOM or CRLF line endings are present

#### Scenario: Compare revisions across a metadata change

- **WHEN** the owner adds valid frontmatter to a headerless note at the same path
- **THEN** both revisions remain accessible under one identity and only the later revision uses the declared properties
- **AND** pinned reads and exports reproduce each revision exactly and reindexing leaves the source Git history unchanged

#### Scenario: Refuse a malformed declaration

- **WHEN** an optional BOM is followed at the start by a standalone opening line of three hyphens with optional trailing spaces or tabs, including at end of file
- **THEN** Intelli requires a closed valid frontmatter mapping and refuses an invalid or incomplete declaration
- **AND** NUL bytes, invalid UTF-8 and unsupported Git entries still fail without exposing note contents or partial results
