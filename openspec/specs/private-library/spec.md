# private-library Specification

## Purpose

Let the owner read personal knowledge from the hosted workspace without publishing notes in the sample.

## Requirements

### Requirement: Private navigation
Hosted workspace navigation SHALL offer Knowledge Base next to Home on desktop and phone. The sample and offline packages MUST contain no personal content.

#### Scenario: Open Knowledge Base
- **WHEN** the owner follows Knowledge Base from Home or Decision review
- **THEN** a separate HTTPS origin opens the reader with a way back to Home

### Requirement: Owner access
The reader SHALL accept only the configured owner through a private authenticated proxy, serve no writes and disable caching. Assistant permissions SHALL stay separate.

#### Scenario: Reject an unauthorized request
- **WHEN** a request has a missing or wrong identity, unexpected host or untrusted origin
- **THEN** the reader refuses without returning note metadata or content

### Requirement: Committed notes
The reader SHALL show the indexed Git revision and allow browsing, full text search and exact Markdown downloads of approved note paths. It MUST exclude uncommitted files, symlinks and tooling.

#### Scenario: Find evidence
- **WHEN** the owner searches for a phrase in a committed note
- **THEN** the owner can open the note, follow unambiguous wiki links and download its original Markdown

#### Scenario: Refresh safely
- **WHEN** the source advances to a new commit
- **THEN** a refresh replaces the snapshot atomically and removed notes are no longer retrievable
