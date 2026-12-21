## ADDED Requirements

### Requirement: Workspace discovery and read parity

Intelli SHALL support optional `workspace` modes `areas`, `projects`, `today`, `week` and `history` on get_today and GET /api/today. Both SHALL return equivalent scoped day, items and nextCursor with existing day and paging rules. Projects and work SHALL accept either areaId or unassigned=true. Without either filter include all visible matches. Invalid combinations and invalid dates SHALL fail as invalid_input (HTTP 400).

#### Scenario: Discover before filtering
- **WHEN** an assistant lists areas and projects through one Composio for You connection
- **THEN** each list includes stable IDs and labels even without due tasks, sorted by label then ID, and projects include visible link IDs and area IDs
- **AND** filtering by a visible empty area returns empty items and a null cursor
- **AND** work returns task ID, label, due date, due status, project ID, visible area IDs and goal IDs matching HTTP

#### Scenario: Default callers
- **WHEN** a reader discovers tools and calls Today without Workspace options
- **THEN** discovery still lists exactly the six reads and Today retains its existing due items, goal IDs, decision reviews, order and response shape
- **AND** Workspace work lists contain commitments only and Goals keeps its existing pending proposals and decisions

### Requirement: Visibility before traversal

Every Workspace path SHALL enforce current owner and scope access and require each record, link and both endpoints to be effective and recorded by the requested day before traversal, filtering, deduplication, sorting or paging. Unassigned SHALL mean no visible area links. Hidden and unknown IDs SHALL produce identical not_found errors (HTTP 404) on explicit lookup.

#### Scenario: Hidden area or hidden link
- **WHEN** a visible project has only a hidden area or an independently hidden link to a visible area
- **THEN** it remains unassigned and all permitted outputs match those with the hidden data absent, including summaries, counts, versions, cursors, errors, history and proposal details
- **AND** a visible area never reveals a restricted project, task or goal

#### Scenario: Late evidence
- **WHEN** a link effective January 3 is recorded January 6
- **THEN** the January 5 week snapshot omits it even though January 6 is inside that week
- **AND** January 6 includes it only while current access permits both endpoints and the link

### Requirement: Reviewed Workspace actions

Only the local owner reviewer SHALL execute create_area(label) or link_area(areaId, initiativeId) via POST /api/actions/{action} or decide proposals. An assistant SHALL only suggest these changes through propose_change with current proposal permission, base version and reason. Existing grant, evidence and remote write controls SHALL apply equally to MCP and corresponding HTTP actions. No grant SHALL confer direct remote Workspace writes.

#### Scenario: Approve or reject
- **WHEN** an authorized assistant proposes an area and the owner approves with a reason
- **THEN** one area and verdict commit together and a fresh authorized session sees the outcome through Workspace history
- **AND** a subsequent proposed link stays pending until decided and rejection records feedback without adding membership

#### Scenario: Deny escalation
- **WHEN** a reader, report-only client or expired proposer tries to propose, or any assistant tries direct creation, linking or review
- **THEN** discovery omits the unauthorized operation and execution fails even on cached calls and retries without an event or receipt disclosure
- **AND** existing goal proposal and reporting permissions remain independent

### Requirement: Atomic Workspace writes

Workspace writes SHALL require requestId and expectedVersion. Creation uses zero for a new identity and link proposals use zero for a pair absent from the visible snapshot. Each accepted area or membership starts at version one. Verdicts SHALL check the pending proposal version and approval SHALL revalidate the base and references. Authorized history SHALL retain actor, client, grant when applicable, request, source, dates, versions, reason where supplied, evidence and outcome.

#### Scenario: Retry and compete
- **WHEN** the same authorized client repeats identical input and request ID
- **THEN** it receives the original receipt without a second effect
- **AND** changed input under that ID, a competing link to a visible existing pair or stale approval returns conflict (409) without a second success and the reviewer can still reject a stale pending proposal

#### Scenario: A hidden membership cannot be probed by writing
- **WHEN** an authorized proposer submits a link at version zero for two visible endpoints with either a hidden membership or none
- **THEN** both requests produce equivalent pending receipts without disclosing a duplicate
- **AND** a local reviewer lacking coverage of all pilot membership scopes receives forbidden (403) for final linking or approval in either case before any duplicate check
- **AND** the fully authorized owner can reject the suggestion or accept it only if the pair is still absent

#### Scenario: Invalid references
- **WHEN** a link names an inaccessible, missing or wrong-type endpoint
- **THEN** the action fails as not_found without creating a link, pending proposal or success event
