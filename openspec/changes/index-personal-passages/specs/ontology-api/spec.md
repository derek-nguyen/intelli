## ADDED Requirements

### Requirement: Asynchronous personal hybrid search
Intelli SHALL index current personal passages locally, independently of save verification, and combine semantic and literal results only with a complete current compatible index. Intelli SHALL preserve the MCP tool catalog, request and response schemas, and keep index metadata internal. Existing ownership, access and reader identification SHALL remain intact.

#### Scenario: Default hybrid retrieval
- **WHEN** an authorized client supplies only a query with the personal index ready
- **THEN** search runs both semantic and literal branches and can report both methods on the same hit using the existing response

#### Scenario: A paraphrase and a literal code
- **WHEN** a permitted caller searches the indexed collection for a paraphrase with a separate literal pattern
- **THEN** the caller can receive semantic and regex evidence with existing citations and match labels, with both branches healthy

#### Scenario: Build and maintain the index
- **WHEN** an existing collection is indexed, saved or revised
- **THEN** the worker reuses valid unchanged embeddings, indexes missing current content and removes obsolete vectors
- **AND** a save during indexing can complete without an earlier build marking the changed generation ready

#### Scenario: Degrade and recover
- **WHEN** coverage is incomplete, the model fails or the index is incompatible
- **THEN** personal search retains available literal results and reports the existing degraded status and branch availability
- **AND** retrying indexing can restore complete results without reimporting notes or changing reader identity

#### Scenario: Isolate personal scope
- **WHEN** a studio or unauthorized client requests search
- **THEN** personal passages, vectors and progress remain inaccessible
