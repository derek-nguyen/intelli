# Private deployment for Intelli

## Why

A private HTTPS address would let the owner try the same Intelli release on a phone and laptop while keeping offline use available. The current standalone page embeds research metadata, so copying the existing build to a web server would expose more than the sample experience needs.

## What Changes

- Package a sample-only static edition of Intelli and serve it privately on the personal VPS through Tailscale.
- Keep the standalone and embedded offline builds intact. Explain where browser data is saved and keep it separate across devices and origins.
- Test each release, require explicit promotion of a versioned image and verify that the previous release can be restored.
- Defer live data, server-side storage, account integrations and scheduled imports to later changes.

## Capabilities

### New Capabilities

- **Private deployment** (`private-deployment`) covers access to the hosted sample, separation from local research and recovery from a failed release.

### Modified Capabilities

None.

## Impact

Adds a packaging target, release checks, a Compose template and operating instructions. A live rollout would require a dedicated private route and a personal Compose project. The [Today](../archive/2026-12-18-add-today-briefing/proposal.md) and [Intelli Ontology](../archive/2026-12-18-define-personal-ontology/proposal.md) proposals remain independently testable offline.
