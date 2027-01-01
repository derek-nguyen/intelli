# Changelog

This changelog follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html). The [release guide](doc/releases.md) explains how to prepare a release.

## [Unreleased]

### Added

- Search personal notes by meaning alongside literal text and patterns. Search reports embedding coverage while the worker indexes existing notes and subsequent edits.

### Changed

- Browse the current personal Knowledge Base revision after an MCP save and download individual notes as Markdown. The reader reports an error when it cannot verify the current database revision.
- **Breaking change for operators.** The personal reader requires the read-only database API. Git sync, periodic reader snapshots and automatic Markdown directories are retired. Follow the [upgrade guide](deploy/personal/README.md#upgrade-an-existing-personal-database) and verify encrypted recovery before removing old files.
- Speed up literal Knowledge Base searches and distinguish scan limits from other failures in retrieval diagnostics. [#93](https://github.com/derek-nguyen/intelli/pull/93)

### Fixed

- Markdown tables in the Knowledge Base now show column headers and aligned cells. Wide tables scroll within the note on small screens.

### Operations

- Track reviewed GitHub changes separately from the active production release. [#94](https://github.com/derek-nguyen/intelli/pull/94)
- Record semantic versions and release notes, and separate deployable changes from operational work in release checks.

## [0.1.0] - 2027-01-01

This first versioned release records the existing production build.

### Added

- Open the owner-only Knowledge Base from the main navigation. Search committed Markdown, follow links between notes and download the original files.
- Use the React Filing Desk alongside Today and Decision review. The standalone sample remains separate from private notes.

### Fixed

- Resolve relative Markdown paths before conflicting aliases and follow links to headings with closing hashes.
- Distinguish incomplete evidence searches from missing support and preserve body matches when metadata also matches.
