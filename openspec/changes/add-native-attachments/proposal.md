# Proposal

## Why

A study can lose its annotated screenshots when a linked repository disappears. A self-hosted Knowledge Base should preserve the evidence alongside the author's analysis.

## What Changes

- Extend Knowledge Base (primary commit type `feat`) so owners and authorized MCP agents can attach, inspect, retrieve and remove files on a saved personal note.
- Let an agent transfer a local file in one command, keeping encoding and verification outside the conversation.
- Show images and PDFs in the note where supported. Preserve original bytes for every download, including other file types.
- Offer a portable note bundle alongside the existing Markdown download. Restore files and their note associations from an Intelli backup without contacting a source host.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `private-library` covers owner actions, safe viewing, export and recovery.
- `ontology-api` covers native MCP transfer, permissions and retries across sessions.

## Impact

The self-hosted app gains owner-only attachment operations separate from the read-only library API. Native MCP clients use the existing personal read and edit grants. PostgreSQL stores file data and associations, increasing storage and backup sizes. No extra storage service is required.

Existing Markdown, links, note IDs, clients and synthetic workflows remain compatible. Automatic link imports, OCR, public sharing and a general browser text editor are outside this change.
