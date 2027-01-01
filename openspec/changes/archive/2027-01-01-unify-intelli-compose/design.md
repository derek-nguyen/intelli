## Context

The API already launches isolated processes under distinct users. The authenticated proxy reaches a read-only process through a private socket. Worker credentials allow writes and must stay outside the app.

## Goals / Non-Goals

Provide one installable Compose file. Preserve the proxy and database schema. Leave the external MCP gateway and backup policy unchanged.

## Decisions

Use service:db in both consumers. Reuse the launcher for the reader with its existing UID and a dedicated environment mount. This preserves database role separation without duplicating the HTTP API or sharing credentials. A separate worker can process accepted requests during app replacement. Keep sample-only rollback checks isolated from installed services.

## Risks / Trade-offs

A failed reader can now affect app availability. Check the protected socket during startup and rehearse failure and recovery. Prevent two workers or socket owners during cutover by stopping the old services first.

## Migration Plan

Stage the single project beside the previous configuration. Verify backups, preserve the db service and volume and switch the app and worker with dependencies disabled. Restore the prior app and stopped services on failure. Never roll back note data.
