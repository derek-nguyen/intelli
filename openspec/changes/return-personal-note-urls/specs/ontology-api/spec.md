## ADDED Requirements

### Requirement: Personal reader links in Horizon
Horizon SHALL provide absolute HTTPS links to the current personal note in the owner reader using the configured private host, reader port and permanent UUID. A link MUST convey no credentials or additional access. Existing response fields SHALL remain intact.

#### Scenario: Read an authorized personal note
- **WHEN** a personal `get_note` succeeds
- **THEN** `url` opens the current note by UUID, including when the requested view concerns an earlier revision
- **AND** the original source remains separate

#### Scenario: Verify a save or retry
- **WHEN** `get_note_change` or an exact `save_notes` retry returns a verified personal save
- **THEN** `notes` pairs each saved UUID with its `url` in receipt order
- **AND** a single saved note also has a top-level `url`, while a batch has no single destination

#### Scenario: No verified personal target
- **WHEN** a save is queued or unsuccessful, access is denied, or a studio tool runs
- **THEN** no personal reader link is supplied
