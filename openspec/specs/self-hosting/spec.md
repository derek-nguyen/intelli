# self-hosting Specification

## Purpose

Let operators run Intelli as one Compose project and replace the app while PostgreSQL and the background worker keep running.

## Requirements

### Requirement: One Intelli deployment
Intelli SHALL provide one installable Compose project containing the app, PostgreSQL and a background worker. The app SHALL host the private read API under its own restricted database identity. Only the worker SHALL receive the note operator credential.

#### Scenario: Start a configured installation
- **WHEN** the operator starts the configured project with the approved images and prepared volume
- **THEN** the app and worker share PostgreSQL networking without an external container ID
- **AND** the private read API accepts requests over its protected socket without publishing a reader or database port

#### Scenario: Replace the application
- **WHEN** an operator replaces only the application
- **THEN** PostgreSQL and the worker continue running and the restored reader can access the committed collection

#### Scenario: Check a competing deployment
- **WHEN** a contributor adds another Compose project to the repository
- **THEN** the repository check rejects the additional deployment file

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
