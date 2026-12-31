# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
