# Design

## Context

The installed reader maps every authorized request to one read-only identity. The second gateway authenticates an owner connection with a separate expiring bearer and advertises actions only. Both ultimately use the same PostgreSQL workspace. The MCP tool registry already supports both operations, but its current entry point uses a single pool per request and the deployed writer hides all reads.

## Goals / Non-Goals

- Give the owner a single connection for discovery, reads, scoped actions and history.
- Preserve the read-only fallback, restricted evidence, original grant deadlines, audit attribution and local review.
- Keep the remote workspace synthetic. No reviewer secrets, public database access, migration of personal data or direct editing tools.

## Decisions

### Authenticate before selecting grants

Use one Horizon project and one private listener for remote traffic. Extend the verified owner path where possible, avoiding promotion of the shared reader. Bind a dedicated gateway credential to each verified connection. If the hosted layer cannot distinguish two credentials, refuse the unrecognized one. Use a fixed destination and a separate backend secret. Strip untrusted caller headers and never forward client bearer tokens. Do not share permission-dependent catalogs or sessions across identities.

Treat the credential expiry and the two grant deadlines separately. Retain the existing writer deadline even if rotating the connection key. Expiration of the original short-lived bearer still ends its entire session. Replace it through a verified owner binding before retirement or keep the independent reader working until a valid replacement exists. Never extend writes to maintain reads.

### Route by registered tool

Use the existing MCP schemas, receipts, access checks and action transaction. Give the remote process a SELECT-only pool for all six views and an independent SELECT and INSERT pool for the two allowed actions. The local reviewer service stays separate. Only trusted server configuration can select a role. Check the credential on each request, match grants to the client and recheck them inside the transaction before committing or returning a cached result. Missing grant configuration denies actions independently of reader authentication.

### Keep identity and history stable

Prefer preserving the verified writer account and existing retry namespace. If a new Composio account is necessary, give it a distinct identity, reconcile uncertain requests through authorized history and bind grants explicitly to that account before enabling actions. Never copy a client ID between unrelated accounts. No database rewrite is required.

### Operate one Compose project

Run three services. The app serves the approved static image's five files on a dedicated HTTP listener and keeps the authenticated reviewer on internal loopback. Mount only the image's site directory read-only. Preload the known files and never forward a sample request into an API handler. The site retains its origin, release identifier and browser storage. A single app restart now affects both local review and the sample.

Run the app and remote MCP listener from one tested API image with separate commands and credential mounts. They share the PostgreSQL container's network namespace. Publish only the sample and MCP ports on host loopback and use the existing private ingress. Keep the database volume external. Stop both namespace consumers before replacing the database container, then recreate both against its new namespace.

## Risks / Trade-offs

The combined process can reach both roles. A process compromise has greater impact than a compromised reader alone. Keep it unprivileged, with no reviewer files, and restrict the private network identity to one backend port. Exercise simultaneous clients, spoofed identity, grant loss under lock and writer outages. A cached Composio catalog may lag changes. Refresh it at cutover and on revocation, and enforce live permissions on every invocation.

## Migration Plan

1. Inventory active connections and versions, back up the synthetic workspace and compare a separate restore. Check which existing toolkit and credentials can be reused without privilege changes.
2. Stage the replacement with actions disabled. Verify anonymous rejection, a valid reader, per-client isolation and database permissions. Keep the previous path recoverable.
3. Exercise an owner-only cutover using the original scopes and deadlines. Avoid two active writers during migration. Verify the combined catalog, synthetic reports and pending proposals, authorized retries, revocation and income history through Composio for You.
4. Update saved tool references, retire superseded routes and credentials, confirm old calls are denied and record rollback instructions. If a check fails, stop the combined action path, restore the prior verified configuration within its original deadlines and inspect event history before any retry.
