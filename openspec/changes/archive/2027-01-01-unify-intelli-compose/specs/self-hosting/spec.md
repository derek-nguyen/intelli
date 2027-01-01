## Purpose

Let operators run Intelli as one Compose project and replace the app while PostgreSQL and the background worker keep running.

## ADDED Requirements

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
