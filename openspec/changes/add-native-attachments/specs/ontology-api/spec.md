# Spec Delta

## ADDED Requirements

### Requirement: Native MCP attachment access

Native MCP SHALL let personal readers discover and retrieve attachments by note and file UUID and let authorized personal editors attach and remove files. All actions MUST check current grants and parent membership. Text-only note workflows MUST remain compatible.

#### Scenario: Cross-session evidence

- **WHEN** an editor captures a note, attaches a file larger than a single MCP message and closes the session
- **THEN** a fresh authorized reader can list its metadata, retrieve bounded parts and reconstruct the exact file by digest
- **AND** the owner sees the same attachment in the note and ordinary text searches contain no file payloads

#### Scenario: Enforce grants at each step

- **WHEN** a read-only agent asks to change files or a token is revoked during upload
- **THEN** unauthorized mutations are unavailable through discovery and execution, and an unfinished upload cannot publish
- **AND** a revoked token, browser cookie or synthetic grant cannot read personal files through MCP

#### Scenario: Reject invalid references

- **WHEN** a caller supplies an attachment under another parent, a removed ID or a stale collection
- **THEN** retrieval fails without exposing file information

### Requirement: Atomic attachment transfers

Attachment transfers SHALL enforce size, integrity, ownership, idempotency and concurrency checks before exposing a complete file.

#### Scenario: Retry interrupted work

- **WHEN** a permitted client repeats an identical part or completed request under its original identifier
- **THEN** the client can continue or recover the result without duplicate files or duplicate removals
- **AND** conflicting reuse or another principal's attempt to resume is refused

#### Scenario: Reject incomplete or stale changes

- **WHEN** a transfer has a gap, wrong digest, invalid length, exceeds a limit or conflicts with a newer attachment change
- **THEN** it cannot modify the current file set and abandoned data expires

#### Scenario: Remove evidence through MCP

- **WHEN** an editor removes a current attachment by ID and expected set version
- **THEN** neither the owner nor a later reader can fetch it and the parent Markdown remains unchanged

### Requirement: Agent-side note attachment transfers

Intelli SHALL expose `list_note_attachments`, `read_note_attachment`, `upload_note_attachment` and `remove_note_attachment` according to the token's grants. The local helper SHALL complete an upload or download with one command through native MCP. It MUST keep local paths and credentials out of tool arguments and binary payloads out of its output.

#### Scenario: Recover a lost upload response

- **WHEN** a transient failure interrupts an upload response
- **THEN** the helper retries the identical part with the original request ID and set version within a bounded retry budget
- **AND** it reports success only after confirming the published ID, size and digest in a new listing
- **AND** a version conflict or denial stops the operation

#### Scenario: Retrieve to a local destination

- **WHEN** a reader requests a note attachment by both UUIDs and supplies a destination
- **THEN** the helper validates offsets, size and SHA-256 before publishing the downloaded file
- **AND** corrupt or incomplete data leaves no destination and an existing file is never replaced
