# One Intelli application

Use [compose.studio.yaml](compose.studio.yaml) as the installed `compose.yaml` for a private synthetic studio. Keep one project named `intelli`. The [static-only template](compose.yaml) remains available for the standalone sample. When upgrading a static-only project, replace its installed Compose definition and retain the approved web settings. Never start a nested backend project.

| Service | Purpose | Exposure |
| --- | --- | --- |
| app | Approved static sample, local Goals reviewer and API | Private HTTPS reaches only the sample on 8080. Reviewer port 4310 stays inside the shared network namespace. |
| mcp | One authenticated remote listener for views and delegated actions | Loopback host port forwarded to 4311 and one private HTTPS route |
| db | PostgreSQL state and shared loopback namespace | No published database port |

The two Node services use the same API image with different commands and separate credentials. Only the app mounts the reviewer files. It also mounts the approved static image's `site` directory read-only. Docker labels image mounts experimental. Check support on the target host before migrating. The web image remains a separate release artifact and runs no container.

The app starts two HTTP listeners. The web listener preloads exactly five approved files and has no API routes. The reviewer remains on internal loopback. Restarting the app briefly interrupts both. PostgreSQL owns the shared network namespace, so Docker lists both loopback port mappings under `db`. Never publish 4310 or 5432.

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

## Install on a prepared studio

Keep the tested static image and original loopback port in `INTELLI_IMAGE` and `INTELLI_PORT`. Set `INTELLI_API_IMAGE` to the verified API image ID and `INTELLI_MCP_PORT` to the free loopback port assigned to the MCP route. Set `INTELLI_VOLUME` to the **existing** PostgreSQL 17 volume name. Its external declaration prevents silently creating an empty database under a new project name.

Keep the following private directories next to the installed Compose file. Restrict each directory and its files to the corresponding service UID.

- `backend/db/admin` holds the database administrator password for the PostgreSQL container.
- `backend/app/env` sets the local app database URL and `INTELLI_ACCESS_FILE=/run/app/access.json`. The adjacent access file holds the local reviewer and local clients.
- `backend/remote/env` sets the [remote database URLs](../doc/ontology-api.md#remote-access-through-composio-for-you), `INTELLI_REMOTE_BIND=bridge`, `INTELLI_REMOTE_FILE=/run/remote/access.json` and `INTELLI_GRANTS_FILE=/run/remote/grants.json`. Start with authentication configured and grants absent.

## Update just the sample

Use the checks and explicit image approval in the [release guide](README.md). Install [promote.sh](promote.sh) next to the studio Compose file. From the running project, use `sh promote.sh "$RECEIPT" "$APPROVED_ID"`. The script checks the exact local image and updates only `app` in a studio. Persist the approved ID in `INTELLI_IMAGE` after verification. To roll back the sample, use the previous receipt and ID at the same origin.

## Rehearse, promote and recover

1. Check existing project names, volume mounts, private routes and release identifiers. Save the prior configuration. Dump PostgreSQL and compare records and event history after restoring into a separate database.
2. Rehearse with a unique project, scratch storage, synthetic credentials and unused loopback ports. Check the three services, a restart and both listeners. Run `node tests/hosted.ts "$BASE_URL" "$VERSION" --studio` from the repository for read-only browser checks. Verify sample requests cannot reach reviewer files, the API or MCP.
3. When migrating from four services, use the old definition to stop `web`, `mcp` and `app`. Compare the quiesced records and audit history, then stop `db`. Remove only the stopped `app` and `mcp` containers so they can join the replacement database namespace. Keep the stopped `web` for recovery. Never delete the database volume.
4. Install the new configuration, verify the external volume is unused and run `docker compose config --quiet` followed by `docker compose up -d --no-build --wait`. Verify both loopback ports, all five files at the existing HTTPS origin, local review, the Composio connection, grants, records and events. Only then remove the stopped web container.
5. If the switch fails, stop both namespace consumers, remove their stopped containers and stop the replacement database. Restore the saved Compose file, environment and promotion script. Start the previous services against the same current volume and check the original address and history. Restore from a backup only for actual data loss.
