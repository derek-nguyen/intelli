# Spec Delta

## ADDED Requirements

### Requirement: Edit a saved paragraph

The signed-in owner SHALL be able to correct one uniquely identifiable body paragraph in a current personal note using the keyboard or touch. The editor SHALL support plain text, bold, italic, undo and cancellation. Content outside the selected paragraph MUST remain byte-for-byte unchanged.

#### Scenario: Correct a note from search

- **WHEN** the owner opens a search result, changes "review Tuesday" to "review Friday", makes "Friday" bold and saves
- **THEN** after verification the same note UUID opens with the correction and its Markdown download includes the formatting
- **AND** search context, frontmatter, adjacent wiki links, diagram fences, line endings, attachments and prior revisions are preserved

#### Scenario: Leave a draft without saving

- **WHEN** the owner applies italic, undoes it and cancels the draft on a phone or desktop
- **THEN** focus returns to the note and no revision is created
- **AND** submitting unchanged text creates no revision

#### Scenario: Avoid a destructive conversion

- **WHEN** the selected span is ambiguous, unsupported or exceeds the existing amendment limits
- **THEN** the owner can still read the original and sees why the edit cannot be saved

### Requirement: Separate owner amendments

Intelli SHALL accept body amendments only through a separate same-origin owner action with an active session. The reader API MUST remain read-only. The action MUST neither expose agent credentials nor expand MCP grants. Personal drafts SHALL remain in memory only while access is valid.

#### Scenario: Reject invalid authority

- **WHEN** a request originates on another site, supplies only an agent token, lacks an active owner session or targets the reader API
- **THEN** it cannot amend the note or retrieve a private amendment receipt
- **AND** when the app detects access loss it clears protected content and drafts

### Requirement: Verify a targeted save

Each amendment SHALL bind the note UUID, expected version, revision and unique original passage to a retry-safe request. Intelli SHALL verify publication and the resulting revision before reporting success.

#### Scenario: A newer revision wins

- **WHEN** an assistant publishes another revision after the owner starts editing but before the amendment commits
- **THEN** the newer revision stays current and the owner sees the conflict
- **AND** the authorized owner can recover the draft without overwriting the newer text

#### Scenario: A response is interrupted

- **WHEN** the owner loses the first response and retries the identical request
- **THEN** the same request produces at most one new revision
- **AND** pending or uncertain results remain distinct from a verified save
