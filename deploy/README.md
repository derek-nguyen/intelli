# Self-host Intelli

Start with Docker Engine and a recent Docker Compose v2 or newer on a machine you trust. Use Linux containers. Download and unpack the [source](https://github.com/derek-nguyen/intelli/archive/refs/heads/main.zip) or clone it. The initial build needs internet access to Docker Hub and npm. Docker runs the build, the database setup and the app. There are no required environment variables.

## New installation

```sh
git clone https://github.com/derek-nguyen/intelli.git
cd intelli
docker compose up -d
```

1. Open [Intelli](http://localhost:3000) on the same computer. For a remote machine, forward the port with `ssh -N -L 3000:127.0.0.1:3000 user@server` first.
2. Create the single owner account with a username and a password of at least 12 characters. Store them in a password manager. There is no email recovery. Anyone with access to the loopback endpoint can claim an uninitialized installation. Complete this step before enabling remote access.
3. Open the Knowledge Base. The welcome note should appear. Use **Settings** to connect an agent, or open **Workspace** and **Goals** to review projects and progress.

Check startup with `docker compose ps` and `docker compose logs --tail 50 app worker db`. Expect three healthy services. If port 3000 is busy, put `INTELLI_PORT=3100` in a file named `.env` beside [compose.yaml](../compose.yaml) and use port 3100 for the browser, tunnel and client. Keep the same hostname for sign-in and opening note links.

## Connect an MCP client

1. In [Settings](http://localhost:3000/settings), name your agent and choose how long its token should work. Tokens can read the workspace and all notes. Select **Also allow creating and editing notes without review** only for an agent you trust to write.
2. Choose **Create token**. Copy the token once to your client’s secret store. Configure **Streamable HTTP** with the endpoint shown in Settings, normally `http://localhost:3000/mcp`, and use the token as a bearer credential. The client must be able to reach that address. Localhost inside a different container points to that container.
3. For Codex, supply the token in `INTELLI_MCP_TOKEN` in the environment that launches Codex. Register the server once.

```sh
codex mcp add intelli --url http://localhost:3000/mcp --bearer-token-env-var INTELLI_MCP_TOKEN
```

Ask the agent to save a note with a unique phrase, wait for verification and return its link. Start a new conversation and ask for that phrase. Check the UUID and text against the browser. See the [tool examples](../doc/knowledge-base.md#notes-through-mcp) for exact requests. Revoke a lost token in Settings and create a replacement. Signing out ends your browser session independently.

For local files, point `INTELLI_MCP_URL` at the same endpoint and use the [note attachment helper](../doc/knowledge-base.md#one-command-per-file) on the agent host. It uses the same token permissions and needs no extra service.

## Optional configuration

| Variable | Default | Use |
| --- | --- | --- |
| `INTELLI_PORT` | `3000` | Loopback port on the host |
| `INTELLI_ORIGIN` | empty | Exact external HTTPS origin after owner setup |
| `INTELLI_OIDC_FILE` | disabled | Absolute path to an optional private JSON file read only by app |
| `INTELLI_MODEL_DOWNLOAD` | `auto` | Use `off` for literal search without downloading or indexing the model |
| `INTELLI_RUNTIME_IMAGE` | `intelli:local` | Shared runtime image for app and worker |
| `INTELLI_PULL_POLICY` | `build` | Build from source. Use `never` with an already loaded, matching image |

The worker downloads an integrity-checked model from Hugging Face and indexes notes locally. No note content is sent to the model host. Search returns literal matches while the model or index is unavailable. A failed download retries every five minutes. Run `docker compose up -d` after configuration changes.

For remote use, first claim the instance through localhost. Then set, for example, `INTELLI_ORIGIN=https://intelli.example.org` without a trailing slash. Restart the app with `docker compose up -d --no-deps app`. Forward that exact HTTPS host through a trusted TLS reverse proxy to the loopback port, preserving Host, Origin and Authorization. Use the HTTPS address for both browser and clients. Sign in again. Keep the proxy disabled during first setup. Intelli ignores forwarded identity headers and refuses first setup in HTTPS mode. An SSH tunnel works without a proxy or external domain.

### Optional OpenID Connect sign-in

First claim the owner on localhost and verify password recovery on the external HTTPS origin. Register one confidential web client with the exact redirect URI `https://intelli.example/auth/oidc/callback`. Replace the example origin with `INTELLI_ORIGIN`, including any port. The issuer must support discovery, the openid scope, S256 PKCE, client secret basic authentication and RS256 signed ID tokens.

1. Obtain the owner's exact subject from the provider for this client. An email or a display name can change. Keep client registration and subject selection under operator control.
2. Create a private JSON file outside the checkout, readable by the container's UID or GID 1000. For rootful Docker on Linux, keep the parent directory root-only and the file owned by root with group 1000 and mode 0440. Use a secret manager or private editor. Replace all example values.

   ```json
   {
     "issuer": "https://identity.example",
     "clientId": "intelli",
     "clientSecret": "replace-with-the-issued-secret",
     "subject": "owner-subject",
     "label": "Company SSO"
   }
   ```

3. Set `INTELLI_OIDC_FILE` to that absolute host path. Recreate app with `docker compose up -d --no-deps --force-recreate --wait app`. Enable HTTPS from app to the provider for discovery, signing keys and code exchange. Keep callback queries out of request logs.
4. In a fresh browser choose **Continue with Company SSO** and verify Settings, logout and refusal for another user. Confirm password sign-in still works. Existing MCP tokens remain separate. The provider label is optional.

For Tailscale tsidp, use its private issuer, a dedicated client and the signed user subject. Set the label to Tailscale. Keep the dashboard restricted to administrators. For rotation replace the private file and recreate app. To disable OIDC, unset the file setting and recreate app. Keep the owner password and client recovery material separate from database backups. Existing sessions retain their normal lifetime.

## Storage and recovery

The worker creates the attachment schema on startup. For upgrades, back up first and update the worker before enabling the new app. Review existing tokens because personal read and edit grants extend to files. Include file growth in backup planning. To roll back, stop writes, preserve the current database and restore compatible app and worker images together without dropping the attachment schema. Old clients retain Markdown access but cannot show the files.

The [architecture](../doc/architecture.md) describes each service. Keep the project name stable. The `data` volume holds PostgreSQL, including sessions, token hashes, grants, queued writes, notes, history and indexes. The `app-auth` and `worker-auth` volumes contain separate database credentials. The `model` cache is replaceable. Never use `docker compose down -v` on an installation you intend to keep.

- Use `docker compose stop` and `docker compose start` to pause and resume. A normal `docker compose down` preserves named volumes.
- Schedule encrypted backups outside this stack. For a cold backup, stop all three services, snapshot `data`, `app-auth` and `worker-auth` together with ownership and modes intact, then restart. Record the release and configuration privately with the backup.
- Rehearse restoring that set to empty volumes in isolation using the same release and PostgreSQL major version. Restore before first startup. Verify login, note IDs, revisions and a cross-session save. With the original file source disconnected, compare attachment IDs, names, sizes and SHA-256 checksums from both the owner download and a new authorized MCP session against the original manifest. Check that the ZIP opens offline. A restored snapshot can revive old sessions and tokens. Review access before reconnecting clients.

## Update one service

Back up before updating. For a complete upgrade, unpack the reviewed release over a clean checkout, retain the configuration and project name, then run `docker compose up -d --build --wait`. Check the [changelog](../CHANGELOG.md) for migration instructions. Avoid running an older binary against an incompatible schema.

For an app-only change compatible with the running worker and schema, run `docker compose build worker` to build the common image, then `docker compose up -d --no-deps --no-build --force-recreate --wait app`. Check that the worker and database container IDs stayed the same. A previous compatible image can be selected with `INTELLI_RUNTIME_IMAGE` and `INTELLI_PULL_POLICY=never`.

## Migrate an existing installation

**Do not run the fresh-install command over an older managed stack.** An existing project named `intelli` could reuse the wrong volumes or replace running containers. Keep that deployment pinned. Its mounts, clients and credentials are installation-specific.

1. Preserve the working configuration and verified encrypted backup. Rehearse on an isolated host. There is no automatic conversion from the legacy studio or gateway.
2. Have the operator restore application data and history under the new roles, excluding old authentication bindings. Use an empty destination for a database transfer. Never let two workers process the same queue. Verify UUIDs, revisions, counts, links, pending requests and workspace records. See [operator notes](knowledge/README.md).
3. Claim the owner locally, issue fresh MCP tokens, and test browser and agent access. Freeze old writes and reconcile any final changes before switching clients. Keep the previous route and backup available. If rollback is necessary, stop writes, preserve any new records, and restore the prior route and services.

## Maintainer checks

The [managed studio runbook](studio.md) concerns an existing installation. The following static preview checks are for maintainers.

## Prepare a candidate

Use a trusted checkout on the intended Docker host. Run the following from the repository root with Docker Compose, Node.js 22.20+, Python 3.9+ and Chromium available.

```sh
npm ci
python3 scripts/build.py
git diff --exit-code -- filing-desk.html today.html review.html
npx --no-install openspec validate --all --strict --no-interactive
python3 scripts/check_release.py
```

The workflow runs the same checks in isolation. It has no deployment credentials. The script runs offline regressions, builds the sample from an allowlist, inspects image layers, starts a disposable loopback service and rehearses failure and rollback. It leaves the tested image locally and writes its full Docker ID to `dist/tested-image.txt` only on success. A failed run removes the current receipt. Preserve earlier approved receipts separately for recovery.

For a static preview alone, `python3 scripts/build.py --hosted --version preview` recreates `dist/hosted/`. Never serve the repository root. The static preview cannot authorize promotion.

Use the commit in `version.txt` to identify the source. A dirty checkout gets a unique local suffix. Prefer a clean reviewed commit for rollout. Show the owner the build version and full image ID. Only promote the exact locally tested image after the owner approves that ID. A receipt is a local record of checks, not a signature. Only the trusted operator may write receipts or use Docker.

## Post-release cleanup on the Intelli VPS

After the app-only Komodo release passes live verification, finish the mandatory cleanup section of `/docker/personal/intelli/KOMODO.md`. Install the reviewed standalone [cleanup script](../scripts/post-release-cleanup.ts) beside that runbook with root ownership and mode 0700. Use Node 22.20+ and run it on the host from the service directory. Keep deployment files and the report off Git.

Use the rollout directory name, which must identify a verified release with `env.approved`, `env.before` and `recovery.sha256`. Put disposable build logs in a root-only `scratch/` directory inside that rollout. Keep durable release evidence outside it. Preview first. For each superseded test image, supply its full ID only after checking other projects, review status, rollback references and pending work.

```sh
node post-release-cleanup.ts "$release" --dry-run
node post-release-cleanup.ts "$release" --apply
```

Optional image IDs go after the mode flag in both runs. The tool verifies the live pair, previous pair, Docker references and recovery checksums. It limits image deletion to explicitly selected Intelli review builds. It never removes worktrees, backups, volumes, branches or a shared Docker cache. Finish the human checks in the host runbook and record the measured change.
