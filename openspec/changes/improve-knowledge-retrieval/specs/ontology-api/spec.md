# Spec Delta

## ADDED Requirements

### Requirement: Optional neighboring passages
HTTP `GET /api/notes` and MCP `search_notes` SHALL accept the optional string `context=nearby` and return equivalent results. Each nearby hit SHALL include a `context` array containing the nearest two indexed passages on either side when available, in document order, excluding the match. Each item SHALL carry exact `text`, `start`, `end` and `heading` from the same note and revision. Each context passage SHALL be bounded to 1,200 UTF-16 code units.

#### Scenario: Check boundaries and citations
- **WHEN** a caller requests nearby results for a match at the first or last passage of a note
- **THEN** only available neighbors appear and a one-passage note returns an empty array
- **AND** the original hit and its citations remain separately identifiable
- **AND** slicing the pinned Markdown by each pair of offsets recovers its exact text, including with Unicode or CRLF

#### Scenario: Keep prior callers compatible
- **WHEN** the caller omits context
- **THEN** the existing ordering, result shape without context, pagination and cursor bindings are unchanged
- **AND** direct reads, history, export and correction impact retain their behavior

#### Scenario: Keep pagination consistent
- **WHEN** a caller supplies an unknown context value or switches context mode with an existing cursor
- **THEN** HTTP returns 400 and MCP reports `invalid_input` without disclosing note data
- **AND** continuing in the original mode on the same snapshot returns stable pages without duplicate hits
