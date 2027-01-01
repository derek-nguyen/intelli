## ADDED Requirements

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
- **THEN** validation stops before writing migration changes or publishing a replacement snapshot

#### Scenario: Remove or replace evidence
- **WHEN** a note leaves the approved snapshot or another note with a different UUID takes its path
- **THEN** the old UUID and saved preferences cannot retrieve the replacement
