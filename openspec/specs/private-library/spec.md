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
The personal reader SHALL use a private API to show the current committed personal database revision, browsing, full text search and exact Markdown downloads. It MUST NOT read host note files, use Git or serve stale data when the database cannot confirm the revision.

#### Scenario: Find evidence
- **WHEN** the owner searches for a phrase in a committed note
- **THEN** the owner can open the note, follow unambiguous wiki links and download its original Markdown

#### Scenario: Refresh safely
- **WHEN** a new revision commits during a request
- **THEN** the result belongs to one consistent revision and the next request reflects the commit

#### Scenario: Run without a vault
- **WHEN** the private reader starts without a checkout or generated note files
- **THEN** it uses only the personal API and never starts a Git projector

#### Scenario: Fail closed
- **WHEN** the collection is stale or the API is unavailable
- **THEN** requests for notes, downloads and lists fail without returning cached content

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

### Requirement: Permanent note identity
The private reader SHALL resolve a committed note UUID independently of its path and contents. Only the owner may read the current approved version. Downloads SHALL remain specific to the indexed path and blob.

#### Scenario: Reorganize starred evidence
- **WHEN** a note retains its UUID through a move, rename and edit
- **THEN** its favorite, recent entry and saved UUID link open the current note
- **AND** the old download becomes unavailable and the new download preserves the committed bytes

#### Scenario: Migrate legacy notes
- **WHEN** an operator previews and then explicitly applies a backfill to approved notes
- **THEN** preview writes nothing and application preserves existing UUIDs, properties and bodies
- **AND** previously stored favorites and recent keys still resolve after committing the migration and moving the notes
- **AND** repeating the backfill leaves the migrated files unchanged

#### Scenario: Reject ambiguous identity
- **WHEN** a declared note ID is malformed or duplicated
- **THEN** validation stops before writing migration changes or serving an invalid revision

#### Scenario: Remove or replace evidence
- **WHEN** a note leaves the current collection or another note with a different UUID takes its path
- **THEN** the old UUID and saved preferences cannot retrieve the replacement

### Requirement: Personal collection cutover
An operator SHALL be able to import the approved committed library into a dedicated PostgreSQL collection, retaining permanent UUIDs, preference keys, paths, Markdown bytes, resolvable links and source provenance. The original Git repository SHALL remain intact.

#### Scenario: Import once
- **WHEN** a complete approved collection is imported
- **THEN** the reader opens original UUIDs, favorites and exact downloads with unchanged owner checks
- **AND** missing or ambiguous identities and reimport over a populated collection cannot partially replace records

#### Scenario: Run independently
- **WHEN** an agent saves a note with the source checkout unavailable
- **THEN** the worker commits it without writing a reader snapshot or automatic Markdown export
- **AND** a subsequent authorized session and the owner reader see the same bytes and UUID

#### Scenario: Recover portable notes
- **WHEN** the owner requests Markdown for a current note after an edit
- **THEN** the download contains the exact committed bytes without creating a directory of other notes

#### Scenario: Recover the database
- **WHEN** a verified encrypted backup is restored in isolation
- **THEN** the current records, note history, stable keys and request receipts survive

#### Scenario: Restore Markdown
- **WHEN** the operator restores a verified legacy export into an empty personal database
- **THEN** the current note UUIDs, keys and Markdown survive and a damaged Markdown file fails validation
