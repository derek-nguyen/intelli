# Intelli on Komodo and Horizon

These notes apply only to the existing managed gateway. New installations use the [public Compose guide](README.md) with native MCP. Keep the existing managed deployment pinned until the operator has rehearsed migration. The manual Komodo procedure `deploy-intelli` targets only `app` after migration. Keep builds, automatic updates, pulls, webhooks, force recreation and database redeployment disabled. Follow the installed VPS runbook for the current stage.

| Component | Responsibility |
| --- | --- |
| Horizon | Native FastMCP tools for the existing Composio connection. Private HTTPS to the API only. |
| app | [Launcher](../server/studio.ts), internal reviewer and local MCP on 4310, approved static sample on 8080 and the [private API](../doc/ontology-api.md#private-api-for-horizon) on 4311. |
| db | PostgreSQL and the shared network namespace. Existing volume and loopback mappings stay in place. Never publish 5432 or 4310. |
| worker | Applies Knowledge Base edits and indexes passages. Roll it out independently of the app in the same Compose project. |
| External studio publisher | Independently checks grants, evidence and owner review before publishing. Keep its code, queue and deadline coordinated with each API release. |

## Build from the repository root

Use a fresh private receipt path outside the build context. The final image includes runtime dependencies, the Goals bundle, the ontology and the server. Use the same candidate for rehearsal and promotion.

```sh
receipt="$(mktemp -d)/image-id"
npm ci
npm run typecheck
npm run test:api
docker build -f deploy/api.Dockerfile --iidfile "$receipt" .
docker image inspect "$(cat "$receipt")" --format '{{.Id}} {{.Config.User}}'
```

The Dockerfile-specific ignore file lists permitted build inputs. Keep runtime files outside the checkout. On a host without Docker's default build bridge, provide a working build network for locked dependency downloads. The Goals build has networking disabled.

## Prepare the studio

Keep the existing `INTELLI_VOLUME`, approved `INTELLI_IMAGE`, `INTELLI_PORT` and `INTELLI_MCP_PORT` in the host environment. The last name preserves the existing port mapping for the private HTTP API. Pin `INTELLI_API_IMAGE` to the tested candidate after approval. Keep the static image in Docker's cache and match its ID to its test receipt.

- Mount the PostgreSQL administrator password directory only in db. Retain its existing database and loopback network.
- Mount `backend/app` as /run/app with mode 0700 and owner 1001. Keep reviewer settings in env and access.json. If the external publisher uses the existing app environment file, retain its independent mount and verify read access under the publisher UID before switching. Keep that file inaccessible to the private API through the parent directory.
- Mount `backend/remote` as /run/remote with mode 0700 and owner 1000. The worker also reads client bindings and delegation files. Keep its operator credential in its own mount. Mount the pinned local model read-only at /run/model. Never pass reviewer settings through the container environment.
- The launcher starts with only SETUID and SETGID, removes supplemental groups and starts the reviewer and remote API as UIDs 1001 and 1000. It then runs as UID 1002. Each child reads only its own environment file. A child exit stops the studio app. Verify all three managed app processes have zero effective capabilities.

## Rehearse

Run `npm run build:goals`, `npm run typecheck`, `npm run test:api`, `npm run test:knowledge` with the pinned model and `bash tests/reviewed/check.sh`. Compare the generated catalog with Horizon's reviewed JSON. Use a disposable database for write tests.

Set `INTELLI_LEGACY_COMPOSE` to the archived managed studio template and run `bash tests/horizon-studio.sh` on the Docker host with local candidate and approved sample IDs, `SAMPLE_VERSION`, `HORIZON_TEST_DIR` (the gateway horizon directory), and `HORIZON_PYTHON` (its virtual environment interpreter). If the sample predates the checkout, set `HOSTED_TEST` to the matching release's tests/hosted.ts with its offline page alongside the tests directory. The rehearsal checks both transports, a repeated synthetic report, a held request, process isolation, web storage and listener failure recovery. It never uses production credentials.

## Switch and recover

Use the [single-project migration](README.md#migrate-an-existing-installation) for the first switch. Preserve the running database and external publisher. Keep the manual Komodo action scoped to `app` with `--no-deps --wait --wait-timeout 90 --no-build --pull never`. For a worker release, coordinate a separate service update in the same project. Verify both image IDs, operator approval and the rollback baseline before applying any change.

Use the archived launcher checks until migration. Confirm the protected reader socket, owner route, app health, worker heartbeat, original database ID, held requests, publisher and existing gateway grants. On a failed check restore the previous approved service pins and matching reader assets. For the initial handoff follow the split-installation rollback steps in the migration guide. Never replace current data with an older copy.
