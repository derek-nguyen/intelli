# Spec Delta

## ADDED Requirements

### Requirement: Optional expanded recall
HTTP `GET /api/notes` and MCP `search_notes` SHALL accept the optional string `recall=expanded` independently of nearby context. Both SHALL expose equivalent results, match labels, citations and branch status. Omission SHALL preserve the previous search behavior, including nearby-only results and existing cursors.

#### Scenario: Expand a search in either client
- **WHEN** an authorized caller requests expanded recall with or without nearby context
- **THEN** both clients return equivalent ordered passages and stable pages for unchanged inputs
- **AND** ordinary literal matching and any explicit regex retain their existing meaning

#### Scenario: Reject an invalid continuation
- **WHEN** a caller supplies an unsupported recall value or changes recall mode while continuing a search
- **THEN** HTTP returns 400 and MCP returns `invalid_input` without exposing passage data
- **AND** direct reads, history, export and impact queries gain no expanded recall option
