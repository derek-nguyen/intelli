# Design

## Context

A path can refer to different evidence over time. A content hash changes with edits and identical copies can be distinct notes.

## Goals / Non-Goals

Keep a single current approved note per UUID. Preserve revision-specific reads and downloads. Leave source edits outside the service, with no automatic link rewrites or changes to studio identity.

## Decisions

Use a top-level front matter UUID. Project each approved committed note once, validate uniqueness and expose its UUID for navigation alongside the path and blob digest. Always recheck owner access. Removing a note removes it from both indexes.

The offline backfill records the original opaque browser key for each newly assigned UUID in a committed compatibility file. Keeping this binding outside browser storage lets a previously offline device resume after moves, even after a fresh projection. Never give a reused path a reserved key. Unidentified notes remain path-based until migrated.

A private policy can designate immutable sources by unique blob and generated publications by fixed path. Their UUIDs live in the same registry so the backfill preserves the protected bytes. Changing a frozen blob or moving a generated publication requires transferring its ID explicitly. Revisit these bindings if those sources become editable.

## Risks / Trade-offs

A copied UUID blocks refresh until the operator fixes the copy. A changed or removed UUID loses continuity. No reliable match exists for a move before assignment. Review the dry run in a clean checkout and commit the mapping with the notes. Keep the last working projection on validation failure and correct the source in Git.
