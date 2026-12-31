# Intelli on Komodo and Horizon

The [studio template](compose.studio.yaml) keeps one Compose project named `intelli`. The manual Komodo procedure `deploy-intelli` targets only `app` after migration. Keep builds, automatic updates, pulls, webhooks, force recreation and database redeployment disabled. Follow the installed VPS runbook for the current stage.

| Component | Responsibility |
| --- | --- |
| Horizon | Native FastMCP tools for the existing Composio connection. Private HTTPS to the API only. |
| app | [Launcher](../server/studio.ts), internal reviewer and local MCP on 4310, approved static sample on 8080 and separate [private API](../doc/ontology-api.md#private-api-for-horizon) on 4311. |
| db | PostgreSQL and the shared network namespace. Existing volume and loopback mappings stay in place. Never publish 5432 or 4310. |
| External publisher | Independently checks grants, evidence and owner review before publishing. Keep its code, queue and deadline coordinated with each API release. |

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
- Mount `backend/remote` as /run/remote with mode 0700 and owner 1000. Only this process receives remote role URLs, connection bindings and delegation files. Mount the pinned local model read-only at /run/model. Never pass reviewer settings through the container environment.
- The launcher starts with only SETUID and SETGID, removes supplemental groups and starts the two services as separate users. It then runs as UID 1002. Each child reads only its own environment file. A child exit stops the studio app. Verify all three running processes have zero effective capabilities.

## Rehearse

Run `npm run build:goals`, `npm run typecheck`, `npm run test:api`, `npm run test:knowledge` with the pinned model and `bash tests/reviewed/check.sh`. Compare the generated catalog with Horizon's reviewed JSON. Use a disposable database for write tests.

Run `bash tests/horizon-studio.sh` on the Docker host with local candidate and approved sample IDs, `SAMPLE_VERSION`, `HORIZON_TEST_DIR` (the gateway horizon directory), and `HORIZON_PYTHON` (its virtual environment interpreter). If the sample predates the checkout, set `HOSTED_TEST` to the matching release's tests/hosted.ts with its offline page alongside the tests directory. The rehearsal checks both transports, a repeated synthetic report, a held request, process isolation, web storage and listener failure recovery. It never uses production credentials.

## Switch and recover

1. Record both project revisions, image IDs, ports, healthy database ID, vault refs, grants and held receipts. Verify a paired database and vault backup. Reconcile interrupted writes. Preserve the prior environment, Compose file and manual procedure.
2. Apply the [transition overlay](compose.transition.yaml) to the installed three-service file with the approved `INTELLI_TRANSITION_IMAGE`. Target only mcp through Komodo. Verify the old authenticated endpoint and new capabilities on the same private route.
3. Deploy the paired Horizon version to the existing endpoint. Verify scoped discovery, reads and denial through Composio before retiring remote MCP. Leave local reviewer access intact. Never extend grants for testing.
4. Pause new writes, reconcile the queue and stop only the transitional listener. Apply the two-container template preserving the installed database configuration. Switch the procedure to app only and run it with `--no-deps --wait --wait-timeout 90 --no-build --pull never`. Confirm the child deployment, health checks, image mounts, sample bytes, reviewer, publisher, grant deadlines, receipts and database identity. Check anonymous private requests return 401 and authenticated private /mcp no longer works. Retire only the stopped old service after successful checks.
5. On failure restore the prior app and transitional listener with the matching permissions and procedure, then roll Horizon back to the recorded proxy version. Verify authorization, current data and retries before resuming writes. Never restore a stale database or Git bundle over newer work.

For later sample updates, verify the approved web receipt, persist the matching local image ID, then deploy app through Komodo and verify the version and hosted tests. Restore the prior approved pin and repeat to roll back.
