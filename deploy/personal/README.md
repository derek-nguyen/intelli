# Personal Knowledge Base cutover

The owner reader and the four private MCP note tools share one Intelli collection after activation. The database owns current notes, history and receipts. The worker applies requests and updates its heartbeat. A separate read-only API serves the owner through a private Unix socket. See the [architecture](../../doc/knowledge-base.md#personal-architecture). No service in this setup reads or writes a Git repository. The synthetic publisher, reviewer and studio retain their own database and permissions.

## Upgrade an existing personal database

Use this path for an active personal collection. Skip the seed import, role setup for MCP and grant creation below. Keep existing client permissions and expiry dates.

1. Record the approved images, worker configuration, reader files and unit. Rehearse the candidate using isolated storage. Run `node tests/personal.ts` and `node tests/library.ts --browser` after building. The worker command is now `run` without directory arguments. The old `project` command is retired.
2. Before changing production, make a fresh encrypted database backup and verify an isolated restore as described under [recovery](#operation-and-recovery). Coordinate an approved rollout under the Komodo lock. Keep PostgreSQL and the unrelated publisher running.
3. Follow [reader setup](#reader-setup) and start the reader API before switching the owner proxy. Replace the worker with the approved image and command. Check for one worker, current heartbeat and completed receipts. Install the paired reader assets and [systemd unit](intelli-library.service), reload systemd and restart the owner reader. Verify the same UUIDs, count, revision, favorites and exact download bytes. Test anonymous denial and authorized reads across sessions.
4. If verification fails, stop the new services and restore the prior worker command, mounts, image, proxy files and unit. Allow the previous worker to rebuild its view from the current database. Preserve all newer writes.
5. Only after recovery and live checks pass, confirm no running container or systemd unit uses the previous `personal/view` and `personal/exports` paths. Inspect both directories for unrelated files, extra mounts or symlinks outside the managed tree. Remove only the obsolete `library.json`, generated revision directories and their `current` pointer. Keep private configuration, encrypted backups, release records and the separate Git vault. Restart and confirm no files regenerate. A later rollback to the file worker needs empty private directories with the old ownership and modes.

## Personal semantic indexing

1. Rehearse with the pinned local MiniLM files. Set `INTELLI_KB_MODEL` to the model directory on the test host. Run `node tests/personal.ts` with the Horizon test variables below. Check a semantic match and a separate pattern hit from the same search.
2. After review, deploy the compatible Horizon catalog first. Its personal search schema accepts both API versions. Keep the existing connection and permissions. Follow the approved API rollout, then update only the personal worker in its separate project. The worker needs the same read-only model directory as the private API. Keep the web reader and database running.
3. On first startup the dedicated operator adds a nullable `semantic_index` JSONB column to `kb_collections`. The migration has a short lock timeout and retries in the indexing thread. No reader grant changes or reimport are needed. Include derived vectors in capacity and encrypted backup checks.
4. Use the original authorized MCP connection to check `search_notes` with a paraphrase and an independent `pattern`. Confirm that `index.indexed` reaches `index.total`, the state is `ready`, the overall result is `complete`, and both methods appear in `matchedBy` across the results. Compare the IDs and passages to the expected notes. Check freshness separately.

The worker commits groups of up to 32 distinct embeddings. It retries after failure, reuses completed work after restart and rechecks stored coverage every 15 minutes. A new note generation invalidates old readiness immediately. Verify receipts independently of indexing. If coverage stops advancing, check worker health, operator migration permissions and the read-only pinned model files. Never change the personal collection marker to force readiness.

For rollback restore the previous worker and app images under the usual lock before reverting the Horizon catalog. Keep all note revisions and the additive column. The previous builds ignore it and continue serving literal search. The next enabled worker reconciles the current generation.

## Reader setup

- Apply [reader.sql](reader.sql) once as the database administrator in `intelli_personal` with `psql -v ON_ERROR_STOP=1`. Use a private password prompt for `intelli_personal_web` and enable LOGIN. The web role only needs SELECT on the two current-state views. It must have no role memberships or base table access.
- Reserve unused UID and GID 1003 for the API. If they conflict, adjust Compose, the matching supplementary group in the systemd unit and directory ownership together. Under the root-only `personal` parent create `reader-config` (0700) and `reader-socket` (0750) owned by 1003:1003. Put only `INTELLI_WEB_DATABASE_URL` in `reader-config/env` (0600, API-owned), using the web role and database loopback address. Keep the owner login and host outside both directories.
- Set `INTELLI_BACKEND` to the protected backend root, `INTELLI_DB_CONTAINER` to the running database container ID and `INTELLI_API_IMAGE` to the approved image. From the reviewed checkout use `docker compose -f deploy/personal/compose.yaml up -d --pull never reader` followed by the same command for `worker` during activation. Check `reader-socket/api.sock` is a group-accessible Unix socket with no other-user access. Neither service publishes ports. Recreate both services if the database container ID changes.
- The owner proxy validates private HTTPS identity before forwarding reads. Keep its socket directory private and bind only the API socket directory and web assets. Verify the reader fails closed if the API stops. Agent note tasks use the authorized MCP connection. This rollout leaves agent networking and host privileges unchanged.

## Rehearse before activation

1. Build the [studio image](../studio.md) and matching [private reader](../library/README.md). Use reviewed source for the separate Horizon gateway. Compare `node scripts/horizon-catalog.ts` byte-for-byte with its `horizon/catalog.json`. Set `INTELLI_HORIZON_TEST_DIR` to that horizon directory and `INTELLI_HORIZON_PYTHON` to its Python interpreter. Run `node tests/personal.ts` to exercise fresh FastMCP clients, PostgreSQL, the actual worker and Markdown export with synthetic credentials. Also run `bash tests/horizon-studio.sh` with the variables in the studio guide.
2. Use a disposable PostgreSQL 17 instance without public listeners. Create a fresh database named `intelli_personal` with a dedicated owner. Set `INTELLI_PERSONAL_OPERATOR_URL` to its local connection only. For a legacy installation, preserve an approved copy of the last complete format 3 snapshot as the one-time input before retiring its timer. Keep all data beneath a private directory outside the build context.
3. Run the import below from the locked checkout. Verify the original count and compare UUIDs, keys, paths, dates, titles, download IDs and exact Markdown per UUID against the personal API after reader setup. Fail on any mismatch. Keep only counts and hashes in receipts.

```sh
node scripts/personal-knowledge.ts import "$SNAPSHOT"
```

4. Stream a custom-format database dump into encrypted storage. Keep the recovery key separately. Restore with `pg_restore --exit-on-error --no-owner --no-acl` into another empty database as its dedicated owner. Compare revisions, current rows and collection metadata. Require zero requests, grants and studio data before using this seed. Compare the snapshot checksum again before activation. If it has changed, reconcile the intended starting point with the owner. Never reimport over an active collection.
5. The initial revision records provenance. History starts at version one. The seed covers Markdown in the reader, including notes with IDs outside frontmatter. Attachments and prior Git commits stay outside Intelli. Literal text and RE2 search work immediately. The worker builds the personal semantic index after startup.

## Activate after review and owner approval

Keep the existing reader, remote environment and delegation files, prior approved image IDs and Horizon revision for recovery. Use the Komodo checkout lock and exact tested image approval. Coordinate the worker separately. Do not replace the running database or alter the independent studio publisher.

1. Restore the verified seed under a dedicated non-superuser owner in a new `intelli_personal` database on the private cluster. Revoke public connection privileges. Run [roles.sql](roles.sql) as the database administrator with `psql -v ON_ERROR_STOP=1`. Use private password prompts and enable LOGIN for the two remote roles after setting their passwords. Keep the operator credential out of the app. Restrict these roles to their intended database and verify they cannot read studio records.
2. Create a root-only `personal` directory and a private `config` subdirectory owned by 1000:1000 (0700). Put `INTELLI_PERSONAL_OPERATOR_URL` and the existing `INTELLI_REMOTE_FILE` and `INTELLI_GRANTS_FILE` paths under `/run/remote` in `personal/config/env` (0600, worker-owned). Follow [reader setup](#reader-setup) and check the worker heartbeat.
3. Prepare `INTELLI_PERSONAL_DATABASE_URL` for the read role and `INTELLI_PERSONAL_ACTION_DATABASE_URL` for the append role in the remote service's private env. These are additional connections. Leave the studio URLs intact. Deploy the approved API using the manual app-only procedure. Roll out the matching Horizon revision with its existing authentication and private network settings. Verify existing studio behavior while personal delegation is absent.
4. Reconcile outstanding studio receipts. On legacy hosts, disable and stop `intelli-projection.timer`, wait for any running projection to finish and recheck the original snapshot checksum. Install the paired reader assets and the replacement [reader unit](intelli-library.service) in full. Reload systemd and restart the reader. Check the existing owner route, favorites, downloads and denial for another identity. Confirm the running unit connects to the private API socket and the reader revision matches the database.
5. Verify the original connection's authenticated client and expiry. Create fresh scoped grants in the personal database using bound psql variables. Use an approved expiry no later than the connection expiry. Do not copy synthetic grants. Retain unrelated delegations. Atomically set the matching client's `knowledge` to `personal` and `personal` to boolean true in its private grants file. Removing the delegation stops access. Restarting the gateway alone grants nothing.

```sql
INSERT INTO kb_grants(owner,collection,client,capability,expires_at)
SELECT 'personal','personal', :'client', capability, :'expires_at'::timestamptz
FROM unnest(ARRAY['read','capture','revise']) AS capability;
```

6. Verify anonymous refusal, original Composio tool discovery, normal studio reads and owner-authorized personal reads. With an approved test note, verify direct capture, receipt, a new session, version-checked edit, conflict rejection and the same UUID in the browser and the individual download. Check that held requests cannot execute. Do not use personal data in public status reports.

## Retire legacy installations

After verifying the import, encrypted restore, owner route and MCP readback, confirm the old service is inactive and its runtime directory contains only the obsolete snapshot. Use `systemctl clean --what=runtime intelli-projection.service` before removing the old unit files. Uninstall `intelli-projection.timer` and `intelli-projection.service`, reload systemd and verify both units are absent. Remove the old projector, helper and projector-only dependencies from the reader installation. Preserve historical release evidence privately outside the running service. Confirm the reader still shows the same revision and count. Leave the separate Git repository untouched. Skip this procedure on new installations.

## Operation and recovery

Monitor the worker heartbeat (`checked_at`), request age and API health. A database or API failure makes the reader unavailable. Restore connectivity and verify the revision before retrying reads. Check the original receipt before retrying a save.

Back up `intelli_personal` regularly and before upgrades. Stream `pg_dump -Fc` into encrypted storage without a plaintext dump on disk. Retain an off-host copy and keep recovery keys separately. Preserve the role definitions and permissions securely. Restore with `pg_restore --exit-on-error` into an isolated cluster with the required roles and an empty database. Compare collection revisions, current UUIDs, keys, Markdown digests, historical revisions, requests, journal and grant state at the backup point. Run the owner and MCP checks with synthetic bindings in isolation. Never connect a recovery worker to production.

For full recovery, withdraw delegation, stop writes and preserve newer data. Reconcile receipts and recheck grant expiries before resuming. For an older portable copy, `node scripts/personal-knowledge.ts restore "$EXPORTS/$REVISION"` imports the verified manifest and Markdown into a fresh empty database as version one. It cannot recover prior versions, grants or request history.
