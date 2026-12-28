## ADDED Requirements

### Requirement: Action-first Home
The offline briefing SHALL use the Home label and show priorities before upcoming events. Readers SHALL be able to open and dismiss supporting sample notes for a current priority and inspect the supplied local week for a current calendar. Both views SHALL remain read-only and offline.

#### Scenario: Prepare for an interview
- **WHEN** a reader opens the offline briefing at 09:00 on Monday with a buyer interview as the first priority
- **THEN** the reader sees the action and source excerpt above other work and the remaining calendar, can open the note and return with focus restored, and the priority stays in place

#### Scenario: Look ahead
- **WHEN** the reader chooses View week on Monday with a Tuesday event in the sample
- **THEN** the week includes the Tuesday event and returning to Home preserves the Monday-only upcoming list

#### Scenario: Avoid stale evidence
- **WHEN** the priority source is outdated or unavailable
- **THEN** the briefing withholds its excerpt and note action and still renders the independent calendar state
