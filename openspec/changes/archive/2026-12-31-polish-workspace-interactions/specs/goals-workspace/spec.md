## ADDED Requirements

### Requirement: Deliberate reviewer decisions
A reviewer SHALL explicitly activate the intended verdict. A failed decision SHALL keep its reason and offer visible recovery in context where authorization remains valid.

#### Scenario: Write a reason safely
- **WHEN** a reviewer enters a reason and presses Enter in the field
- **THEN** no decision is submitted and activating a focused verdict submits that choice once

#### Scenario: Reconcile a conflict
- **WHEN** another reviewer changes a goal before submission
- **THEN** the affected proposal retains its reason, focuses a local warning with a reload action and blocks both verdicts until refreshed
- **AND** reloading does not resubmit a decision
