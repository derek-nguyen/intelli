# Ontology API

## Purpose

Give authorized clients a common view of goals, evidence and decisions and a safe way to propose and review changes.

## ADDED Requirements

### Requirement: Scoped read views
The API SHALL authenticate each request and restrict visibility before resolving relationships, counting, calculating or returning history. It SHALL support GET requests to `/api/goals`, `/api/today`, `/api/opportunities`, `/api/income`, `/api/decisions` and `/api/evidence`.

#### Scenario: A shared initiative
- **WHEN** an authorized caller requests the studio on January 5, 2026
- **THEN** one due interview references the same two goal IDs as the Goals view
- **AND** the opportunity, income, decision and evidence views reference permitted objects consistently across domains

#### Scenario: Denied data stays private
- **WHEN** a caller lacks access to diligence records about a visible organization
- **THEN** all permitted views including historical ones match the results with those records absent
- **AND** a hidden identifier and an unknown identifier both return 404

#### Scenario: Missing identity
- **WHEN** a request lacks a valid credential
- **THEN** the API returns 401 without revealing business data

### Requirement: Durable typed actions
The service SHALL persist stable identities, typed relationships, versions, source references and effective and recording dates. It SHALL accept reviewer actions to create a goal, set a milestone and record progress through `POST /api/actions/{action}`.

#### Scenario: Restart and revisit
- **WHEN** a reviewer records a measurement and later revises the target, then restarts the service
- **THEN** the same goal ID returns the measurement and new target
- **AND** a review as known before the revision retains the earlier target and source

#### Scenario: Invalid relationship or measurement
- **WHEN** a write uses a missing parent, creates a cycle, supplies an invalid date or mismatches units
- **THEN** the request fails without changing accepted data or creating a successful event

### Requirement: Human review of proposed changes
An agent SHALL only propose a supported action with a reason and base version. A human reviewer SHALL be able to approve or reject it. Each verdict SHALL retain the proposal, actor, time, evidence references and rationale subject to current access.

#### Scenario: Approve once
- **WHEN** an agent proposes a new target and tries to approve it
- **THEN** approval returns 403 and the accepted target remains unchanged
- **AND** reviewer approval of the current proposal records one revision and one verdict together

#### Scenario: Reject with feedback
- **WHEN** a reviewer rejects a proposed change with a reason
- **THEN** the proposal and feedback remain available to permitted readers and no accepted value changes

### Requirement: Safe retries and concurrent edits
Each write SHALL require a request ID and expected version. The service SHALL atomically record the result or leave the accepted state unchanged.

#### Scenario: Lost response
- **WHEN** an authorized caller repeats an identical action using the same request ID
- **THEN** the original result is returned once more without another effect
- **AND** reusing that ID for different inputs returns 409

#### Scenario: Competing writes
- **WHEN** two reviewers act on the same pending version or the goal changes before approval
- **THEN** at most one change for that version succeeds and stale actions return 409 without overwriting newer work
