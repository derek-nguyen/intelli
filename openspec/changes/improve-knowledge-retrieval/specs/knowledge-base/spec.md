# Spec Delta

## Purpose

Help readers check the qualifying text around a match without losing the precise location of the original evidence.

## ADDED Requirements

### Requirement: Nearby evidence for hybrid search
Nearby search SHALL preserve the authorized hybrid candidate set and exact matching spans. It SHALL rank before pagination, using query wording to favor relevant notes and reducing repeated results from a single note in the first page when alternatives are comparably relevant. It SHALL preserve both match methods, branch health and deterministic ordering for a fixed snapshot.

#### Scenario: Find a qualification in an adjacent paragraph
- **WHEN** a match says "Delivery takes six days" and the next paragraph says "Island orders require two more days"
- **THEN** the caller can read both statements in the returned context and still cite the original match independently
- **AND** context alone never counts as a match, changes the match labels or adds a hit

#### Scenario: Rank evidence from distinct notes
- **WHEN** several similar passages from one note compete with an equally scored passage from a different note whose title matches the query
- **THEN** the relevant second note appears before redundant equal-strength results from the first note
- **AND** each original hit remains reachable once across all pages

#### Scenario: Respect authority when ranking and expanding
- **WHEN** a restricted, excluded or stale revision contains stronger matching text
- **THEN** it contributes neither text nor ranking signals to the authorized current results
- **AND** a surviving branch still returns labeled degraded results and both branches failing still reports unavailability
