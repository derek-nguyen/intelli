## Context

Workspace and Goals share a header with a local reviewer that has no Settings tab.

## Goals / Non-Goals

Keep one sign-out control in owner Settings. Preserve local reviewer token management and in-context review recovery.

## Decisions

Use the existing hosted mode to render the header controls only in the local studio. Keep the Settings logout handler as the sole owner sign-out path.

## Risks / Trade-offs

Signing out from another tab requires a trip to Settings. Every owner tab already links there. Browser refresh may discard drafts, so retain Refresh request for conflicting reviews.
