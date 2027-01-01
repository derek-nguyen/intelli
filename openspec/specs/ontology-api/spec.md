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

### Requirement: Composio connection identity

Intelli SHALL authenticate remote calls through Composio for You and bind them to an owner and a revocable client identity for the authorized connection. Interfaces using the same connection SHALL share that identity. The existing reader SHALL be limited to scoped reads. A client name, tool argument, prompt, session ID or unverified header SHALL NOT confer authority.

#### Scenario: Shared reader remains read-only

- **WHEN** the owner discovers Intelli tools through the Composio reader
- **THEN** it discovers exactly the six existing read tools
- **AND** attempts to report, propose or decide fail without changing history even when a caller supplies another client's name

#### Scenario: Wrong credential or audience

- **WHEN** authentication is missing, expired, revoked, issued for another service or cannot be verified
- **THEN** discovery and execution fail without returning records, tool results or credentials

#### Scenario: Read through Composio for You

- **WHEN** the active Composio connection requests 2025 USD income as of 2026-01-05 in the studio
- **THEN** it returns 110000 gross, 78000 from ownership and a 12000 gap to the minimum
- **AND** restricted evidence is indistinguishable from missing evidence

### Requirement: Individually delegated remote actions

Intelli SHALL grant remote reporting and proposal rights independently to an authorized Composio writer connection, with expiry and revocation for each grant. Each accepted action SHALL record the verified connection identity and grant. Workspace membership and reader credentials SHALL convey neither right. Review decisions SHALL remain unavailable through Composio.

#### Scenario: A new session retries through the same connection

- **WHEN** a fresh Composio session uses the same authorized connection to retry an identical report with the same request ID
- **THEN** Intelli returns the original receipt and records only one observation under the connection's identity
- **AND** a supplied chat application name cannot change attribution, acquire another grant or bypass conflict checks

#### Scenario: Report and independent readback

- **WHEN** a client with a current 2025 USD ownership grant appends a report for the income goal at the current version
- **THEN** the receipt identifies the observation and version, and a fresh Composio reader session sees the matching client, grant, source and timestamp in history
- **AND** an exact retry returns that receipt without a second observation, and verified payments stay unchanged

#### Scenario: Proposal-only client

- **WHEN** a client with only proposal rights suggests a target change with a reason and current version
- **THEN** the reviewer sees a pending proposal with its authenticated origin while the accepted target stays fixed
- **AND** the client cannot submit a direct report, approve the proposal or reject it

#### Scenario: Expired, revoked or mismatched access

- **WHEN** a previously authorized client loses its grant, attempts an out-of-scope write or retries another client's request
- **THEN** it cannot use the previous authority or retrieve another client's private retry receipt
- **AND** a revoked or expired tool disappears from fresh discovery and cached calls are refused without a new event

#### Scenario: Disable remote writes

- **WHEN** the owner disables remote writing
- **THEN** new and previously connected remote writers can no longer mutate records
- **AND** the shared reader, local grants, accepted history and pending proposals are preserved

### Requirement: One remote Intelli connection

Intelli SHALL expose one authenticated MCP endpoint through one Composio for You toolkit. The effective catalog SHALL include the six existing reads and only the independently authorized report and proposal actions. Intelli SHALL derive the owner and client from verified credentials and enforce the same permissions during discovery and execution. A shared reader credential SHALL never acquire authority from an owner grant.

#### Scenario: One owner reads, reports and reviews history

- **WHEN** an owner with both grants discovers tools and uses the same connection to read a goal, report progress, suggest a milestone and read decisions
- **THEN** discovery lists exactly six reads plus record_progress and propose_change
- **AND** the report and pending proposal identify the authenticated client and their respective grants, with accepted milestones and verified payments unchanged
- **AND** a fresh authorized retry returns the original receipt without adding a record

#### Scenario: No privilege crossover

- **WHEN** a reader and an owner use the same server in alternating or concurrent sessions
- **THEN** the reader sees only the six reads, cannot invoke either action or retrieve a private retry result, and cannot gain rights by copying a name, header or session ID
- **AND** neither connection can approve, reject, directly edit goals or milestones, or distinguish hidden evidence from missing evidence

#### Scenario: Grant expiry while the connection remains valid

- **WHEN** the report grant expires while the proposal grant remains active
- **THEN** a fresh discovery returns seven tools, including propose_change, and cached reports and exact report retries fail
- **AND** disabling all writes leaves six working reads through the same valid credential
- **AND** revoking or expiring the credential itself blocks all discovery and execution

### Requirement: Privilege separation within one service

The remote service SHALL perform every read through a SELECT-only database role and every allowed action through a separate role limited to reads and appends. It SHALL keep reviewer authority outside the remote service and refuse writes when the action configuration or role is unavailable.

#### Scenario: Action path unavailable

- **WHEN** the action role or grant configuration is unavailable and the reader identity remains verifiable
- **THEN** reads still succeed without an elevated fallback, writes fail without committing any change and no reviewer credential is needed

#### Scenario: Authorization changes while waiting to write

- **WHEN** the effective grant is revoked or the authenticated binding changes while an action waits for the owner lock
- **THEN** the action fails without a new record, event or successful retry result

### Requirement: Safe consolidation of deployed endpoints

The operator SHALL verify the replacement through Composio before retiring the old routes. Migration SHALL preserve existing records, pending proposals, grant expiry limits, versions and retry ownership. An unrelated replacement account SHALL NOT inherit another account's private retry namespace.

#### Scenario: Cutover or recovery

- **WHEN** the replacement passes read, scoped write, retry, revocation and denial checks
- **THEN** there is one active Intelli toolkit and one hosted MCP server with a single private HTTP backend listener, and obsolete routes and tokens cannot perform actions
- **AND** if verification fails the operator can disable new writes, recover prior authorized access and reconcile receipts without replacing live history

#### Scenario: One private studio application

- **WHEN** the operator consolidates the existing Docker deployment
- **THEN** a single Compose project runs exactly two containers, the app and PostgreSQL, and the manual Komodo application deployment targets only the app
- **AND** the app serves only the approved sample files on the existing web origin, with no access through that listener to Goals, the reviewer API, MCP or local files
- **AND** the private API has separate credentials and no reviewer authority, the reviewer and database have no host ports, and the original sample version, browser storage and database history survive a restart
- **AND** the external publisher keeps its existing queue, held requests and authorization deadlines

### Requirement: Hosted tools over a private Intelli API

Horizon SHALL serve the existing authenticated remote MCP endpoint with a reviewed list of typed tools. It SHALL call only the corresponding private Intelli HTTP operations. Intelli SHALL authenticate the connection, restrict discovery to current capabilities and enforce the same restrictions independently at execution. The local reviewer and local MCP interfaces SHALL remain private and compatible.

#### Scenario: Match the current assistant contract

- **WHEN** the same authorized connection discovers and invokes its tools after migration
- **THEN** the six studio views retain their names, input and output schemas, annotations, structured values, summaries and error codes
- **AND** delegated reporting, proposal and knowledge operations appear only with the corresponding current rights
- **AND** an extra backend route cannot create an additional hosted tool

#### Scenario: Read through the private API

- **WHEN** an authorized client requests the synthetic studio income view for 2025 USD as of 2026-01-05 through Horizon and the corresponding private HTTP operation
- **THEN** both show 78000 in ownership income and a 12000 gap to the minimum with the same evidence visibility
- **AND** insufficient coverage yields an unknown gap and hidden references remain indistinguishable from missing references

#### Scenario: Fail closed across both connections

- **WHEN** credentials are missing, expired or revoked, a caller supplies a destination or forged identity, or the API redirects or becomes unavailable
- **THEN** the request cannot disclose private data, forward credentials to another destination, gain reviewer access or perform a fallback write
- **AND** an expired grant invalidates cached calls and exact retries even when the Horizon session is still valid

#### Scenario: Keep publication separate from a save request

- **WHEN** a permitted owner connection submits an authorized note correction with a current snapshot, expected version, stable request ID, hold and revision-pinned evidence spans
- **THEN** an exact authorized retry returns the same receipt and the revision stays unpublished pending independent review
- **AND** missing holds, stale evidence, supplied approvals and attempts to approve via the hosted tools fail without publication

### Requirement: Personal MCP continuity
A personal grant SHALL allow an authenticated agent to use the owner's database-backed knowledge collection across independent MCP sessions. A synthetic grant alone MUST NOT give personal access. A verified save SHALL represent durable, readable content.

#### Scenario: Save and retrieve in a new session
- **WHEN** one authorized agent submits a capture and its receipt becomes verified
- **THEN** another session with the same authority can search for and read the original Markdown by the same UUID visible in the reader
- **AND** an exact retry cannot create a second note

#### Scenario: Correct and revoke
- **WHEN** a client requests a revision
- **THEN** the system enforces the scoped write policy, evidence and version checks and preserves the previous revision
- **AND** revoking access denies subsequent calls and prevents pending publication

#### Scenario: Direct personal writes only
- **WHEN** the owner selects the dedicated personal database and explicitly grants capture and revision to a client
- **THEN** new notes and exact version-checked edits are applied without human review
- **AND** personal search includes inbox and source notes by default, held writes cannot become direct writes, and synthetic review requirements remain unchanged
