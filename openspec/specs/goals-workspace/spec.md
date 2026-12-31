# goals-workspace Specification

## Purpose

Let a reviewer measure progress toward a goal and decide whether to accept proposed revisions using dated evidence.

## Requirements

### Requirement: Set and revisit a goal
The Goals workspace SHALL load accepted records from the API and allow a reviewer to create a goal, set minimum, target and aspirational milestones and record progress with its period, unit, date and source.

#### Scenario: Inspect an assistant's report
- **WHEN** a reviewer opens Goals after an authorized assistant recorded progress
- **THEN** the same observation ID, reporting client, date, source and value are available in history
- **AND** the workspace distinguishes that report from verified income and pending proposals

#### Scenario: Return in a new browser
- **WHEN** a reviewer saves three milestones and a dated measurement and opens a fresh authenticated browser
- **THEN** the workspace shows the same goal, source and measurement, with a separate gap for each tier
- **AND** a provisional window is distinguishable from a confirmed deadline

#### Scenario: Distinguish measurements from receipts
- **WHEN** a reviewer reports ownership progress manually
- **THEN** the workspace labels the figure as reported and leaves verified income totals unchanged
- **AND** the next snapshot replaces the displayed measurement for that period without adding snapshots together

#### Scenario: Missing progress
- **WHEN** no usable measurement exists for the selected period
- **THEN** progress and gaps read as unknown with an explanation
- **AND** an explicit zero is displayed as a measured zero

### Requirement: Informed review
The workspace SHALL show a pending proposal alongside the accepted value, its source or rationale and the available reviewer actions. It SHALL refresh accepted values after a decision and explain conflicts.

#### Scenario: Review a target revision
- **WHEN** the reviewer compares an assistant’s proposed target with the accepted target and approves it
- **THEN** the new target appears and the previous value and reason remain in history
- **AND** the proposing client can read the verdict and resulting version under its current permissions

#### Scenario: Another session changed the goal
- **WHEN** a reviewer submits a stale decision
- **THEN** the workspace explains the conflict and offers a reload without retrying approval automatically

### Requirement: Clear local and offline boundaries
The workspace SHALL distinguish loading, sign-in, empty, unavailable and saved states at phone and desktop widths. The offline pages and hosted sample SHALL remain independent of the API.

#### Scenario: Service failure
- **WHEN** a read or write fails
- **THEN** the workspace offers recovery without implying success or substituting fictional data

#### Scenario: Offline compatibility
- **WHEN** the service is stopped
- **THEN** the static briefing, Decision review and filing shortlist still work without contacting the API

### Requirement: Deliberate reviewer decisions
A reviewer SHALL explicitly activate the intended verdict. A failed decision SHALL keep its reason and offer visible recovery in context where authorization remains valid.

#### Scenario: Write a reason safely
- **WHEN** a reviewer enters a reason and presses Enter in the field
- **THEN** no decision is submitted and activating a focused verdict submits that choice once

#### Scenario: Reconcile a conflict
- **WHEN** another reviewer changes a goal before submission
- **THEN** the affected proposal retains its reason, focuses a local warning with a reload action and blocks both verdicts until refreshed
- **AND** reloading does not resubmit a decision
