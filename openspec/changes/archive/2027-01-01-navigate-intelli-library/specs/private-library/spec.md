## ADDED Requirements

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
