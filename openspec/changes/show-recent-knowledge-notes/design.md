# Design

## Context

The private route renders a token entry screen or the signed-in Knowledge component. Currently the form only calls the client on submit and there is no list until a search finishes. The editor uses all scopes for explicit searches. The server requires a query, loads current notes and retrieves passage vectors for hybrid search. A blank search is both invalid and a poor way to decide what was recently changed.

## Goals / Non-Goals

Make a note discoverable on the first visit and keep typing responsive even on a slow connection. Reuse current revision metadata and the existing search, including its freshness and branch health. Keep the diagram editor, evidence picker, history, capture, revision and publication flows unchanged. Do not add a browsing log, a second index, a model call for autocomplete or a new service.

## Decisions

### One list for every authorized device

Use the existing current revision join in `server/vault.ts`. Project only the note ID, stored title, path and recorded time from current rows after owner and collection scoping. Apply the compiled housekeeping exclusion before ordering by recorded time descending and ID ascending and limiting to 20. Keep the filter null-safe so unmarked notes remain visible. Git commit time describes the last recorded change, including moves. Reading, refreshing the index and searching leave that time alone. Display a local time or date and expose the full timestamp accessibly.

Use a separate strict, no-argument metadata read in `server/knowledge.ts`, exposed by `server/main.ts` and the existing MCP registry. Keep the read in the same snapshot transaction, before full document and vector loading, and retain the final principal and grant check. Return no rows for a stale snapshot. Treat an unavailable index separately from an empty one. Keep the existing no-store response policy. The exact note read remains authoritative if a listed note was moved or removed.

### Search one field in two stages

Filter the current in-memory recent list by case-insensitive title or path substring using literal user input. These rows are suggestions from a list the reader already sees. Full search continues to run semantic and escaped regex retrieval together over all scopes. Preserve server order, first occurrence per ID and existing incomplete-result warnings. Never combine local and server scores.

Keep the input controlled and independent of note loading, saving and evidence lookup. For nonblank text, start one 300 ms timer after composition ends. Search or Enter flushes it and reuses an identical pending request. Clear, leave, unmount, lock, or change the query to invalidate obsolete work. Cancel outstanding requests where possible and check session and request identity before accepting any response, including errors. Authorization failures in the active session still lock it. Keep input focus stable and announce the settled result count once. If keyboard focus moves onto a suggestion, preserve focus by ID when replacing it or return focus to the field if it disappears.

Remember the originating row, draft-safe back action, query and scroll position only for the current view. Revalidate when returning after a verified change. Keep the locked draft recovery path separate from disposable search state. Never log partial queries or store them in persistent browser state.

### One reading column

Retain the Neutral workspace header and Sign out. Follow the page heading with a visible Find notes label, an input with a trailing clear action and Search. Use one list area for Recent notes, Recent matches and Search results. A recently changed note can move up after verified publication. The separate History panel stays in the reader.

On phones use 16 px gutters and section gaps, a 22 px page heading, a 16 px input and at least 44 px targets. Stack Search only when necessary. Show a 15 px section heading on the shared muted surface. Give rows 12 px vertical padding, a 14 px title and a 13 px wrapping path and time. Leave room for the keyboard and avoid autofocus. On desktop use the existing workspace rail and a reading column up to 720 px wide with a 24 px title and 24 px group gaps. Align times on the trailing edge where space permits. Use shared focus rings, dividers and neutral surfaces.

### Component research

The Product Designer inspected four Mobbin references. The observations below describe static screens. Timing, keyboard behavior, authorization and recovery are proposed Intelli decisions. Buffer illustrates the placement of recovery actions only.

| Component | Observed reference | Intelli decision and tradeoff | Phone and desktop check |
| --- | --- | --- | --- |
| Recent notes | [Raycast iOS](https://mobbin.com/screens/11ad91dd-4adc-4f56-905a-4e4b3bcab2d0?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — Yesterday and This Week are quieter, left-aligned headings above groups of note titles. | Use one quiet heading below search. A flat list saves space at the cost of date groups. | Check the heading is easy to find on phone and desktop. |
| List | [Raycast iOS](https://mobbin.com/screens/11ad91dd-4adc-4f56-905a-4e4b3bcab2d0?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — Several compact note rows share a common left edge and uninterrupted background. Each title sits above a smaller information line. | Use full-width native buttons in a semantic list. Keep the same left edge at the cost of thumbnail previews. | Open the first and last of 20 rows by touch and keyboard. |
| Identity | [Raycast iOS](https://mobbin.com/screens/11ad91dd-4adc-4f56-905a-4e4b3bcab2d0?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — Repeated titles appear above subdued lines containing an edited age, a separator and character count. Several long titles end in ellipses. | Show the full path and recorded change time. Allow extra lines for long names. | Distinguish Drafts/Plan and Archive/Plan at 320 px and at desktop zoom. |
| Open | [Dovetail web](https://mobbin.com/screens/d79a343f-5038-41ab-8304-1252a30f02f5?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — A highlighted item in a vertical results list corresponds to a named item in the adjacent detail area. | Use the entire row to open one current note. A single column keeps reading space but hides the list. | Tap the path or press Enter on the row and verify the correct ID. |
| Return | [Raycast iOS](https://mobbin.com/screens/11ad91dd-4adc-4f56-905a-4e4b3bcab2d0?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — A back chevron occupies the leading edge of the Notes header, separate from the trailing overflow control. | Use All notes, preserving draft confirmation. Return state lasts for this session only. | Return to a lower row on touch and keyboard, then repeat after its removal. |
| Search field | [Evernote iOS](https://mobbin.com/screens/4d1beb3e-8944-4ad5-9c62-bfdc2c3d3663?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — The entered query remains visible in a compact search field at the top of the screen, above the search feedback. | Keep the existing form, 512-character limit and Search action. Add a visible Find notes label at the cost of one line. | Check the software keyboard and Enter, including input method composition. |
| Clear | [Evernote iOS](https://mobbin.com/screens/4d1beb3e-8944-4ad5-9c62-bfdc2c3d3663?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — A small circular cross is visible inside the populated field at its trailing edge. | Show Clear search inside a populated field. Reserve a generous target at the cost of text width. | Clear a delayed query by touch and keyboard and confirm no late repaint. |
| Recent matches | [Dovetail web](https://mobbin.com/screens/d79a343f-5038-41ab-8304-1252a30f02f5?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — A search field and vertically aligned named items are presented together, with results directly below the field. | Label local matches separately. An extra heading change makes the narrower scope clear. | Type part of a path and confirm local feedback before the server responds. |
| Pending | [Evernote iOS](https://mobbin.com/screens/4d1beb3e-8944-4ad5-9c62-bfdc2c3d3663?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — The populated input is followed by a distinct search heading and a feedback area, separate from the lower empty-state message. | Keep a short Searching all notes… status beside the list. Reserve space to minimize movement. | Delay search with no local match and check the app avoids a false empty state. |
| Search results | [Dovetail web](https://mobbin.com/screens/d79a343f-5038-41ab-8304-1252a30f02f5?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — The search surface contains multiple named result rows, including repeated Untitled entries, beneath a single query field. | Replace local rows in first-ranked order. A suggestion may move or disappear. | Check focus by ID on desktop and stable input on phones. Preserve more-match guidance. |
| Loading and stale | [Dovetail web](https://mobbin.com/screens/d79a343f-5038-41ab-8304-1252a30f02f5?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — A stable search area sits above the content list. The preview does not demonstrate loading or stale-data behavior. | Keep the form. Withhold stale rows and counts even if this leaves less to browse. Show the last check time when known. | Delay or age the snapshot. Check search stays available on both layouts. |
| Empty list | [Evernote iOS](https://mobbin.com/screens/4d1beb3e-8944-4ad5-9c62-bfdc2c3d3663?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — A short bold No notes found message is paired with a smaller explanatory sentence and a separate creation action. | Offer a short explanation without adding a creation action. Search remains available. | Use an empty index and verify that no error or inaccessible action appears. |
| No matches | [Evernote iOS](https://mobbin.com/screens/4d1beb3e-8944-4ad5-9c62-bfdc2c3d3663?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — The screen retains the query above No notes found and suggests trying a different keyword or filter. | Keep the query and suggest another term or clearing. Wait for complete, current results. | Compare true empty, degraded and stale responses at both sizes. |
| List failure | [Buffer web](https://mobbin.com/screens/af871c1d-00d1-4c74-a4a4-87ae2e9455c8?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — An error strip is attached to the affected item, with a Retry Now action contained in that item's area. | Keep Retry next to the list error. It retries only the list. | Activate once on phone and desktop and count one list request. |
| Search failure | [Buffer web](https://mobbin.com/screens/af871c1d-00d1-4c74-a4a4-87ae2e9455c8?utm_source=chatgpt&utm_medium=ai-assistant&utm_source_platform=mcp) — Separate failed items each carry their own error context and nearby retry control. The surrounding workspace remains visible. | Keep the query and a nearby Retry. Local matches may remain only while authorized and clearly labeled. | Retry on both layouts and verify the current query runs once. |

## Risks / Trade-offs

- A bulk import can give many notes one recorded time. Order ties consistently without claiming those notes were read recently.
- Filtering 20 rows cannot find older notes. Distinguish suggestions from full search and preserve incomplete, stale and more-results guidance. Withhold stale results and counts. Retry the affected read once per activation.
- Automatic search sends partial text to the authorized service. Do not send it to analytics, persist it in URLs in browser history or log query strings. Measure visible feedback and request volume on synthetic inputs before tuning the delay.
- A canceled request may still finish on the server. Verify reversed responses and slow requests under load before considering server-side changes.

## Migration Plan

Release the additive read before or with the editor. An older server must leave explicit search usable with an honest list error. Reverting the editor restores the submit-only flow and needs no data conversion. Keep the regular hosted sample closed to the editor and note APIs. Any separate pilot proxy must explicitly allow the new route during a future authorized release.
