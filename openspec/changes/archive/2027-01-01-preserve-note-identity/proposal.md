# Proposal

## Why

The private reader currently loses favorites and recent history after a move. An edit also invalidates a saved preview URL. The owner needs to reopen the same evidence after reorganizing the library.

## What Changes

- Add permanent UUIDs to committed note metadata and resolve them to the current approved version. Keep exact version downloads.
- Provide a separate dry-run and explicit backfill for existing notes with continuity for browser preferences.
- Reject conflicting identities before replacing the last working snapshot.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `private-library` gains durable note references.

## Impact

This feature (`feat`) affects the projector, reader API, browser links and deployment bundle. Only the offline operator can write to a separate source checkout. Legacy notes remain readable. Existing access rules, the studio, the publisher and literal Markdown links stay unchanged.
