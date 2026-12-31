## ADDED Requirements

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
