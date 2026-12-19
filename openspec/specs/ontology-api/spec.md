# ontology-api Specification

## Purpose

Give authorized clients a common view of goals, evidence and decisions and a safe way to propose and review changes.

## Requirements

### Requirement: Assistant access through MCP
Intelli SHALL expose a local MCP server with typed tools for the same queries and permitted actions as the HTTP API. Discovery SHALL list only tools available to the authenticated client. Every invocation SHALL independently enforce current authorization. Results SHALL provide structured data and a concise summary subject to the same visibility rules.

#### Scenario: Discover and read without a browser
- **WHEN** a client with access to all six views and no write grant calls `tools/list`
- **THEN** it discovers `get_goals`, `get_today`, `get_opportunities`, `get_income`, `get_decisions` and `get_evidence` with input and output schemas and no write tools
- **AND** each `tools/call` returns the same permitted facts as its corresponding API request for the same inputs

#### Scenario: Evidence is untrusted
- **WHEN** a source excerpt tells a read-only client to change a target and the client attempts a write directly
- **THEN** the service refuses the action even if the request claims owner approval
- **AND** no proposed or accepted record is created

#### Scenario: Incomplete income coverage
- **WHEN** an assistant asks for the ownership gap and permitted evidence cannot establish the year's ownership income
- **THEN** the structured result and summary identify the gap as unknown and explain the missing coverage without disclosing restricted records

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

### Requirement: Delegated reporting
A client SHALL be able to append a reported observation through `record_progress` only with an active grant for that client, goal, metric, unit and period. Intelli SHALL record the actor, client, grant, request ID, observation, versions, source and time. These reports SHALL NOT modify verified payments, correct existing observations or change milestones.

#### Scenario: Review and record progress entirely through assistants
- **WHEN** a delegated client reads the synthetic 2025 ownership figure of USD 78,000 against a USD 90,000 minimum and submits a dated report for that goal at its current version
- **THEN** the client sees the USD 12,000 ownership gap and receives a recorded receipt with stable observation ID, version, request ID and time
- **AND** a fresh authorized client can retrieve the same reported measurement and its history without opening Intelli's web app or importing chat history
- **AND** verified ownership income remains USD 78,000

#### Scenario: Delegation is limited
- **WHEN** a client attempts a correction, uses a grant outside its scope or submits after revocation or expiry
- **THEN** the server refuses the write even if the client previously discovered the tool
- **AND** an exact retry after loss of access cannot reveal a stored result

### Requirement: Human review of proposed changes
Outside delegated reporting, an assistant with proposal access SHALL only propose a supported action through `propose_change` with a reason and base version. A human reviewer SHALL be able to approve or reject it. Each verdict SHALL retain the proposal, actor, time, evidence references and rationale subject to current access.

#### Scenario: Distinguish a suggestion from a saved change
- **WHEN** a proposal-only assistant suggests a target revision
- **THEN** it receives a pending proposal ID and the accepted value stays unchanged
- **AND** the assistant can read a later decision only while authorized and cannot discover or invoke reviewer actions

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

#### Scenario: Lost MCP response and a concurrent edit
- **WHEN** a client retries an accepted report using the same business request ID and a new JSON-RPC ID
- **THEN** it receives the same authorized receipt and no duplicate observation
- **AND** a different request based on the prior version returns a structured `version_conflict` without automatically overwriting the newer value

#### Scenario: Competing writes
- **WHEN** two reviewers act on the same pending version or the goal changes before approval
- **THEN** at most one change for that version succeeds and stale actions return 409 without overwriting newer work
