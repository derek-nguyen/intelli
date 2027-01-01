## ADDED Requirements

### Requirement: Start from a public checkout
Intelli SHALL start from the root with Docker Compose alone. It SHALL initialize the database, roles, worker, browser UI and MCP without host scripts, private services or preexisting credentials.

#### Scenario: First start and restart
- **WHEN** an operator runs `docker compose up -d` on a fresh checkout
- **THEN** they can claim a single administrator on localhost and open the Knowledge Base
- **AND** subsequent starts preserve the administrator and committed notes

#### Scenario: Model unavailable
- **WHEN** the pinned model is unavailable
- **THEN** capture, retrieval and literal search remain usable and provisioning can retry

### Requirement: Independent browser and agent credentials
Intelli SHALL require owner authentication for private browser data and scoped, individually revocable tokens for native MCP. It SHALL deny unauthenticated calls and protect write permissions independently of read access.

#### Scenario: Authorize a client
- **WHEN** an owner creates a write-enabled token in settings and a client submits a save to the built-in MCP
- **THEN** another authorized session can read the committed UUID in the same collection as the owner

#### Scenario: Revoke an agent
- **WHEN** a read-only client attempts a save or a revoked client attempts discovery
- **THEN** the server refuses the unauthorized operation
- **AND** browser sessions do not authorize MCP and MCP tokens do not authorize browser requests
