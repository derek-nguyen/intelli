## Context

The local briefing is a generated file. The local reviewer and Knowledge Base require separate sessions. SEC research supports both embedded and standalone layouts.

## Goals / Non-Goals

A clear action, supporting evidence and a calm scan path across screen sizes. Keep real controls and existing entry points. Cross-account search, new private data access and new integrations are out of scope.

## Decisions

- Reuse the briefing’s current-source checks before exposing detail. Keep the first priority in the ranked list and visually distinguish follow-up rows. Use native dismissal and restore focus to the opener.
- Use local calendar dates and a Monday through Sunday interval. Include only supplied events. Keep the Home list limited to remaining events today.
- Share Neutral tokens. Keep the filing fragment scoped and preserve dark preference. Use charcoal links with visible affordances, gray selection and a blue primary action. Keep warning, selection, focus and disabled states distinguishable.
- Keep sample notes in the offline fixture. No link may claim to open a private note or imply a write. Rebuild the checked-in pages with the standard builder.

## Risks / Trade-offs

Sample context can look live. Keep the sample label and source dates visible. Less color can make selection ambiguous. Verify text, outlines, focus, contrast and status indicators at phone and desktop sizes. Revert the frontend change and its generated output together if needed.
