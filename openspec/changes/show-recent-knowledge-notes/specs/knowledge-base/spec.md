# Knowledge Base

## Purpose

Help a reader resume work on a new device without needing to remember the title of a note.

## ADDED Requirements

### Requirement: Discover recent notes on entry

After authentication the private editor SHALL automatically show up to 20 recently changed notes in the authorized collection. Each row SHALL identify a note by title, path and last recorded change time. It SHALL open the current version by stable ID. Browsing SHALL NOT change recency.

#### Scenario: Open a note without knowing the title

- **WHEN** a reader visits on a fresh phone with authorized notes
- **THEN** the reader sees recent notes below the search field without typing or focusing the keyboard
- **AND** tapping a row or activating it by keyboard opens that note even when two titles match

#### Scenario: Resume the list

- **WHEN** the reader goes back from a note without a draft or confirms leaving a draft
- **THEN** Intelli restores the search text, list position and focus to the originating row if still present, otherwise to the list heading
- **AND** a verified change refreshes recency while canceling navigation preserves the current draft

#### Scenario: Recover from a missing list

- **WHEN** the list is loading, empty, stale or unavailable
- **THEN** the page distinguishes those states, keeps search usable and withholds stale rows and counts
- **AND** an empty list explains how to find other notes while a stale or failed read offers retry and the last check time when known

#### Scenario: End the session

- **WHEN** the reader signs out, changes session or the service denies read access
- **THEN** prior titles, paths, queries and results disappear and late responses cannot restore them
- **AND** the editor stores no recent-note or search history in persistent browser storage

### Requirement: Feedback while searching the collection

The landing page SHALL respond immediately to typing with provisional matches from the current recent titles and paths. It SHALL run the existing full hybrid search after a 300 ms pause in nonblank input, or immediately on explicit submission. Only results for the latest active request in this session SHALL update the list.

#### Scenario: Type a partial title

- **WHEN** the reader types part of a title or path in rapid succession
- **THEN** matching recent rows appear without waiting for the network and are clearly identified as provisional
- **AND** after the pause a single full search replaces them in server order with one row per stable note ID in first-ranked order and focus retained in the input when typing

#### Scenario: Refine results while navigating by keyboard

- **WHEN** the reader focuses a provisional row and the full result order changes
- **THEN** focus follows that stable note ID, or returns to the search field if the row disappears, without opening another note
- **AND** a stale or degraded empty response reports the limitation and offers retry without claiming that no notes match

#### Scenario: Find an older note and recover from a failure

- **WHEN** no recent row matches but the collection search is pending
- **THEN** the page indicates that the collection is being searched and withholds any definitive no-match message
- **AND** completed results can include older notes, incomplete results are labeled, a complete current empty search offers a way to clear it and a failed search offers retry without losing the query

#### Scenario: Submit, clear or navigate while work is pending

- **WHEN** the reader presses Enter or Search before the pause ends
- **THEN** exactly one full request runs immediately with no delayed duplicate
- **AND** composition keystrokes do not submit unfinished input even when a composition lasts longer than 300 ms. The pause begins when composition ends
- **AND** clearing to blank restores recents without a blank search
- **AND** an earlier response or failure cannot replace newer results, reopen a cleared search or interrupt an opened note

#### Scenario: Use a small screen or a keyboard

- **WHEN** a reader uses a 320 pixel wide screen or navigates by keyboard
- **THEN** long paths remain distinguishable without horizontal page scroll, row targets are at least 44 pixels tall and focused controls stay visible with the phone keyboard open
- **AND** accessible status text communicates settled results and failures without announcing every keystroke
