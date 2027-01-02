# Tasks

## 1. Storage and authority

- [x] 1.1 Add the personal database schema, bounded staging, immutable files and versioned note associations. Exercise repeated initialization on populated and empty databases and verify unchanged reader privileges.
- [x] 1.2 Implement shared attachment operations with validation, authorization, expiry, atomic publication and removal. Test conflicting edits, identical retries, integrity failures, size limits, duplicate names, invalid parents and lost access against isolated PostgreSQL.

## 2. Browser and MCP

- [x] 2.1 Add native MCP discovery and bounded transfer tools. Verify cross-session byte equality, interrupted transfers, grant revocation before publication, read-only denial and unchanged text operations.
- [x] 2.2 Add authenticated owner endpoints for listing, uploading, removing, previewing and downloading. Exercise origin and session checks, stale state, hostile content and cache headers.
- [x] 2.3 Integrate the attachment controls and previews with the reader, Storybook and offline guide. Check phone and desktop keyboard workflows, errors, confirmation, search retention and switching notes without leaking previews.

- [x] 2.4 Name the MCP tools for note attachments and provide one local command per transfer. Test discovery, retries, version conflicts, integrity and safe output across sessions.

## 3. Portability and recovery

- [x] 3.1 Add a consistent ZIP download with exact Markdown, files and manifest. Unpack offline, compare bytes and paths for duplicate names and verify failure on missing or corrupt content.
- [x] 3.2 Rehearse isolated backup and restore after removing the synthetic source. Compare note identity, attachment checksums and access from both browser and native MCP after restart.
- [x] 3.3 Update architecture, workflow, recovery instructions and roadmap. Run strict OpenSpec validation, typecheck, build, browser, personal database, Compose and self-host tests. Record scenario evidence and outstanding gaps.

## Verification evidence

| Behavior | Check | Observed result |
| --- | --- | --- |
| Initialization and permissions | `node tests/attachments.ts` and `node tests/personal.ts` | An empty database initialized twice kept its original note. Existing reader and append roles could not read binary data. Text writes, history and exact downloads still worked. |
| Local agent helper | `node --test tests/note-file.ts` and `node tests/self-host.ts` | A writer sent 1 MiB plus one byte. Replaying the request returned the same ID and a fresh reader downloaded identical bytes. A read token could not upload. Simulated lost replies, retry exhaustion, conflict, corrupt bytes and an existing destination behaved as specified. |
| Atomic transfers | `node tests/attachments.ts` | The database rejected missing parts, a bad digest, an oversized declaration, a stale version, expired parts, a different principal, a conflicting request and a revoked grant. Concurrent additions with one set version produced one winner. Removal preserved the other file with the same name. |
| Native MCP and browser | `node tests/self-host.ts` | A three-part file survived a subsequent text edit. A read token retrieved it in a fresh session and could not upload. The owner uploaded an image and PDF. The reader displayed the image, opened a PDF frame and served the exact PDF. An SVG had no preview. The test refused cross-origin mutations and separate credentials at the wrong interface. |
| Usability | `node tests/self-host.ts`, `node tests/library.ts --browser` and `npm run test:browser` | Keyboard controls at 320 and 1280 pixels, empty-file validation, retry after a lost response, confirmation, search retention and switching to a note without attachments passed in Chromium. Legacy reader checks covered five viewport widths. |
| Portability | `node tests/attachments.ts` and `node tests/self-host.ts` | Unpacked archives matched the original note and file bytes, including duplicate names. Missing or corrupt bytes prevented a complete export. |
| Recovery | `node tests/self-host.ts` | Replaced the app alone, then restored an encrypted round trip of the synthetic personal database into an empty database. The owner and a new authorized MCP session retrieved the same IDs and bytes for the screenshot, PDF and binary fixture without access to external storage. |

The checks use synthetic data. They do not exercise production, a physical phone or every platform's PDF renderer. Restoration tests cover the personal database within a disposable installation, not a disaster recovery exercise for the entire host.
