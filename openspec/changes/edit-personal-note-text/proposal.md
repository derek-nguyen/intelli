# Proposal

## Why

An owner can find a saved note in the self-hosted Knowledge Base but needs another client to correct a sentence. A small correction should keep the note's identity, links and history.

## What Changes

- Let the signed-in owner edit one supported paragraph at a time in Tiptap, apply bold or italic, undo, cancel and save in place.
- Add a same-origin owner action for a targeted body amendment. Keep the private reader read-only and agent permissions separate.
- Show when a save is pending, conflicting or verified. Keep the draft available for recovery while the owner remains authorized.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `private-library` gains an authenticated owner editing workflow alongside the existing read-only API.

## Impact

The implementation is a `feat` for the self-hosted app and worker. It uses current personal notes, revision records and attachment associations. No migration, new dependency or MCP contract change is required. The offline sample and studio retain their current access rules.

[Diagrams and restoration](../add-tiptap-note-editor/specs/knowledge-base/spec.md) will use the same amendment checks in separate changes. This proposal excludes those controls, bulk replacement, metadata editing and collaborative editing.
