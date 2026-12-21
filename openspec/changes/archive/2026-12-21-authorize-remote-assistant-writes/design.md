# Design

## Context

The owner wants to know which authorized connection submitted a number and whether it changed verified income. The route is assistant → Composio for You → Horizon → Intelli. The current Horizon gateway replaces caller credentials with one restricted reader credential. A direct gateway check cannot prove that the Composio account works.

## Goals / Non-Goals

Give the owner's Composio connection revocable rights to report progress or suggest changes. Preserve existing read visibility, version checks, historical results and the manual review path. Limit verification to synthetic records. Exclude personal financial imports, remote reviewer credentials, arbitrary database access and changes to the static sample.

## Decisions

### Keep shared discovery read-only

Keep the current six-tool listener and its SELECT-only database role. Check the active personal Composio account, discover the toolkit, inspect schemas and execute all six reads through Composio. Verify the dated income figures and visibility boundaries. Separate Claude, ChatGPT and Codex runs are outside remote acceptance. The local Codex test remains optional regression coverage.

### Bind a writer to an authorized Composio connection

Map a dedicated writer credential to one Intelli owner and one Composio client ID. Validate the credential, intended service, expiry and revocation on every call. Check that a different account or the existing reader cannot use the writer grant. If the gateway cannot reliably distinguish those identities, keep the route read-only. Never derive authority from a toolkit slug, chat app name, account alias, tool argument or arbitrary forwarded header.

All interfaces authorized to use the same Composio connection share its permissions, audit identity and request ID namespace. Record that connection as the client. The originating chat app is unknown unless independently verified. Use fresh request IDs for distinct intents and preserve the original ID across retries, including retries from another interface.

Keep each writer separate from the reader. The private gateway uses a distinct, restricted backend credential bound to that writer. No assistant can supply a destination URL, choose a backend token or forward its front-end bearer token to the database service. Restrict the writer's private network identity to its intended operation endpoint. Keep the local development listener, reviewer routes and database private. Do not issue any write credential until the client binding has passed a negative test from a different client.

### Reuse the action service

Resolve grants from trusted server configuration. Bind a delegated report to a client, goal, metric, unit, period and expiry. Give remote proposals their own expiring grant ID. Keep legacy local configuration compatible. Use the existing request ID and expected version, then recheck access inside the transaction before commit or returning a cached receipt. Scope retries to the authenticated owner and client. Record the applicable grant in the existing event payload for both types of remote action. Never store credentials or prompts.

A synthetic report of 78000 USD changes reported progress only. It creates no ledger payments. A proposed target remains pending until the reviewer acts locally. A future income query with stale evidence must still report unknown verified income even if a fresh report is available.

## Risks / Trade-offs

- Workspace-wide toolkit visibility does not establish account authorization. Test the reader and an unauthorized connection against the writer before enabling either action.
- Tool caches can outlive permissions. Reauthorize every invocation, including exact retries. Sync catalogs after revocation and test a stale call.
- Protocol versions can differ. Negotiate each transport independently with the SDK and test the real client. Preserve the private service's version checks.
- Providers may retain request details. Keep data synthetic, mask errors and inspect logs for secret or payload disclosure.

## Migration Plan

1. Capture the baseline six reads and denied writes. Back up the synthetic workspace and confirm recoverability.
2. Add separate, disabled writer configuration. Test identity and network isolation before issuing a short-lived proposal grant to the authorized Composio connection.
3. Prove review and revocation, then test a limited reporting grant and readback through a fresh Composio session. Keep the reader operational throughout.
4. To roll back, disable remote actions at the backend, revoke writer grants and remove dedicated remote writer access. Keep the reader and prior event history intact. Repeat discovery, denied cached writes and authorized reads.
