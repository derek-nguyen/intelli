# Ontology API

## ADDED Requirements

### Requirement: Consistent housekeeping selection across clients

`GET /api/notes` and `search_notes` SHALL apply identical compiled selection and support `scope: all` for explicit retrieval without extending the caller's read grant. Pagination SHALL be bound to the applicable selection rules.

#### Scenario: Compare authorized requests

- **WHEN** an authorized caller repeats a query over HTTP and MCP with omitted scope and with explicit compiled scope
- **THEN** both transports return the same eligible ranked results and retrieval health for the same snapshot
- **AND** a healthy query matching only excluded reports returns a complete empty result

#### Scenario: Request all scopes

- **WHEN** the caller repeats the query with all scopes selected
- **THEN** an authorized matching report can be found through either transport
- **AND** content in an unauthorized collection stays inaccessible

#### Scenario: Resume a changed selection

- **WHEN** a caller supplies a cursor issued under a different scope or the previous compiled selection policy
- **THEN** the request fails with `invalid_input` and the caller can restart from the first page
