# Design

## Context

The private reader indexes committed Markdown via a read-only socket. The self-hosted app authenticates owner sessions separately from native MCP tokens. The worker owns the personal schema, and the MCP JSON parser rejects requests above 32 KiB. See [the proposal](proposal.md) for motivation.

## Goals / Non-Goals

Keep a note's evidence readable after its original host disappears. Preserve the Markdown download, note revision semantics and read-only reader. A file records a captured snapshot. It does not track changes to a remote URL or imply that a historical text revision contains today's attachments.

## Decisions

1. **Own bytes in PostgreSQL.** Use the existing personal database and backup boundary. A separate blob store would require coordinated restores and another deployment dependency. Keep binary data out of note bodies, search indexes and ordinary MCP results. Each immutable file has its own UUID, parent note UUID, name, validated media type, byte length, SHA-256 digest and creation time. Never resolve by filename. Two studies may both contain `hero.png` without sharing authority.
2. **Manage a current set per note.** Use a set version for concurrent attachment changes and bind writes to a current note. Addition and confirmed removal are separate atomic operations. An exact retry by the same principal returns the original result. Conflicting reuse fails. A text rename or edit preserves files. Removal cuts off current access, including old download links. Retain minimal operation metadata for retries. A previous backup may still contain removed files.
3. **Separate owner actions from reader reads.** Route file actions through the authenticated host outside the read-only reader routes. Require same-origin requests for mutations. Give the app narrowly scoped database operations and keep schema ownership with the worker. Recheck current note membership, collection freshness and authority on access. Scope staging to the principal and note. Check grants again at publication and serialize with revocation.
4. **Keep transfer bounded.** Use typed native MCP list, read and mutation operations. Transfer at most 16 KiB of decoded data per MCP chunk within the existing JSON ceiling. Check offsets, declared length and digest before publication. Exact chunk retries are safe. Bound staged bytes per principal and expire abandoned data. Start with 25 MiB per file and 100 MiB per note, with clear validation before upload and enforcement at commit. Revisit these limits if representative PDFs do not fit. The agent-side helper pins the set version and request ID across retries, verifies the published metadata and checks downloaded bytes before creating a new destination. Only the client sees local paths. Browser uploads can send bounded binary data without MCP encoding.
5. **Present evidence in the note preview.** Place an Attachments section alongside the Markdown download with a labeled picker, progress, retry, explicit removal confirmation and filename-specific controls. Preserve keyboard focus and search context. Load previews on demand. Permit recognized raster images and isolated PDF viewing with a download fallback. Treat other formats, including SVG and HTML, as downloads. Disable caching and sniffing, never interpolate names into markup or storage paths, and clear stale previews on note switch or refusal.
6. **Provide portable evidence.** Offer a ZIP for one consistent snapshot containing unchanged Markdown, a manifest mapping identities, filenames and checksums to unique relative paths, and the files. Use generated paths to avoid collisions and traversal. Fail on missing or corrupt data. Unlike Markdown alone, this package is usable offline. Full recovery uses the existing encrypted backup and isolated restore procedure.

## Risks / Trade-offs

- Large uploads increase database and backup size → enforce quotas, bound memory during transfer and measure restore time with representative files.
- MCP encoding adds round trips → support resumable offsets and explicit progress. Do not raise the global JSON limit.
- A copy may diverge from the original → show capture time and preserve the original bytes. A newer copy gets a new ID.
- An active document could execute in the owner origin → isolate previews, disable external loads and provide download-only handling on unsafe or unsupported clients.

## Migration Plan

Apply additive, repeatable schema changes during worker initialization on fresh and existing installations. Existing notes start with an empty file set. Verify with a disposable collection before rollout. Before rollback, stop writes and back up all volumes together. Restore compatible app and worker versions while preserving the added tables. Recover the backup in isolation and compare UUIDs, digests and access controls before reopening access.
