# Private sample release

This guide covers the standalone site. For an existing [three-service studio](studio.md), keep the studio Compose file and follow its update and recovery steps. Both installations use the same reviewed static image and approval receipt.

The web root contains Today, the studio review, sample SEC Filing Analysis and a release identifier. Each browser stores its own research at its own origin. Keep the HTTPS hostname and port stable across upgrades. Do not use this edition for personal records.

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

## First installation and updates

1. Read the host and personal operations instructions. Inspect `docker compose ls`, `docker ps`, `ss -ltn`, `tailscale status --json` and `tailscale serve status --json` privately. Choose unused application and HTTPS ports. Check effective grants including broad rules, device shares and Funnel settings. If the intended owner cannot be isolated, leave the listener off.
2. Put `compose.yaml` and `promote.sh` in the dedicated `/docker/personal/intelli` directory. Keep a private `.env` there with the chosen numeric `INTELLI_PORT`. Save the previous image ID and its receipt before an upgrade. Keep all previous approved images needed for rollback. Copy the new successful receipt into that directory under a versioned filename.
3. In the installed directory, set `APPROVED_ID` from the owner's approval and `RECEIPT` to the matching file. Run `sh promote.sh "$RECEIPT" "$APPROVED_ID"`. The script checks both values before Compose can change the service. Export `INTELLI_IMAGE="$APPROVED_ID"` for subsequent Compose commands. Check `docker compose ps`, `docker compose logs --tail 20 web` and the loopback responses for `/`, `/version.txt` and `/filing-desk.html`. Record the working `INTELLI_IMAGE` alongside `INTELLI_PORT` in the private `.env`.
4. Only for a new dedicated listener, set `HTTPS_PORT` and `INTELLI_PORT` in the shell to the verified numbers. Run `tailscale serve --bg --https="$HTTPS_PORT" "http://127.0.0.1:$INTELLI_PORT"`. Confirm the route and absence of public exposure. Preserve all unrelated routes.
5. On the authorized phone and laptop, open the same HTTPS origin, compare `/version.txt`, open a sample and reload a saved shortlist. Check denial from an unapproved tailnet client and an external client. Verify direct remote access to the application port fails. Record the checks, image ID, route and recovery reference in `/docker/CHANGELOG.md`. A local browser test cannot establish tailnet policy.

## Recovery

If access is broader than intended, immediately withdraw only this dedicated listener with `tailscale serve --https="$HTTPS_PORT" off`. Verify the other routes remain intact. For an initial failure stop only the Intelli service with `docker compose stop web` from its installed directory with the attempted image ID exported.

For a broken replacement, run the promotion command with the previous approved ID and its saved receipt. Restore the corresponding `.env` entry. Verify the version, working pages and previously saved shortlist at the same origin. Record the rollback. This stateless procedure cannot recover browser storage cleared by the user.

## Post-release cleanup on the Intelli VPS

After the app-only Komodo release passes live verification, finish the mandatory cleanup section of `/docker/personal/intelli/KOMODO.md`. Install the reviewed standalone [cleanup script](../scripts/post-release-cleanup.ts) beside that runbook with root ownership and mode 0700. Use Node 22.20+ and run it on the host from the service directory. Keep deployment files and the report off Git.

Use the rollout directory name, which must identify a verified release with `env.approved`, `env.before` and `recovery.sha256`. Put disposable build logs in a root-only `scratch/` directory inside that rollout. Keep durable release evidence outside it. Preview first. For each superseded test image, supply its full ID only after checking other projects, review status, rollback references and pending work.

```sh
node post-release-cleanup.ts "$release" --dry-run
node post-release-cleanup.ts "$release" --apply
```

Optional image IDs go after the mode flag in both runs. The tool verifies the live pair, previous pair, Docker references and recovery checksums. It limits image deletion to explicitly selected Intelli review builds. It never removes worktrees, backups, volumes, branches or a shared Docker cache. Finish the human checks in the host runbook and record the measured change.
