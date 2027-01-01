# Design

## Context

The paired owner reader is a separate read-only process. Home and review are also portable files. The embedded filing widget and isolated reviewer have their own entry points.

## Goals / Non-Goals

Keep the existing URLs, storage and access boundaries. Do not import notes into the sample, create a second editor or change the ontology.

## Decisions

Use shared section links above local navigation. Reuse the dated review snapshots for Goals. Derive facets and update times from the approved Git projection. Rank literal terms with deterministic tie breaking before the existing 25-item window. Keep the list mounted under a responsive preview. Store only opaque favorite keys durably. Keep resume information in the tab. Resolve those keys against current authorized results.

## Risks / Trade-offs

Path-based favorites survive content edits but cannot follow moves. The content-specific note links still expire after edits. Disabled browser storage limits continuity. Keep metadata optional during projection upgrades. A denied request must clear the display even when another request finishes late.
