# Design

## Context

The compatibility checker and Git history reader share a Markdown parser. A vault can have a valid current snapshot while an older revision prevents replay. Generating a header on disk would change Git blobs, citation offsets and the evidence behind historical reads.

## Goals / Non-Goals

**Goals**

Read headerless revisions through the same parser. Preserve the exact bytes at export and the original text at read time. Distinguish absent YAML from a broken declaration.

**Non-Goals**

No metadata backfill, API additions, grant changes, publication changes or changes to host-specific gates. No automatic import or migration of a personal repository.

## Decisions

Treat a standalone opening delimiter on the first line, after an optional BOM, as a declaration. Preserve the existing strict YAML validation for declared headers. Check for a NUL independently. For the absent case, start the body at offset zero, supply empty properties and reuse existing title and scope defaults. Preserve all characters and let the Markdown parser handle headings and links. A later horizontal rule stays in the body. A first-line horizontal rule matching the opener remains reserved for frontmatter to avoid hiding broken metadata.

The snapshot checker and replay path must agree. Keep existing identity, retrieval and export code unless a failing synthetic check proves a gap. A title inferred from a heading could change with every edit. The filename fallback follows the current treatment of a valid mapping with no title.

## Risks / Trade-offs

Older releases cannot rebuild these histories. Test in a disposable vault and retain the original repository and last compatible index. If a rollback is needed, isolate the candidate and restore that index against its matching source revision. Never strip invalid metadata, insert YAML into the original, or silently skip a revision.
