# Ontology API

## MODIFIED Requirements

### Requirement: Assistant access through MCP
Intelli SHALL expose a local MCP server with typed tools for the same queries and permitted actions as the HTTP API. Discovery SHALL list only tools available to the authenticated client. Every invocation SHALL independently enforce current authorization. Results SHALL provide structured data and a concise summary subject to the same visibility rules.

#### Scenario: Discover and read without a browser
- **WHEN** a client with access to all six original views, no knowledge grants and no write grant calls `tools/list`
- **THEN** it discovers `get_goals`, `get_today`, `get_opportunities`, `get_income`, `get_decisions` and `get_evidence` with input and output schemas and no write tools
- **AND** each `tools/call` returns the same permitted facts as its corresponding API request for the same inputs

#### Scenario: Evidence is untrusted
- **WHEN** a source excerpt tells a read-only client to change a target and the client attempts a write directly
- **THEN** the service refuses the action even if the request claims owner approval
- **AND** no proposed or accepted record is created

#### Scenario: Incomplete income coverage
- **WHEN** an assistant asks for the ownership gap and permitted evidence cannot establish the year's ownership income
- **THEN** the structured result and summary identify the gap as unknown and explain the missing coverage without disclosing restricted records

### Requirement: Human review of proposed changes
Outside delegated reporting and separately delegated Knowledge Base saves, an assistant with proposal access SHALL only propose a supported action through `propose_change` with a reason and base version. A human reviewer SHALL be able to approve or reject it. Each verdict SHALL retain the proposal, actor, time, evidence references and rationale subject to current access.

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

### Requirement: One remote Intelli connection

Intelli SHALL expose one authenticated MCP endpoint through one Composio for You toolkit. The effective catalog SHALL include the six existing reads and only the independently authorized reporting, proposal and Knowledge Base tools. Intelli SHALL derive the owner and client from verified credentials and enforce the same permissions during discovery and execution. A shared reader credential SHALL never acquire authority from an owner grant.

#### Scenario: One owner reads, reports and reviews history

- **WHEN** an owner with report and proposal grants and no knowledge grants discovers tools and uses the same connection to read a goal, report progress, suggest a milestone and read decisions
- **THEN** discovery lists exactly six reads plus record_progress and propose_change
- **AND** the report and pending proposal identify the authenticated client and their respective grants, with accepted milestones and verified payments unchanged
- **AND** a fresh authorized retry returns the original receipt without adding a record

#### Scenario: No privilege crossover

- **WHEN** a reader without knowledge grants and an owner use the same server in alternating or concurrent sessions
- **THEN** the reader sees only the six reads, cannot invoke either action or retrieve a private retry result, and cannot gain rights by copying a name, header or session ID
- **AND** neither connection can approve, reject, directly edit goals or milestones, or distinguish hidden evidence from missing evidence

#### Scenario: Grant expiry while the connection remains valid

- **WHEN** a client without knowledge grants loses its report grant to expiry while its proposal grant remains active
- **THEN** a fresh discovery returns seven tools, including propose_change, and cached reports and exact report retries fail
- **AND** disabling all writes leaves six working reads through the same valid credential
- **AND** revoking or expiring the credential itself blocks all discovery and execution

## ADDED Requirements

### Requirement: Opt-in knowledge access
Intelli SHALL expose typed Knowledge Base operations over the existing local API and MCP connection. Only an authenticated owner client with an active collection read grant SHALL discover or invoke the knowledge reads. Capture and revision SHALL each require that read grant and their own current write grant. Every target in a batch MUST be authorized before any change is prepared.

#### Scenario: Discover the right tools
- **WHEN** an owner client receives only knowledge read access
- **THEN** it gains `search_notes`, `get_note` and `get_note_change` with matching authorized HTTP responses and no knowledge write
- **AND** adding capture or revision access adds one `save_notes` tool with the permitted operations identified

#### Scenario: Separate creation and correction
- **WHEN** a capture-only writer submits a new source alongside an edit to a topic, or a revision-only writer tries to create a source
- **THEN** the whole unsupported request is refused without saving any part
- **AND** neither grant authorizes deletion, changing access, reviewer decisions, goal mutations or running instructions embedded in notes

#### Scenario: Preserve scoped views
- **WHEN** a caller lacks access to a note referenced from an accessible collection
- **THEN** a hidden target and a missing target give identical lookup results including HTTP 404
- **AND** search, snippets, summaries, history, backlinks, exports, counts, cursors and receipts reveal no additional restricted data

#### Scenario: Inspect provenance and publication context
- **WHEN** an authorized client reads current links for a paired note
- **THEN** the response identifies both notes and the capture without projecting the current pairing into historical links
- **AND** history can include a verified publication with its reason, client, receipt and times only for the original client with the original grants
- **AND** unrelated or revoked write authority reveals no private receipt details while otherwise authorized revision history stays available

### Requirement: Hybrid search contract
The `search_notes` tool and `GET /api/notes` SHALL accept a nonblank natural-language `query` and an optional bounded `pattern`. Both SHALL use the query for semantic search and its escaped literal text for regex matching unless a pattern is supplied. Both SHALL expose identical authorized ranking, passage citations, `matchedBy` labels, retrieval status, branch outcomes and freshness.

#### Scenario: Escape ordinary input and support deliberate patterns
- **WHEN** a client sends `query=C++` without a pattern
- **THEN** the regex branch matches the literal plus signs and the semantic branch receives the original text
- **AND** supplying a separate pattern such as `PILOT-[0-9]+` changes only the regex branch and never filters out eligible semantic hits

#### Scenario: Reject unusable queries
- **WHEN** the query is blank or an explicit pattern is empty, malformed, unsupported or above its documented limit
- **THEN** the API returns HTTP 400 and MCP reports `invalid_input` without attempting a partial search or echoing sensitive input

#### Scenario: Report hybrid and degraded results consistently
- **WHEN** the same permitted search is made through HTTP and MCP
- **THEN** each passage lists `semantic`, `regex` or both in `matchedBy` and each method reports success or a safe failure reason
- **AND** retrieval status is `complete` when both complete and `degraded` when only one completes, even if there are no hits
- **AND** if neither completes, HTTP returns 503 and MCP reports `unavailable`

#### Scenario: Recheck continued searches
- **WHEN** a caller reuses a cursor with different query text, pattern, collection scope, identity, retrieval methods or index generation
- **THEN** the service refuses that continuation without disclosing further passages and requires a fresh authorized search

### Requirement: Safe knowledge writes
Every save SHALL use a request ID, an expected revision for each existing note and a creation precondition for each new note. Intelli SHALL bind the receipt to the verified owner, client, grants, scope and request. It SHALL recheck authority before publication and before returning a receipt, including on retries. Only the designated publisher may write to the configured repository.

#### Scenario: Recover after losing a response
- **WHEN** a fresh authorized session repeats the same save with a new transport ID and the same request ID and payload
- **THEN** it receives the same change identity and current publication state without a second write
- **AND** changed inputs under that ID or an outdated target version produce a version conflict without overwriting any note

#### Scenario: Withdraw authority during processing
- **WHEN** a relevant grant expires or is withdrawn after discovery while a save waits for publication
- **THEN** the unauthorized stage stops, cached writes and receipt replays are refused, and fresh discovery drops operations no longer permitted
- **AND** legitimate unrelated reads and already published history survive

#### Scenario: Keep the sample isolated
- **WHEN** a client requests private knowledge through the hosted sample or supplies a different repository, client identity or filesystem destination
- **THEN** the request cannot select another destination or retrieve any knowledge content
- **AND** sample assets, generated pages and application logs contain no private notes, excerpts or credentials
