# Spec Delta

## ADDED Requirements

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
- **THEN** there is one active Intelli toolkit and one hosted MCP server with a single private backend listener, and obsolete routes and tokens cannot perform actions
- **AND** if verification fails the operator can disable new writes, recover prior authorized access and reconcile receipts without replacing live history

#### Scenario: One private studio application

- **WHEN** the operator consolidates the existing Docker deployment
- **THEN** a single Compose project runs three containers for the app, MCP and PostgreSQL
- **AND** the app serves only the approved sample files on the existing web origin, with no access through that listener to Goals, the reviewer API, MCP or local files
- **AND** the app and MCP share a tested image with separate credentials, the reviewer and database have no host ports, and the original sample version, browser storage and database history survive a restart
