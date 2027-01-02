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

- **WHEN** the owner cancels a multi-section draft or undoes every change and saves
- **THEN** no revision is created and the current note and search context remain available
- **AND** leaving with an unsaved draft gives the owner a chance to keep editing or discard it

### Requirement: Separate owner saves

Intelli SHALL accept browser edits only through a separate same-origin owner action with an active session. The reader API MUST remain read-only. The action MUST neither expose agent credentials nor expand MCP grants. Personal drafts SHALL remain in memory only while access is valid.

#### Scenario: Reject invalid authority

- **WHEN** a request originates on another site, supplies only an agent token, lacks an active owner session or targets the reader API
- **THEN** it cannot amend the note or retrieve a private save receipt
- **AND** when the app detects access loss it clears protected content and drafts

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
