# Design

## Context

The same owner can see two unrelated collections. An earlier synthetic grant is insufficient authority to read the personal repository. The question is whether a new session can recover exactly what the previous session saved.

## Goals / Non-Goals

Preserve file fidelity, permanent identities and the existing web navigation. Keep the remote caller unable to write tables other than the request queue. No public listener or write endpoint in the browser reader.

## Decisions

Use Intelli's existing revision, link, request and receipt tables in an isolated database. Import only approved current notes with their actual UUIDs. Record the starting revision and preserve history from import forward. Reuse the existing scoped query and tool contracts. Keep an independent operator responsible for applying authorized changes and publishing derived files. Check durable receipt state before reporting success.

## Risks / Trade-offs

A projection can lag database reads. Replace only complete snapshots, report the visible revision and retry publication. Protect the separate export directory and never use it to overwrite the original vault. Keep the synthetic route available until the owner explicitly selects the personal connection.

## Owner decisions

The starting point is one approved reader snapshot. Intelli owns subsequent changes. No Git import process, Git synchronization, external repository write or required Git backup is part of the personal service. The source revision is historical provenance only. Intelli maintains revision history from import forward and exports to a separate private Markdown directory.

The owner permits direct captures and version-checked body edits. Personal calls use a separately selected schema and explicitly request direct writes. A held request cannot be promoted by switching collections. Normal studio review and version-pinned evidence rules remain in effect. The separate Horizon gateway must select this schema only after live capability discovery.
