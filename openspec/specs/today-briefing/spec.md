# today-briefing Specification

## Purpose

Help the user decide what needs attention today while making gaps in the underlying information visible.

## Requirements

### Requirement: Read-only morning review
Today SHALL open offline, label its data as sample data and show the device's local date, ordered priorities and remaining timed events for that date. It SHALL make no external requests or changes to saved data.

#### Scenario: Check the day before starting work
- **WHEN** the user opens Today offline at 09:00 with priorities in ranked order and sample events starting at 14:00, 08:00, 10:00 and tomorrow
- **THEN** the page shows the local date, a visible sample label, priorities in supplied order and only the 10:00 and 14:00 events in that order
- **AND** it neither contacts external services nor writes browser storage

### Requirement: Source status
Each section SHALL identify its source and display its last refresh time when available. It SHALL distinguish current, empty, outdated and unavailable information independently for each source.

#### Scenario: No events remain
- **WHEN** the calendar refreshed today and has no remaining events
- **THEN** the calendar shows its refresh time and reports no upcoming events today

#### Scenario: Calendar unavailable
- **WHEN** calendar data is missing or unreadable but priorities are available
- **THEN** the calendar shows an unavailable message and priorities remain visible

#### Scenario: Yesterday's priorities
- **WHEN** priorities were last refreshed before the current local day
- **THEN** the priorities section shows an outdated warning and the last refresh time without presenting those items as current

### Requirement: Preserve access to SEC Filing Analysis
Today SHALL provide a keyboard-accessible link labeled “SEC Filing Analysis” to the existing standalone tool and preserve its saved workspace.

#### Scenario: Resume research
- **WHEN** the user has a saved shortlist and follows the SEC Filing Analysis link from Today
- **THEN** the tool opens with the same shortlist and its direct entry point still works

### Requirement: Orientation and sample research
The sample SHALL keep navigation in reading order and present relevant context before secondary operations.

#### Scenario: Navigate with keys
- **WHEN** a reader tabs through Home or Decision review at phone width
- **THEN** the first focus is near the heading, a skip link reaches main content and workspace links precede it in visual and keyboard order

#### Scenario: Return after a scheduled interview
- **WHEN** the interview time has passed locally
- **THEN** the sample indicates that its scheduled time passed without completing the task and shows the next remaining event if available

#### Scenario: Compare review dates
- **WHEN** switching from January 5 to January 9 with an option expanded
- **THEN** minimum, target and aspiration stay in order, the changed target shows its prior value and the same option stays expanded when present

#### Scenario: Read and save a finding
- **WHEN** opening a filing at 390 by 844
- **THEN** its title, excerpt and first evidence question are visible before scrolling, the storage boundary and shortlist action are labeled, and export is available as a secondary action
- **AND** section controls precede the content they change in keyboard order and the saved shortlist survives reload

### Requirement: Two levels of navigation
Intelli SHALL keep Home, Goals and Opportunities available above local navigation and include Knowledge Base in the paired workspace. Goals SHALL use the available sample milestones without exposing reviewer access.

#### Scenario: Move between tools
- **WHEN** a reader switches from Home to Goals and then Opportunities
- **THEN** local links change to match the selected section and both Decision review and SEC Filing Analysis remain reachable on phone and desktop

#### Scenario: Standalone boundaries
- **WHEN** opening offline Home or the standalone filing page
- **THEN** sample destinations work without private routes or network requests and the embedded filing widget stays independent
