# Private Knowledge Base

For the independent database-backed reader and agent workflow use the [personal cutover guide](../personal/README.md). The instructions below describe the older Git-backed reader. Do not enable its timer for the personal database.

The hosted workspace at HTTPS 8452 opens the owner-only reader at `/knowledge` on the same origin. Only the reader receives personal content. Offline files and standalone previews omit the link. The reader shows the local main revision and reads approved folders every two minutes. This does not fetch from a remote, write into Git, feed the studio publisher or change Composio permissions.

## Prepare and verify

1. Use Node 22.20+ in a clean checkout. Run `npm ci`, `npm run build`, `npm run test:browser` and `node tests/library.ts --browser`. Prepare the static sample separately with the [release checks](../README.md). Keep its tested image ID for explicit owner approval.
2. Verify the checkout and owner identity against an existing trusted binding. Confirm private routing, no Funnel and an unused `/knowledge` route. Make an encrypted backup of the source Git branch and paired studio vault and database. Restore into isolated storage and compare the branch, vault refs and database fingerprints. Keep recovery material separate. A same-host backup alone does not protect against losing the host.
3. Install a private directory at `/docker/personal/intelli/backend/library` owned by root with mode 0700. Install `scripts/project-brain.ts` and `scripts/library-notes.ts` together with the locked `node_modules/yaml/` directory from the tested build, preserving its relative path under the private directory. Keep the offline backfill out of the service. Install the single exact Tailscale login in `owner` and `LIBRARY_HOST=fully.qualified.hostname:8452` in `host.env`. Its `web` subdirectory needs mode 0755 with a runnable Node binary named `node`, readable `server/library.ts` and the three `dist/goals/library.*` assets and `dist/goals/fonts/`. Keep the executable and all assets root-owned. Do not copy the vault or personal files into a web root.
4. Review the service units and source path. Install them under `/etc/systemd/system`, reload systemd and start `intelli-library.service`. The projection runs without network access. The unprivileged reader gets a read-only bind of the snapshot under the protected runtime directory. Its socket must be private. Verify missing and incorrect identities fail and the owner sees the expected source revision. Enable the service and `intelli-projection.timer` at boot.
5. Use `tailscale serve --bg --https=8452 --set-path=/knowledge unix:/run/intelli-library/http.sock`. Keep the root sample on loopback. Check the other routes are unchanged. Retire the old 8462 listener only after the new URL passes live checks. From the owner device run `node tests/library-browser.ts https://HOST:8452 --preview` to combine the tested web files with live private HTTPS. After the approved app-only Komodo update, repeat without `--preview`. Verify denial on another identity separately. No browser test replaces a physical device check.

## Finding a note

Use the top bar to switch sections. Home, Goals and Opportunities use sample data. The paired Knowledge Base uses the current committed snapshot. Expand a folder to see its children or select it to search all descendants. On a phone, open **Browse collection**.

- **Overview** shows favorites and recently viewed notes. A fresh tab starts with recently updated notes. Choose **All notes** for alphabetical browsing.
- **Search** matches all typed words across the title, path and Markdown. Exact titles and phrases rank first. Use Ctrl+K or Command+K to focus search. Filter by type, topic and the earliest update date, or change the sort order.
- **Preview** opens beside the results on wide screens. Use Close or Escape to return. Follow note links or download the original Markdown from the preview.
- **Favorites** stores up to 200 opaque keys in this browser. A note with a permanent ID keeps its star and recently viewed entry when renamed, moved or edited. The reader resolves keys against the current projection. Clear site storage to remove local preferences.
- **Recently viewed** tracks up to 25 opened notes in this tab. Tab storage also holds the search, selected folders, filters, page, preview ID and scroll positions across section changes. Note contents stay out of browser storage. Storage restrictions can prevent restoring these preferences.

The projection records the most recent Git change for each path in UTC. The first run rebuilds older snapshots even at the same revision. Update the projection script, reader process and built reader assets together on an authorized rollout. Verify the displayed revision and a known change date. Type defaults to the containing folder when absent. Simple Markdown front matter can supply type, author or source, and topics through `topic`, `topics` or `tags`. No note edits are required.

## Permanent note IDs

Give each new note a unique top-level `id` in its YAML front matter. Generate a fresh UUID with `node -p "crypto.randomUUID()"`. Keep it during edits and moves. Give a copy a new UUID. Without an ID, a note still opens and its star follows its path until backfill. A move before assignment cannot be reconstructed reliably.

The reader accepts both permanent and current revision links at `/knowledge/note/`. The `noteId` field is the permanent UUID. The `id` field remains the digest of the path and blob and is required for downloads. Removing a note invalidates both lookups on the next successful refresh. A repeated or malformed UUID blocks refresh. Correct the source and rerun projection. Check the displayed revision before relying on results.

### Backfill a source checkout

Use a clean, private checkout with a verified backup and no other writers. From the Intelli checkout after `npm ci`, run the preview first. Replace `CHECKOUT` with the root of the source repository. Omit the policy option only when every approved note can be edited.

```sh
node scripts/backfill-note-ids.ts CHECKOUT --dry-run --policy policy.json
node scripts/backfill-note-ids.ts CHECKOUT --write --policy policy.json
```

The optional policy is a local JSON file such as `{"frozen":["log.md"],"generated":["index.md","catalog.md"]}`. List every immutable source under `frozen`. The tool binds each to a unique unchanged Git blob, allowing moves. Only use `generated` for stable publication paths that always refer to the same output. To make a protected file editable, carry its registered UUID into the front matter and remove its special binding field in the same commit.

The tool reads approved files from HEAD. It validates the whole plan before replacing individual files. It never stages or commits. Review the diff and run the source repository checks. Commit the notes and `intelli-note-keys.json` together. Keep that private registry in Git. It preserves browser keys across the migration and reserves old keys against path reuse. It contains no note bodies. Never serve it as a web asset.

Repeat the preview after commit and expect zero assignments. On interruption, recover from the clean base in an isolated checkout before retrying. To undo a published migration, revert the complete migration commit after checking later edits. Older readers can still read the Markdown. A rollback to path-based keys loses continuity after moves.

## Data and recovery

Search covers titles, paths and literal text, including source Markdown. Folder filters and pages narrow results. Paths disambiguate duplicate names. Link resolution tries exact paths and unique filenames. Links to headings open the containing note. A UUID preview link opens the current approved note, including after a move. Older links based on a path and blob digest expire on changes. Update literal paths in Markdown when moving their targets. Downloads preserve original bytes. Raw HTML remains inert and embedded attachments stay in the vault.

Only committed Markdown in the configured note folders and top-level entry pages is projected. Executables outside these paths, tooling, lint reports, symlinks and local drafts stay out. Read the indexed revision before relying on a note. Check `systemctl status intelli-projection.timer intelli-projection.service` if it lags local main. A failed projection leaves the previous snapshot in place.

To revoke, withdraw only the reader with `tailscale serve --https=8452 --set-path=/knowledge off`, disable and stop the timer and reader, stop the projection, then clear only its generated runtime data with `systemctl clean --what=runtime intelli-projection.service`. Keep the source intact. To recover, verify the Git checkout, rerun the projection and repeat the access checks. If Git itself needs recovery, decrypt the verified archive into a separate private directory, clone the bundle there, check history and compare current refs before selecting a source. Never overwrite later work. For a rollback restore the previous reader bundle and host, restore the 8462 socket mapping, withdraw the knowledge path and roll back navigation through the previous approved web image and the app-only procedure.
