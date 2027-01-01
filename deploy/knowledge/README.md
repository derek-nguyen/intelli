# Knowledge Base operations

For a new instance follow [the Compose guide](../README.md). The [architecture](../../doc/architecture.md) describes the web and MCP paths. The worker initializes the collection and [database permissions](host.sql) automatically. The following checks also apply when upgrading.

## Semantic indexing

The worker fetches the pinned model automatically. With the default settings, use `search_notes` with a distinctive phrase and check for `status` of `complete` and both `branches` reporting `ok`. The literal branch remains available if the semantic index is still building. Run `node tests/self-host.ts --model` on a development machine to verify the full path in isolation.

The worker commits groups of up to 32 distinct embeddings. It retries after failure, reuses completed work after restart and rechecks stored coverage every 15 minutes. A new note generation invalidates old readiness immediately. Verify receipts independently of indexing. If coverage stops advancing, check worker health, operator migration permissions and the read-only pinned model files. Never change the collection marker to force readiness.

For rollback restore the previous worker and app images under the usual lock. Keep all note revisions and the additive column. The previous builds ignore it and continue serving literal search. The next enabled worker reconciles the current generation.

## Legacy operator procedures

The remaining instructions cover existing manually provisioned deployments only. The [migration checklist](../README.md#migrate-an-existing-installation) explains how to separate a rehearsal from the live installation. Preserve existing roles, client expiry dates and backup history. The native MCP requires newly issued tokens.

## Reader setup

- For a manual import only, apply [reader.sql](reader.sql) once as the database administrator in `intelli_personal` with `psql -v ON_ERROR_STOP=1`. Use a private password prompt for `intelli_personal_web` and enable LOGIN. The web role only needs SELECT on the two current-state views. It must have no role memberships or base table access.
- Reserve unused UID and GID 1003 for the API. If they conflict, coordinate any UID change across the launcher, health probe, proxy unit and directory ownership. Under the root-only `personal` parent create `reader-config` (0700) and `reader-socket` (0750) owned by 1003:1003. Put only `INTELLI_WEB_DATABASE_URL` in `reader-config/env` (0600, API-owned), using the web role and database loopback address. Keep the owner login and host outside both directories. Verify directory ownership before starting the legacy listener.
- The managed reader API runs with UID 1003. Check `reader-socket/api.sock` is a group-accessible Unix socket with no other-user access. Only the worker receives the operator URL under `/run/config`. Keep the app and worker on the same database service network.
- The owner proxy validates private HTTPS identity before forwarding reads. Keep its socket directory private and bind only the API socket directory and web assets. Verify the reader fails closed if the API stops. Agent note tasks use the authorized MCP connection. This rollout leaves agent networking and host privileges unchanged.

## Rehearse before activation

This optional legacy import uses [roles.sql](roles.sql) and [reader.sql](reader.sql) once. Skip these scripts on public Compose installations.

1. Build the [studio image](../studio.md) and matching [private reader](../library/README.md). Use reviewed source for the separate Horizon gateway. Compare `node scripts/horizon-catalog.ts` byte-for-byte with its `horizon/catalog.json`. Set `INTELLI_HORIZON_TEST_DIR` to that horizon directory and `INTELLI_HORIZON_PYTHON` to its Python interpreter. Run `node tests/personal.ts` to exercise fresh FastMCP clients, PostgreSQL, the actual worker and Markdown export with synthetic credentials. Also run `bash tests/horizon-studio.sh` with the variables in the studio guide.
2. Use a disposable PostgreSQL 17 instance without public listeners. Create a fresh database named `intelli_personal` with a dedicated owner. Set `INTELLI_PERSONAL_OPERATOR_URL` to its local connection only. For a legacy installation, preserve an approved copy of the last complete format 3 snapshot as the one-time input before retiring its timer. Keep all data beneath a private directory outside the build context.
3. Run the import below from the locked checkout. Verify the original count and compare UUIDs, keys, paths, dates, titles, download IDs and exact Markdown per UUID against the personal API after reader setup. Fail on any mismatch. Keep only counts and hashes in receipts.

```sh
node scripts/personal-knowledge.ts import "$SNAPSHOT"
```

4. Stream a custom-format database dump into encrypted storage. Keep the recovery key separately. Restore with `pg_restore --exit-on-error --no-owner --no-acl` into another empty database as its dedicated owner. Compare revisions, current rows and collection metadata. Require zero requests, grants and studio data before using this seed. Compare the snapshot checksum again before activation. If it has changed, reconcile the intended starting point with the owner. Never reimport over an active collection.
5. The initial revision records provenance. History starts at version one. The seed covers Markdown in the reader, including notes with IDs outside frontmatter. Attachments and prior Git commits stay outside Intelli. Literal text and RE2 search work immediately. The worker builds the semantic index after startup.

## Connect an MCP client

A legacy gateway starts with empty access and delegation objects. Keep them empty until the gateway, approved client ID and expiry are ready. Existing installations should preserve their current settings. Keep the gateway connection private and follow the [private API guide](../studio.md).

1. Configure a private gateway with a unique bearer token and the instance's HTTPS API origin. In `backend/remote/access.json`, set `enabled` to true, `audience` to `intelli-mcp`, `owner` to `studio` and `clients` to an array of objects with `id` (starting with `composio-`), `token` (64 random lowercase hex characters) and `expiresAt` (UTC ISO timestamp). The owner and client prefix are existing protocol values. Keep this file owned by 1000:1000 with mode 0600.
2. Grant only approved capabilities to that client in `intelli_personal`. Use bound psql variables with an approved deadline no later than the connection expiry. The example enables reads, captures and revisions. Omit any unapproved capabilities.

```sql
INSERT INTO kb_grants(owner,collection,client,capability,expires_at)
SELECT 'personal','personal', :'client', capability, :'expires_at'::timestamptz
FROM unnest(ARRAY['read','capture','revise']) AS capability;
```

3. Set `backend/remote/grants.json` to an object containing the matching `clientId`, `knowledge` set to `personal` and `personal` set to boolean true. Preserve unrelated delegations. Use the same private file permissions. Keep existing protocol identifiers when upgrading. Removing the delegation stops note access.
4. Verify anonymous refusal, tool discovery, standard workspace reads and authorized Knowledge Base reads. With an approved test note, verify direct capture, receipt, a new session, version-checked edit, conflict rejection and the same UUID in the browser and the individual download. Check that held requests cannot execute. Do not use personal data in public status reports.

## Retire legacy installations

After verifying the import, encrypted restore, owner route and MCP readback, confirm the old service is inactive and its runtime directory contains only the obsolete snapshot. Use `systemctl clean --what=runtime intelli-projection.service` before removing the old unit files. Uninstall `intelli-projection.timer` and `intelli-projection.service`, reload systemd and verify both units are absent. Remove the old projector, helper and projector-only dependencies from the reader installation. Preserve historical release evidence privately outside the running service. Confirm the reader still shows the same revision and count. Leave the separate Git repository untouched. Skip this procedure on new installations.

## Operation and recovery

Monitor the worker heartbeat (`checked_at`), request age and API health. A database or API failure makes the reader unavailable. Restore connectivity and verify the revision before retrying reads. Check the original receipt before retrying a save.

Back up `intelli_personal` regularly and before upgrades. Stream `pg_dump -Fc` into encrypted storage without a plaintext dump on disk. Retain an off-host copy and keep recovery keys separately. Preserve the role definitions and permissions securely. Restore with `pg_restore --exit-on-error` into an isolated cluster with the required roles and an empty database. Compare collection revisions, current UUIDs, keys, Markdown digests, historical revisions, requests, journal and grant state at the backup point. Run the owner and MCP checks with synthetic bindings in isolation. Never connect a recovery worker to production.

For full recovery, withdraw delegation, stop writes and preserve newer data. Reconcile receipts and recheck grant expiries before resuming. For an older portable copy, `node scripts/personal-knowledge.ts restore "$EXPORTS/$REVISION"` imports the verified manifest and Markdown into a fresh empty database as version one. It cannot recover prior versions, grants or request history.
