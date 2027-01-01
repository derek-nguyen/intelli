## MODIFIED Requirements

### Requirement: Committed notes
The personal reader SHALL use the latest complete snapshot published from Intelli PostgreSQL, show its revision and allow browsing, full text search and exact Markdown downloads of approved note paths. The deployment MUST NOT install a Git projector, poll a personal repository or fall back to it on failure.

#### Scenario: Find evidence
- **WHEN** the owner searches for a phrase in a committed note
- **THEN** the owner can open the note, follow unambiguous wiki links and download its original Markdown

#### Scenario: Refresh safely
- **WHEN** the database advances to a new committed revision
- **THEN** a refresh replaces the snapshot atomically and removed notes are no longer retrievable

#### Scenario: Run without a vault
- **WHEN** the personal reader is installed or restarted
- **THEN** it consumes only the personal worker's view without a Git checkout, timer or refresh service
- **AND** a failed export leaves the previous complete view available
