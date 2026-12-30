# Spec Delta

## Purpose

Let the owner maintain one portable, source-backed collection through assistants and Obsidian, with a verifiable history of what changed and why.

## ADDED Requirements

### Requirement: Inspect one reported wikilink at a pinned revision

The local vault compatibility command SHALL preview one unresolved bare wikilink only on explicit request. It MUST use the same complete, authorized Git snapshot and validation rules as the report. The locator is the exact repository path and zero-based UTF-16 start offset in the original note, including any byte order mark, front matter and original line endings.

#### Scenario: Identify a specific occurrence

- **WHEN** the owner requests the second reported occurrence of `[[Pilot|Launch]]` in a note containing emoji and CRLF line endings
- **THEN** the preview identifies the pinned commit, path and start, shows that occurrence with its display label and nearby body text, and excludes front matter
- **AND** changing the working copy leaves repeated output byte-identical for the same commit and locator

#### Scenario: Reject an ineligible location

- **WHEN** the path or offset is invalid, or the location does not start a reported unresolved bare wikilink at that commit
- **THEN** the command exits nonzero with empty standard output and a generic diagnostic that contains no supplied path, note text or Git error
- **AND** the same refusal applies to resolved links, qualified paths, explicit Markdown file extensions, Markdown links, embeds, attachments and block references

#### Scenario: Fail before disclosing a partial result

- **WHEN** any part of the snapshot fails the compatibility checks, even an unrelated note
- **THEN** the command exits nonzero with no preview and a sanitized diagnostic
- **AND** retrying after restoring the same complete snapshot reproduces the original result

### Requirement: Explain possible destinations without choosing one

The preview SHALL follow existing exact path, basename, alias and heading rules. It MUST distinguish ambiguity, a missing destination and a missing heading. Each distinct candidate MUST show its path, matching reasons, heading status and any applicable excerpt. No preview may select, rank by relevance or persist a destination.

#### Scenario: A filename and alias collide

- **WHEN** `[[Pilot#Schedule|Launch]]` matches `a/Pilot.md` by basename and alias and `b/Plan.md` by alias alone, and only the first has Schedule
- **THEN** the result is ambiguous and lists both notes once with their respective reasons
- **AND** the first shows text from Schedule and the second reports the missing heading with no unrelated excerpt

#### Scenario: Duplicate filenames with no requested heading

- **WHEN** `[[Pilot]]` matches two nested notes named `Pilot.md` and no root note
- **THEN** the result is ambiguous and shows each note's first nonempty body excerpt with its heading when available
- **AND** a note with no body passage has a null excerpt

#### Scenario: A specific destination lacks the requested heading

- **WHEN** `[[Pilot#Schedule]]` has an exact root match `Pilot.md` without Schedule and a nested namesake with Schedule
- **THEN** the result is missing-heading with only the exact path and no substitute passage
- **AND** a sole basename or alias match without the requested heading also yields missing-heading

#### Scenario: No note matches

- **WHEN** the reported reference is `[[Missing]]` and no path, basename or alias matches
- **THEN** the result is missing-target with zero candidates and no suggested replacement

### Requirement: Limit disclosure to the requested local preview

The command SHALL return a single local JSON preview with at most ten distinct candidate paths in ascending UTF-8 byte order. It MUST report the full count and any omissions. Each reference, context, heading and excerpt MUST be limited to 160 Unicode code points with shortening disclosed. Paths MUST remain exact. The command MUST leave the vault, Git state, stored links and indexes unchanged.

#### Scenario: Long text and more than ten matches

- **WHEN** twelve distinct notes match and the first excerpt spans more than 160 code points including an emoji at the boundary
- **THEN** the result reports twelve matches, returns the same first ten paths regardless of traversal order and flags both omitted candidates and shortened text
- **AND** output contains no split surrogate pairs or raw terminal control sequences

#### Scenario: Preview stays local and opt-in

- **WHEN** the owner runs the compatibility report before and after a preview of the same revision
- **THEN** both default reports are byte-identical to the existing report with no added excerpts or candidate lists
- **AND** the preview writes content only to standard output, makes no network requests, creates no logs or saved decisions and leaves the link unresolved
