## ADDED Requirements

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
