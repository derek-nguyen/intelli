# Tasks

## 1. Consolidate the remote service

- [x] 1.1 Confirm the active endpoints, connection identities, permissions, grant expiry and versions. Verify the current six reads and two scoped actions, capture the synthetic record and event counts and rehearse a separate restore.
- [x] 1.2 Replace the split remote entry points with a single authenticated listener. Route views through the SELECT-only pool and actions through the append role. Verify actual role permissions, missing action configuration, loss of the action database connection and continued reads.
- [x] 1.3 Test concurrent credentials, invalid audience, identity spoofing, disabled writes, independent expiry, scope mismatches, forbidden reviewer tools and cached calls after revocation. Exercise revocation while waiting on the owner lock, receipt isolation and fresh-session retries.
- [x] 1.4 Run type checking and the API suite. Verify local review, accepted targets, audit history, stale and restricted evidence and database recovery.

## 2. Migrate Composio for You

- [x] 2.1 Configure one authenticated Horizon gateway with a fixed private destination, dedicated backend credential and restricted network grant. Test denied anonymous access and credential isolation before enabling any writes.
- [x] 2.2 Verify one owner connection through Composio with zero, one and two action grants. Exercise all six reads, an authorized report and pending proposal, decision history and exact retries on synthetic data. Check that no deadlines or scopes increased and no new payments or verdicts appeared.
- [x] 2.3 Rehearse disabling actions and restoring the previous path without data loss. Confirm six reads survive revocation and cached writes fail. Reconcile counts and any uncertain receipts before resuming.
- [x] 2.4 After successful verification, migrate saved references, retire superseded toolkit access, gateway, routes and credentials. Verify a single working integration, denied legacy writes and unchanged local and static services. Record recovery, rotation and catalog refresh steps and validate all OpenSpec documents.


## 3. Consolidate the Docker application

- [x] 3.1 Build and test one locked API image for the local app and MCP service. Verify the unified Compose configuration with isolated storage and a real restore.
- [x] 3.2 Bring the static web, local app, MCP listener and PostgreSQL under one Compose project. Preserve the existing data volume, local-only reviewer, static release and private routes. Check service health, restart behavior, direct port denial, previous data and the resulting project inventory.
- [x] 3.3 Serve the existing approved sample from the app on a separate allowlisted listener. Test route isolation, web promotion, browser storage and a three-service restart on a restored copy.
- [x] 3.4 Migrate to three containers, compare the static responses and database history, verify Composio and local review, and retire the standalone web container. Record recovery steps.
