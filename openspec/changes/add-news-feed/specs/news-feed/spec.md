# Spec Delta

## Purpose

Help the owner decide which recent developments merit reading by tying each headline to a visible goal or explicitly watched subject.

## ADDED Requirements

### Requirement: Relevant source-linked briefing

The feed SHALL select only approved public sources and explicitly configured watch terms. It SHALL show at most ten matching stories published in the preceding 24 hours as of the briefing time, newest first with a stable tie-breaker. Each story SHALL provide a stable ID, plain-text headline, publisher, publication time, public HTTPS article link and a visible reason for inclusion. A story SHALL appear only once per canonical link.

#### Scenario: One story matches several interests

- **WHEN** two approved feeds publish the same article with different tracking parameters and the headline matches a watched company and a goal topic
- **THEN** the briefing contains one item with both permitted match reasons and a clean link
- **AND** repeating the read against unchanged data preserves its ID and order

#### Scenario: Bound the briefing

- **WHEN** twelve matching stories are in the time window alongside an older article, an undated item, a future item and an unrelated headline
- **THEN** the ten newest eligible stories are returned with an indication that more matches exist
- **AND** none of the four ineligible items appears

### Requirement: Honest source coverage

The feed SHALL separate publication time from successful refresh time and disclose current, empty, partial, outdated and unavailable coverage. A failed refresh SHALL NOT advance the last successful refresh or present stale results as current. Sources last refreshed more than two hours ago SHALL be marked outdated.

#### Scenario: No matches after successful refresh

- **WHEN** every selected source refreshed successfully within two hours and no eligible headline matches
- **THEN** the briefing says no matches and shows the refresh time

#### Scenario: Partial coverage and outage

- **WHEN** one source succeeds and another fails
- **THEN** healthy results remain visible and coverage is marked partial with the affected source's last successful refresh if known
- **AND** if no sources remain current the briefing distinguishes outdated cached coverage from unavailable coverage with no usable snapshot

### Requirement: Untrusted and private inputs

The system SHALL filter by owner and access before matching, deduplication and counting. It SHALL keep watch terms and goal details local. It SHALL treat all incoming text as untrusted data, discard unsafe links and never follow an article link automatically. News SHALL NOT create evidence, payments, proposals or actions.

#### Scenario: Hostile headline

- **WHEN** a feed sends embedded markup, an instruction to approve a proposal and a link to a private network address
- **THEN** no code runs, no private destination is requested, no unsafe link is offered and no action is taken

#### Scenario: Private match

- **WHEN** an article matches only a goal or watch term hidden from the caller
- **THEN** the response, count and coverage available to that caller are the same as if the hidden match did not exist
