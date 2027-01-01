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

### Requirement: Browse and resume
The owner SHALL be able to browse nested collections with counts, star and unstar notes, and resume recently viewed or updated notes without knowing a filename.

#### Scenario: Start and revisit
- **WHEN** entering the library with no browsing history
- **THEN** the owner can start from updated notes and expand a parent to narrow to a child folder
- **AND** opening and starring a note makes it available in recent and favorite views until removed or unavailable

### Requirement: Recognize search matches
The list SHALL rank across the collection before pagination and show excerpts, descriptive metadata, highlights, filters and explicit ordering.

#### Scenario: Find by partial memory
- **WHEN** the owner searches for words in different parts of a note
- **THEN** results include relevant title, path and body matches with emphasis and can be narrowed by type, topic and update date
- **AND** a zero-result search offers a way to clear the criteria

### Requirement: Keep the search while reading
The reader SHALL retain list context during preview and same-tab section switches while keeping previews subject to owner checks.

#### Scenario: Inspect and return
- **WHEN** the owner opens a result, switches to Home and returns to Knowledge Base
- **THEN** the selected preview, search and filters resume and closing restores list position and focus
- **AND** linked notes and original Markdown downloads remain available

#### Scenario: Access lost
- **WHEN** the reader receives an access denial
- **THEN** it withholds prior notes, excerpts and collection metadata
