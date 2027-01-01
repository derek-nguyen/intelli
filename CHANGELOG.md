# Changelog

This changelog follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html). The [release guide](doc/releases.md) explains how to prepare a release.

## [Unreleased]

### Changed

- Speed up literal Knowledge Base searches and distinguish scan limits from other failures in retrieval diagnostics. [#93](https://github.com/derek-nguyen/intelli/pull/93)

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
