# Spec Delta

## ADDED Requirements

### Requirement: Offline news preview

Today SHALL display up to three matching sample stories below priorities, with the source, publication time, reason and keyboard-accessible article link. It SHALL label sample data and show refresh time and coverage independently of calendar and priorities. Opening Today SHALL NOT fetch articles, load remote assets or write storage.

#### Scenario: Scan a sample day

- **WHEN** four eligible stories exist in the bundled sample
- **THEN** the three newest appear in briefing order and the owner can reach each source link and SEC Filing Analysis by keyboard
- **AND** no external request occurs before an explicit link activation

#### Scenario: Missing or incomplete snapshot

- **WHEN** the sample is empty, partially refreshed, outdated or unavailable
- **THEN** Today identifies that state inside the news section and preserves the other sections and saved research
