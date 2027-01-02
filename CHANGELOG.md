# Changelog

This changelog follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html). The [release guide](doc/releases.md) explains how to prepare a release.

## [Unreleased]

## [1.0.0] - 2027-01-02

Intelli now runs as one Docker Compose project. The web app and connected agents share a Knowledge Base backed by PostgreSQL.

### Upgrading from v0.1.0

- **Breaking change for operators.** Git sync, periodic reader snapshots and automatic Markdown directories are retired. The web reader now uses the read-only database API. Existing installations require a [rehearsed migration](https://github.com/derek-nguyen/intelli/blob/v1.0.0/deploy/README.md#migrate-an-existing-installation). Do not run the fresh-install command over an older stack.
- Preserve the previous deployment and verify an encrypted backup before switching. Restore into an empty destination, check note IDs and revisions, and issue new MCP tokens. Keep the prior route available for rollback.
- Update the worker before enabling the new app so it can initialize attachment storage. Review token grants because note access now extends to files. Include attachments in [backup and recovery checks](https://github.com/derek-nguyen/intelli/blob/v1.0.0/deploy/README.md#storage-and-recovery).

### Added

- On a [new installation](https://github.com/derek-nguyen/intelli/blob/v1.0.0/deploy/README.md#new-installation), run `docker compose up -d`, create an owner account on localhost and manage expiring MCP tokens in Settings.
- Owners can [sign in with OpenID Connect](https://github.com/derek-nguyen/intelli/blob/v1.0.0/deploy/README.md#optional-openid-connect-sign-in) while retaining local password recovery and separate MCP credentials.
- [Attach files to saved notes](https://github.com/derek-nguyen/intelli/blob/v1.0.0/doc/knowledge-base.md#native-attachments), download a note and its files together, or transfer files through MCP.
- Search notes by meaning and exact wording. The worker indexes notes locally, and literal search remains available while the index builds.

### Changed

- Browse the latest verified note revision after an MCP save, follow permanent note links and download individual notes as Markdown. The reader reports when it cannot verify the current revision.
- Sign out from Settings. The owner tabs no longer show a general Reload button. Use browser refresh to reload a page.
- Literal searches run faster and retrieval diagnostics distinguish scan limits from other failures.

### Fixed

- Markdown tables show column headers and aligned cells. Wide tables scroll within the note on small screens.

### Operations

- Release checks compare the approved production revision with reviewed changes on GitHub and distinguish deployable changes from operational updates.

## [0.1.0] - 2027-01-01

This first versioned release records the existing production build.

### Added

- Open the owner-only Knowledge Base from the main navigation. Search committed Markdown, follow links between notes and download the original files.
- Use the React Filing Desk alongside Today and Decision review. The standalone sample remains separate from private notes.

### Fixed

- Resolve relative Markdown paths before conflicting aliases and follow links to headings with closing hashes.
- Distinguish incomplete evidence searches from missing support and preserve body matches when metadata also matches.
