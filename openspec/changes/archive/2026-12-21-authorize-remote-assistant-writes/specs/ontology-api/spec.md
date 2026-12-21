# Spec Delta

## ADDED Requirements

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
