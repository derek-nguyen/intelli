# Spec Delta

## ADDED Requirements

### Requirement: Owner attachment management

The authenticated owner SHALL be able to attach and remove files on a current personal note through separate owner actions. The reader API and Markdown downloads SHALL remain read-only. Attachment changes MUST preserve note identity, text and history.

#### Scenario: Capture evidence and reopen it

- **WHEN** an owner attaches an annotated image and a PDF, removes the original source and reopens the note after a text edit
- **THEN** the note shows both files with names and sizes and the owner can view and download the original bytes without the source

#### Scenario: Remove one of two similar files

- **WHEN** two files have the same name and the owner confirms removal of one by ID
- **THEN** only that attachment disappears, its previous download no longer works and the other file is intact

#### Scenario: Reject stale or unauthorized actions

- **WHEN** a caller lacks a valid owner session, submits a cross-origin mutation, references a different parent or uses a stale set version
- **THEN** no mutation occurs and no unauthorized metadata or bytes are returned

#### Scenario: Handle a failed upload

- **WHEN** the file exceeds the displayed limit or a transfer is interrupted
- **THEN** no partial file appears, and the owner can recover from the error without losing the note or search context

### Requirement: Private attachment presentation

The owner SHALL be able to inspect attachments on phone and desktop with keyboard-accessible controls. Previews MUST prevent untrusted code running in the app origin. Attachment responses MUST disable caching.

#### Scenario: View a study

- **WHEN** an owner opens a supported image or PDF preview
- **THEN** the owner can inspect the evidence, return to the note and download the file even if inline viewing is unavailable

#### Scenario: Unsafe content or lost access

- **WHEN** a file contains active HTML or SVG
- **THEN** it is offered only as a download and its name displays as text
- **WHEN** the collection becomes stale or the session is denied on refresh
- **THEN** previews are cleared and retrieval fails closed

### Requirement: Portable and recoverable attachments

An owner SHALL be able to export one complete current note with all its attachments. An isolated backup restore SHALL recover the same note and file identities, associations and bytes.

#### Scenario: Open an export offline

- **WHEN** the owner exports a note with two identically named attachments and disconnects all outside services
- **THEN** the package contains the exact Markdown, both distinct files and a manifest with their IDs, original names, safe relative paths and matching checksums
- **AND** no unrelated notes or files are included and the existing Markdown-only download is unchanged

#### Scenario: Incomplete data

- **WHEN** a required attachment is missing or corrupt
- **THEN** Intelli refuses to report a successful complete export

#### Scenario: Restore independently

- **WHEN** an operator restores an encrypted backup into an isolated installation without access to the source host
- **THEN** the owner and an authorized agent can retrieve the same files by the original IDs and verify every byte
