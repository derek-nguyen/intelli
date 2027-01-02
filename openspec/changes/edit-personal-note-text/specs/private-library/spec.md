# Spec Delta

## ADDED Requirements

### Requirement: Edit the entire note body

The signed-in owner SHALL be able to edit the entire current note body in a single continuous draft with a keyboard or touch. They MUST be able to place the caret anywhere in text, select across blocks, insert, delete and reorder paragraphs, and format headings, bulleted and numbered lists, links, bold and italic. The editor SHALL support document-wide undo, redo, Save and Cancel.

#### Scenario: Reorganize a note opened from search

- **WHEN** the owner edits the opening heading, selects text across two paragraphs, moves the conclusion above a list and adds a final paragraph
- **THEN** all changes coexist in one draft without an intermediate save or separate editing step per block
- **AND** the owner can undo and redo changes across sections without losing the draft or search context

#### Scenario: Format text on a phone or desktop

- **WHEN** the owner creates a heading, bulleted list, numbered list and link, applies bold and italic, then saves
- **THEN** reopening the note and downloading its Markdown both preserve the chosen structure, formatting and link destination
- **AND** keyboard and touch users can reach the controls, return to the selection and read save feedback at a width of 320 CSS pixels

#### Scenario: Work with repeated text and unfamiliar Markdown

- **WHEN** the owner changes the second of two identical paragraphs and edits text on both sides of a diagram fence
- **THEN** only the intended occurrence changes and the untouched fence retains its exact Markdown
- **AND** markup without a visual editor remains editable as inert Markdown in the same draft, without executing embedded instructions or fetching remote content

#### Scenario: Discard or undo all changes

- **WHEN** the owner cancels an unsubmitted multi-section draft or undoes every change and saves
- **THEN** no revision is created and the current note and search context remain available
- **AND** leaving with an unsaved draft gives the owner a chance to keep editing or discard it

### Requirement: Separate owner saves

Intelli SHALL accept browser edits only through a separate same-origin owner action with an active session. The reader API MUST remain read-only. The action MUST neither expose agent credentials nor expand MCP grants. The browser SHALL keep drafts in memory only and clear them on access loss. The worker MUST verify the original session’s save permission inside the write transaction immediately before commit.

#### Scenario: Reject invalid authority

- **WHEN** a request originates on another site, supplies only an agent token, lacks an active owner session or targets the reader API
- **THEN** it cannot amend the note or retrieve a private save receipt
- **AND** when the app detects access loss it clears protected content and drafts

#### Scenario: Access ends while a save waits

- **WHEN** the submitting session expires or is revoked before the worker’s final authorization check, even if the owner signs in again
- **THEN** the worker refuses the request without changing the note, links or history
- **AND** an inactive session cannot read its receipt

#### Scenario: Logout races with commit

- **WHEN** logout and a pending save compete for the same session permission
- **THEN** a revocation that wins prevents publication and a save authorized and committed first survives logout exactly once
- **AND** missing or unverifiable authority never permits publication

### Requirement: Use the selected note’s revision

Opening an editor SHALL return the note UUID, version, revision and exact body from one verified snapshot. Save MUST compare the submitted base with the same note at submission and again in the write transaction.

#### Scenario: Another note changes

- **WHEN** the owner opens note A, an assistant saves note B and the owner saves a change to A
- **THEN** A advances one version without a conflict and B retains the assistant’s change

#### Scenario: Reject a mismatched note base

- **WHEN** the submitted version or revision differs from the current note at submission or at commit
- **THEN** the save conflicts and the note stays unchanged even if the other value matches

### Requirement: Bound owner saves by encoded body size

The owner action SHALL support valid Markdown bodies up to and including 1,048,576 UTF-8 bytes (1 MiB), excluding frontmatter and transport headers. The editor, host and worker MUST enforce the same limit. Existing reader and agent limits SHALL remain unchanged.

#### Scenario: Save at the limit

- **WHEN** a valid body with multibyte text and line breaks occupies exactly 1,048,576 UTF-8 bytes and the note also has frontmatter
- **THEN** the owner can save the complete body in one revision and download it byte for byte with its original frontmatter

#### Scenario: Exceed the limit by one byte

- **WHEN** a draft reaches 1,048,577 UTF-8 bytes
- **THEN** the editor explains the limit and preserves the whole authorized draft for correction
- **AND** a direct oversized request receives HTTP 413 without entering the queue, even when streamed without a declared length
- **AND** the worker refuses an oversized queued payload without committing any changes

### Requirement: Save the document as one verified revision

Each Save SHALL bind all draft changes to the same note UUID, base version and revision in one retry-safe operation. A successful changed draft MUST produce exactly one new revision. Intelli SHALL verify the committed content before reporting success. No partial edit may become current.

#### Scenario: Save changes far apart in a long note

- **WHEN** the owner edits the first and last sections of a supported note with more than 24,000 characters between them and saves once
- **THEN** both edits appear together in the next revision of the same note
- **AND** untouched Markdown bytes, line endings, frontmatter, wiki links, attachments and earlier revisions are preserved

#### Scenario: A newer revision wins

- **WHEN** an assistant publishes another revision after the owner starts editing but before the save commits
- **THEN** the newer revision stays current and the owner sees the conflict
- **AND** the authorized owner can recover the complete draft and compare it with the newer note before resubmitting

#### Scenario: An interrupted response or rejected save

- **WHEN** the owner retries an identical request after a lost response
- **THEN** the original receipt remains authoritative and the retry creates no duplicate revision
- **AND** pending or uncertain results remain distinct from a verified save
- **WHEN** validation rejects a draft
- **THEN** the saved note stays intact and the authorized owner can correct the draft without losing any section

### Requirement: Preserve work during a pending save

Save SHALL freeze one snapshot and allow continued editing. Until its outcome is known the editor MUST prevent a second submission and retry only the identical snapshot. Only a verified match between the submitted and committed content may advance the saved base. The editor SHALL announce whether the live draft still has unsaved changes.

#### Scenario: Keep typing after Save

- **WHEN** the owner submits draft A, types B while waiting and verification of A succeeds
- **THEN** the saved note contains A and the editor retains B, its selection, undo history and unsaved navigation warning
- **AND** the next Save submits the current draft against A’s verified version and revision with a fresh retry ID
- **AND** a late duplicate receipt for A cannot reset the newer draft or mark it saved

#### Scenario: Resolve an uncertain save after more typing

- **WHEN** the response for A is lost and the owner edits further before retrying
- **THEN** the retry uses A’s original bytes, base and ID and a changed payload with that ID is rejected
- **AND** rejection or conflict preserves all later authorized edits without advancing the saved base

#### Scenario: Undo later typing while waiting

- **WHEN** the owner undoes later edits back to the submitted bytes before verification succeeds
- **THEN** the editor marks the draft clean and removes the unsaved navigation warning
