# Proposal

## Why

The owner routes Intelli calls through Composio for You and needs to know which connection reported progress and which changes still await review. The existing Horizon reader has one read-only identity, so write access requires its own explicit grant.

## What Changes

- Deliver a `feat` that lets a separately authenticated remote client append a scoped report or propose a change for human review. Today these actions are available to individually authorized local clients only.
- Treat Composio for You as Intelli's remote client. Keep the existing reader read-only and bind any future write grant to an authenticated, owner-authorized Composio connection.
- Verify discovery and real calls through Composio once for all calling interfaces. Attribute each action to the verified connection. Separate chat application tests are unnecessary.
- Preserve the synthetic studio boundary, existing receipts, version checks and reviewer-only decisions.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ontology-api` gains requirements for Composio connection identity, grants, audit history and safe fallback to read-only access.

## Impact

The private gateway, deployment configuration and Intelli's MCP access checks must agree on the owner and client. Existing HTTP and MCP tools, event IDs and goal versions remain compatible. The existing Goals workspace owns review. No new business objects, personal records, bank integrations, remote reviewer access, platform subscription or public database routes are included.
