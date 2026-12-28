# Ontology API

## ADDED Requirements

### Requirement: Authorized recent note metadata

Authenticated owner clients with an active collection read grant SHALL get the same read-only listing from `GET /api/recent-notes` and `list_recent_notes`. Both SHALL take no arguments and list up to 20 distinct notes from the verified snapshot by current revision time descending, then stable ID ascending.

#### Scenario: List the same permitted notes across clients

- **WHEN** HTTP and MCP clients with the same collection access request recents for the same current snapshot
- **THEN** both return the snapshot, last check time and stale state plus identical rows containing only `id`, `title`, `path` and `recorded` in the same order, including eligible compiled, source and inbox notes
- **AND** deleted notes, previous versions and compiled notes explicitly marked with the YAML string `type: generated-housekeeping` are excluded before limiting, regardless of historical timestamps
- **AND** duplicate titles remain distinct, opening a note has no effect and a rebuild of the same history preserves the order

#### Scenario: Check authorization at both boundaries

- **WHEN** a client attempts a read
- **THEN** Intelli checks its principal and grant before selection and again immediately before returning data, including MCP summaries
- **AND** the service forbids caching private responses

#### Scenario: Restrict discovery and response data

- **WHEN** a client lacks a read grant or its authorization changes before delivery
- **THEN** the service withholds the listing and all private metadata, and discovery omits the tool for clients without read permission
- **AND** granted clients receive no bodies, passages, grant details, receipts, cross-collection counts or additional write capability

#### Scenario: Keep metadata browsing separate from queries

- **WHEN** an authorized client requests recents with no arguments and retrieval models are unavailable
- **THEN** the listing still returns current metadata if the index is current, an empty list with stale status for an outdated snapshot or an unavailable error if the snapshot is missing
- **AND** unknown arguments including collection overrides are rejected, blank searches remain invalid and nonblank searches retain their existing hybrid passage rankings, citations and retrieval health on both transports
