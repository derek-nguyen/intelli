# Spec Delta

## Purpose

Help a reader recover passages that share specific words with a question even when its exact wording differs.

## ADDED Requirements

### Requirement: Bounded expansion of semantic candidates
Expanded recall SHALL retain the original authorized hybrid results and allow up to 20 additional semantic candidates supported by both similarity and multiple distinct query terms. It SHALL deduplicate by original passage, preserve precise evidence and rank before pagination. Nearby context SHALL operate over the selected candidate set without creating further matches.

#### Scenario: Recover a weak but supported match
- **WHEN** an eligible passage about a cobalt shipment falls below the ordinary semantic threshold but passes the lower threshold with both words present and no exact phrase match
- **THEN** expanded recall can return it with semantic attribution, original offsets, revision and citations
- **AND** repeated occurrences of only one query word, a match in surrounding text alone or insufficient similarity cannot qualify a passage

#### Scenario: Preserve existing evidence and scope
- **WHEN** an expanded search includes strong semantic hits, an exact code match, overlapping hits and many weak candidates
- **THEN** all original hits remain reachable once and exact regex evidence is preserved
- **AND** out-of-scope, restricted, stale and excluded housekeeping passages contribute neither candidates nor ranking signals

#### Scenario: Degrade safely
- **WHEN** semantic retrieval is unavailable
- **THEN** the service returns only the surviving regex results with degraded status
- **AND** regex failure alone preserves semantic expansion, while both methods failing returns unavailable
