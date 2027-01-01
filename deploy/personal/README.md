# Personal Knowledge Base cutover

The owner reader and the four private MCP note tools share one Intelli collection after activation. The database owns current notes, history and receipts. A separate worker applies requests and publishes the web snapshot and private Markdown. No service in this setup reads or writes a Git repository. The synthetic publisher, reviewer and studio retain their own database and permissions.

## Rehearse before activation

1. Build the [studio image](../studio.md) and matching [private reader](../library/README.md). Use reviewed source for the separate Horizon gateway. Compare `node scripts/horizon-catalog.ts` byte-for-byte with its `horizon/catalog.json`. Set `INTELLI_HORIZON_TEST_DIR` to that horizon directory and `INTELLI_HORIZON_PYTHON` to its Python interpreter. Run `node tests/personal.ts` to exercise fresh FastMCP clients, PostgreSQL, the actual worker and Markdown export with synthetic credentials. Also run `bash tests/horizon-studio.sh` with the variables in the studio guide.
2. Use a disposable PostgreSQL 17 instance without public listeners. Create a fresh database named `intelli_personal` with a dedicated owner. Set `INTELLI_PERSONAL_OPERATOR_URL` to its local connection only. Use an approved copy of the owner's existing format 3 reader snapshot as the one-time input. Keep all data beneath a private directory outside the build context. The export directory must be mode 0700.
3. Run the commands below from the locked checkout. Verify the original count and compare UUIDs, keys, paths, dates, titles, download IDs and exact Markdown per UUID against both the reader view and the export manifest. Fail on any mismatch. Keep only counts and hashes in receipts.

```sh
node scripts/personal-knowledge.ts import "$SNAPSHOT"
node scripts/personal-knowledge.ts project "$VIEW" "$EXPORTS"
```

4. Stream a custom-format database dump into encrypted storage. Keep the recovery key separately. Restore with `pg_restore --exit-on-error --no-owner --no-acl` into another empty database as its dedicated owner. Compare revisions, current rows and collection metadata. Require zero requests, grants and studio data before using this seed. Compare the snapshot checksum again before activation. If it has changed, reconcile the intended starting point with the owner. Never reimport over an active collection.
5. The initial revision records provenance. History starts at version one. The seed covers Markdown in the reader, including notes with IDs outside frontmatter. Attachments and prior Git commits stay outside Intelli. Personal search supports literal text and RE2 patterns across all scopes. Expect a degraded semantic branch until an index is provisioned.

## Activate after review and owner approval

Keep the existing reader, remote environment and delegation files, prior approved image IDs and Horizon revision for recovery. Use the Komodo checkout lock and exact tested image approval. Coordinate the worker separately. Do not replace the running database or alter the independent studio publisher.

1. Restore the verified seed under a dedicated non-superuser owner in a new `intelli_personal` database on the private cluster. Revoke public connection privileges. Run [roles.sql](roles.sql) as the database administrator with `psql -v ON_ERROR_STOP=1`. Use private password prompts and enable LOGIN for the two remote roles after setting their passwords. Keep the operator credential out of the app. Restrict these roles to their intended database and verify they cannot read studio records.
2. Set `INTELLI_BACKEND` to the private backend root, `INTELLI_DB_CONTAINER` to the current database container ID and `INTELLI_API_IMAGE` to the approved candidate. Create a root-only `personal` parent and give uid 1000 its `config` and `exports` directories (0700) and `view` (0755 for the reader bind). Keep the parent inaccessible to other users. Put the operator URL and the same `INTELLI_REMOTE_FILE` and `INTELLI_GRANTS_FILE` paths under `/run/remote` in `personal/config/env` (0600). The private worker shares the loopback namespace and publishes no port. Start it with `docker compose -f deploy/personal/compose.yaml up -d --pull never`. Check the projected revision, manifest and heartbeat before switching readers. Recreate the worker if the database container ID changes.
3. Prepare `INTELLI_PERSONAL_DATABASE_URL` for the read role and `INTELLI_PERSONAL_ACTION_DATABASE_URL` for the append role in the remote service's private env. These are additional connections. Leave the studio URLs intact. Deploy the approved API using the manual app-only procedure. Roll out the matching Horizon revision with its existing authentication and private network settings. Verify existing studio behavior while personal delegation is absent.
4. Reconcile outstanding studio receipts. Disable and stop the old projection timer and wait for any active projection to finish. Install the paired reader assets and the replacement [reader unit](intelli-library.service) in full. Reload systemd and restart the reader. Check the existing owner route, favorites, downloads and denial for another identity. The unit has no dependency on the old projector.
5. Verify the original connection's authenticated client and expiry. Create fresh scoped grants in the personal database using bound psql variables. Use an approved expiry no later than the connection expiry. Do not copy synthetic grants. Retain unrelated delegations. Atomically set the matching client's `knowledge` to `personal` and `personal` to boolean true in its private grants file. Removing the delegation stops access. Restarting the gateway alone grants nothing.

```sql
INSERT INTO kb_grants(owner,collection,client,capability,expires_at)
SELECT 'personal','personal', :'client', capability, :'expires_at'::timestamptz
FROM unnest(ARRAY['read','capture','revise']) AS capability;
```

6. Verify anonymous refusal, original Composio tool discovery, normal studio reads and owner-authorized personal reads. With an approved test note, verify direct capture, receipt, a new session, version-checked edit, conflict rejection and the same UUID in the browser and export. Check that held requests cannot execute. Do not use personal data in public status reports.

## Operation and recovery

Monitor the worker, `checked_at` (stale at one minute), queue age, available disk and inodes. Each new published revision produces a complete directory. Retain verified backups separately, including an off-host copy under the owner's backup policy. Prune old generations only after verification and never remove the current generation. A verified receipt means PostgreSQL committed the change. The web view can lag. On export failure the last complete view stays available. Repair the destination and restart the worker to regenerate the current projection. A damaged generation must be quarantined before retrying.

For full recovery, withdraw delegation, stop writes and the worker, preserve all new data, restore a verified encrypted database backup into isolation and reconcile receipts. Verify access again before resuming. For portable recovery into a fresh empty database, run `node scripts/personal-knowledge.ts restore "$EXPORTS/$REVISION"` with the real directory and manifest. This restores the latest note bytes and identities as version one. It does not restore prior versions, grants or request history.

Before any new writes, rollback may restore the prior approved app, Horizon revision, remote configuration and reader unit with its timer. After writes, preserve the latest Intelli view and database independently. Keep writes disabled until recovery is verified. Never merge personal edits back into Git or overwrite the current database with the original seed.
